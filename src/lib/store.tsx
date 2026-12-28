// Données de l'application, utilisables sans réseau.
// Tout est gardé sur le téléphone ; les modifications partent dans une file d'attente
// envoyée à Supabase dès que le réseau revient, puis on récupère les changements des autres.
import React, { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from 'react';
import { AppState, Platform } from 'react-native';
import NetInfo from '@react-native-community/netinfo';
import Storage from './kv';
import { randomUUID } from 'expo-crypto';
import type { Session } from '@supabase/supabase-js';
import { supabase } from './supabase';
import { effacerPhotosLocales, envoyerPhotos } from './photos';
import { REGLAGES_DEFAUT, num, type Article, type Chantier, type Reglages, type Saisie } from './calc';
import type { Commande, Fournisseur } from './commande';
import type { Rapport } from './rapport';
import type { Evenement, Vehicule } from './flotte';
import { avecValidation } from './validation';
import type { Facture } from './controle';
import { etatArticle, saisiePourMouvement, type ArticleStock, type MouvementStock } from './stock';
import type { Affectation } from './planning';

type Table = 'chantiers' | 'saisies' | 'reglages' | 'commandes' | 'rapports' | 'signatures' | 'flotte' | 'flotte_journal' | 'flotte_couts' | 'stock_articles' | 'stock_mouvements' | 'planning';
type Op = { table: Table; id: string; row: Record<string, unknown> };
type Profil = { nom: string; role: 'admin' | 'chef' | 'conducteur'; actif: boolean };
export type Membre = { id: string; prenom: string; nom: string; role?: string };

type Etat = {
  chantiers: Record<string, Chantier>;
  saisies: Record<string, Saisie>;
  catalogue: Record<string, Article>;
  equipe: Record<string, Membre>;
  commandes: Record<string, Commande>;
  rapports: Record<string, Rapport>;
  devis: Record<string, Devis>;
  signatures: Record<string, Signature>;
  fournisseurs: Record<string, Fournisseur>;
  flotte: Record<string, Vehicule>;
  journalFlotte: Record<string, Evenement>;
  coutsFlotte: Record<string, { id: string; cout_jour: number | null; cout_fixe_an?: number | null }>;
  factures: Record<string, Facture>;
  stockArticles: Record<string, ArticleStock>;
  stockMouvements: Record<string, MouvementStock>;
  planning: Record<string, Affectation>;
  reglages: Reglages;
  curseurs: Partial<Record<TableLue | 'reglages', string>>;
  file: Op[];
  derniereSynchro?: string;
  profil?: Profil;
};

const CLE = 'etat-v1';
const VIDE: Etat = { chantiers: {}, saisies: {}, catalogue: {}, equipe: {}, commandes: {}, rapports: {}, devis: {}, signatures: {}, fournisseurs: {}, flotte: {}, journalFlotte: {}, coutsFlotte: {}, factures: {}, stockArticles: {}, stockMouvements: {}, planning: {}, reglages: REGLAGES_DEFAUT, curseurs: {}, file: [] };

export const nouvelId = () => randomUUID();

const versLigneSaisie = (s: Saisie) => {
  const { id, chantier_id, type, date, supprime, updated_at: _u, ...data } = s;
  return { id, chantier_id, type, date, data, supprime: Boolean(supprime) };
};
const depuisLigneSaisie = (r: any): Saisie => ({ ...(r.data ?? {}), id: r.id, chantier_id: r.chantier_id, type: r.type, date: r.date, updated_at: r.updated_at, supprime: r.supprime });
const versLigneCommande = (c: Commande) => {
  const { id, numero, chantier_id, date, supprime, updated_at: _u, ...data } = c;
  return { id, numero, chantier_id, date, data, supprime: Boolean(supprime) };
};
const depuisLigneCommande = (r: any): Commande => ({ ...(r.data ?? {}), id: r.id, numero: r.numero, chantier_id: r.chantier_id, date: r.date, updated_at: r.updated_at, supprime: r.supprime });
const versLigneRapport = (r: Rapport) => {
  const { id, chantier_id, date, supprime, updated_at: _u, ...data } = r;
  return { id, chantier_id, date, data, supprime: Boolean(supprime) };
};
const depuisLigneRapport = (r: any): Rapport => ({ photos: [], meteo: [], ...(r.data ?? {}), id: r.id, chantier_id: r.chantier_id, date: r.date, updated_at: r.updated_at, supprime: r.supprime });
/** Signature tracée au doigt : chemin SVG dans un cadre largeur × hauteur. */
export type Signature = { id: string; nom: string; agence: string; semaine: string; heures: number; chemin: string; largeur: number; hauteur: number; signe_le: string; updated_at?: string; supprime?: boolean };
const versLigneSignature = (x: Signature) => { const { id, supprime, updated_at: _u, ...data } = x; return { id, data, supprime: Boolean(supprime) }; };
const depuisLigneSignature = (r: any): Signature => ({ ...(r.data ?? {}), id: r.id, updated_at: r.updated_at, supprime: r.supprime });
export type Devis = { id: string; numero: string; client?: string; objet?: string; montant_ht?: number; statut?: string; emis_le?: string; budget?: PosteBudget[] | null; budget_maj?: string };
export type { PosteBudget } from './calc';
import type { PosteBudget } from './calc';
type TableLue = 'chantiers' | 'saisies' | 'catalogue' | 'costructor_equipe' | 'commandes' | 'costructor_fournisseurs' | 'rapports' | 'costructor_devis' | 'signatures' | 'flotte' | 'flotte_journal' | 'flotte_couts' | 'costructor_factures' | 'stock_articles' | 'stock_mouvements' | 'planning';
const CLES: Record<TableLue, keyof Etat> = { chantiers: 'chantiers', saisies: 'saisies', catalogue: 'catalogue', costructor_equipe: 'equipe', commandes: 'commandes', costructor_fournisseurs: 'fournisseurs', rapports: 'rapports', costructor_devis: 'devis', signatures: 'signatures', flotte: 'flotte', flotte_journal: 'journalFlotte', flotte_couts: 'coutsFlotte', costructor_factures: 'factures', stock_articles: 'stockArticles', stock_mouvements: 'stockMouvements', planning: 'planning' };
const versLigneAffectation = (a: Affectation) => { const { id, date, chantier_id, supprime, updated_at: _u, ...data } = a; return { id, date, chantier_id, data, supprime: Boolean(supprime) }; };
const depuisLigneAffectation = (r: any): Affectation => ({ personnes: [], vehicules: [], ...(r.data ?? {}), id: r.id, date: r.date, chantier_id: r.chantier_id, updated_at: r.updated_at, supprime: r.supprime });
const versLigneArticle = (a: ArticleStock) => { const { id, supprime, updated_at: _u, ...data } = a; return { id, data, supprime: Boolean(supprime) }; };
const depuisLigneArticle = (r: any): ArticleStock => ({ actif: true, unite: 'u', ...(r.data ?? {}), id: r.id, updated_at: r.updated_at, supprime: r.supprime });
const versLigneMouvement = (m: MouvementStock) => { const { id, article_id, date, supprime, updated_at: _u, ...data } = m; return { id, article_id, date, data, supprime: Boolean(supprime) }; };
const depuisLigneMouvement = (r: any): MouvementStock => ({ ...(r.data ?? {}), id: r.id, article_id: r.article_id, date: r.date, updated_at: r.updated_at, supprime: r.supprime });
// Le coût par jour va dans flotte_couts (illisible pour un conducteur), jamais dans la fiche.
const versLigneVehicule = (v: Vehicule) => { const { id, supprime, updated_at: _u, coutJour: _c, coutFixeAn: _f, ...data } = v; return { id, data, supprime: Boolean(supprime) }; };
const depuisLigneVehicule = (r: any): Vehicule => ({ echeances: {}, actif: true, ...(r.data ?? {}), id: r.id, updated_at: r.updated_at, supprime: r.supprime });
const versLigneEvenement = (x: Evenement) => { const { id, vehicule_id, date, supprime, updated_at: _u, ...data } = x; return { id, vehicule_id, date, data, supprime: Boolean(supprime) }; };
const depuisLigneEvenement = (r: any): Evenement => ({ ...(r.data ?? {}), id: r.id, vehicule_id: r.vehicule_id, date: r.date, updated_at: r.updated_at, supprime: r.supprime });
const versLigneChantier = (c: Chantier) => {
  const { updated_at: _u, ...row } = c;
  return { ...row, supprime: Boolean(c.supprime) };
};

type Ctx = {
  pret: boolean;
  session: Session | null;
  profil?: Profil;
  enLigne: boolean;
  synchro: boolean;
  enAttente: number;
  derniereSynchro?: string;
  erreur?: string;
  chantiers: Chantier[];
  saisies: Saisie[];
  catalogue: Article[];
  equipe: Membre[];
  commandes: Commande[];
  rapports: Rapport[];
  devis: Devis[];
  signatures: Record<string, Signature>;
  enregistrerSignature: (x: Signature) => void;
  fournisseurs: Fournisseur[];
  flotte: Vehicule[];
  journalFlotte: Evenement[];
  factures: Facture[];
  stockArticles: ArticleStock[];
  stockMouvements: MouvementStock[];
  planning: Affectation[];
  enregistrerAffectation: (a: Affectation) => void;
  supprimerAffectation: (id: string) => void;
  enregistrerArticle: (a: ArticleStock) => void;
  enregistrerMouvement: (m: MouvementStock) => void;
  supprimerMouvement: (id: string) => void;
  enregistrerVehicule: (v: Vehicule) => void;
  supprimerVehicule: (id: string) => void;
  enregistrerEvenement: (x: Evenement) => void;
  supprimerEvenement: (id: string) => void;
  enregistrerRapport: (r: Rapport) => void;
  supprimerRapport: (id: string) => void;
  reglages: Reglages;
  enregistrerCommande: (c: Commande) => void;
  supprimerCommande: (id: string) => void;
  enregistrerSaisie: (s: Saisie) => void;
  supprimerSaisie: (id: string) => void;
  enregistrerChantier: (c: Chantier) => void;
  supprimerChantier: (id: string) => void;
  enregistrerReglages: (r: Reglages) => void;
  synchroniser: () => Promise<void>;
  deconnexion: () => Promise<void>;
};

const DataContext = createContext<Ctx | null>(null);

export function DataProvider({ children }: { children: React.ReactNode }) {
  const [etat, setEtat] = useState<Etat>(VIDE);
  const ref = useRef<Etat>(VIDE);
  const [pret, setPret] = useState(false);
  const [session, setSession] = useState<Session | null>(null);
  const [enLigne, setEnLigne] = useState(true);
  const [synchro, setSynchro] = useState(false);
  const [erreur, setErreur] = useState<string>();
  const enCours = useRef(false);

  const maj = useCallback((f: (e: Etat) => Etat) => {
    const suivant = f(ref.current);
    ref.current = suivant;
    setEtat(suivant);
    Storage.setItem(CLE, JSON.stringify(suivant)).catch(() => {});
  }, []);

  // Chargement local + session
  useEffect(() => {
    (async () => {
      try {
        const brut = await Storage.getItem(CLE);
        if (brut) { const e = { ...VIDE, ...JSON.parse(brut) } as Etat; ref.current = e; setEtat(e); }
      } catch { /* état vide */ }
      const { data } = await supabase.auth.getSession();
      setSession(data.session);
      setPret(true);
    })();
    const { data: sub } = supabase.auth.onAuthStateChange((_evt, s) => setSession(s));
    return () => sub.subscription.unsubscribe();
  }, []);

  const envoyer = useCallback(async () => {
    while (ref.current.file.length) {
      const op = ref.current.file[0];
      const { error } = await supabase.from(op.table).upsert(op.row);
      if (error) throw error;
      maj(e => ({ ...e, file: e.file.filter(o => o !== op) }));
    }
  }, [maj]);

  const recevoir = useCallback(async () => {
    const attente = new Set(ref.current.file.map(o => `${o.table}:${o.id}`));
    const tirer = async (table: TableLue) => {
      const cle = CLES[table];
      for (;;) {
        let q = supabase.from(table).select('*').order('updated_at', { ascending: true }).limit(1000);
        const c = ref.current.curseurs[table];
        if (c) q = q.gt('updated_at', c);
        const { data, error } = await q;
        if (error) throw error;
        if (!data?.length) return;
        maj(e => {
          const coll: Record<string, any> = { ...(e as any)[cle] };
          for (const r of data) {
            if (attente.has(`${table}:${r.id}`)) continue;
            if (r.supprime) { delete coll[r.id]; continue; }
            coll[r.id] = table === 'saisies' ? depuisLigneSaisie(r) : table === 'commandes' ? depuisLigneCommande(r) : table === 'rapports' ? depuisLigneRapport(r) : table === 'signatures' ? depuisLigneSignature(r) : table === 'flotte' ? depuisLigneVehicule(r) : table === 'flotte_journal' ? depuisLigneEvenement(r) : table === 'stock_articles' ? depuisLigneArticle(r) : table === 'stock_mouvements' ? depuisLigneMouvement(r) : table === 'planning' ? depuisLigneAffectation(r) : r;
          }
          return { ...e, [cle]: coll, curseurs: { ...e.curseurs, [table]: data[data.length - 1].updated_at } };
        });
        if (data.length < 1000) return;
      }
    };
    // Un conducteur n'a accès qu'à la flotte (la base refuse le reste de toute façon).
    if (ref.current.profil?.role === 'conducteur') { await tirer('flotte'); await tirer('flotte_journal'); return; }
    await tirer('chantiers');
    await tirer('saisies');
    await tirer('catalogue');
    await tirer('costructor_equipe');
    await tirer('commandes');
    await tirer('costructor_fournisseurs');
    await tirer('rapports');
    await tirer('costructor_devis');
    await tirer('signatures');
    await tirer('flotte');
    await tirer('flotte_journal');
    await tirer('flotte_couts');
    if (ref.current.profil?.role === 'admin') await tirer('costructor_factures');
    await tirer('stock_articles');
    await tirer('stock_mouvements');
    await tirer('planning');
    const { data: reg, error } = await supabase.from('reglages').select('*').eq('id', 1).maybeSingle();
    if (error) throw error;
    if (reg && !attente.has('reglages:1')) maj(e => ({ ...e, reglages: { ...REGLAGES_DEFAUT, ...reg.data } }));
  }, [maj]);

  const synchroniser = useCallback(async () => {
    if (enCours.current) return;
    const { data } = await supabase.auth.getSession();
    if (!data.session) return;
    enCours.current = true; setSynchro(true);
    try {
      const { data: p } = await supabase.from('profils').select('nom, role, actif').eq('id', data.session.user.id).maybeSingle();
      if (p) maj(e => ({ ...e, profil: p as Profil }));
      await envoyer();
      await envoyerPhotos();
      await recevoir();
      maj(e => ({ ...e, derniereSynchro: new Date().toISOString() }));
      setErreur(undefined);
    } catch (err: any) {
      setErreur(err?.message ? String(err.message) : 'Synchronisation impossible');
    } finally {
      enCours.current = false; setSynchro(false);
    }
  }, [envoyer, recevoir, maj]);

  // Synchro au démarrage, au retour du réseau, au retour dans l'appli, et toutes les 2 minutes.
  useEffect(() => {
    if (!session) return;
    synchroniser();
    const net = NetInfo.addEventListener(s => {
      // Sur le site, le test d'accès à internet de NetInfo (adresse Google) est souvent bloqué sur iPhone :
      // on se fie à l'état de connexion du téléphone ; les erreurs d'envoi restent affichées à part.
      const ok = Platform.OS === 'web' ? Boolean(s.isConnected) : Boolean(s.isConnected && s.isInternetReachable !== false);
      setEnLigne(ok);
      if (ok) synchroniser();
    });
    const app = AppState.addEventListener('change', s => { if (s === 'active') synchroniser(); });
    const t = setInterval(synchroniser, 120000);
    return () => { net(); app.remove(); clearInterval(t); };
  }, [session, synchroniser]);

  const enFile = useCallback((op: Op) => {
    maj(e => ({ ...e, file: [...e.file.filter(o => !(o.table === op.table && o.id === op.id)), op] }));
    synchroniser();
  }, [maj, synchroniser]);

  const enregistrerSaisie = useCallback((brute: Saisie) => {
    // Heures : validées d'office si c'est le responsable, à revalider si un chef modifie une saisie validée.
    const s = avecValidation(brute, ref.current.saisies[brute.id], ref.current.profil);
    maj(e => ({ ...e, saisies: { ...e.saisies, [s.id]: s } }));
    enFile({ table: 'saisies', id: s.id, row: versLigneSaisie(s) });
  }, [maj, enFile]);

  const supprimerSaisie = useCallback((id: string) => {
    const s = ref.current.saisies[id]; if (!s) return;
    maj(e => { const c = { ...e.saisies }; delete c[id]; return { ...e, saisies: c }; });
    enFile({ table: 'saisies', id, row: versLigneSaisie({ ...s, supprime: true }) });
  }, [maj, enFile]);

  const enregistrerChantier = useCallback((c: Chantier) => {
    maj(e => ({ ...e, chantiers: { ...e.chantiers, [c.id]: c } }));
    enFile({ table: 'chantiers', id: c.id, row: versLigneChantier(c) });
  }, [maj, enFile]);

  const supprimerChantier = useCallback((id: string) => {
    const c = ref.current.chantiers[id]; if (!c) return;
    const liees = Object.values(ref.current.saisies).filter(s => s.chantier_id === id);
    for (const s of liees) supprimerSaisie(s.id);
    maj(e => { const cc = { ...e.chantiers }; delete cc[id]; return { ...e, chantiers: cc }; });
    enFile({ table: 'chantiers', id, row: versLigneChantier({ ...c, supprime: true }) });
  }, [maj, enFile, supprimerSaisie]);

  const enregistrerCommande = useCallback((c: Commande) => {
    maj(e => ({ ...e, commandes: { ...e.commandes, [c.id]: c } }));
    enFile({ table: 'commandes', id: c.id, row: versLigneCommande(c) });
  }, [maj, enFile]);

  const supprimerCommande = useCallback((id: string) => {
    const c = ref.current.commandes[id]; if (!c) return;
    maj(e => { const cc = { ...e.commandes }; delete cc[id]; return { ...e, commandes: cc }; });
    enFile({ table: 'commandes', id, row: versLigneCommande({ ...c, supprime: true }) });
  }, [maj, enFile]);

  const enregistrerRapport = useCallback((r: Rapport) => {
    maj(e => ({ ...e, rapports: { ...e.rapports, [r.id]: r } }));
    enFile({ table: 'rapports', id: r.id, row: versLigneRapport(r) });
  }, [maj, enFile]);

  const supprimerRapport = useCallback((id: string) => {
    const r = ref.current.rapports[id]; if (!r) return;
    maj(e => { const c = { ...e.rapports }; delete c[id]; return { ...e, rapports: c }; });
    enFile({ table: 'rapports', id, row: versLigneRapport({ ...r, supprime: true }) });
  }, [maj, enFile]);

  const enregistrerSignature = useCallback((x: Signature) => {
    maj(e => ({ ...e, signatures: { ...e.signatures, [x.id]: x } }));
    enFile({ table: 'signatures', id: x.id, row: versLigneSignature(x) });
  }, [maj, enFile]);

  const enregistrerAffectation = useCallback((a: Affectation) => {
    maj(e => ({ ...e, planning: { ...e.planning, [a.id]: a } }));
    enFile({ table: 'planning', id: a.id, row: versLigneAffectation(a) });
  }, [maj, enFile]);

  const supprimerAffectation = useCallback((id: string) => {
    const a = ref.current.planning?.[id]; if (!a) return;
    maj(e => { const c = { ...e.planning }; delete c[id]; return { ...e, planning: c }; });
    enFile({ table: 'planning', id, row: versLigneAffectation({ ...a, supprime: true }) });
  }, [maj, enFile]);

  const enregistrerArticle = useCallback((a: ArticleStock) => {
    maj(e => ({ ...e, stockArticles: { ...e.stockArticles, [a.id]: a } }));
    enFile({ table: 'stock_articles', id: a.id, row: versLigneArticle(a) });
  }, [maj, enFile]);

  // Mouvement de stock ; une sortie ou un retour crée (ou met à jour) la saisie « matériaux » du chantier, au PMP.
  const enregistrerMouvement = useCallback((brut: MouvementStock) => {
    const a = ref.current.stockArticles?.[brut.article_id];
    const ancien = ref.current.stockMouvements?.[brut.id];
    let m = brut;
    const autres = Object.values(ref.current.stockMouvements ?? {}).filter(x => x.id !== brut.id);
    if (a && (m.type === 'sortie' || m.type === 'retour') && m.chantier_id) {
      const pmp = etatArticle(a, autres, m.date).pmp;
      const saisieId = ancien?.saisie_id ?? m.saisie_id ?? nouvelId();
      m = { ...m, saisie_id: saisieId };
      const s = saisiePourMouvement(m, a, pmp, saisieId);
      if (s) enregistrerSaisie(s);
    } else if (ancien?.saisie_id) {
      supprimerSaisie(ancien.saisie_id);
      const { saisie_id: _s, ...sans } = m; m = sans;
    }
    maj(e => ({ ...e, stockMouvements: { ...e.stockMouvements, [m.id]: m } }));
    enFile({ table: 'stock_mouvements', id: m.id, row: versLigneMouvement(m) });
  }, [maj, enFile, enregistrerSaisie, supprimerSaisie]);

  const supprimerMouvement = useCallback((id: string) => {
    const m = ref.current.stockMouvements?.[id]; if (!m) return;
    if (m.saisie_id) supprimerSaisie(m.saisie_id);
    maj(e => { const c = { ...e.stockMouvements }; delete c[id]; return { ...e, stockMouvements: c }; });
    enFile({ table: 'stock_mouvements', id, row: versLigneMouvement({ ...m, supprime: true }) });
  }, [maj, enFile, supprimerSaisie]);

  const enregistrerVehicule = useCallback((v: Vehicule) => {
    const { coutJour, coutFixeAn, ...fiche } = v;
    const ancien = ref.current.coutsFlotte?.[v.id];
    const nouveau = { id: v.id, cout_jour: coutJour ?? null, cout_fixe_an: coutFixeAn ?? null };
    maj(e => ({ ...e, flotte: { ...e.flotte, [v.id]: fiche }, coutsFlotte: { ...e.coutsFlotte, [v.id]: nouveau } }));
    enFile({ table: 'flotte', id: v.id, row: versLigneVehicule(fiche) });
    if (nouveau.cout_jour !== (ancien?.cout_jour ?? null) || nouveau.cout_fixe_an !== (ancien?.cout_fixe_an ?? null))
      enFile({ table: 'flotte_couts', id: v.id, row: { ...nouveau, supprime: false } });
  }, [maj, enFile]);

  const supprimerVehicule = useCallback((id: string) => {
    const v = ref.current.flotte?.[id]; if (!v) return;
    maj(e => { const c = { ...e.flotte }; delete c[id]; return { ...e, flotte: c }; });
    enFile({ table: 'flotte', id, row: versLigneVehicule({ ...v, supprime: true }) });
  }, [maj, enFile]);

  const enregistrerEvenement = useCallback((brut: Evenement) => {
    const x: Evenement = { ...brut, saisi_le: new Date().toISOString() };
    maj(e => ({ ...e, journalFlotte: { ...e.journalFlotte, [x.id]: x } }));
    enFile({ table: 'flotte_journal', id: x.id, row: versLigneEvenement(x) });
  }, [maj, enFile]);

  const supprimerEvenement = useCallback((id: string) => {
    const x = ref.current.journalFlotte?.[id]; if (!x) return;
    maj(e => { const c = { ...e.journalFlotte }; delete c[id]; return { ...e, journalFlotte: c }; });
    enFile({ table: 'flotte_journal', id, row: versLigneEvenement({ ...x, supprime: true }) });
  }, [maj, enFile]);

  const enregistrerReglages = useCallback((r: Reglages) => {
    maj(e => ({ ...e, reglages: r }));
    enFile({ table: 'reglages', id: '1', row: { id: 1, data: r } });
  }, [maj, enFile]);

  const deconnexion = useCallback(async () => {
    await supabase.auth.signOut();
    await effacerPhotosLocales().catch(() => {});
    maj(() => VIDE);
  }, [maj]);

  const valeur = useMemo<Ctx>(() => ({
    pret, session, profil: etat.profil, enLigne, synchro, erreur,
    enAttente: etat.file.length, derniereSynchro: etat.derniereSynchro,
    chantiers: Object.values(etat.chantiers).sort((a, b) =>
      (a.statut === 'terminé' ? 1 : 0) - (b.statut === 'terminé' ? 1 : 0) || a.nom.localeCompare(b.nom)),
    saisies: Object.values(etat.saisies),
    catalogue: Object.values(etat.catalogue),
    equipe: Object.values(etat.equipe ?? {}).filter(m => m.role !== 'accountant').sort((a, b) => `${a.nom} ${a.prenom}`.localeCompare(`${b.nom} ${b.prenom}`)),
    commandes: Object.values(etat.commandes ?? {}).sort((a, b) => b.date.localeCompare(a.date) || b.numero.localeCompare(a.numero)),
    rapports: Object.values(etat.rapports ?? {}).sort((a, b) => b.date.localeCompare(a.date)),
    devis: Object.values(etat.devis ?? {}).filter((d: any) => !d.supprime).sort((a, b) => (b.emis_le ?? '').localeCompare(a.emis_le ?? '')),
    enregistrerRapport, supprimerRapport,
    signatures: etat.signatures ?? {}, enregistrerSignature,
    fournisseurs: Object.values(etat.fournisseurs ?? {}).filter((f: any) => !f.supprime).sort((a, b) => a.nom.localeCompare(b.nom)),
    flotte: Object.values(etat.flotte ?? {}).map(v => ({ ...v, coutJour: num(etat.coutsFlotte?.[v.id]?.cout_jour) || undefined, coutFixeAn: num(etat.coutsFlotte?.[v.id]?.cout_fixe_an) || undefined })).sort((a, b) => Number(b.actif) - Number(a.actif) || a.nom.localeCompare(b.nom)),
    journalFlotte: Object.values(etat.journalFlotte ?? {}).sort((a, b) => b.date.localeCompare(a.date) || (b.updated_at ?? '').localeCompare(a.updated_at ?? '')),
    factures: Object.values(etat.factures ?? {}).map(f => ({ ...f, ht: Number(f.ht) || 0 })).sort((a, b) => b.date.localeCompare(a.date)),
    stockArticles: Object.values(etat.stockArticles ?? {}).filter(a => !a.supprime).sort((a, b) => a.nom.localeCompare(b.nom)),
    stockMouvements: Object.values(etat.stockMouvements ?? {}).filter(m => !m.supprime).sort((a, b) => b.date.localeCompare(a.date) || (b.updated_at ?? '').localeCompare(a.updated_at ?? '')),
    planning: Object.values(etat.planning ?? {}).filter(a => !a.supprime).sort((a, b) => a.date.localeCompare(b.date) || (a.debut ?? '').localeCompare(b.debut ?? '')),
    enregistrerAffectation, supprimerAffectation,
    enregistrerArticle, enregistrerMouvement, supprimerMouvement,
    enregistrerVehicule, supprimerVehicule, enregistrerEvenement, supprimerEvenement,
    reglages: etat.reglages,
    enregistrerCommande, supprimerCommande,
    enregistrerSaisie, supprimerSaisie, enregistrerChantier, supprimerChantier, enregistrerReglages,
    synchroniser, deconnexion,
  }), [etat, pret, session, enLigne, synchro, erreur, enregistrerAffectation, supprimerAffectation, enregistrerArticle, enregistrerMouvement, supprimerMouvement, enregistrerVehicule, supprimerVehicule, enregistrerEvenement, supprimerEvenement, enregistrerSignature, enregistrerRapport, supprimerRapport, enregistrerCommande, supprimerCommande, enregistrerSaisie, supprimerSaisie, enregistrerChantier, supprimerChantier, enregistrerReglages, synchroniser, deconnexion]);

  return <DataContext.Provider value={valeur}>{children}</DataContext.Provider>;
}

export function useData() {
  const c = useContext(DataContext);
  if (!c) throw new Error('useData hors de DataProvider');
  return c;
}

// Chantier sélectionné, partagé entre les onglets et mémorisé sur le téléphone.
type SelCtx = { cur: string; setCur: (id: string) => void };
const SelContext = createContext<SelCtx>({ cur: '', setCur: () => {} });
export function SelectionProvider({ children }: { children: React.ReactNode }) {
  const [cur, setCurState] = useState(() => { try { return Storage.getItemSync('chantier-courant') ?? ''; } catch { return ''; } });
  const setCur = useCallback((id: string) => { setCurState(id); Storage.setItem('chantier-courant', id).catch(() => {}); }, []);
  return <SelContext.Provider value={{ cur, setCur }}>{children}</SelContext.Provider>;
}
export const useSelection = () => useContext(SelContext);
