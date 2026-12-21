// Partage d'un fichier sur téléphone (application iOS/Android) : feuille de partage du système (Mail, Messages, WhatsApp…).
// La version du site web est dans partage.web.ts.
import { File, Paths } from 'expo-file-system';
import * as Sharing from 'expo-sharing';

export async function partagerFichier(octets: Uint8Array, nom: string, type: string, _message: string): Promise<'partage' | 'telecharge'> {
  const f = new File(Paths.cache, nom);
  if (f.exists) f.delete();
  f.create();
  await f.write(octets);
  await Sharing.shareAsync(f.uri, { mimeType: type, UTI: type === 'application/pdf' ? 'com.adobe.pdf' : 'public.comma-separated-values-text', dialogTitle: nom });
  return 'partage';
}

export const partagerPdf = (octets: Uint8Array, nom: string, message: string) => partagerFichier(octets, nom, 'application/pdf', message);
