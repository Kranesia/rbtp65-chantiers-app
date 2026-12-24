// Gestion des stocks du dépôt : articles, mouvements (entrées, sorties vers chantier, retours, inventaire),
// quantité et prix moyen pondéré (PMP), valeur, alertes de stock bas.
// Sert aussi au rappel de 16 h 30 côté serveur (Deno) : imports avec l'extension .ts explicite.
import type { Saisie } from './calc.ts';

export const CATEGORIES_STOCK = ['Réseaux et tuyaux', 'Regards et fonte', 'Bordures et pavés', 'Granulats', 'Liants et ciment', 'Géotextiles', 'Signalisation', 'Consommables', 'Outillage', 'Autre'] as const;
export const EMPLACEMENTS = ['Dépôt', 'Camion', 'Container chantier'] as const;
export const UNITES_STOCK = ['u', 'ml', 'm²', 'm³', 't', 'kg', 'sac', 'palette', 'L', 'rouleau'] as const;

export type ArticleStock = {
  id: string;
  nom: string;
  ref?: string;
  categorie?: string;
  unite: string;
  emplacement?: string;
  seuil?: number;          // stock mini : alerte en dessous
  produit?: string | null; // article du catalogue Costructor relié (pour le budget des chantiers)
  fournisseur?: string;    // fournisseur habituel
  prixRef?: number;        // prix d'achat de référence HT (si aucune entrée chiffrée)
  actif: boolean;
  note?: string;
  updated_at?: string;
  supprime?: boolean;
};

export type TypeMouvement = 'entree' | 'sortie' | 'retour' | 'inventaire';
export const LIBELLES_MOUVEMENT: Record<TypeMouvement, string> = {
  entree: 'Entrée (achat, livraison)', sortie: 'Sortie vers un chantier', retour: 'Retour de chantier', inventaire: 'Inventaire (correction)',
};

export type MouvementStock = {
  id: string;
  article_id: string;
  date: string;
  type: TypeMouvement;
  qte: number;              // toujours positive, sauf inventaire : écart (positif ou négatif)
  compte?: number;          // inventaire : quantité comptée
  pu?: number;              // entrée : prix d'achat unitaire HT
  fournisseur?: string;     // entrée
  bon?: string;             // entrée : n° de BL ou de bon de commande
  commande_id?: string;     // entrée créée depuis un bon de commande
  chantier_id?: string | null; // sortie / retour
  saisie_id?: string;       // saisie « matériaux » créée sur le chantier (sortie / retour)
  note?: string;
  auteur?: string;
  updated_at?: string;
  supprime?: boolean;
};

export type Etat = { qte: number; pmp: number; valeur: number; derniere?: string; entrees: number; sorties: number };

const ordre = (a: MouvementStock, b: MouvementStock) => a.date.localeCompare(b.date) || (a.updated_at ?? '').localeCompare(b.updated_at ?? '') || a.id.localeCompare(b.id);
const r2 = (x: number) => Math.round(x * 100) / 100;
const r3 = (x: number) => Math.round(x * 1000) / 1000;

/** Effet d'un mouvement sur la quantité en stock. */
export const delta = (m: MouvementStock) => (m.type === 'entree' || m.type === 'retour' ? m.qte : m.type === 'sortie' ? -m.qte : m.qte);

/** Quantité, prix moyen pondéré et valeur d'un article, en rejouant ses mouvements dans l'ordre. */
export function etatArticle(a: ArticleStock, mouvements: MouvementStock[], jusquA?: string): Etat {
  let qte = 0, pmp = Number(a.prixRef) || 0, entrees = 0, sorties = 0, derniere: string | undefined;
  for (const m of mouvements.filter(x => x.article_id === a.id && !x.supprime && (!jusquA || x.date <= jusquA)).sort(ordre)) {
    const q = Number(m.qte) || 0;
    if (m.type === 'entree' && q > 0 && m.pu != null && Number(m.pu) >= 0) {
      pmp = qte > 0 ? (qte * pmp + q * Number(m.pu)) / (qte + q) : Number(m.pu);
    }
    if (m.type === 'entree') entrees += q;
    if (m.type === 'sortie') sorties += q;
    qte += delta(m);
    derniere = m.date;
  }
  qte = r3(qte);
  return { qte, pmp: r2(pmp), valeur: r2(Math.max(0, qte) * pmp), derniere, entrees: r3(entrees), sorties: r3(sorties) };
}

export function etats(articles: ArticleStock[], mouvements: MouvementStock[]): Record<string, Etat> {
  return Object.fromEntries(articles.map(a => [a.id, etatArticle(a, mouvements)]));
}

/** Articles actifs à (ou sous) leur seuil d'alerte, les plus bas d'abord. */
export function stockBas(articles: ArticleStock[], mouvements: MouvementStock[]): { article: ArticleStock; etat: Etat }[] {
  return articles
    .filter(a => a.actif && !a.supprime && a.seuil != null && Number(a.seuil) > 0)
    .map(a => ({ article: a, etat: etatArticle(a, mouvements) }))
    .filter(x => x.etat.qte <= Number(x.article.seuil))
    .sort((a, b) => a.etat.qte / Number(a.article.seuil) - b.etat.qte / Number(b.article.seuil));
}

export const valeurTotale = (articles: ArticleStock[], mouvements: MouvementStock[]) =>
  r2(articles.filter(a => !a.supprime).reduce((t, a) => t + etatArticle(a, mouvements).valeur, 0));

export const FOURNISSEUR_STOCK = 'Stock dépôt RBTP65';

/**
 * Saisie « matériaux » sur le chantier pour une sortie (coût = PMP) ou un retour (quantité négative),
 * pour que le coût et le budget du chantier en tiennent compte.
 */
export function saisiePourMouvement(m: MouvementStock, a: ArticleStock, pmp: number, saisieId: string): Saisie | null {
  if ((m.type !== 'sortie' && m.type !== 'retour') || !m.chantier_id) return null;
  return {
    id: saisieId, chantier_id: m.chantier_id, type: 'mat', date: m.date,
    designation: a.nom, produit: a.produit ?? null, qte: m.type === 'retour' ? -Math.abs(m.qte) : Math.abs(m.qte), unite: a.unite, pu: pmp,
    fournisseur: FOURNISSEUR_STOCK, note: m.type === 'retour' ? 'Retour au dépôt' : 'Sortie du stock', stock_mouvement: m.id,
  } as Saisie;
}

/** Retrouve l'article du stock correspondant à une ligne de bon de commande (catalogue, puis nom). */
export function articlePourLigne(articles: ArticleStock[], l: { designation: string; produit?: string | null }): ArticleStock | undefined {
  const n = (x: string) => x.toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/[^a-z0-9]+/g, ' ').trim();
  return (l.produit ? articles.find(a => !a.supprime && a.produit === l.produit) : undefined)
    ?? articles.find(a => !a.supprime && n(a.nom) === n(l.designation));
}
