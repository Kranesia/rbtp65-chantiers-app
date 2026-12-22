// Rappel de 16 h 30 sur le site installé : notifications Web Push (iPhone : iOS 16.4 ou plus, application ajoutée à l'écran d'accueil).
import { supabase } from './supabase';

const CLE_PUBLIQUE = 'BKtEWq_Aq5wphRrJS7o2Fdursrp-uVTzBy8HFJBCyaQJ5VDPIuaUS7maKD_Y0RDHL1-O_Jb45wXIVAkXBbzSAiM';

const versOctets = (b64: string) => {
  const s = atob((b64 + '='.repeat((4 - (b64.length % 4)) % 4)).replace(/-/g, '+').replace(/_/g, '/'));
  return Uint8Array.from(s, c => c.charCodeAt(0));
};

export function rappelPossible(): { ok: boolean; raison?: string } {
  if (typeof window === 'undefined' || !('serviceWorker' in navigator)) return { ok: false, raison: 'Ce navigateur ne gère pas les notifications.' };
  const ios = /iPhone|iPad|iPod/.test(navigator.userAgent);
  const installe = window.matchMedia?.('(display-mode: standalone)').matches || (navigator as Navigator & { standalone?: boolean }).standalone;
  if (ios && !installe) return { ok: false, raison: 'Sur iPhone, ajoutez d\'abord l\'application à l\'écran d\'accueil (Safari → Partager → Sur l\'écran d\'accueil), puis ouvrez-la depuis l\'icône.' };
  if (!('PushManager' in window) || !('Notification' in window)) return { ok: false, raison: 'Notifications indisponibles : mettez l\'iPhone à jour (iOS 16.4 ou plus).' };
  return { ok: true };
}

async function enregistrement() {
  return (await navigator.serviceWorker.getRegistration()) ?? navigator.serviceWorker.ready;
}

export async function rappelActif(): Promise<boolean> {
  if (!rappelPossible().ok || Notification.permission !== 'granted') return false;
  const reg = await enregistrement();
  return Boolean(await reg?.pushManager.getSubscription());
}

export async function activerRappel(): Promise<void> {
  const p = rappelPossible();
  if (!p.ok) throw new Error(p.raison);
  const permission = await Notification.requestPermission();
  if (permission !== 'granted') throw new Error('Notifications refusées : autorisez-les dans Réglages → Notifications → Chantiers.');
  const reg = await enregistrement();
  const abonnement = (await reg.pushManager.getSubscription()) ?? await reg.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: versOctets(CLE_PUBLIQUE) });
  const json = abonnement.toJSON();
  const { error } = await supabase.from('push_abonnements').upsert({ endpoint: json.endpoint, abonnement: json });
  if (error) throw new Error('Activation impossible : vérifiez la connexion internet.');
}

export async function desactiverRappel(): Promise<void> {
  const reg = await enregistrement();
  const abonnement = await reg?.pushManager.getSubscription();
  if (abonnement) {
    await supabase.from('push_abonnements').delete().eq('endpoint', abonnement.endpoint);
    await abonnement.unsubscribe();
  }
}

export const RAPPEL_TEXTE = 'Notification à 16 h 30 en semaine si les heures du jour ou le rapport de chantier ne sont pas saisis.';
export const RAPPEL_TEXTE_ADMIN = RAPPEL_TEXTE + ' Vous y recevez aussi les échéances de la flotte : 30, 15, 7, 3 et 1 jour(s) avant, le jour même, les pannes signalées dans la journée, et chaque lundi un récapitulatif de ce qui est en retard.';
