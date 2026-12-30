// Gestion des stocks du dépôt : articles, mouvements (entrées, sorties vers chantier, retours, inventaire),
// quantité et prix moyen pondéré (PMP), valeur, alertes de stock bas.
// Sert aussi au rappel de 16 h 30 côté serveur (Deno) : imports avec l'extension .ts explicite.
import type { Saisie } from './calc.ts';

export const CATEGORIES_STOCK = ['Réseaux et tuyaux', 'Regards et fonte', 'Bordures et pavés', 'Granulats', 'Liants et ciment', 'Géotextiles', 'Signalisation', 'Consommables', 'Outillage', 'Autre'] as const;
export const DEPOT = 'Dépôt';
export const EMPLACEMENTS = [DEPOT, 'Container chantier'] as const; // + un emplacement par véhicule de la flotte (« veh:<id> »)
export const URL_SITE = 'https://kranesia.github.io/rbtp65-chantiers-app';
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
  qteCommande?: number;    // quantité à recommander quand le seuil est atteint
  codeBarre?: string;      // code-barres du fabricant (EAN), en plus du QR code RBTP65
  actif: boolean;
  note?: string;
  updated_at?: string;
  supprime?: boolean;
};

export type TypeMouvement = 'entree' | 'sortie' | 'retour' | 'inventaire' | 'transfert';
export const LIBELLES_MOUVEMENT: Record<TypeMouvement, string> = {
  entree: 'Entrée (achat, livraison)', sortie: 'Sortie vers un chantier', retour: 'Retour de chantier', inventaire: 'Inventaire (correction)', transfert: 'Transfert (dépôt ↔ camion)',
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
  emplacement?: string;     // d'où sort (sortie, transfert) ou où arrive (entrée, retour, inventaire) ; « Dépôt » par défaut
  vers?: string;            // transfert : emplacement d'arrivée
  saisie_id?: string;       // saisie « matériaux » créée sur le chantier (sortie / retour)
  note?: string;
  auteur?: string;
  updated_at?: string;
  supprime?: boolean;
};

export type Etat = { qte: number; pmp: number; valeur: number; derniere?: string; entrees: number; sorties: number; parEmplacement: Record<string, number> };

const ordre = (a: MouvementStock, b: MouvementStock) => a.date.localeCompare(b.date) || (a.updated_at ?? '').localeCompare(b.updated_at ?? '') || a.id.localeCompare(b.id);
const r2 = (x: number) => Math.round(x * 100) / 100;
const r3 = (x: number) => Math.round(x * 1000) / 1000;

/** Effet d'un mouvement sur la quantité en stock. */
export const delta = (m: MouvementStock) => (m.type === 'transfert' ? 0 : m.type === 'entree' || m.type === 'retour' ? m.qte : m.type === 'sortie' ? -m.qte : m.qte);
export const lieu = (m: Pick<MouvementStock, 'emplacement'>) => m.emplacement || DEPOT;

/** Quantité, prix moyen pondéré et valeur d'un article, en rejouant ses mouvements dans l'ordre. */
export function etatArticle(a: ArticleStock, mouvements: MouvementStock[], jusquA?: string): Etat {
  let qte = 0, pmp = Number(a.prixRef) || 0, entrees = 0, sorties = 0, derniere: string | undefined;
  const par: Record<string, number> = {};
  const ajouter = (ou: string, q: number) => { par[ou] = (par[ou] ?? 0) + q; };
  for (const m of mouvements.filter(x => x.article_id === a.id && !x.supprime && (!jusquA || x.date <= jusquA)).sort(ordre)) {
    const q = Number(m.qte) || 0;
    if (m.type === 'entree' && q > 0 && m.pu != null && Number(m.pu) >= 0) {
      pmp = qte > 0 ? (qte * pmp + q * Number(m.pu)) / (qte + q) : Number(m.pu);
    }
    if (m.type === 'entree') entrees += q;
    if (m.type === 'sortie') sorties += q;
    qte += delta(m);
    if (m.type === 'transfert') { ajouter(lieu(m), -q); ajouter(m.vers || DEPOT, q); } else ajouter(lieu(m), delta(m));
    derniere = m.date;
  }
  qte = r3(qte);
  const parEmplacement = Object.fromEntries(Object.entries(par).map(([k, v]) => [k, r3(v)]).filter(([, v]) => Math.abs(v as number) > 0.0005));
  return { qte, pmp: r2(pmp), valeur: r2(Math.max(0, qte) * pmp), derniere, entrees: r3(entrees), sorties: r3(sorties), parEmplacement };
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

/** Ce qu'il faut savoir d'un bon de commande pour le stock (voir lib/commande.ts). */
export type BonStock = {
  numero: string; chantier_id?: string | null; statut: string; supprime?: boolean; stockCree?: boolean;
  lignes: { designation: string; produit?: string | null; qte: number; kind?: string }[];
};

/** Quantités déjà commandées pour le dépôt et pas encore reçues (bons en brouillon ou envoyés), par article. */
export function enCommande(articles: ArticleStock[], bons: BonStock[]): Record<string, { qte: number; bons: string[] }> {
  const r: Record<string, { qte: number; bons: string[] }> = {};
  for (const b of bons) {
    if (b.supprime || b.chantier_id || b.stockCree || (b.statut !== 'brouillon' && b.statut !== 'envoyée')) continue;
    for (const l of b.lignes) {
      const a = l.kind === 'loc' ? undefined : articlePourLigne(articles, l);
      const q = Number(l.qte) || 0;
      if (!a || q <= 0) continue;
      const x = (r[a.id] ??= { qte: 0, bons: [] });
      x.qte = r3(x.qte + q);
      if (!x.bons.includes(b.numero)) x.bons.push(b.numero);
    }
  }
  return r;
}

/** Articles bas qui restent à commander : sans bon en cours, ou dont le bon ne suffit pas à revenir au seuil. */
export function aCommander(articles: ArticleStock[], mouvements: MouvementStock[], bons: BonStock[]): { article: ArticleStock; etat: Etat; attendu: number }[] {
  const c = enCommande(articles, bons);
  return stockBas(articles, mouvements).map(x => ({ ...x, attendu: c[x.article.id]?.qte ?? 0 }))
    .filter(x => !x.attendu || x.etat.qte + x.attendu < Number(x.article.seuil));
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

/** Libellé d'un emplacement : « Dépôt », « Container chantier » ou le nom du véhicule (« veh:<id> »). */
export function libelleEmplacement(cle: string | undefined, vehicules: { id: string; nom: string }[]): string {
  if (!cle) return DEPOT;
  if (cle.startsWith('veh:')) return vehicules.find(v => v.id === cle.slice(4))?.nom ?? 'Véhicule';
  return cle;
}
/** Emplacements possibles : dépôt, container, puis les véhicules actifs de la flotte (camions et utilitaires d'abord). */
export function emplacements(vehicules: { id: string; nom: string; categorie?: string; actif?: boolean }[]): { cle: string; libelle: string }[] {
  // Seuls les véhicules qui transportent du matériel : camions, utilitaires, remorques (pas les engins).
  const v = vehicules.filter(x => x.actif !== false && ['Camion', 'Utilitaire', 'Remorque'].includes(x.categorie ?? ''))
    .sort((a, b) => Number(!['Camion', 'Utilitaire'].includes(a.categorie ?? '')) - Number(!['Camion', 'Utilitaire'].includes(b.categorie ?? '')) || a.nom.localeCompare(b.nom));
  return [...EMPLACEMENTS.map(e => ({ cle: e, libelle: e })), ...v.map(x => ({ cle: `veh:${x.id}`, libelle: x.nom }))];
}
/** Quantité d'un article à un emplacement donné. */
export const qteA = (e: Etat, cle: string) => e.parEmplacement[cle] ?? 0;

/** Contenu du QR code d'étiquette : un lien qui ouvre la fiche de l'article (l'appareil photo de l'iPhone suffit). */
export const contenuQR = (articleId: string) => `${URL_SITE}/stock-article?id=${encodeURIComponent(articleId)}`;

/** Article correspondant à un code scanné : QR RBTP65 (lien ou id), code-barres du fabricant, ou référence. */
export function articlePourCode(code: string, articles: ArticleStock[]): ArticleStock | undefined {
  const c = code.trim();
  const m = /[?&]id=([^&#]+)/.exec(c);
  const id = m ? decodeURIComponent(m[1]) : c.replace(/^rbtp65:stock:/, '');
  return articles.find(a => !a.supprime && a.id === id)
    ?? articles.find(a => !a.supprime && !!a.codeBarre && a.codeBarre.replace(/\s/g, '') === c.replace(/\s/g, ''))
    ?? articles.find(a => !a.supprime && !!a.ref && a.ref.toLowerCase() === c.toLowerCase());
}

export type Proposition = { fournisseur: string; lignes: { article: ArticleStock; stock: number; qte: number; pu: number }[]; total: number };

/**
 * Commandes à préparer pour les articles à (ou sous) leur seuil, regroupées par fournisseur habituel.
 * Quantité : celle réglée sur l'article, sinon de quoi revenir à deux fois le seuil (arrondie à l'unité supérieure).
 * Les quantités déjà en commande pour le dépôt sont déduites.
 * Prix : dernier prix d'entrée, sinon prix de référence, sinon prix moyen.
 */
export function propositionsCommande(articles: ArticleStock[], mouvements: MouvementStock[], bons: BonStock[] = []): Proposition[] {
  const g = new Map<string, Proposition>();
  for (const { article: a, etat: e, attendu } of aCommander(articles, mouvements, bons)) {
    const seuil = Number(a.seuil) || 0;
    const qte = a.qteCommande && a.qteCommande > 0 ? a.qteCommande : Math.max(1, Math.ceil(2 * seuil - Math.max(0, e.qte) - attendu));
    const derniere = mouvements.filter(m => m.article_id === a.id && !m.supprime && m.type === 'entree' && m.pu != null).sort((x, y) => y.date.localeCompare(x.date))[0];
    const pu = Number(derniere?.pu ?? a.prixRef ?? e.pmp) || 0;
    const f = (a.fournisseur || derniere?.fournisseur || 'Fournisseur à choisir').trim();
    if (!g.has(f)) g.set(f, { fournisseur: f, lignes: [], total: 0 });
    const p = g.get(f)!;
    p.lignes.push({ article: a, stock: e.qte, qte, pu });
    p.total = r2(p.total + qte * pu);
  }
  return [...g.values()].sort((a, b) => b.total - a.total);
}
