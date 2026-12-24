// Validation des heures de la semaine par le responsable, avant leur envoi dans Costructor.
import { useState } from 'react';
import { Pressable, Text, View } from 'react-native';
import { Stack, router } from 'expo-router';
import { STYLE_ENTETE } from '../components/entete';
import { useData } from '../lib/store';
import { fmtDate, fmtNum, today, zoneLabel } from '../lib/calc';
import { jourSemaine, numeroSemaine, semaine } from '../lib/releve';
import { aValider, parPersonne } from '../lib/validation';
import { Bouton, C, Carte, Case, Ecran, Info, Ligne, Note, Titre, s } from '../components/ui';

const decaler = (ymd: string, j: number) => { const d = new Date(ymd + 'T12:00:00Z'); d.setUTCDate(d.getUTCDate() + j); return d.toISOString().slice(0, 10); };

export default function EcranValidation() {
  const { saisies, chantiers, profil, reglages, enregistrerSaisie, enregistrerReglages } = useData();
  const [jour, setJour] = useState(() => {
    // Ouvre sur la plus ancienne semaine qui a des heures à valider, sinon la semaine en cours.
    const v = aValider(saisies).map(x => x.date).sort()[0];
    return v ?? today();
  });
  const [msg, setMsg] = useState<string>();
  const { debut, fin } = semaine(jour);
  const groupes = parPersonne(saisies, debut, fin);
  const total = groupes.reduce((t, g) => t + g.aValider, 0);
  const enAttente = aValider(saisies).length;
  const nom = (id: string) => chantiers.find(c => c.id === id)?.nom ?? '—';
  const actif = reglages.validationHeures !== false;

  const valider = (liste: typeof saisies) => {
    const a = liste.filter(x => !x.valide);
    for (const x of a) enregistrerSaisie({ ...x }); // le responsable enregistre : validé d'office
    setMsg(`${a.length} saisie${a.length > 1 ? 's' : ''} validée${a.length > 1 ? 's' : ''}. ${actif ? 'Elles partiront dans Costructor à la prochaine synchronisation.' : ''}`);
  };

  if (profil?.role !== 'admin') return <Ecran><Carte><Note>Page réservée au responsable.</Note></Carte></Ecran>;

  return (
    <>
      <Stack.Screen options={{ headerShown: true, title: 'Heures à valider', headerBackTitle: 'Retour', ...STYLE_ENTETE }} />
      <Ecran>
        <Carte>
          <Case label="Valider les heures avant l'envoi dans Costructor" value={actif}
            onChange={v => enregistrerReglages({ ...reglages, validationHeures: v })} />
          <Note>{actif
            ? 'Les heures saisies par les chefs attendent votre validation avant de partir dans les feuilles d\'heures et le chantier Costructor. Vos propres saisies sont validées d\'office ; une saisie modifiée par un chef après validation est à revalider.'
            : 'Désactivé : toutes les heures partent dans Costructor à la synchronisation, sans validation.'}</Note>
          {enAttente > 0 ? <Text style={{ fontSize: 15, fontWeight: '700', color: C.err }}>{enAttente} saisie{enAttente > 1 ? 's' : ''} à valider au total</Text> : <Text style={{ fontSize: 15, color: C.ink }}>Tout est validé.</Text>}
        </Carte>

        <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 8 }}>
          <Bouton petit titre="‹" onPress={() => setJour(decaler(debut, -7))} />
          <Text style={{ flex: 1, textAlign: 'center', fontSize: 16, fontWeight: '700', color: C.ink }}>Semaine {numeroSemaine(debut)} · {fmtDate(debut).slice(0, 5)} au {fmtDate(fin).slice(0, 5)}</Text>
          <Bouton petit titre="›" onPress={() => setJour(decaler(debut, 7))} />
        </View>

        {msg ? <Info><Text style={{ fontSize: 15 }}>{msg}</Text></Info> : null}
        {total > 0 ? <Bouton type="principal" titre={`Tout valider (${total})`} onPress={() => valider(groupes.flatMap(g => g.saisies))} /> : null}
        {!groupes.length ? <Carte><Note>Aucune heure saisie cette semaine.</Note></Carte> : null}

        {groupes.map(g => (
          <Carte key={g.nom} style={{ gap: 6 }}>
            <Ligne style={{ justifyContent: 'space-between', alignItems: 'center' }}>
              <View style={{ flexShrink: 1 }}>
                <Text style={{ fontSize: 17, fontWeight: '700', color: C.ink }}>{g.nom}</Text>
                <Note>{g.statut} · {fmtNum(g.heures)} h sur la semaine</Note>
              </View>
              {g.aValider > 0 ? <Bouton petit type="principal" titre={`Valider (${g.aValider})`} onPress={() => valider(g.saisies)} />
                : <Text style={{ fontSize: 14, fontWeight: '700', color: C.brun }}>✓ Validé</Text>}
            </Ligne>
            {g.saisies.map(x => (
              <Pressable key={x.id} onPress={() => router.push({ pathname: '/saisir', params: { edit: x.id } })}
                style={({ pressed }) => ({ flexDirection: 'row', gap: 10, paddingVertical: 6, borderTopWidth: 1, borderTopColor: C.soft, opacity: pressed ? 0.6 : 1 })}>
                <Text style={{ width: 22, fontSize: 15, color: x.valide ? C.brun : C.err, fontWeight: '700' }}>{x.valide ? '✓' : '•'}</Text>
                <View style={{ flex: 1 }}>
                  <Text style={{ fontSize: 15, color: C.ink }}>{jourSemaine(x.date)} {fmtDate(x.date).slice(0, 5)} · {fmtNum(x.heures ?? 0)} h{x.debut && x.fin ? ` (${x.debut}–${x.fin})` : ''}</Text>
                  <Text style={s.note}>{[nom(x.chantier_id), x.tache, x.zone && zoneLabel(x.zone), x.panier && 'panier', x.statut === 'Intérimaire' && x.agence].filter(Boolean).join(' · ')}</Text>
                </View>
              </Pressable>
            ))}
            <Note>Touchez une ligne pour la corriger.</Note>
          </Carte>
        ))}
      </Ecran>
    </>
  );
}
