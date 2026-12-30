// Stock du dépôt : valeur, alertes, recherche, articles ; actions entrée / sortie / retour / inventaire.
import { useMemo, useState } from 'react';
import { Pressable, Text, TextInput, View } from 'react-native';
import { Stack, router } from 'expo-router';
import { Ionicons } from '@expo/vector-icons';
import { STYLE_ENTETE } from '../components/entete';
import { useData } from '../lib/store';
import { fmtDate, fmtEuro, fmtNum } from '../lib/calc';
import { CATEGORIES_STOCK, LIBELLES_MOUVEMENT, articlePourCode, emplacements, etats, enCommande, libelleEmplacement, qteA, stockBas } from '../lib/stock';
import { genererEtiquettes, nomFichierEtiquettes } from '../lib/etiquettes-pdf';
import { partagerPdf } from '../lib/partage';
import { Scanner } from '../components/scanner';
import { Badge, Bouton, C, Carte, Choix, Ecran, EtatVide, F, SectionTitre, Segments, Tuile, s, useToast, Actions } from '../components/ui';

export default function EcranStock() {
  const { stockArticles, stockMouvements, chantiers, profil, flotte, commandes } = useData();
  const toast = useToast();
  const [lieu, setLieu] = useState('');
  const [scan, setScan] = useState(false);
  const lieux = emplacements(flotte);
  const admin = profil?.role === 'admin';
  const [q, setQ] = useState('');
  const [vue, setVue] = useState<'articles' | 'mouvements'>('articles');
  const et = useMemo(() => etats(stockArticles, stockMouvements), [stockArticles, stockMouvements]);
  const commandesEnCours = useMemo(() => enCommande(stockArticles, commandes), [stockArticles, commandes]);
  const bas = useMemo(() => stockBas(stockArticles, stockMouvements), [stockArticles, stockMouvements]);
  const valeur = Object.values(et).reduce((t, e) => t + e.valeur, 0);
  const actifs = stockArticles.filter(a => a.actif);
  const n = q.toLowerCase().trim();
  const filtres = actifs.filter(a => (!n || `${a.nom} ${a.ref ?? ''} ${a.categorie ?? ''} ${a.emplacement ?? ''}`.toLowerCase().includes(n)) && (!lieu || qteA(et[a.id], lieu) !== 0));
  const lireCode = (code: string) => {
    setScan(false);
    const a = articlePourCode(code, stockArticles);
    if (a) router.push({ pathname: '/stock-article', params: { id: a.id } }); else toast('Code inconnu : associez-le à un article sur sa fiche', 'danger');
  };
  const etiquettes = async () => {
    try {
      const octets = await genererEtiquettes(filtres, a => libelleEmplacement(a.emplacement, flotte));
      await partagerPdf(octets, nomFichierEtiquettes(filtres.length), 'Étiquettes QR du stock RBTP65');
    } catch { toast('PDF impossible', 'danger'); }
  };
  const groupes = [...CATEGORIES_STOCK, undefined].map(cat => [cat, filtres.filter(a => (a.categorie ?? undefined) === cat || (!cat && !CATEGORIES_STOCK.includes(a.categorie as never)))] as const)
    .filter(([, l]) => l.length);
  const nomArticle = (id: string) => stockArticles.find(a => a.id === id);
  const nomChantier = (id?: string | null) => chantiers.find(c => c.id === id)?.nom;
  const aller = (type: string) => router.push({ pathname: '/stock-mouvement', params: { type } });

  return (
    <>
      <Stack.Screen options={{ headerShown: true, title: 'Stock du dépôt', headerBackTitle: 'Retour', ...STYLE_ENTETE }} />
      <Ecran>
        <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 12 }}>
          {admin ? <Tuile icone="cash-outline" titre="Valeur du stock" valeur={fmtEuro(valeur)} detail="au prix moyen d'achat" /> : null}
          <Tuile icone="cube-outline" titre="Articles suivis" valeur={String(actifs.length)} detail={`${stockMouvements.length} mouvement${stockMouvements.length > 1 ? 's' : ''}`} />
          <Tuile icone="alert-circle-outline" titre="Stock bas" valeur={String(bas.length)} ton={bas.length ? 'danger' : 'ok'}
            detail={bas[0] ? `${bas[0].article.nom} : ${fmtNum(bas[0].etat.qte)} ${bas[0].article.unite}` : 'au-dessus des seuils'} />
        </View>

        <Actions actions={[
          { titre: 'Sortie vers un chantier', icone: 'arrow-forward-circle-outline', principal: true, onPress: () => aller('sortie') },
          { titre: 'Scanner', icone: 'scan-outline', onPress: () => setScan(true) },
          { titre: 'Entrée', icone: 'arrow-down-circle-outline', detail: 'Livraison au dépôt', onPress: () => aller('entree') },
          { titre: 'Retour de chantier', icone: 'return-down-back-outline', onPress: () => aller('retour') },
          { titre: 'Transfert', icone: 'swap-horizontal-outline', detail: 'Dépôt ↔ camion', onPress: () => aller('transfert') },
          { titre: 'Inventaire', icone: 'clipboard-outline', detail: 'Comptage et seuils', onPress: () => router.push('/inventaire') },
        ]} />
        <Scanner visible={scan} onCode={lireCode} onClose={() => setScan(false)} />

        {bas.length > 0 && (
          <Carte style={{ gap: 4 }}>
            <SectionTitre action={<Bouton petit type="principal" icone="cart-outline" titre="Préparer les commandes" onPress={() => router.push('/reappro')} />}>Stock bas</SectionTitre>
            {bas.map(({ article: a, etat: e }) => (
              <Pressable key={a.id} onPress={() => router.push({ pathname: '/stock-article', params: { id: a.id } })}
                style={{ flexDirection: 'row', alignItems: 'center', gap: 10, paddingVertical: 8 }}>
                <Ionicons name="alert-circle" size={18} color={e.qte <= 0 ? C.err : C.acc} />
                <Text style={{ flex: 1, fontFamily: F.sb, fontSize: 15, color: C.ink }}>{a.nom}{commandesEnCours[a.id] ? <Text style={{ fontFamily: F.r, fontSize: 13.5, color: C.mute }}>{`  ${fmtNum(commandesEnCours[a.id].qte)} en commande`}</Text> : null}</Text>
                <Text style={{ fontFamily: F.sb, fontSize: 14, color: e.qte <= 0 ? C.err : C.accFonce }}>{fmtNum(e.qte)} / {fmtNum(Number(a.seuil))} {a.unite}</Text>
              </Pressable>
            ))}
          </Carte>
        )}

        <Segments value={vue} onChange={setVue} options={[{ value: 'articles', label: 'Articles' }, { value: 'mouvements', label: 'Derniers mouvements' }]} />

        {vue === 'articles' ? (
          <>
            {lieux.length > 2 ? (
              <Choix label="Emplacement" value={lieu} onChange={setLieu} options={[{ value: '', label: 'Tous les emplacements' }, ...lieux.map(l => ({ value: l.cle, label: l.libelle }))]} />
            ) : null}
            <View style={[s.input, { flexDirection: 'row', alignItems: 'center', gap: 8 }]}>
              <Ionicons name="search" size={18} color={C.faible} />
              <TextInput value={q} onChangeText={setQ} placeholder="Rechercher un article, une référence…" placeholderTextColor={C.faible}
                style={{ flex: 1, fontFamily: F.r, fontSize: 16, color: C.ink, padding: 0 }} />
            </View>
            {!actifs.length ? (
              <Carte><EtatVide icone="cube-outline" titre="Aucun article en stock" texte="Créez les articles que vous gardez au dépôt : tuyaux, regards, bordures, géotextile, sacs de ciment…"
                action={<Bouton type="principal" icone="add" titre="Créer un article" onPress={() => router.push({ pathname: '/stock-article', params: { id: 'nouveau' } })} />} /></Carte>
            ) : null}
            {groupes.map(([cat, liste]) => (
              <View key={cat ?? 'autre'} style={{ gap: 8 }}>
                <SectionTitre>{cat ?? 'Sans catégorie'}</SectionTitre>
                <Carte style={{ paddingVertical: 4, gap: 0 }}>
                  {liste.map((a, i) => {
                    const e = et[a.id];
                    const alerte = a.seuil != null && Number(a.seuil) > 0 && e.qte <= Number(a.seuil);
                    return (
                      <Pressable key={a.id} onPress={() => router.push({ pathname: '/stock-article', params: { id: a.id } })}
                        style={({ pressed }) => ({ flexDirection: 'row', alignItems: 'center', gap: 12, paddingVertical: 12, borderBottomWidth: i === liste.length - 1 ? 0 : 1, borderBottomColor: C.line, opacity: pressed ? 0.6 : 1 })}>
                        <View style={{ flex: 1, gap: 3 }}>
                          <Text style={{ fontFamily: F.sb, fontSize: 15.5, color: C.ink }}>{a.nom}</Text>
                          <Text style={{ fontFamily: F.r, fontSize: 13, color: C.mute }}>{[a.ref, a.emplacement, admin && e.pmp ? `${fmtEuro(e.pmp)} / ${a.unite}` : null].filter(Boolean).join(' · ') || '—'}</Text>
                        </View>
                        <View style={{ alignItems: 'flex-end', gap: 4 }}>
                          <Text style={{ fontFamily: F.chiffre, fontSize: 18, color: e.qte < 0 ? C.err : C.ink }}>{fmtNum(lieu ? qteA(e, lieu) : e.qte)} <Text style={{ fontFamily: F.r, fontSize: 13, color: C.mute }}>{a.unite}</Text></Text>
                          {!lieu && Object.keys(e.parEmplacement).some(k => k !== 'Dépôt') ? <Text style={{ fontFamily: F.r, fontSize: 12, color: C.mute }}>dont {Object.entries(e.parEmplacement).filter(([k]) => k !== 'Dépôt').map(([k, v]) => `${fmtNum(v)} ${libelleEmplacement(k, flotte)}`).join(', ')}</Text> : null}
                          {alerte ? <Badge texte={e.qte <= 0 ? 'Rupture' : 'Stock bas'} ton={e.qte <= 0 ? 'danger' : 'alerte'} /> : null}
                        </View>
                        <Ionicons name="chevron-forward" size={18} color={C.faible} />
                      </Pressable>
                    );
                  })}
                </Carte>
              </View>
            ))}
            {actifs.length ? (
              <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 10 }}>
                <Bouton icone="add" titre="Nouvel article" onPress={() => router.push({ pathname: '/stock-article', params: { id: 'nouveau' } })} />
                <Bouton icone="qr-code-outline" titre={`Étiquettes QR (${filtres.length})`} onPress={etiquettes} />
              </View>
            ) : null}
          </>
        ) : (
          <Carte style={{ paddingVertical: 4, gap: 0 }}>
            {!stockMouvements.length ? <EtatVide icone="swap-vertical-outline" titre="Aucun mouvement" /> : null}
            {stockMouvements.slice(0, 60).map((m, i, l) => {
              const a = nomArticle(m.article_id);
              const signe = m.type === 'sortie' ? '−' : m.type === 'inventaire' ? (m.qte >= 0 ? '+' : '−') : '+';
              return (
                <Pressable key={m.id} onPress={() => router.push({ pathname: '/stock-mouvement', params: { id: m.id } })}
                  style={({ pressed }) => ({ flexDirection: 'row', alignItems: 'center', gap: 12, paddingVertical: 11, borderBottomWidth: i === l.length - 1 ? 0 : 1, borderBottomColor: C.line, opacity: pressed ? 0.6 : 1 })}>
                  <Ionicons name={m.type === 'sortie' ? 'arrow-forward-circle' : m.type === 'entree' ? 'arrow-down-circle' : m.type === 'retour' ? 'return-down-back' : m.type === 'transfert' ? 'swap-horizontal' : 'clipboard'} size={22}
                    color={m.type === 'sortie' ? C.accFonce : m.type === 'inventaire' ? C.info : C.ok} />
                  <View style={{ flex: 1, gap: 2 }}>
                    <Text style={{ fontFamily: F.sb, fontSize: 15, color: C.ink }}>{a?.nom ?? 'Article supprimé'}</Text>
                    <Text style={{ fontFamily: F.r, fontSize: 13, color: C.mute }}>{[fmtDate(m.date), LIBELLES_MOUVEMENT[m.type].split(' (')[0], m.type === 'transfert' ? `${libelleEmplacement(m.emplacement, flotte)} → ${libelleEmplacement(m.vers, flotte)}` : null, nomChantier(m.chantier_id), m.fournisseur, m.auteur].filter(Boolean).join(' · ')}</Text>
                  </View>
                  <Text style={{ fontFamily: F.b, fontSize: 15, color: m.type === 'sortie' || (m.type === 'inventaire' && m.qte < 0) ? C.accFonce : C.ok }}>{signe}{fmtNum(Math.abs(m.qte))} {a?.unite ?? ''}</Text>
                </Pressable>
              );
            })}
          </Carte>
        )}
      </Ecran>
    </>
  );
}
