// Liste des rapports de chantier (chantier sélectionné, ou tous).
import { Pressable, Text } from 'react-native';
import { Stack, router } from 'expo-router';
import { useData, useSelection } from '../lib/store';
import { dateFr } from '../lib/commande';
import { Bouton, C, Carte, Ecran, Note, Titre } from '../components/ui';
import { EnTete } from '../components/commun';

export default function Rapports() {
  const { rapports, chantiers } = useData();
  const { cur } = useSelection();
  const liste = rapports.filter(r => !cur || r.chantier_id === cur);
  const nom = (id: string) => chantiers.find(c => c.id === id)?.nom ?? '—';
  return (
    <>
      <Stack.Screen options={{
        headerShown: true, title: 'Rapports de chantier', headerBackTitle: 'Retour',
        headerStyle: { backgroundColor: C.ink }, headerTintColor: '#fff', headerTitleStyle: { fontWeight: '700' },
      }} />
      <Ecran>
        <EnTete />
        <Bouton type="principal" titre="Rapport du jour" onPress={() => router.push('/rapport')} />
        <Carte>
          <Titre>{liste.length} rapport{liste.length > 1 ? 's' : ''}</Titre>
          {!liste.length && <Note>Aucun rapport pour le moment.</Note>}
          {liste.map(r => (
            <Pressable key={r.id} onPress={() => router.push({ pathname: '/rapport', params: { id: r.id } })}
              style={({ pressed }) => ({ paddingVertical: 10, borderBottomWidth: 1, borderBottomColor: C.line, gap: 2, opacity: pressed ? 0.6 : 1 })}>
              <Text style={{ fontSize: 16, fontWeight: '700', color: C.ink }}>{dateFr(r.date)}{!cur ? ` · ${nom(r.chantier_id)}` : ''}</Text>
              <Text style={{ fontSize: 15, color: C.ink }} numberOfLines={2}>{r.travaux || '—'}</Text>
              <Note>{[r.meteo.join(', '), r.intemperie ? 'intempéries' : '', r.photos.length ? `${r.photos.length} photo${r.photos.length > 1 ? 's' : ''}` : '', r.auteur].filter(Boolean).join(' · ')}</Note>
            </Pressable>
          ))}
        </Carte>
      </Ecran>
    </>
  );
}
