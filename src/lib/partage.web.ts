// Partage d'un fichier depuis le site : sur téléphone, feuille de partage (Mail, Messages, WhatsApp…) ;
// sur ordinateur, le PDF s'affiche à l'écran avec Télécharger, Imprimer et Fermer (la fenêtre de partage
// de Windows et de macOS ne permet pas d'ouvrir le fichier).
export async function partagerFichier(octets: Uint8Array, nom: string, type: string, message: string): Promise<'partage' | 'telecharge'> {
  const fichier = new File([octets as BlobPart], nom, { type });
  if (surOrdinateur()) {
    if (type === 'application/pdf' && navigator.pdfViewerEnabled !== false) { afficherPdf(fichier, nom); return 'partage'; }
    telecharger(fichier, nom);
    return 'telecharge';
  }
  const nav = navigator as Navigator & { canShare?: (d: ShareData) => boolean };
  if (nav.canShare?.({ files: [fichier] })) {
    try {
      await nav.share({ files: [fichier], title: nom, text: message });
      return 'partage';
    } catch (e) {
      if ((e as Error)?.name === 'AbortError') throw e; // partage annulé par l'utilisateur
    }
  }
  telecharger(fichier, nom);
  return 'telecharge';
}

/** Souris ou pavé tactile comme pointeur principal : ordinateur (un iPhone, un iPad ou un Android répondent non). */
const surOrdinateur = () => window.matchMedia('(hover: hover) and (pointer: fine)').matches;

function telecharger(fichier: File, nom: string) {
  const a = document.createElement('a');
  a.href = URL.createObjectURL(fichier);
  a.download = nom;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(a.href), 60000);
}

/** Aperçu plein écran du PDF, par-dessus l'application. */
function afficherPdf(fichier: File, nom: string) {
  document.getElementById('apercu-pdf')?.dispatchEvent(new Event('fermer'));
  const url = URL.createObjectURL(fichier);
  const avant = document.activeElement as HTMLElement | null;
  const police = "Archivo_600SemiBold, 'Segoe UI', Arial, sans-serif";

  const fond = document.createElement('div');
  fond.id = 'apercu-pdf';
  fond.setAttribute('role', 'dialog');
  fond.setAttribute('aria-modal', 'true');
  fond.setAttribute('aria-label', nom);
  fond.style.cssText = 'position:fixed;inset:0;z-index:9999;background:#2b2d30;display:flex;flex-direction:column';
  const barre = document.createElement('div');
  barre.style.cssText = 'display:flex;align-items:center;gap:10px;padding:12px 16px;flex-wrap:wrap';
  const titre = document.createElement('div');
  titre.textContent = nom;
  titre.style.cssText = `flex:1;min-width:160px;color:#fff;font:16px ${police};overflow:hidden;text-overflow:ellipsis;white-space:nowrap`;
  const cadre = document.createElement('iframe');
  cadre.src = url;
  cadre.title = nom;
  cadre.style.cssText = 'flex:1;width:100%;border:0;background:#4a4e53';

  const fermer = () => { document.removeEventListener('keydown', clavier); fond.remove(); URL.revokeObjectURL(url); avant?.focus?.(); };
  const clavier = (e: KeyboardEvent) => { if (e.key === 'Escape') fermer(); };
  const bouton = (texte: string, action: () => void, principal = false) => {
    const b = document.createElement('button');
    b.type = 'button';
    b.textContent = texte;
    b.style.cssText = `min-height:44px;padding:0 18px;border:0;border-radius:8px;cursor:pointer;font:15px ${police};background:${principal ? '#f08700' : '#4a4e53'};color:${principal ? '#1d1d1d' : '#fff'}`;
    b.addEventListener('click', action);
    return b;
  };
  const premier = bouton('Télécharger', () => telecharger(fichier, nom), true);
  barre.append(titre, premier, bouton('Imprimer', () => {
    // Certains navigateurs refusent d'imprimer un PDF intégré : on l'ouvre alors dans un onglet.
    try { cadre.contentWindow!.focus(); cadre.contentWindow!.print(); } catch { window.open(url, '_blank'); }
  }), bouton('Fermer', fermer));
  fond.append(barre, cadre);
  fond.addEventListener('fermer', fermer);
  document.addEventListener('keydown', clavier);
  document.body.appendChild(fond);
  premier.focus();
}

export const partagerPdf = (octets: Uint8Array, nom: string, message: string) => partagerFichier(octets, nom, 'application/pdf', message);
