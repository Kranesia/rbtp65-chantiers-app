// Fiche d'un article du stock : quantité, prix moyen, valeur, réglages (seuil, emplacement…), historique.
import { useMemo, useState } from 'react';
import { Pressable, Text, View } from 'react-native';
import { Redirect, Stack, router, useLocalSearchParams } from 'expo-router';
import { STYLE_ENTETE } from '../components/entete';
import { nouvelId, useData } from '../lib/store';
import { fmtDate, fmtEuro, fmtNum, num } from '../lib/calc';
import { CATEGORIES_STOCK, DEPOT, LIBELLES_MOUVEMENT, UNITES_STOCK, emplacements, etatArticle, libelleEmplacement, type ArticleStock } from '../lib/stock';
import { genererEtiquettes, nomFichierEtiquettes } from '../lib/etiquettes-pdf';
import { partagerPdf } from '../lib/partage';
import { Scanner } from '../components/scanner';
import { Badge, Bouton, C, Carte, Case, Champ, Choix, Ecran, EtatVide, F, Ligne, Note, SectionTitre, Tuile, Titre, useToast } from '../components/ui';

const str = (v: unknown) => (v == null ? '' : String(v).replace('.', ','));

// Ouverte aussi par le QR code d'une étiquette (lien direct) : connexion d'abord, puis attente de la synchronisation.
export default function EcranArticle() {
  const { id } = useLocalSearchParams<{ id?: string }>();
  const { pret, session, stockArticles, synchro } = useData();
  if (pret && !session) return <Redirect href={{ pathname: '/login', params: { retour: `/stock-article?id=${id ?? ''}` } }} />;
  const trouve = stockArticles.some(a => a.id === id);
  if (id && id !== 'nouveau' && !trouve) {
    return (
      <>
        <Stack.Screen options={{ headerShown: true, title: 'Article', headerBackTitle: 'Retour', ...STYLE_ENTETE }} />
        <Ecran><Carte><EtatVide icone={synchro ? 'sync-outline' : 'help-circle-outline'} titre={synchro ? 'Chargement du stock…' : 'Article introuvable'}
          texte={synchro ? undefined : "Cet article n'existe pas (ou plus) dans le stock, ou la synchronisation n'est pas terminée."}
          action={<Bouton titre="Voir le stock" icone="cube-outline" onPress={() => router.replace('/stock')} />} /></Carte></Ecran>
      </>
    );
  }
  return <FicheArticle key={trouve ? id : 'nouveau'} id={id} />;
}

function FicheArticle({ id }: { id?: string }) {
  const { stockArticles, stockMouvements, catalogue, chantiers, profil, flotte, enregistrerArticle } = useData();
  const [scan, setScan] = useState(false);
  const admin = profil?.role === 'admin';
  const toast = useToast();
  const existant = stockArticles.find(a => a.id === id);
  const initial = useMemo<ArticleStock>(() => existant ?? { id: nouvelId(), nom: '', unite: 'u', emplacement: 'Dépôt', actif: true }, []); // eslint-disable-line react-hooks/exhaustive-deps
  const [a, setA] = useState<ArticleStock>(initial);
  const [txt, setTxt] = useState({ seuil: str(initial.seuil), prixRef: str(initial.prixRef), qteCommande: str(initial.qteCommande) });
  const [modif, setModif] = useState(!existant);
  const [msg, setMsg] = useState<string>();
  const set = <K extends keyof ArticleStock>(k: K, v: ArticleStock[K]) => setA(x => ({ ...x, [k]: v }));
  const e = existant ? etatArticle(existant, stockMouvements) : null;
  const historique = stockMouvements.filter(m => m.article_id === a.id);
  const nomChantier = (cid?: string | null) => chantiers.find(c => c.id === cid)?.nom;

  const enregistrer = () => {
    if (!a.nom.trim()) { setMsg("Donnez un nom à l'article."); return; }
    enregistrerArticle({ ...a, nom: a.nom.trim(), seuil: txt.seuil.trim() ? num(txt.seuil) : undefined, prixRef: txt.prixRef.trim() ? num(txt.prixRef) : undefined, qteCommande: txt.qteCommande.trim() ? num(txt.qteCommande) : undefined, codeBarre: a.codeBarre?.trim() || undefined });
    toast(existant ? 'Article enregistré' : 'Article créé');
    if (!existant) router.replace({ pathname: '/stock-article', params: { id: a.id } }); else setModif(false);
  };
  const choisirCatalogue = (pid: string) => {
    const p = catalogue.find(x => x.id === pid); if (!p) return;
    setA(x => ({ ...x, produit: pid, nom: x.nom || p.nom, ref: x.ref || p.ref, fournisseur: x.fournisseur || p.fournisseur }));
    if (!txt.prixRef && p.prix) setTxt(t => ({ ...t, prixRef: str(p.prix) }));
  };

  return (
    <>
      <Stack.Screen options={{ headerShown: true, title: existant ? a.nom : 'Nouvel article', headerBackTitle: 'Retour', ...STYLE_ENTETE }} />
      <Ecran>
        {existant && e && (
          <>
            <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 12 }}>
              <Tuile icone="cube-outline" titre="En stock" valeur={`${fmtNum(e.qte)} ${a.unite}`} ton={a.seuil && e.qte <= Number(a.seuil) ? (e.qte <= 0 ? 'danger' : 'alerte') : 'neutre'}
                detail={a.seuil ? `seuil d'alerte : ${fmtNum(Number(a.seuil))} ${a.unite}` : 'pas de seuil'} />
              {admin ? <Tuile icone="pricetag-outline" titre="Prix moyen pondéré" valeur={e.pmp ? fmtEuro(e.pmp) : '—'} detail={`valeur : ${fmtEuro(e.valeur)}`} /> : null}
              <Tuile icone="swap-vertical-outline" titre="Entrées / sorties" valeur={`${fmtNum(e.entrees)} / ${fmtNum(e.sorties)}`} detail={e.derniere ? `dernier mouvement le ${fmtDate(e.derniere)}` : 'aucun mouvement'} />
            </View>
            <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 10 }}>
              <Bouton type="principal" icone="arrow-forward-circle-outline" titre="Sortie" onPress={() => router.push({ pathname: '/stock-mouvement', params: { type: 'sortie', article: a.id } })} />
              <Bouton icone="arrow-down-circle-outline" titre="Entrée" onPress={() => router.push({ pathname: '/stock-mouvement', params: { type: 'entree', article: a.id } })} />
              <Bouton icone="return-down-back-outline" titre="Retour" onPress={() => router.push({ pathname: '/stock-mouvement', params: { type: 'retour', article: a.id } })} />
              <Bouton icone="swap-horizontal-outline" titre="Transfert" onPress={() => router.push({ pathname: '/stock-mouvement', params: { type: 'transfert', article: a.id } })} />
              <Bouton icone="qr-code-outline" titre="Étiquette" onPress={async () => { try { await partagerPdf(await genererEtiquettes([existant], x => libelleEmplacement(x.emplacement, flotte)), nomFichierEtiquettes(1), `Étiquette ${a.nom}`); } catch { toast('PDF impossible', 'danger'); } }} />
              {!modif ? <Bouton icone="create-outline" titre="Modifier" onPress={() => setModif(true)} /> : null}
            </View>
            {Object.keys(e.parEmplacement).length ? (
              <Carte style={{ gap: 0, paddingVertical: 4 }}>
                {Object.entries(e.parEmplacement).sort((x, y) => (x[0] === DEPOT ? -1 : y[0] === DEPOT ? 1 : x[0].localeCompare(y[0]))).map(([cle, q], i, l) => (
                  <View key={cle} style={{ flexDirection: 'row', justifyContent: 'space-between', paddingVertical: 10, borderBottomWidth: i === l.length - 1 ? 0 : 1, borderBottomColor: C.line }}>
                    <Text style={{ fontFamily: F.m, fontSize: 15, color: C.ink }}>{libelleEmplacement(cle, flotte)}</Text>
                    <Text style={{ fontFamily: F.b, fontSize: 15, color: q < 0 ? C.err : C.ink }}>{fmtNum(q)} {a.unite}</Text>
                  </View>
                ))}
              </Carte>
            ) : null}
          </>
        )}

        {modif && (
          <Carte>
            <Titre>{existant ? "Modifier l'article" : 'Nouvel article'}</Titre>
            <Choix label="Relier au catalogue Costructor (facultatif)" value={a.produit ?? ''} recherche onChange={choisirCatalogue}
              options={catalogue.filter(p => p.kind === 'mat').map(p => ({ value: p.id, label: p.nom, groupe: p.fournisseur || 'Bibliothèque', detail: p.prix ? `${fmtEuro(p.prix)} / ${p.unite ?? ''}` : undefined }))}
              placeholder="Choisir un article du catalogue" />
            <Note>Relié au catalogue, l'article sorti sur un chantier est reconnu dans le budget du devis.</Note>
            <Champ label="Désignation" requis value={a.nom} onChangeText={v => set('nom', v)} placeholder="Ex. Tuyau PVC CR8 Ø200" />
            <Ligne>
              <Champ label="Référence" value={a.ref ?? ''} onChangeText={v => set('ref', v)} />
              <Choix label="Unité" value={a.unite} options={UNITES_STOCK.map(u => ({ value: u, label: u }))} onChange={v => set('unite', v)} />
            </Ligne>
            <Ligne>
              <Choix label="Catégorie" value={a.categorie ?? ''} options={CATEGORIES_STOCK.map(c => ({ value: c, label: c }))} onChange={v => set('categorie', v)} placeholder="Choisir" />
              <Choix label="Emplacement habituel" value={a.emplacement ?? DEPOT} options={emplacements(flotte).map(c => ({ value: c.cle, label: c.libelle }))} onChange={v => set('emplacement', v)} />
            </Ligne>
            <Ligne>
              <Champ label={`Seuil d'alerte (${a.unite})`} clavier="decimal-pad" value={txt.seuil} onChangeText={v => setTxt(t => ({ ...t, seuil: v }))} placeholder="Ex. 20" />
              {admin ? <Champ label="Prix d'achat de référence (€ HT)" clavier="decimal-pad" value={txt.prixRef} onChangeText={v => setTxt(t => ({ ...t, prixRef: v }))} placeholder="si pas encore d'entrée chiffrée" /> : null}
            </Ligne>
            <Ligne>
              <Champ label="Fournisseur habituel" value={a.fournisseur ?? ''} onChangeText={v => set('fournisseur', v)} />
              <Champ label={`Quantité à recommander (${a.unite})`} clavier="decimal-pad" value={txt.qteCommande} onChangeText={v => setTxt(t => ({ ...t, qteCommande: v }))} placeholder="auto : 2 × le seuil" />
            </Ligne>
            <Ligne style={{ alignItems: 'flex-end' }}>
              <Champ label="Code-barres du produit (facultatif)" value={a.codeBarre ?? ''} onChangeText={v => set('codeBarre', v)} placeholder="EAN imprimé sur l'emballage" />
              <Bouton petit icone="scan-outline" titre="Scanner" onPress={() => setScan(true)} />
            </Ligne>
            <Scanner visible={scan} onCode={c => { setScan(false); set('codeBarre', c); }} onClose={() => setScan(false)} />
            <Note>Chaque article a aussi son QR code RBTP65 (bouton « Étiquette ») : scanné avec l'appareil photo du téléphone, il ouvre cette fiche.</Note>
            <Champ label="Notes" multiline value={a.note ?? ''} onChangeText={v => set('note', v)} />
            {existant ? <Case label="Article suivi (décocher pour le retirer de la liste)" value={a.actif} onChange={v => set('actif', v)} /> : null}
            {msg ? <Text style={{ fontFamily: F.m, color: C.err }}>{msg}</Text> : null}
            <Ligne>
              <Bouton type="principal" icone="checkmark" titre="Enregistrer" onPress={enregistrer} />
              {existant ? <Bouton titre="Annuler" onPress={() => { setA(existant); setModif(false); }} /> : null}
            </Ligne>
          </Carte>
        )}

        {existant && (
          <View style={{ gap: 8 }}>
            <SectionTitre>Historique</SectionTitre>
            <Carte style={{ paddingVertical: 4, gap: 0 }}>
              {!historique.length ? <EtatVide icone="swap-vertical-outline" titre="Aucun mouvement" texte="Commencez par une entrée ou un inventaire pour indiquer la quantité présente au dépôt." /> : null}
              {historique.map((m, i) => (
                <Pressable key={m.id} onPress={() => router.push({ pathname: '/stock-mouvement', params: { id: m.id } })}
                  style={({ pressed }) => ({ flexDirection: 'row', gap: 10, alignItems: 'center', paddingVertical: 10, borderBottomWidth: i === historique.length - 1 ? 0 : 1, borderBottomColor: C.line, opacity: pressed ? 0.6 : 1 })}>
                  <View style={{ flex: 1, gap: 2 }}>
                    <Text style={{ fontFamily: F.sb, fontSize: 14.5, color: C.ink }}>{LIBELLES_MOUVEMENT[m.type]}</Text>
                    <Text style={{ fontFamily: F.r, fontSize: 13, color: C.mute }}>{[fmtDate(m.date), m.type === 'transfert' ? `${libelleEmplacement(m.emplacement, flotte)} → ${libelleEmplacement(m.vers, flotte)}` : m.emplacement && m.emplacement !== DEPOT ? libelleEmplacement(m.emplacement, flotte) : null, nomChantier(m.chantier_id), m.fournisseur, m.bon && `BL ${m.bon}`, admin && m.pu != null && `${fmtEuro(m.pu)} / ${a.unite}`, m.auteur].filter(Boolean).join(' · ')}</Text>
                  </View>
                  <Badge texte={`${m.type === 'transfert' ? '⇄' : m.type === 'sortie' || (m.type === 'inventaire' && m.qte < 0) ? '−' : '+'}${fmtNum(Math.abs(m.qte))} ${a.unite}`} ton={m.type === 'sortie' ? 'alerte' : m.type === 'inventaire' || m.type === 'transfert' ? 'info' : 'ok'} />
                </Pressable>
              ))}
            </Carte>
          </View>
        )}
      </Ecran>
    </>
  );
}
