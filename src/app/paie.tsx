// Récap mensuel pour la paie (réservé au responsable) : PDF pour le comptable et tableau Excel.
import { useState } from 'react';
import { Linking, Pressable, Text, View } from 'react-native';
import { Stack } from 'expo-router';
import { STYLE_ENTETE } from '../components/entete';
import { useData } from '../lib/store';
import { fmtNum, today } from '../lib/calc';
import { euros } from '../lib/commande';
import { csvPaie, genererPdfPaie, libelleMois, messagePaie, nomFichierPaie, recapPaie } from '../lib/paie';
import { partagerFichier, partagerPdf } from '../lib/partage';
import { Bouton, C, Carte, Ecran, Ligne, Note, Titre } from '../components/ui';

const decaler = (mois: string, n: number) => {
  const d = new Date(Date.UTC(Number(mois.slice(0, 4)), Number(mois.slice(5, 7)) - 1 + n, 1));
  return d.toISOString().slice(0, 7);
};

export default function Paie() {
  const { saisies, chantiers, reglages, profil } = useData();
  const courant = today().slice(0, 7);
  // Avant le 10 du mois, on propose le mois précédent (celui à envoyer au comptable).
  const [mois, setMois] = useState(Number(today().slice(8, 10)) < 10 ? decaler(courant, -1) : courant);
  const [msg, setMsg] = useState<string>();
  const [envoi, setEnvoi] = useState(false);
  const nom = (id: string) => chantiers.find(c => c.id === id)?.nom ?? '—';
  const r = recapPaie(saisies, nom, reglages, mois);
  const titre = libelleMois(mois).replace(/^./, c => c.toUpperCase());

  const partager = async (type: 'pdf' | 'csv') => {
    setEnvoi(true); setMsg(undefined);
    try {
      const res = type === 'pdf'
        ? await partagerPdf(await genererPdfPaie(r), nomFichierPaie(r, 'pdf'), messagePaie(r))
        : await partagerFichier(new TextEncoder().encode(csvPaie(r)), nomFichierPaie(r, 'csv'), 'text/csv', messagePaie(r));
      setMsg(res === 'telecharge' ? 'Fichier téléchargé.' : 'Prêt à envoyer.');
    } catch (e) {
      if ((e as Error)?.name !== 'AbortError') setMsg('Le fichier n\'a pas pu être créé.');
    } finally { setEnvoi(false); }
  };

  return (
    <>
      <Stack.Screen options={{ headerShown: true, title: 'Récap paie', headerBackTitle: 'Retour', ...STYLE_ENTETE }} />
      {profil?.role !== 'admin' ? <Ecran><Carte><Note>Récap réservé au responsable.</Note></Carte></Ecran> : (
        <Ecran>
          <Carte>
            <Ligne style={{ justifyContent: 'space-between', alignItems: 'center', flexWrap: 'nowrap' }}>
              <Bouton petit titre="‹ Mois précédent" onPress={() => setMois(m => decaler(m, -1))} />
              <Titre>{titre}</Titre>
              <Bouton petit titre="Suivant ›" onPress={() => setMois(m => decaler(m, 1))} disabled={mois >= courant} />
            </Ligne>
            <Note>Salariés RBTP65, hors intérimaires (voir le relevé hebdomadaire des agences).</Note>
            <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>
              {[
                ['Salariés', String(r.salaries.length)], ['Heures', `${fmtNum(r.totaux.heures)} h`],
                ['Heures sup.', `${fmtNum(r.totaux.hs25 + r.totaux.hs50)} h`], ['Paniers', `${r.totaux.paniers} · ${euros(r.totaux.montantPaniers)}`],
                ['Trajet + transport', euros(r.totaux.trajet + r.totaux.transport)], ['Total indemnités', euros(r.totaux.indemnites)],
              ].map(([a, b]) => (
                <View key={a} style={{ flexGrow: 1, minWidth: 140, backgroundColor: C.soft, borderRadius: 6, padding: 10 }}>
                  <Text style={{ fontSize: 13, color: C.mute }}>{a}</Text>
                  <Text style={{ fontSize: 17, fontWeight: '700', color: C.ink }}>{b}</Text>
                </View>
              ))}
            </View>
          </Carte>

          {!r.salaries.length ? <Carte><Note>Aucune heure de salarié saisie sur ce mois.</Note></Carte> : null}
          {r.salaries.map(s => (
            <Carte key={s.nom}>
              <Ligne style={{ justifyContent: 'space-between', alignItems: 'center', flexWrap: 'nowrap' }}>
                <Text style={{ fontSize: 17, fontWeight: '700', color: C.ink, flexShrink: 1 }}>{s.nom}</Text>
                <Text style={{ fontSize: 17, fontWeight: '700', color: C.acc }}>{fmtNum(s.heures)} h</Text>
              </Ligne>
              <Note>{s.jours} jour{s.jours > 1 ? 's' : ''} · {s.paniers} panier{s.paniers > 1 ? 's' : ''} ({euros(s.montantPaniers)}) · indemnités {euros(s.indemnites)}</Note>
              {Object.keys(s.zones).length ? <Note>Zones : {Object.entries(s.zones).sort().map(([z, v]) => `${v.jours} j zone ${z}`).join(', ')} · trajet {euros(s.trajet)} · transport {euros(s.transport)}</Note> : null}
              {s.semaines.map(w => (
                <Text key={w.lundi} style={{ fontSize: 14, color: w.hs25 || w.hs50 ? C.err : C.ink }}>
                  Semaine {w.numero} : {fmtNum(w.heures)} h{w.hs25 ? ` · HS 25 % ${fmtNum(w.hs25)} h` : ''}{w.hs50 ? ` · HS 50 % ${fmtNum(w.hs50)} h` : ''}
                </Text>
              ))}
            </Carte>
          ))}

          <Bouton type="principal" titre={envoi ? 'Création…' : 'PDF pour le comptable'} onPress={() => partager('pdf')} disabled={envoi || !r.salaries.length} />
          <Bouton titre="Tableau Excel (CSV)" onPress={() => partager('csv')} disabled={envoi || !r.salaries.length} />
          {reglages.emailComptable ? (
            <Pressable onPress={() => Linking.openURL(`mailto:${reglages.emailComptable}`)}>
              <Note>E-mail du comptable : <Text style={{ color: '#b86400', textDecorationLine: 'underline' }}>{reglages.emailComptable}</Text></Note>
            </Pressable>
          ) : <Note>Renseignez l'e-mail du comptable dans Réglages → Paie pour l'avoir sous la main.</Note>}
          {msg ? <Text style={{ fontSize: 15, color: /pas pu/.test(msg) ? C.err : C.ink }}>{msg}</Text> : null}
          <Note>Heures supplémentaires calculées par semaine civile au-delà de 35 h (25 % jusqu'à 43 h, 50 % au-delà). Une journée sur deux chantiers compte un seul panier et la zone la plus éloignée. Montants figés au moment de la saisie (barème TP Occitanie).</Note>
        </Ecran>
      )}
    </>
  );
}
