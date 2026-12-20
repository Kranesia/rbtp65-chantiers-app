// Onglet « Commandes » : bons de commande fournisseurs du chantier sélectionné.
import { Pressable, Text, View } from 'react-native';
import { router } from 'expo-router';
import { useData, useSelection } from '../../lib/store';
import { COULEUR_STATUT, dateFr, euros, totaux } from '../../lib/commande';
import { Bouton, C, Carte, Ecran, Note, Titre } from '../../components/ui';
import { EnTete } from '../../components/commun';

export default function Commandes() {
  const { commandes, chantiers } = useData();
  const { cur } = useSelection();
  const liste = commandes.filter(c => !cur || c.chantier_id === cur);
  const nom = (id: string | null) => chantiers.find(c => c.id === id)?.nom ?? '—';

  return (
    <Ecran>
      <EnTete />
      <Bouton type="principal" titre="Nouveau bon de commande" onPress={() => router.push({ pathname: '/commande', params: { id: 'nouveau' } })} />
      <Carte>
        <Titre>{cur ? 'Bons de commande du chantier' : 'Tous les bons de commande'}</Titre>
        {!liste.length && <Note>Aucun bon de commande pour le moment.</Note>}
        {liste.map(c => {
          const t = totaux(c);
          return (
            <Pressable key={c.id} onPress={() => router.push({ pathname: '/commande', params: { id: c.id } })}
              style={({ pressed }) => ({ paddingVertical: 10, borderBottomWidth: 1, borderBottomColor: C.line, gap: 2, opacity: pressed ? 0.6 : 1 })}>
              <View style={{ flexDirection: 'row', justifyContent: 'space-between', gap: 8 }}>
                <Text style={{ fontSize: 16, fontWeight: '700', color: C.ink, flexShrink: 1 }}>{c.numero}</Text>
                <Text style={{ fontSize: 13, fontWeight: '700', color: COULEUR_STATUT[c.statut] }}>{c.statut.toUpperCase()}</Text>
              </View>
              <Text style={{ fontSize: 15, color: C.ink }}>{c.fournisseur?.nom || 'Fournisseur à choisir'}</Text>
              <Note>{dateFr(c.date)}{!cur ? ` · ${nom(c.chantier_id)}` : ''} · {c.lignes.length} ligne{c.lignes.length > 1 ? 's' : ''} · {euros(t.ht)} HT</Note>
            </Pressable>
          );
        })}
      </Carte>
    </Ecran>
  );
}
