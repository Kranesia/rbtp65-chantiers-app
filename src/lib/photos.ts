// Photos (bons de livraison, rapports de chantier) : prise de vue, compression, stockage local,
// envoi vers Supabase Storage dès que le réseau est là, affichage.
import * as ImagePicker from 'expo-image-picker';
import { ImageManipulator, SaveFormat } from 'expo-image-manipulator';
import { randomUUID } from 'expo-crypto';
import Storage from './kv';
import { supabase } from './supabase';

const SEAU = 'photos';
const ATTENTE = 'photos-attente';
const LOCALES = 'photos-locales';
const LOCAL = (chemin: string) => `photo:${chemin}`;
const urls = new Map<string, { url: string; expire: number }>();

const B64 = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789+/';
export function base64VersOctets(b64: string): Uint8Array {
  const s = b64.replace(/^data:[^,]+,/, '').replace(/[^A-Za-z0-9+/]/g, '');
  const out = new Uint8Array(Math.floor((s.length * 3) / 4));
  let o = 0;
  for (let i = 0; i < s.length; i += 4) {
    const n = (B64.indexOf(s[i]) << 18) | (B64.indexOf(s[i + 1]) << 12) | ((B64.indexOf(s[i + 2]) & 63) << 6) | (B64.indexOf(s[i + 3]) & 63);
    out[o++] = (n >> 16) & 255;
    if (s[i + 2] !== undefined) out[o++] = (n >> 8) & 255;
    if (s[i + 3] !== undefined) out[o++] = n & 255;
  }
  return out.slice(0, o);
}

/** Ouvre l'appareil photo (ou la galerie), réduit l'image à 1600 px et la compresse. Renvoie le JPEG en base64, ou null. */
export async function prendrePhoto(source: 'camera' | 'galerie'): Promise<string | null> {
  if (source === 'camera') {
    const p = await ImagePicker.requestCameraPermissionsAsync().catch(() => ({ granted: true }));
    if (!p.granted) throw new Error('Autorisez l\'accès à l\'appareil photo dans les réglages du téléphone.');
  }
  const options: ImagePicker.ImagePickerOptions = { mediaTypes: ['images'], quality: 1, allowsEditing: false };
  const r = source === 'camera' ? await ImagePicker.launchCameraAsync(options) : await ImagePicker.launchImageLibraryAsync(options);
  if (r.canceled || !r.assets?.length) return null;
  const a = r.assets[0];
  const max = 1600;
  let ctx = ImageManipulator.manipulate(a.uri);
  if ((a.width || 0) >= (a.height || 0)) { if ((a.width || max + 1) > max) ctx = ctx.resize({ width: max }); }
  else if ((a.height || max + 1) > max) ctx = ctx.resize({ height: max });
  const img = await ctx.renderAsync();
  const res = await img.saveAsync({ compress: 0.6, format: SaveFormat.JPEG, base64: true });
  return res.base64 ?? null;
}

/** Garde la photo sur le téléphone et la met en file d'envoi. Renvoie son chemin dans le stockage. */
export async function enregistrerPhoto(base64: string, dossier: 'bl' | 'rapports' | 'flotte'): Promise<string> {
  const chemin = `${dossier}/${new Date().toISOString().slice(0, 7)}/${randomUUID()}.jpg`;
  await Storage.setItem(LOCAL(chemin), base64);
  const file: string[] = JSON.parse((await Storage.getItem(ATTENTE)) || '[]');
  await Storage.setItem(ATTENTE, JSON.stringify([...file, chemin]));
  const locales: string[] = JSON.parse((await Storage.getItem(LOCALES)) || '[]');
  await Storage.setItem(LOCALES, JSON.stringify([...locales, chemin]));
  return chemin;
}

/** À la déconnexion : efface les photos gardées sur le téléphone (celles pas encore envoyées sont perdues). */
export async function effacerPhotosLocales() {
  const locales: string[] = JSON.parse((await Storage.getItem(LOCALES)) || '[]');
  for (const c of locales) await Storage.removeItem(LOCAL(c));
  await Storage.removeItem(LOCALES);
  await Storage.removeItem(ATTENTE);
}

export async function photosEnAttente(): Promise<number> {
  return (JSON.parse((await Storage.getItem(ATTENTE)) || '[]') as string[]).length;
}

/** Envoie les photos en attente (appelé à chaque synchronisation). */
export async function envoyerPhotos() {
  const file: string[] = JSON.parse((await Storage.getItem(ATTENTE)) || '[]');
  for (const chemin of file) {
    const b64 = await Storage.getItem(LOCAL(chemin));
    if (b64) {
      const { error } = await supabase.storage.from(SEAU).upload(chemin, base64VersOctets(b64), { contentType: 'image/jpeg', upsert: true });
      if (error) throw new Error(`Envoi de photo impossible : ${error.message}`);
    }
    const reste: string[] = JSON.parse((await Storage.getItem(ATTENTE)) || '[]').filter((c: string) => c !== chemin);
    await Storage.setItem(ATTENTE, JSON.stringify(reste));
    // La copie locale est gardée : affichage immédiat et hors ligne. Elle part à la déconnexion.
  }
}

/** Adresse affichable d'une photo : copie locale si présente, sinon lien signé (1 h). */
export async function urlPhoto(chemin: string): Promise<string | null> {
  const local = await Storage.getItem(LOCAL(chemin));
  if (local) return `data:image/jpeg;base64,${local}`;
  const c = urls.get(chemin);
  if (c && c.expire > Date.now()) return c.url;
  const { data } = await supabase.storage.from(SEAU).createSignedUrl(chemin, 3600);
  if (!data?.signedUrl) return null;
  urls.set(chemin, { url: data.signedUrl, expire: Date.now() + 3500e3 });
  return data.signedUrl;
}

/** Octets JPEG d'une photo (pour le PDF du rapport). */
export async function octetsPhoto(chemin: string): Promise<Uint8Array | null> {
  const local = await Storage.getItem(LOCAL(chemin));
  if (local) return base64VersOctets(local);
  const { data } = await supabase.storage.from(SEAU).download(chemin);
  if (!data) return null;
  return new Uint8Array(await data.arrayBuffer());
}
