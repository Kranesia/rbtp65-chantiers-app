// Liste des rapports de chantier (chantier sélectionné, ou tous).
import { useState } from 'react';
import { Pressable, Text, View } from 'react-native';
import { STYLE_ENTETE } from '../components/entete';
import { Stack, router } from 'expo-router';
import { useData, useSelection } from '../lib/store';
import { dateFr } from '../lib/commande';
import { resumeJournee, type Rapport } from '../lib/rapport';
import { ouvrirPdfRapport } from '../lib/rapport-pdf';
import { signalerErreur } from '../lib/erreurs';
import { Bouton, C, Carte, Ecran, F, Note, Titre, useToast } from '../components/ui';
import { EnTete } from '../components/commun';

export default function Rapports() {
  const { rapports, chantiers, saisies } = useData();
  const toast = useToast();
  const [enCours, setEnCours] = useState<string>();
  const { cur } = useSelection();
  const liste = rapports.filter(r => !cur || r.chantier_id === cur);
  const nom = (id: string) => chantiers.find(c => c.id === id)?.nom ?? '—';
  const pdf = async (r: Rapport) => {
    setEnCours(r.id);
    try {
      const { resultat, manquantes } = await ouvrirPdfRapport({ ...r, ...resumeJournee(saisies, r.chantier_id, r.date) }, chantiers.find(c => c.id === r.chantier_id));
      if (manquantes) toast(`PDF créé sans ${manquantes} photo(s) pas encore disponible(s)`, 'danger');
      else if (resultat === 'telecharge') toast('PDF téléchargé');
    } catch (err) {
      if ((err as Error)?.name !== 'AbortError') { toast('Le PDF n\'a pas pu être créé', 'danger'); signalerErreur(err, 'PDF rapport'); }
    } finally { setEnCours(undefined); }
  };
  return (
    <>
      <Stack.Screen options={{
        headerShown: true, title: 'Rapports de chantier', headerBackTitle: 'Retour',
        ...STYLE_ENTETE,
      }} />
      <Ecran>
        <EnTete />
        <Bouton type="principal" titre="Rapport du jour" onPress={() => router.push('/rapport')} />
        <Carte>
          <Titre>{liste.length} rapport{liste.length > 1 ? 's' : ''}</Titre>
          {!liste.length && <Note>Aucun rapport pour le moment.</Note>}
          {liste.map(r => (
            <View key={r.id} style={{ flexDirection: 'row', alignItems: 'center', gap: 12, borderBottomWidth: 1, borderBottomColor: C.line }}>
            <Pressable accessibilityRole="button" onPress={() => router.push({ pathname: '/rapport', params: { id: r.id } })}
              style={({ pressed }) => ({ flex: 1, paddingVertical: 12, gap: 2, opacity: pressed ? 0.6 : 1 })}>
              <Text style={{ fontFamily: F.sb, fontSize: 16, color: C.ink }}>{dateFr(r.date)}{!cur ? ` · ${nom(r.chantier_id)}` : ''}</Text>
              <Text style={{ fontFamily: F.r, fontSize: 15, color: C.ink }} numberOfLines={2}>{r.travaux || '—'}</Text>
              <Note>{[r.meteo.join(', '), r.intemperie ? 'intempéries' : '', r.photos.length ? `${r.photos.length} photo${r.photos.length > 1 ? 's' : ''}` : '', r.auteur].filter(Boolean).join(' · ')}</Note>
            </Pressable>
            <Bouton petit icone="document-text-outline" titre={enCours === r.id ? 'Création…' : 'PDF'} disabled={Boolean(enCours)} onPress={() => pdf(r)} />
            </View>
          ))}
        </Carte>
      </Ecran>
    </>
  );
}
