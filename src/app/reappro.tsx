// Propositions de commande : articles à (ou sous) leur seuil, regroupés par fournisseur habituel,
// transformés en bons de commande (brouillons) à livrer au dépôt.
import { useMemo, useState } from 'react';
import { Text, TextInput, View } from 'react-native';
import { Stack, router } from 'expo-router';
import { STYLE_ENTETE } from '../components/entete';
import { nouvelId, useData } from '../lib/store';
import { fmtEuro, fmtNum, num, today } from '../lib/calc';
import { prochainNumero, type Commande } from '../lib/commande';
import { cleFournisseur } from '../lib/controle';
import { ENTREPRISE } from '../lib/entreprise';
import { propositionsCommande } from '../lib/stock';
import { Badge, Bouton, C, Carte, Ecran, EtatVide, F, Info, Note, SectionTitre, s, useToast } from '../components/ui';

export default function EcranReappro() {
  const { stockArticles, stockMouvements, commandes, fournisseurs, profil, enregistrerCommande } = useData();
  const toast = useToast();
  const admin = profil?.role === 'admin';
  const props = useMemo(() => propositionsCommande(stockArticles, stockMouvements), [stockArticles, stockMouvements]);
  const [qtes, setQtes] = useState<Record<string, string>>({});
  const [faits, setFaits] = useState<Record<string, string>>({});
  const q = (id: string, def: number) => (qtes[id] != null ? num(qtes[id]) : def);
  // Bons déjà ouverts (brouillon ou envoyé) pour le dépôt : on évite de recommander deux fois.
  const enCours = commandes.filter(c => !c.chantier_id && (c.statut === 'brouillon' || c.statut === 'envoyée'));

  const creer = (i: number) => {
    const p = props[i];
    const numeros = [...commandes.map(c => c.numero), ...Object.values(faits)];
    const numero = prochainNumero(numeros, profil?.nom || 'XX', Number(today().slice(0, 4)));
    const cle = cleFournisseur(p.fournisseur, null, fournisseurs.map(f => ({ id: f.id ?? '', nom: f.nom })));
    const f = fournisseurs.find(x => x.id === cle);
    const c: Commande = {
      id: nouvelId(), numero, chantier_id: null, date: today(), statut: 'brouillon', auteur: profil?.nom,
      fournisseur: f ? { ...f } : { nom: p.fournisseur === 'Fournisseur à choisir' ? '' : p.fournisseur },
      livraison: { mode: 'autre', adresse: `Dépôt ${ENTREPRISE.nom}\n${ENTREPRISE.adresse.join('\n')}` },
      lignes: p.lignes.filter(l => q(l.article.id, l.qte) > 0).map(l => ({
        designation: l.article.nom, ref: l.article.ref, qte: q(l.article.id, l.qte), unite: l.article.unite, pu: l.pu, produit: l.article.produit ?? undefined, kind: 'mat' as const,
      })),
      notes: 'Réapprovisionnement du dépôt.',
    };
    if (!c.lignes.length) { toast('Aucune quantité à commander', 'alerte'); return; }
    enregistrerCommande(c);
    setFaits(x => ({ ...x, [p.fournisseur]: numero }));
    toast(`Bon ${numero} créé en brouillon`);
  };

  return (
    <>
      <Stack.Screen options={{ headerShown: true, title: 'Commandes à préparer', headerBackTitle: 'Retour', ...STYLE_ENTETE }} />
      <Ecran>
        <Info ton="info">
          <Text style={{ fontFamily: F.r, fontSize: 14.5, color: C.ink }}>Articles à (ou sous) leur seuil d'alerte, regroupés par fournisseur habituel. Ajustez les quantités puis créez le bon : il est enregistré en brouillon, livraison au dépôt, à vérifier et envoyer depuis Bons de commande.</Text>
        </Info>
        {enCours.length ? <Note>Déjà en cours pour le dépôt : {enCours.map(c => `${c.numero} (${c.fournisseur.nom || '?'}, ${c.statut})`).join(', ')}.</Note> : null}
        {!props.length ? <Carte><EtatVide icone="checkmark-circle-outline" titre="Rien à commander" texte="Tous les articles suivis sont au-dessus de leur seuil d'alerte." /></Carte> : null}
        {props.map((p, i) => (
          <View key={p.fournisseur} style={{ gap: 8 }}>
            <SectionTitre action={admin ? <Text style={{ fontFamily: F.sb, fontSize: 14, color: C.ink }}>{fmtEuro(p.lignes.reduce((t, l) => t + q(l.article.id, l.qte) * l.pu, 0))} HT</Text> : undefined}>{p.fournisseur}</SectionTitre>
            <Carte style={{ gap: 0, paddingVertical: 4 }}>
              {p.lignes.map((l, k) => (
                <View key={l.article.id} style={{ flexDirection: 'row', alignItems: 'center', gap: 12, paddingVertical: 10, borderBottomWidth: k === p.lignes.length - 1 ? 0 : 1, borderBottomColor: C.line }}>
                  <View style={{ flex: 1, gap: 3 }}>
                    <Text style={{ fontFamily: F.sb, fontSize: 15, color: C.ink }}>{l.article.nom}</Text>
                    <Text style={{ fontFamily: F.r, fontSize: 13, color: C.mute }}>Stock {fmtNum(l.stock)} / seuil {fmtNum(Number(l.article.seuil))} {l.article.unite}{admin && l.pu ? ` · ${fmtEuro(l.pu)} / ${l.article.unite}` : ''}</Text>
                  </View>
                  <TextInput value={qtes[l.article.id] ?? String(l.qte).replace('.', ',')} onChangeText={v => setQtes(x => ({ ...x, [l.article.id]: v }))} keyboardType="decimal-pad"
                    style={[s.input, { width: 86, textAlign: 'right' }]} accessibilityLabel={`Quantité à commander de ${l.article.nom}`} />
                  <Text style={{ fontFamily: F.r, fontSize: 13, color: C.mute, width: 34 }}>{l.article.unite}</Text>
                </View>
              ))}
              <View style={{ paddingVertical: 10, flexDirection: 'row', gap: 10, alignItems: 'center', flexWrap: 'wrap' }}>
                {faits[p.fournisseur]
                  ? <><Badge texte={`Bon ${faits[p.fournisseur]} créé`} ton="ok" icone="checkmark" /><Bouton petit titre="Voir les bons" onPress={() => router.push('/commandes')} /></>
                  : <Bouton type="principal" icone="cart-outline" titre="Créer le bon de commande" onPress={() => creer(i)} />}
              </View>
            </Carte>
          </View>
        ))}
      </Ecran>
    </>
  );
}
