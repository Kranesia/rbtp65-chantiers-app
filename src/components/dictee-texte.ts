// Mise en forme du texte dicté (partagée web / téléphone).
/** Phrase dictée : majuscule au début, point à la fin. */
export function phrase(t: string) {
  const x = t.trim().replace(/\s+/g, ' ');
  if (!x) return '';
  const y = x[0].toUpperCase() + x.slice(1);
  return /[.!?…]$/.test(y) ? y : y + '.';
}
/** Ajoute le texte dicté à la suite de ce qui est déjà écrit. */
export const ajouterTexte = (avant: string, dicte: string) => {
  const p = phrase(dicte);
  return !p ? avant : avant.trim() ? `${avant.trim()} ${p}` : p;
};
