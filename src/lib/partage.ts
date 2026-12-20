// Partage d'un PDF sur téléphone (application iOS/Android) : feuille de partage du système (Mail, Messages, WhatsApp…).
// La version du site web est dans partage.web.ts.
import { File, Paths } from 'expo-file-system';
import * as Sharing from 'expo-sharing';

export async function partagerPdf(octets: Uint8Array, nom: string, _message: string): Promise<'partage' | 'telecharge'> {
  const f = new File(Paths.cache, nom);
  if (f.exists) f.delete();
  f.create();
  await f.write(octets);
  await Sharing.shareAsync(f.uri, { mimeType: 'application/pdf', UTI: 'com.adobe.pdf', dialogTitle: nom });
  return 'partage';
}
