// Planning de la semaine : qui va sur quel chantier, avec quels engins. Par jour (téléphone) ou en tableau (ordinateur).
import { useMemo, useState } from 'react';
import { Pressable, Text, View } from 'react-native';
import { Stack, router } from 'expo-router';
import { Ionicons } from '@expo/vector-icons';
import { STYLE_ENTETE } from '../components/entete';
import { nouvelId, useData } from '../lib/store';
import { fmtDate, today, ymd } from '../lib/calc';
import { personnesConnues } from '../lib/equipe';
import { numeroSemaine } from '../lib/releve';
import {
  JOURS_COURTS, JOURS_LONGS, conflits, copier, decalerJour, duJour, joursSemaine, lundiDe, nonPlanifies, type Affectation,
} from '../lib/planning';
import { genererPdfPlanning, nomFichierPlanning } from '../lib/planning-pdf';
import { partagerPdf } from '../lib/partage';
import { Badge, Bouton, C, Carte, Case, Ecran, EtatVide, F, Info, Segments, useLarge, useToast } from '../components/ui';

const il_y_a = (j: number) => { const d = new Date(); d.setDate(d.getDate() - j); return ymd(d); };

function Puce({ texte, icone, ton }: { texte: string; icone: React.ComponentProps<typeof Ionicons>['name']; ton?: 'alerte' | 'danger' }) {
  return (
    <View style={{ flexDirection: 'row', alignItems: 'center', gap: 4, backgroundColor: ton === 'danger' ? C.errDoux : ton ? C.accDoux : C.soft, borderRadius: 999, paddingHorizontal: 8, paddingVertical: 3 }}>
      <Ionicons name={icone} size={12} color={ton === 'danger' ? C.err : C.mute} />
      <Text style={{ fontFamily: F.m, fontSize: 12.5, color: ton === 'danger' ? C.err : C.ink }} numberOfLines={1}>{texte}</Text>
    </View>
  );
}

export default function EcranPlanning() {
  const { planning, chantiers, flotte, equipe, saisies, enregistrerAffectation } = useData();
  const large = useLarge();
  const toast = useToast();
  const [lundi, setLundi] = useState(() => lundiDe(today()));
  const [samedi, setSamedi] = useState(false);
  const [vue, setVue] = useState<'jours' | 'tableau'>(large ? 'tableau' : 'jours');
  const jours = joursSemaine(lundi, samedi);
  const semaine = planning.filter(a => a.date >= jours[0] && a.date <= jours[jours.length - 1]);
  const nomVeh = (id: string) => flotte.find(v => v.id === id)?.nom ?? 'Engin';
  const nomCh = (id: string) => chantiers.find(c => c.id === id)?.nom ?? 'Chantier';
  const conf = useMemo(() => conflits(semaine, nomVeh), [semaine]); // eslint-disable-line react-hooks/exhaustive-deps
  const enConflit = (date: string, cle: string) => conf.some(c => c.date === date && c.cle === cle);
  const salaries = useMemo(() => personnesConnues(equipe, saisies, il_y_a(60)).filter(p => p.statut === 'Salarié' && p.costructor_user), [equipe, saisies]);
  const enCours = chantiers.filter(c => c.statut !== 'terminé');
  const ouvrir = (a?: Affectation, date?: string, chantier?: string) =>
    router.push({ pathname: '/affectation', params: a ? { id: a.id } : { date: date ?? today(), chantier: chantier ?? '' } });

  const copierPrecedente = () => {
    const prec = joursSemaine(decalerJour(lundi, -7), true);
    const nouvelles = copier(planning, prec, d => decalerJour(d, 7), nouvelId);
    nouvelles.forEach(enregistrerAffectation);
    toast(nouvelles.length ? `${nouvelles.length} affectation${nouvelles.length > 1 ? 's' : ''} reprise${nouvelles.length > 1 ? 's' : ''} de la semaine précédente` : 'Rien à reprendre (semaine précédente vide ou déjà copiée)', nouvelles.length ? 'ok' : 'alerte');
  };
  const pdf = async () => {
    try {
      const octets = await genererPdfPlanning(semaine, jours, nomCh, nomVeh);
      await partagerPdf(octets, nomFichierPlanning(lundi), `Planning semaine ${numeroSemaine(lundi)} – RBTP65`);
    } catch { toast('PDF impossible', 'danger'); }
  };

  const carte = (a: Affectation) => (
    <Pressable key={a.id} onPress={() => ouvrir(a)} style={({ pressed }) => ({ borderWidth: 1, borderColor: C.line, borderRadius: 12, padding: 12, gap: 8, backgroundColor: C.panel, opacity: pressed ? 0.7 : 1 })}>
      <View style={{ flexDirection: 'row', justifyContent: 'space-between', gap: 8, alignItems: 'center' }}>
        <Text style={{ fontFamily: F.sb, fontSize: 15.5, color: C.ink, flexShrink: 1 }} numberOfLines={1}>{nomCh(a.chantier_id)}</Text>
        {a.debut ? <Badge texte={a.debut} icone="time-outline" /> : null}
      </View>
      <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 6 }}>
        {a.personnes.map(p => <Puce key={p.cle} icone={p.statut === 'Intérimaire' ? 'person-outline' : 'person'} texte={p.nom} ton={enConflit(a.date, p.cle) ? 'danger' : undefined} />)}
        {a.vehicules.map(v => <Puce key={v} icone="car-outline" texte={nomVeh(v)} ton={enConflit(a.date, v) ? 'danger' : 'alerte'} />)}
        {!a.personnes.length && !a.vehicules.length ? <Text style={{ fontFamily: F.r, fontSize: 13, color: C.mute }}>Personne d'affecté</Text> : null}
      </View>
      {a.note ? <Text style={{ fontFamily: F.r, fontSize: 13, color: C.mute }}>{a.note}</Text> : null}
    </Pressable>
  );

  return (
    <>
      <Stack.Screen options={{ headerShown: true, title: 'Planning', headerBackTitle: 'Retour', ...STYLE_ENTETE }} />
      <Ecran>
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
          <Bouton petit icone="chevron-back" titre="" onPress={() => setLundi(decalerJour(lundi, -7))} />
          <Pressable style={{ flex: 1, alignItems: 'center' }} onPress={() => setLundi(lundiDe(today()))}>
            <Text style={{ fontFamily: F.titre, fontSize: 18, color: C.ink }}>Semaine {numeroSemaine(lundi)}</Text>
            <Text style={{ fontFamily: F.r, fontSize: 13.5, color: C.mute }}>du {fmtDate(jours[0]).slice(0, 5)} au {fmtDate(jours[jours.length - 1]).slice(0, 5)}{lundi !== lundiDe(today()) ? ' · toucher pour revenir à cette semaine' : ''}</Text>
          </Pressable>
          <Bouton petit icone="chevron-forward" titre="" onPress={() => setLundi(decalerJour(lundi, 7))} />
        </View>

        <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 10, alignItems: 'center' }}>
          <Bouton type="principal" icone="add" titre="Affecter une équipe" onPress={() => ouvrir(undefined, jours.includes(today()) ? today() : jours[0])} />
          <Bouton petit icone="copy-outline" titre="Semaine précédente" onPress={copierPrecedente} />
          <Bouton petit icone="share-outline" titre="PDF" onPress={pdf} />
          <Case label="Samedi" value={samedi} onChange={setSamedi} />
        </View>
        <Segments value={vue} onChange={setVue} options={[{ value: 'jours', label: 'Par jour' }, { value: 'tableau', label: 'Tableau' }]} />

        {conf.length > 0 && (
          <Info ton="danger">
            {conf.map((c, i) => (
              <Text key={i} style={{ fontFamily: F.m, fontSize: 14, color: C.err }}>
                {JOURS_LONGS[jours.indexOf(c.date)] ?? fmtDate(c.date)} : {c.nom} sur {c.chantiers.map(nomCh).join(' et ')}
              </Text>
            ))}
          </Info>
        )}

        {vue === 'jours' ? jours.map((j, i) => {
          const l = duJour(semaine, j);
          const libres = nonPlanifies(salaries, semaine, j);
          return (
            <View key={j} style={{ gap: 8 }}>
              <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' }}>
                <Text style={{ fontFamily: F.titre, fontSize: 16.5, color: j === today() ? C.accFonce : C.ink }}>{JOURS_LONGS[i].replace(/^./, x => x.toUpperCase())} {fmtDate(j).slice(0, 5)}{j === today() ? " · aujourd'hui" : ''}</Text>
                <Bouton petit type="discret" icone="add" titre="Ajouter" onPress={() => ouvrir(undefined, j)} />
              </View>
              {l.length ? l.map(carte) : <Text style={{ fontFamily: F.r, fontSize: 14, color: C.mute }}>Rien de planifié.</Text>}
              {libres.length && l.length ? <Text style={{ fontFamily: F.r, fontSize: 13, color: C.mute }}>Sans affectation : {libres.map(p => p.nom).join(', ')}</Text> : null}
            </View>
          );
        }) : (
          <Carte style={{ padding: 0, gap: 0, overflow: 'hidden' }}>
            <View style={{ flexDirection: 'row', backgroundColor: C.nuit }}>
              <Text style={{ width: large ? 180 : 110, padding: 10, fontFamily: F.b, fontSize: 12.5, color: '#fff' }}>CHANTIER</Text>
              {jours.map((j, i) => <Text key={j} style={{ flex: 1, padding: 10, fontFamily: F.b, fontSize: 12.5, color: j === today() ? C.acc : '#fff' }}>{JOURS_COURTS[i]} {j.slice(8, 10)}</Text>)}
            </View>
            {!enCours.length ? <EtatVide icone="business-outline" titre="Aucun chantier en cours" /> : null}
            {enCours.map((c, k) => (
              <View key={c.id} style={{ flexDirection: 'row', borderTopWidth: k ? 1 : 0, borderTopColor: C.line, backgroundColor: k % 2 ? C.soft : C.panel }}>
                <Text style={{ width: large ? 180 : 110, padding: 10, fontFamily: F.sb, fontSize: 13.5, color: C.ink }} numberOfLines={2}>{c.nom}</Text>
                {jours.map(j => {
                  const a = semaine.find(x => x.date === j && x.chantier_id === c.id);
                  return (
                    <Pressable key={j} onPress={() => ouvrir(a, j, c.id)} style={({ pressed }) => ({ flex: 1, padding: 8, gap: 3, borderLeftWidth: 1, borderLeftColor: C.line, minHeight: 56, opacity: pressed ? 0.6 : 1 })}>
                      {a ? (
                        <>
                          {a.debut ? <Text style={{ fontFamily: F.sb, fontSize: 11.5, color: C.accFonce }}>{a.debut}</Text> : null}
                          {a.personnes.map(p => <Text key={p.cle} style={{ fontFamily: F.r, fontSize: 12, color: enConflit(j, p.cle) ? C.err : C.ink }} numberOfLines={1}>{p.nom}</Text>)}
                          {a.vehicules.map(v => <Text key={v} style={{ fontFamily: F.m, fontSize: 11.5, color: enConflit(j, v) ? C.err : C.mute }} numberOfLines={1}>🚚 {nomVeh(v)}</Text>)}
                        </>
                      ) : <Text style={{ fontFamily: F.r, fontSize: 18, color: C.line, textAlign: 'center' }}>+</Text>}
                    </Pressable>
                  );
                })}
              </View>
            ))}
          </Carte>
        )}
      </Ecran>
    </>
  );
}
