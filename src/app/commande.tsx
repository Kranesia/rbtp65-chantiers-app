// Écran d'un bon de commande : création, modification, PDF et partage, réception.
import { useMemo, useState } from 'react';
import { Linking, Pressable, Text, View } from 'react-native';
import { STYLE_ENTETE } from '../components/entete';
import { AttendreFiche } from '../components/attente';
import { Stack, router, useLocalSearchParams } from 'expo-router';
import { nouvelId, useData, useSelection } from '../lib/store';
import { fmtEuro, today, type Saisie } from '../lib/calc';
import {
  COULEUR_STATUT, dateFr, euros, genererPdf, messageEnvoi, nomFichier, prochainNumero, totaux,
  type Commande, type Fournisseur, type LigneCommande,
} from '../lib/commande';
import { partagerPdf } from '../lib/partage';
import { Bouton, C, Carte, Case, Champ, ChampDate, Choix, Ecran, Info, Ligne, Note, Segments, Titre } from '../components/ui';

type LigneForm = { designation: string; ref: string; qte: string; unite: string; pu: string; produit?: string; kind?: 'mat' | 'loc' };
const UNITES = ['t', 'm³', 'm²', 'ml', 'u', 'kg', 'L', 'sac', 'palette', 'j', 'SEM', 'mois', 'h', 'Forfait'];
const AUTRE = '__autre';
const n = (v: string) => { const x = Number(String(v).replace(',', '.').replace(/\s/g, '')); return isNaN(x) ? 0 : x; };
const s = (v: number | undefined) => (v == null ? '' : String(v).replace('.', ','));
const UMAT: Record<string, string> = { Forfait: 'forfait' };
const ULOC: Record<string, string> = { j: 'jour', SEM: 'semaine', mois: 'mois', Forfait: 'forfait', h: 'heure' };

function FicheCommande() {
  const { id } = useLocalSearchParams<{ id?: string }>();
  const { commandes, chantiers, catalogue, fournisseurs, profil, enregistrerCommande, supprimerCommande, enregistrerSaisie } = useData();
  const { cur } = useSelection();
  const existante = commandes.find(c => c.id === id);

  const [cmd, setCmd] = useState<Commande>(() => existante ?? {
    id: nouvelId(), numero: '', chantier_id: cur || null, date: today(), statut: 'brouillon', auteur: profil?.nom,
    fournisseur: { nom: '' }, livraison: { mode: 'chantier' }, lignes: [], notes: '',
  });
  const [lignes, setLignes] = useState<LigneForm[]>(() => (existante?.lignes ?? []).map(l => ({ ...l, ref: l.ref ?? '', qte: s(l.qte), pu: s(l.pu) })));
  const [fournAutre, setFournAutre] = useState(Boolean(existante && !existante.fournisseur.id && existante.fournisseur.nom));
  const [msg, setMsg] = useState<string>();
  const [envoi, setEnvoi] = useState(false);
  const [confirmer, setConfirmer] = useState(false);

  const chantier = chantiers.find(c => c.id === cmd.chantier_id);
  const verrou = cmd.statut === 'livrée' || cmd.statut === 'annulée';
  const set = <K extends keyof Commande>(k: K, v: Commande[K]) => setCmd(c => ({ ...c, [k]: v }));
  const setF = (p: Partial<Fournisseur>) => setCmd(c => ({ ...c, fournisseur: { ...c.fournisseur, ...p } }));
  const setLiv = (p: Partial<Commande['livraison']>) => setCmd(c => ({ ...c, livraison: { ...c.livraison, ...p } }));
  const setLigne = (i: number, p: Partial<LigneForm>) => setLignes(ls => ls.map((l, j) => (j === i ? { ...l, ...p } : l)));

  const commande = useMemo<Commande>(() => ({
    ...cmd,
    lignes: lignes.filter(l => l.designation.trim()).map(l => ({
      designation: l.designation.trim(), ref: l.ref.trim() || undefined, qte: n(l.qte), unite: l.unite, pu: n(l.pu), produit: l.produit, kind: l.kind,
    }) as LigneCommande),
  }), [cmd, lignes]);
  const t = totaux(commande);

  const choisirFournisseur = (v: string) => {
    if (v === AUTRE) { setFournAutre(true); setCmd(c => ({ ...c, fournisseur: { nom: '' } })); return; }
    const f = fournisseurs.find(x => x.id === v);
    if (f) { setFournAutre(false); setCmd(c => ({ ...c, fournisseur: { ...f } })); }
  };
  const ajouterArticle = (v: string) => {
    const a = catalogue.find(x => x.id === v); if (!a) return;
    setLignes(ls => [...ls, { designation: a.nom, ref: a.ref ?? '', qte: '1', unite: a.unite || 'u', pu: s(a.prix), produit: a.id, kind: a.kind }]);
    if (!cmd.fournisseur.nom && a.fournisseur) {
      const f = fournisseurs.find(x => x.nom.toLowerCase() === a.fournisseur!.toLowerCase());
      if (f) choisirFournisseur(f.id!);
    }
  };

  const verifier = () => {
    if (!commande.chantier_id) return 'Choisissez le chantier.';
    if (!commande.fournisseur.nom.trim()) return 'Choisissez le fournisseur.';
    if (!commande.lignes.length) return 'Ajoutez au moins une ligne.';
    if (commande.livraison.mode === 'autre' && !commande.livraison.adresse?.trim()) return 'Indiquez l\'adresse de livraison.';
    return null;
  };
  const sauver = (maj: Partial<Commande> = {}) => {
    const numero = commande.numero || prochainNumero(commandes.map(c => c.numero), profil?.nom || 'XX', Number(commande.date.slice(0, 4)));
    const c: Commande = { ...commande, numero, ...maj };
    enregistrerCommande(c);
    setCmd(x => ({ ...x, numero, ...maj }));
    return c;
  };

  const enregistrer = () => {
    const e = verifier(); if (e) { setMsg(e); return; }
    sauver(); setMsg('Bon de commande enregistré.');
  };

  const envoyer = async () => {
    const e = verifier(); if (e) { setMsg(e); return; }
    setEnvoi(true); setMsg(undefined);
    try {
      const c = sauver(cmd.statut === 'brouillon' ? { statut: 'envoyée' } : {});
      const pdf = await genererPdf(c, chantier);
      const r = await partagerPdf(pdf, nomFichier(c), messageEnvoi(c));
      setMsg(r === 'telecharge' ? 'PDF téléchargé : joignez-le à votre e-mail.' : 'Bon de commande prêt à envoyer.');
    } catch (err) {
      if ((err as Error)?.name !== 'AbortError') setMsg('Le PDF n\'a pas pu être créé ou partagé.');
    } finally { setEnvoi(false); }
  };

  const livree = () => {
    const dejaFait = existante?.saisiesCreees;
    const c = sauver({ statut: 'livrée', saisiesCreees: true });
    if (dejaFait) { setMsg('Commande marquée livrée.'); return; }
    const date = c.livraison.date && c.livraison.date <= today() ? c.livraison.date : today();
    for (const l of c.lignes) {
      const base = { id: nouvelId(), chantier_id: c.chantier_id!, date, produit: l.produit ?? null, pu: l.pu, note: `Bon de commande ${c.numero}` };
      const saisie: Saisie = l.kind === 'loc'
        ? { ...base, type: 'loc', materiel: l.designation, duree: l.qte, lunite: ULOC[l.unite] ?? l.unite, loueur: c.fournisseur.nom }
        : { ...base, type: 'mat', designation: l.designation, qte: l.qte, unite: UMAT[l.unite] ?? l.unite, fournisseur: c.fournisseur.nom, bon: c.numero };
      enregistrerSaisie(saisie);
    }
    setMsg(`Commande livrée : ${c.lignes.length} ligne${c.lignes.length > 1 ? 's' : ''} ajoutée${c.lignes.length > 1 ? 's' : ''} aux saisies du chantier.`);
  };

  const optionsFournisseurs = [
    ...fournisseurs.map(f => ({ value: f.id!, label: f.nom, detail: [f.ville, f.email].filter(Boolean).join(' · ') })),
    { value: AUTRE, label: 'Autre fournisseur (saisir)' },
  ];
  const articles = catalogue
    .slice().sort((a, b) => (a.fournisseur || 'zz').localeCompare(b.fournisseur || 'zz') || a.nom.localeCompare(b.nom))
    .map(a => ({ value: a.id, label: a.nom, groupe: a.fournisseur || 'Bibliothèque RBTP65', detail: `${a.prix ? fmtEuro(a.prix) : 'prix ?'} / ${a.unite ?? ''}${a.ref ? ' · ' + a.ref : ''}` }));
  const f = cmd.fournisseur;

  return (
    <>
      <Stack.Screen options={{
        headerShown: true, title: cmd.numero || 'Nouveau bon', headerBackTitle: 'Commandes',
        ...STYLE_ENTETE,
      }} />
      <Ecran>
        <Carte>
          <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' }}>
            <Titre>{cmd.numero || 'Nouveau bon de commande'}</Titre>
            <Text style={{ fontWeight: '700', color: COULEUR_STATUT[cmd.statut] }}>{cmd.statut.toUpperCase()}</Text>
          </View>
          <Choix label="Chantier" value={cmd.chantier_id ?? ''} recherche placeholder="Choisir un chantier"
            options={chantiers.map(c => ({ value: c.id, label: c.nom, detail: c.ville }))} onChange={v => set('chantier_id', v)} />
          <ChampDate label="Date du bon" value={cmd.date} onChange={v => set('date', v)} />
        </Carte>

        <Carte>
          <Titre>Fournisseur</Titre>
          <Choix label="Fournisseur" value={f.id ?? (fournAutre ? AUTRE : '')} options={optionsFournisseurs} onChange={choisirFournisseur} recherche placeholder="Choisir un fournisseur" />
          {fournAutre ? <>
            <Champ label="Nom du fournisseur" requis value={f.nom} onChangeText={v => setF({ nom: v })} />
            <Champ label="Adresse" value={f.rue ?? ''} onChangeText={v => setF({ rue: v })} />
            <Ligne>
              <Champ label="Code postal" value={f.cp ?? ''} onChangeText={v => setF({ cp: v })} clavier="number-pad" />
              <Champ label="Ville" value={f.ville ?? ''} onChangeText={v => setF({ ville: v })} />
            </Ligne>
          </> : null}
          {f.nom ? <Ligne>
            <Champ label="E-mail" value={f.email ?? ''} onChangeText={v => setF({ email: v })} clavier="email-address" sansMajuscule />
            <Champ label="Téléphone" value={f.telephone ?? ''} onChangeText={v => setF({ telephone: v })} clavier="phone-pad" />
          </Ligne> : null}
          {f.telephone ? <Pressable onPress={() => Linking.openURL(`tel:${f.telephone!.replace(/\s/g, '')}`)}><Text style={{ color: '#b86400', textDecorationLine: 'underline' }}>Appeler le fournisseur</Text></Pressable> : null}
        </Carte>

        <Carte>
          <Titre>Livraison</Titre>
          <Segments value={cmd.livraison.mode} onChange={v => setLiv({ mode: v })}
            options={[{ value: 'chantier', label: 'Sur chantier' }, { value: 'retrait', label: 'Enlèvement' }, { value: 'autre', label: 'Autre' }]} />
          {cmd.livraison.mode === 'chantier' ? <Note>{chantier ? [chantier.nom, chantier.adresse, chantier.ville].filter(Boolean).join(' · ') : 'Choisissez le chantier.'}</Note> : null}
          {cmd.livraison.mode === 'autre' ? <Champ label="Adresse de livraison" multiline value={cmd.livraison.adresse ?? ''} onChangeText={v => setLiv({ adresse: v })} /> : null}
          <Case label="Date de livraison souhaitée" value={Boolean(cmd.livraison.date)} onChange={v => setLiv({ date: v ? today() : undefined })} />
          {cmd.livraison.date ? <ChampDate label="Livraison souhaitée le" value={cmd.livraison.date} onChange={v => setLiv({ date: v })} /> : null}
          <Champ label="Contact sur place" value={cmd.livraison.contact ?? ''} onChangeText={v => setLiv({ contact: v })} placeholder="Nom et téléphone" />
        </Carte>

        <Carte>
          <Titre>Articles</Titre>
          {lignes.map((l, i) => (
            <View key={i} style={{ gap: 8, borderBottomWidth: 1, borderBottomColor: C.line, paddingBottom: 10 }}>
              <Champ label={`Ligne ${i + 1} – désignation`} value={l.designation} onChangeText={v => setLigne(i, { designation: v })} />
              <Ligne>
                <Champ label="Quantité" value={l.qte} onChangeText={v => setLigne(i, { qte: v })} clavier="decimal-pad" style={{ minWidth: 70, flexBasis: 0 }} />
                <Choix label="Unité" value={l.unite} options={[...new Set([...UNITES, l.unite])].map(u => ({ value: u, label: u }))} onChange={v => setLigne(i, { unite: v })} style={{ minWidth: 70, flexBasis: 0 }} />
                <Champ label="Prix U. HT (€)" value={l.pu} onChangeText={v => setLigne(i, { pu: v })} clavier="decimal-pad" style={{ minWidth: 90, flexBasis: 0 }} />
              </Ligne>
              <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' }}>
                <Text style={{ fontSize: 15, color: C.ink }}>Total : <Text style={{ fontWeight: '700' }}>{euros(n(l.qte) * n(l.pu))}</Text></Text>
                {!verrou ? <Bouton petit type="danger" titre="Retirer" onPress={() => setLignes(ls => ls.filter((_, j) => j !== i))} /> : null}
              </View>
            </View>
          ))}
          {!verrou ? <>
            <Choix label="Ajouter un article du catalogue" value="" options={articles} onChange={ajouterArticle} recherche placeholder="Choisir un article" />
            <Bouton petit titre="Ajouter une ligne libre" onPress={() => setLignes(ls => [...ls, { designation: '', ref: '', qte: '1', unite: 'u', pu: '' }])} />
          </> : null}
          <Info>
            <Text style={{ fontSize: 15 }}>Total HT <Text style={{ fontWeight: '700' }}>{euros(t.ht)}</Text> · TVA {euros(t.tva)}</Text>
            <Text style={{ fontSize: 19, fontWeight: '700' }}>Total TTC {euros(t.ttc)}</Text>
          </Info>
          <Champ label="Remarques (imprimées sur le bon)" multiline value={cmd.notes ?? ''} onChangeText={v => set('notes', v)} />
        </Carte>

        {msg ? <Text style={{ fontSize: 15, color: /impossible|pas pu|Choisissez|Ajoutez|Indiquez/.test(msg) ? C.err : C.ink }}>{msg}</Text> : null}
        {cmd.statut !== 'annulée' ? (
          <Bouton type="principal" titre={envoi ? 'Création du PDF…' : 'PDF : envoyer par e-mail ou SMS'} onPress={envoyer} disabled={envoi} />
        ) : null}
        <Note>Le PDF s'ouvre dans le menu de partage du téléphone : Mail, Messages, WhatsApp…{f.email ? ` E-mail du fournisseur : ${f.email}` : ''}</Note>
        {!verrou ? <Bouton titre="Enregistrer" onPress={enregistrer} /> : null}
        {cmd.statut === 'envoyée' && cmd.chantier_id ? <Bouton titre="Livré sur le chantier (ajoute les articles aux saisies du chantier)" onPress={livree} /> : null}
        {cmd.statut === 'envoyée' && cmd.lignes.some(l => l.kind !== 'loc') ? <Bouton icone="file-tray-full-outline" titre="Livré au dépôt (entrée en stock)" onPress={() => { sauver({}); router.push({ pathname: '/stock-mouvement', params: { type: 'entree', commande: cmd.id } }); }} /> : null}
        {cmd.statut === 'envoyée' ? <Bouton type="danger" titre="Annuler la commande" onPress={() => { sauver({ statut: 'annulée' }); setMsg('Commande annulée.'); }} /> : null}
        {cmd.statut === 'brouillon' && existante ? (
          <Bouton type={confirmer ? 'principal' : 'danger'} titre={confirmer ? 'Confirmer la suppression' : 'Supprimer le brouillon'}
            onPress={() => { if (confirmer) { supprimerCommande(cmd.id); router.back(); } else { setConfirmer(true); setTimeout(() => setConfirmer(false), 5000); } }} />
        ) : null}
        <Note>Créé {cmd.auteur ? `par ${cmd.auteur} ` : ''}le {dateFr(cmd.date)}.</Note>
      </Ecran>
    </>
  );
}

// Attend les données avant d'ouvrir la fiche (lien direct ou application rechargée sur cet écran).
export default function EcranCommande() {
  const p = useLocalSearchParams<{ id?: string }>();
  const { commandes } = useData();
  const attendu = Boolean(p.id && p.id !== 'nouveau');
  const trouve = commandes.some(c => c.id === p.id);
  return (
    <AttendreFiche attendu={attendu} trouve={trouve} titre="Bon de commande" retour={'/commandes'}>
      <FicheCommande key={trouve ? 'pret' : 'attente'} />
    </AttendreFiche>
  );
}
