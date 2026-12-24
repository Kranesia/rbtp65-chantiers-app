// Mouvement de stock : entrée (achat), sortie vers un chantier, retour de chantier ; ou entrée depuis un bon de commande.
import { useMemo, useState } from 'react';
import { Text, View } from 'react-native';
import { Stack, router, useLocalSearchParams } from 'expo-router';
import { STYLE_ENTETE } from '../components/entete';
import { nouvelId, useData, useSelection } from '../lib/store';
import { fmtDate, fmtEuro, fmtNum, num, today } from '../lib/calc';
import { totalHT } from '../lib/commande';
import { LIBELLES_MOUVEMENT, articlePourLigne, etatArticle, type MouvementStock, type TypeMouvement } from '../lib/stock';
import { Bouton, C, Carte, Champ, ChampDate, Choix, Ecran, F, Info, Note, Segments, Titre, useToast } from '../components/ui';

const str = (v: unknown) => (v == null ? '' : String(v).replace('.', ','));

export default function EcranMouvement() {
  const p = useLocalSearchParams<{ id?: string; type?: string; article?: string; commande?: string }>();
  const { stockArticles, stockMouvements, chantiers, commandes, profil, enregistrerMouvement, supprimerMouvement, enregistrerArticle, enregistrerCommande } = useData();
  const { cur } = useSelection();
  const toast = useToast();
  const admin = profil?.role === 'admin';
  const existant = stockMouvements.find(m => m.id === p.id);
  const initial = useMemo<MouvementStock>(() => existant ?? {
    id: nouvelId(), article_id: p.article ?? '', date: today(), type: (['entree', 'sortie', 'retour'].includes(p.type ?? '') ? p.type : 'sortie') as TypeMouvement,
    qte: 0, chantier_id: cur || null, auteur: profil?.nom,
  }, []); // eslint-disable-line react-hooks/exhaustive-deps
  const [m, setM] = useState<MouvementStock>(initial);
  const [txt, setTxt] = useState({ qte: initial.qte ? str(Math.abs(initial.qte)) : '', pu: str(initial.pu) });
  const [msg, setMsg] = useState<string>();
  const [suppr, setSuppr] = useState(false);
  const [depuisBon, setDepuisBon] = useState(p.commande ?? '');
  const set = <K extends keyof MouvementStock>(k: K, v: MouvementStock[K]) => setM(x => ({ ...x, [k]: v }));

  const article = stockArticles.find(a => a.id === m.article_id);
  const etat = article ? etatArticle(article, stockMouvements.filter(x => x.id !== m.id)) : null;
  const q = num(txt.qte);
  const apres = etat ? etat.qte + (m.type === 'sortie' ? -q : q) : null;
  const chantiersOpt = chantiers.filter(c => c.statut !== 'terminé' || c.id === m.chantier_id).map(c => ({ value: c.id, label: c.nom, detail: c.ville }));
  const bons = commandes.filter(c => (c.statut === 'envoyée' || c.statut === 'livrée') && !c.stockCree && c.lignes.some(l => l.kind !== 'loc'));

  const enregistrer = () => {
    if (!article) { setMsg("Choisissez l'article."); return; }
    if (!(q > 0)) { setMsg('Indiquez la quantité.'); return; }
    if ((m.type === 'sortie' || m.type === 'retour') && !m.chantier_id) { setMsg('Choisissez le chantier.'); return; }
    enregistrerMouvement({ ...m, qte: q, pu: m.type === 'entree' && txt.pu.trim() ? num(txt.pu) : undefined, chantier_id: m.type === 'entree' ? null : m.chantier_id });
    toast(m.type === 'sortie' ? `Sortie enregistrée : ${fmtNum(q)} ${article.unite} sur le chantier` : m.type === 'retour' ? 'Retour enregistré' : 'Entrée enregistrée');
    router.back();
  };

  // Entrée de toutes les lignes « matériaux » d'un bon de commande (articles créés au besoin).
  const entrerBon = () => {
    const c = commandes.find(x => x.id === depuisBon); if (!c) return;
    let n = 0;
    for (const l of c.lignes) {
      if (l.kind === 'loc' || !(Number(l.qte) > 0)) continue;
      let a = articlePourLigne(stockArticles, l);
      if (!a) {
        a = { id: nouvelId(), nom: l.designation, ref: l.ref, unite: l.unite || 'u', produit: l.produit ?? null, fournisseur: c.fournisseur.nom, emplacement: 'Dépôt', actif: true };
        enregistrerArticle(a);
      }
      enregistrerMouvement({ id: nouvelId(), article_id: a.id, date: m.date, type: 'entree', qte: Number(l.qte), pu: Number(l.pu) || undefined,
        fournisseur: c.fournisseur.nom, bon: c.numero, commande_id: c.id, auteur: profil?.nom });
      n++;
    }
    enregistrerCommande({ ...c, statut: 'livrée', saisiesCreees: true, stockCree: true });
    toast(`${n} ligne${n > 1 ? 's' : ''} du bon ${c.numero} entrée${n > 1 ? 's' : ''} en stock`);
    router.back();
  };

  return (
    <>
      <Stack.Screen options={{ headerShown: true, title: existant ? LIBELLES_MOUVEMENT[m.type].split(' (')[0] : 'Mouvement de stock', headerBackTitle: 'Retour', ...STYLE_ENTETE }} />
      <Ecran pied={<>
        {existant ? <Bouton type={suppr ? 'principal' : 'danger'} titre={suppr ? 'Confirmer' : 'Supprimer'} onPress={() => { if (suppr) { supprimerMouvement(m.id); toast('Mouvement supprimé'); router.back(); } else { setSuppr(true); setTimeout(() => setSuppr(false), 5000); } }} /> : null}
        <Bouton type="principal" icone="checkmark" titre="Enregistrer" onPress={enregistrer} />
      </>}>
        {m.type === 'inventaire' ? (
          <Info ton="info"><Text style={{ fontFamily: F.r, fontSize: 14.5, color: C.ink }}>Correction d'inventaire : {fmtNum(m.compte ?? 0)} {article?.unite} comptés le {fmtDate(m.date)} (écart {m.qte >= 0 ? '+' : ''}{fmtNum(m.qte)}). Pour corriger, faites un nouvel inventaire.</Text></Info>
        ) : (
          <Segments value={m.type} onChange={v => set('type', v)} options={[{ value: 'sortie', label: 'Sortie' }, { value: 'entree', label: 'Entrée' }, { value: 'retour', label: 'Retour' }]} />
        )}

        {m.type === 'entree' && !existant && bons.length > 0 && (
          <Carte>
            <Titre>Depuis un bon de commande</Titre>
            <Note>Toutes les lignes « matériaux » du bon entrent au dépôt en une fois, au prix du bon ; les articles manquants sont créés.</Note>
            <Choix label="Bon de commande" value={depuisBon} onChange={setDepuisBon} recherche placeholder="Choisir un bon envoyé ou livré"
              options={bons.map(c => ({ value: c.id, label: `${c.numero} · ${c.fournisseur.nom || '?'}`, detail: `${fmtDate(c.date)} · ${c.lignes.length} ligne(s) · ${fmtEuro(totalHT(c))} HT` }))} />
            {depuisBon ? <Bouton type="principal" icone="arrow-down-circle-outline" titre="Entrer le bon en stock" onPress={entrerBon} /> : null}
          </Carte>
        )}

        <Carte>
          <Titre>{m.type === 'sortie' ? 'Sortie vers un chantier' : m.type === 'retour' ? 'Retour au dépôt' : m.type === 'entree' ? 'Entrée au dépôt' : 'Inventaire'}</Titre>
          <Choix label="Article" value={m.article_id} onChange={v => set('article_id', v)} recherche placeholder={stockArticles.length ? 'Choisir un article' : "Créez d'abord un article"}
            options={stockArticles.filter(a => a.actif || a.id === m.article_id).map(a => ({ value: a.id, label: a.nom, groupe: a.categorie || 'Sans catégorie', detail: `${fmtNum(etatArticle(a, stockMouvements).qte)} ${a.unite} en stock${a.ref ? ` · ${a.ref}` : ''}` }))} />
          {m.type !== 'inventaire' && (
            <View style={{ flexDirection: 'row', gap: 10, flexWrap: 'wrap' }}>
              <Champ label={`Quantité${article ? ` (${article.unite})` : ''}`} requis clavier="decimal-pad" value={txt.qte} onChangeText={v => setTxt(t => ({ ...t, qte: v }))} />
              <ChampDate label="Date" value={m.date} onChange={v => set('date', v)} />
            </View>
          )}
          {etat && apres != null && m.type !== 'inventaire' ? (
            <Text style={{ fontFamily: F.m, fontSize: 14, color: apres < 0 ? C.err : C.mute }}>
              En stock : {fmtNum(etat.qte)} {article!.unite}{q ? ` → ${fmtNum(apres)} ${article!.unite} après ce mouvement` : ''}{apres < 0 ? ' (stock insuffisant : vérifiez ou faites un inventaire)' : ''}
            </Text>
          ) : null}
          {(m.type === 'sortie' || m.type === 'retour') && (
            <>
              <Choix label="Chantier" value={m.chantier_id ?? ''} onChange={v => set('chantier_id', v)} recherche options={chantiersOpt} placeholder="Choisir le chantier" />
              {etat && admin ? <Note>{m.type === 'sortie' ? 'Ajouté' : 'Déduit'} au coût du chantier au prix moyen : {fmtEuro(etat.pmp)} / {article!.unite}{q ? ` (soit ${fmtEuro(etat.pmp * q)})` : ''}.</Note>
                : <Note>Le chantier est {m.type === 'sortie' ? 'chargé' : 'déchargé'} au prix moyen du stock.</Note>}
            </>
          )}
          {m.type === 'entree' && (
            <>
              <View style={{ flexDirection: 'row', gap: 10, flexWrap: 'wrap' }}>
                {admin ? <Champ label="Prix d'achat unitaire (€ HT)" clavier="decimal-pad" value={txt.pu} onChangeText={v => setTxt(t => ({ ...t, pu: v }))} /> : null}
                <Champ label="N° de BL / bon" value={m.bon ?? ''} onChangeText={v => set('bon', v)} />
              </View>
              <Champ label="Fournisseur" value={m.fournisseur ?? article?.fournisseur ?? ''} onChangeText={v => set('fournisseur', v)} />
            </>
          )}
          <Champ label="Note" value={m.note ?? ''} onChangeText={v => set('note', v)} />
          {msg ? <Text style={{ fontFamily: F.m, color: C.err }}>{msg}</Text> : null}
        </Carte>
      </Ecran>
    </>
  );
}
