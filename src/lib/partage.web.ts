// Partage d'un fichier depuis le site web installable : feuille de partage de l'iPhone (Mail, Messages…),
// ou téléchargement du fichier sur un ordinateur.
export async function partagerFichier(octets: Uint8Array, nom: string, type: string, message: string): Promise<'partage' | 'telecharge'> {
  const fichier = new File([octets as BlobPart], nom, { type });
  const nav = navigator as Navigator & { canShare?: (d: ShareData) => boolean };
  if (nav.canShare?.({ files: [fichier] })) {
    try {
      await nav.share({ files: [fichier], title: nom, text: message });
      return 'partage';
    } catch (e) {
      if ((e as Error)?.name === 'AbortError') throw e; // partage annulé par l'utilisateur
    }
  }
  const a = document.createElement('a');
  a.href = URL.createObjectURL(fichier);
  a.download = nom;
  a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 10000);
  return 'telecharge';
}

export const partagerPdf = (octets: Uint8Array, nom: string, message: string) => partagerFichier(octets, nom, 'application/pdf', message);
