// PDF d'un rapport de chantier avec ses photos : même fabrication depuis la fiche et depuis la liste.
import { octetsPhoto } from './photos';
import { partagerPdf } from './partage';
import { genererPdfRapport, nomFichierRapport, texteRapport, type Rapport } from './rapport';

type ChantierPdf = { nom: string; client?: string; adresse?: string; ville?: string };

/** Crée le PDF puis l'affiche (ordinateur) ou le partage (téléphone). `manquantes` : photos pas encore disponibles. */
export async function ouvrirPdfRapport(r: Rapport, chantier?: ChantierPdf) {
  const photos = (await Promise.all(r.photos.map(p => octetsPhoto(p).catch(() => null)))).filter(Boolean) as Uint8Array[];
  const octets = await genererPdfRapport(r, chantier, photos);
  const resultat = await partagerPdf(octets, nomFichierRapport(r, chantier?.nom), texteRapport(r, chantier?.nom));
  return { resultat, manquantes: r.photos.length - photos.length };
}
