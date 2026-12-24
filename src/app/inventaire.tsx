// Inventaire du dépôt : on saisit ce qu'on compte, l'application corrige le stock (écarts) ; PDF état du stock / feuille de comptage.
import { useMemo, useState } from 'react';
import { Text, TextInput, View } from 'react-native';
import { Stack, router } from 'expo-router';
import { STYLE_ENTETE } from '../components/entete';
import { nouvelId, useData } from '../lib/store';
import { fmtEuro, fmtNum, num, today } from '../lib/calc';
import { CATEGORIES_STOCK, DEPOT, emplacements, etatArticle, libelleEmplacement, qteA } from '../lib/stock';
import { genererPdfStock, nomFichierStock } from '../lib/stock-pdf';
import { partagerPdf } from '../lib/partage';
import { Bouton, C, Carte, ChampDate, Choix, Ecran, EtatVide, F, Info, Note, SectionTitre, s, useToast } from '../components/ui';

export default function EcranInventaire() {
  const { stockArticles, stockMouvements, profil, flotte, enregistrerMouvement } = useData();
  const [lieu, setLieu] = useState(DEPOT);
  const admin = profil?.role === 'admin';
  const toast = useToast();
  const [date, setDate] = useState(today());
  const [comptes, setComptes] = useState<Record<string, string>>({});
  const [occupe, setOccupe] = useState(false);
  const actifs = stockArticles.filter(a => a.actif);
  const theorique = useMemo(() => Object.fromEntries(actifs.map(a => { const e = etatArticle(a, stockMouvements, date); return [a.id, { ...e, qte: qteA(e, lieu) }]; })), [actifs, stockMouvements, date, lieu]);
  const ecarts = actifs.filter(a => comptes[a.id]?.trim() && Math.abs(num(comptes[a.id]) - theorique[a.id].qte) > 0.0001);
  const valeurEcart = ecarts.reduce((t, a) => t + (num(comptes[a.id]) - theorique[a.id].qte) * theorique[a.id].pmp, 0);
  const saisis = actifs.filter(a => comptes[a.id]?.trim()).length;

  const valider = () => {
    for (const a of ecarts) {
      const c = num(comptes[a.id]);
      enregistrerMouvement({ id: nouvelId(), article_id: a.id, date, type: 'inventaire', qte: Math.round((c - theorique[a.id].qte) * 1000) / 1000, compte: c, emplacement: lieu, auteur: profil?.nom, note: `Inventaire ${libelleEmplacement(lieu, flotte)}` });
    }
    toast(ecarts.length ? `Inventaire enregistré : ${ecarts.length} correction${ecarts.length > 1 ? 's' : ''}` : 'Inventaire conforme, aucune correction');
    router.back();
  };
  const pdf = async (comptage: boolean) => {
    setOccupe(true);
    try {
      const octets = await genererPdfStock(stockArticles, stockMouvements, date, comptage);
      await partagerPdf(octets, nomFichierStock(date, comptage), comptage ? 'Feuille d\'inventaire RBTP65' : 'État du stock RBTP65');
    } catch { toast('PDF impossible', 'danger'); } finally { setOccupe(false); }
  };

  return (
    <>
      <Stack.Screen options={{ headerShown: true, title: 'Inventaire', headerBackTitle: 'Retour', ...STYLE_ENTETE }} />
      <Ecran pied={<>
        <View style={{ flex: 1, minWidth: 140 }}>
          <Text style={{ fontFamily: F.r, fontSize: 12.5, color: C.mute }}>{saisis} compté{saisis > 1 ? 's' : ''} · {ecarts.length} écart{ecarts.length > 1 ? 's' : ''}</Text>
          {admin && ecarts.length ? <Text style={{ fontFamily: F.chiffre, fontSize: 17, color: valeurEcart < 0 ? C.err : C.ok }}>{valeurEcart >= 0 ? '+' : ''}{fmtEuro(valeurEcart)}</Text> : null}
        </View>
        <Bouton type="principal" icone="checkmark" titre="Valider l'inventaire" onPress={valider} disabled={!saisis} />
      </>}>
        <Info ton="info">
          <Text style={{ fontFamily: F.r, fontSize: 14.5, color: C.ink }}>Comptez au dépôt et notez les quantités. Seuls les articles comptés sont corrigés ; les écarts sont gardés dans l'historique de chaque article.</Text>
        </Info>
        <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 10, alignItems: 'flex-end' }}>
          <Choix label="Emplacement compté" value={lieu} onChange={v => { setLieu(v); setComptes({}); }} options={emplacements(flotte).map(e => ({ value: e.cle, label: e.libelle }))} style={{ maxWidth: 300 }} />
          <ChampDate label="Date de l'inventaire" value={date} onChange={setDate} style={{ maxWidth: 260 }} />
          <Bouton icone="print-outline" titre="Feuille de comptage (PDF)" onPress={() => pdf(true)} disabled={occupe} />
          {admin ? <Bouton icone="document-text-outline" titre="État du stock valorisé (PDF)" onPress={() => pdf(false)} disabled={occupe} /> : null}
        </View>
        {!actifs.length ? <Carte><EtatVide icone="cube-outline" titre="Aucun article" texte="Créez d'abord les articles du dépôt." /></Carte> : null}
        {[...CATEGORIES_STOCK, undefined].map(cat => {
          const liste = actifs.filter(a => (cat ? a.categorie === cat : !CATEGORIES_STOCK.includes(a.categorie as never)));
          if (!liste.length) return null;
          return (
            <View key={cat ?? 'autre'} style={{ gap: 8 }}>
              <SectionTitre>{cat ?? 'Sans catégorie'}</SectionTitre>
              <Carte style={{ paddingVertical: 4, gap: 0 }}>
                {liste.map((a, i) => {
                  const t = theorique[a.id];
                  const v = comptes[a.id] ?? '';
                  const ecart = v.trim() ? num(v) - t.qte : 0;
                  return (
                    <View key={a.id} style={{ flexDirection: 'row', alignItems: 'center', gap: 12, paddingVertical: 10, borderBottomWidth: i === liste.length - 1 ? 0 : 1, borderBottomColor: C.line }}>
                      <View style={{ flex: 1, gap: 2 }}>
                        <Text style={{ fontFamily: F.sb, fontSize: 15, color: C.ink }}>{a.nom}</Text>
                        <Text style={{ fontFamily: F.r, fontSize: 13, color: C.mute }}>Théorique : {fmtNum(t.qte)} {a.unite}{a.emplacement ? ` · ${a.emplacement}` : ''}</Text>
                        {v.trim() && Math.abs(ecart) > 0.0001 ? <Text style={{ fontFamily: F.sb, fontSize: 13, color: ecart < 0 ? C.err : C.ok }}>Écart {ecart > 0 ? '+' : ''}{fmtNum(ecart)} {a.unite}</Text> : null}
                      </View>
                      <TextInput value={v} onChangeText={x => setComptes(c => ({ ...c, [a.id]: x }))} keyboardType="decimal-pad" placeholder="Compté"
                        placeholderTextColor={C.faible} style={[s.input, { width: 100, textAlign: 'right' }]} accessibilityLabel={`Quantité comptée de ${a.nom}`} />
                    </View>
                  );
                })}
              </Carte>
            </View>
          );
        })}
        <Note>Astuce : imprimez la feuille de comptage, faites le tour du dépôt, puis recopiez les chiffres ici.</Note>
      </Ecran>
    </>
  );
}
