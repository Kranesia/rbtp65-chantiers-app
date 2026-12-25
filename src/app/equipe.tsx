// Heures de toute l'équipe en une fois : horaires communs, on coche les présents, on ajuste les exceptions.
import { useMemo, useState } from 'react';
import { Pressable, Text, View } from 'react-native';
import { Stack, router } from 'expo-router';
import { STYLE_ENTETE } from '../components/entete';
import { nouvelId, useData, useSelection } from '../lib/store';
import { fmtNum, heuresTravaillees, minutes, num, today, ymd, zoneLabel, zoneOf } from '../lib/calc';
import { dejaSaisi, equipeHabituelle, personnesConnues, saisiesEquipe, type Personne } from '../lib/equipe';
import { Bouton, C, Carte, Champ, ChampDate, ChampSuggere, Choix, Ecran, Info, Ligne, Note, Segments, Titre, s } from '../components/ui';

const PAUSES = ['0', '0.5', '0.75', '1', '1.5'];
const TACHES = ['Terrassement', 'Réseaux EU/EP', 'Empierrement', 'Enrobés', 'Bordures', 'Maçonnerie', 'Démolition', 'Nettoyage', 'Transport'];
const il_y_a = (j: number) => { const d = new Date(); d.setDate(d.getDate() - j); return ymd(d); };

export default function EcranEquipe() {
  const { chantiers, saisies, equipe, reglages, planning, enregistrerSaisie } = useData();
  const { cur, setCur } = useSelection();
  const [date, setDate] = useState(today());
  // Pré-remplissage : l'équipe et l'heure prévues au planning, sinon l'équipe du dernier jour sur ce chantier.
  const prevu = (chantierId: string, jour: string) => planning.find(a => a.chantier_id === chantierId && a.date === jour);
  const [debut, setDebut] = useState(() => (cur && prevu(cur, today())?.debut) || '07:30');
  const [fin, setFin] = useState('16:30');
  const [pause, setPause] = useState('1');
  const [tache, setTache] = useState('');
  const [ajouts, setAjouts] = useState<Personne[]>(() => {
    const a = cur ? prevu(cur, today()) : undefined;
    const base = personnesConnues(equipe, saisies, il_y_a(90));
    return (a?.personnes ?? []).filter(x => !base.some(y => y.cle === x.cle)).map(x => ({ cle: x.cle, nom: x.nom, statut: x.statut ?? 'Intérimaire', agence: x.agence, coef: x.coef, taux: x.taux }));
  });
  const connues = useMemo(() => [...personnesConnues(equipe, saisies, il_y_a(90)), ...ajouts], [equipe, saisies, ajouts]);
  const preselection = (chantierId: string, jour: string, liste: Personne[]) => {
    const a = prevu(chantierId, jour);
    return a ? a.personnes.map(x => x.cle) : equipeHabituelle(saisies, chantierId, jour, liste);
  };
  const [coches, setCoches] = useState<Set<string>>(() => new Set(cur ? preselection(cur, today(), personnesConnues(equipe, saisies, il_y_a(90))) : []));
  const depuisPlanning = Boolean(cur && prevu(cur, today()));
  const [exceptions, setExceptions] = useState<Record<string, string>>({});
  const [nouveau, setNouveau] = useState({ nom: '', statut: 'Intérimaire' as Personne['statut'], agence: reglages.agences[0]?.nom ?? '' });
  const [msg, setMsg] = useState<string>();

  const chantier = chantiers.find(c => c.id === cur);
  const h = heuresTravaillees(debut, fin, num(pause));
  const basculer = (cle: string) => setCoches(x => { const n = new Set(x); if (n.has(cle)) n.delete(cle); else n.add(cle); return n; });

  const ajouter = () => {
    const nom = nouveau.nom.trim();
    if (!nom) return;
    const a = reglages.agences.find(x => x.nom === nouveau.agence);
    const p: Personne = { cle: 'nom:' + nom, nom, statut: nouveau.statut, ...(nouveau.statut === 'Intérimaire' && a ? { agence: a.nom, coef: a.coef } : {}) };
    if (!connues.some(x => x.cle === p.cle)) setAjouts(x => [...x, p]);
    setCoches(x => new Set(x).add(p.cle));
    setNouveau(x => ({ ...x, nom: '' }));
  };

  const choisis = connues.filter(p => coches.has(p.cle));
  const enregistrer = () => {
    if (!chantier) { setMsg('Choisissez le chantier.'); return; }
    if (h == null) { setMsg('Vérifiez les horaires (début, fin, pause).'); return; }
    if (!choisis.length) { setMsg('Cochez au moins une personne.'); return; }
    const mauvaise = choisis.find(p => exceptions[p.cle] && minutes(exceptions[p.cle]) == null);
    if (mauvaise) { setMsg(`Heure de fin de ${mauvaise.nom} : écrivez-la comme 15:30.`); return; }
    const liste = saisiesEquipe(chantier, reglages, { date, debut, fin, pause: num(pause), tache: tache.trim() || undefined },
      choisis.map(p => ({ personne: p, fin: exceptions[p.cle] || undefined })));
    for (const x of liste) enregistrerSaisie({ ...x, id: nouvelId() });
    const total = liste.reduce((t, x) => t + num(x.heures), 0);
    setMsg(`${liste.length} saisie${liste.length > 1 ? 's' : ''} enregistrée${liste.length > 1 ? 's' : ''} (${fmtNum(total)} h).`);
    setTimeout(() => router.back(), 900);
  };

  const ligne = (p: Personne) => {
    const on = coches.has(p.cle);
    const deja = dejaSaisi(saisies, p, date);
    return (
      <View key={p.cle} style={{ borderBottomWidth: 1, borderBottomColor: C.line, paddingVertical: 8, gap: 6 }}>
        <Pressable onPress={() => basculer(p.cle)} accessibilityRole="checkbox" accessibilityState={{ checked: on }}
          style={{ flexDirection: 'row', alignItems: 'center', gap: 12, minHeight: 44 }}>
          <View style={{ width: 26, height: 26, borderRadius: 5, borderWidth: 2, borderColor: on ? C.acc : C.line, backgroundColor: on ? C.acc : C.panel, alignItems: 'center', justifyContent: 'center' }}>
            {on ? <Text style={{ color: C.accTxt, fontWeight: '800' }}>✓</Text> : null}
          </View>
          <View style={{ flex: 1 }}>
            <Text style={{ fontSize: 16, fontWeight: '600', color: C.ink }}>{p.nom}</Text>
            <Text style={s.note}>{p.statut === 'Intérimaire' ? `Intérim${p.agence ? ' ' + p.agence : ''}${p.coef ? ' ×' + fmtNum(p.coef) : ''}` : p.costructor_user ? 'Salarié · feuille d\'heures Costructor' : 'Salarié (hors Costructor)'}</Text>
            {deja > 0 ? <Text style={{ fontSize: 13, fontWeight: '700', color: C.err }}>Déjà {fmtNum(deja)} h saisies ce jour</Text> : null}
          </View>
        </Pressable>
        {on ? (
          <Champ label="Fin si différente" value={exceptions[p.cle] ?? ''} onChangeText={v => setExceptions(x => ({ ...x, [p.cle]: v }))}
            placeholder={`${fin} (comme les autres)`} style={{ marginLeft: 38, maxWidth: 260 }} />
        ) : null}
      </View>
    );
  };

  const salaries = connues.filter(p => p.statut === 'Salarié');
  const interims = connues.filter(p => p.statut === 'Intérimaire');
  const zone = chantier?.km != null ? zoneOf(chantier.km) : null;

  return (
    <>
      <Stack.Screen options={{ headerShown: true, title: "Heures de l'équipe", headerBackTitle: 'Retour', ...STYLE_ENTETE }} />
      <Ecran>
        <Carte>
          <Choix label="Chantier" value={cur} onChange={id => { setCur(id); setCoches(new Set(preselection(id, date, connues))); const a = prevu(id, date); if (a?.debut) setDebut(a.debut); }} recherche
            options={chantiers.filter(c => c.statut !== 'terminé').map(c => ({ value: c.id, label: c.nom, detail: c.ville }))} placeholder="Choisir un chantier" />
          {chantier ? <Note>{zoneLabel(zone)} · panier après {reglages.panierHeure.replace(':', 'h')}</Note> : null}
          <ChampDate label="Date" value={date} onChange={d => { setDate(d); if (cur) { setCoches(new Set(preselection(cur, d, connues))); const a = prevu(cur, d); if (a?.debut) setDebut(a.debut); } }} />
          <Ligne>
            <ChampDate mode="time" label="Début" value={debut} onChange={setDebut} />
            <ChampDate mode="time" label="Fin" value={fin} onChange={setFin} />
            <Choix label="Pause" value={pause} options={PAUSES.map(p => ({ value: p, label: p === '0' ? 'Aucune' : `${p.replace('.', ',')} h` }))} onChange={setPause} />
          </Ligne>
          <Note>{h != null ? `${fmtNum(h)} h par personne` : 'Horaires à vérifier'}</Note>
          <ChampSuggere label="Tâche" value={tache} onChangeText={setTache} suggestions={[...new Set([...saisies.map(x => x.tache).filter(Boolean) as string[], ...TACHES])]} />
        </Carte>

        <Carte style={{ gap: 4 }}>
          <Ligne style={{ justifyContent: 'space-between', alignItems: 'center' }}>
            <Titre>Qui était là ?</Titre>
            <Text style={{ fontSize: 15, fontWeight: '700', color: C.acc }}>{choisis.length} coché{choisis.length > 1 ? 's' : ''}</Text>
          </Ligne>
          <Note>{depuisPlanning ? 'Cochés d\'office : l\'équipe prévue au planning.' : 'Cochés d\'office : l\'équipe du dernier jour sur ce chantier.'}</Note>
          {salaries.length ? <Text style={s.groupe}>Salariés</Text> : null}
          {salaries.map(ligne)}
          {interims.length ? <Text style={s.groupe}>Intérimaires</Text> : null}
          {interims.map(ligne)}
          <Text style={s.groupe}>Ajouter quelqu'un</Text>
          <Segments value={nouveau.statut} onChange={v => setNouveau(x => ({ ...x, statut: v }))} options={[{ value: 'Intérimaire', label: 'Intérimaire' }, { value: 'Salarié', label: 'Autre salarié' }]} />
          <Ligne style={{ alignItems: 'flex-end', marginTop: 6 }}>
            <Champ label="Nom" value={nouveau.nom} onChangeText={v => setNouveau(x => ({ ...x, nom: v }))} />
            {nouveau.statut === 'Intérimaire' && reglages.agences.length > 0 && (
              <Choix label="Agence" value={nouveau.agence} options={reglages.agences.map(a => ({ value: a.nom, label: a.nom, detail: `×${fmtNum(a.coef)}` }))} onChange={v => setNouveau(x => ({ ...x, agence: v }))} />
            )}
            <Bouton petit titre="Ajouter" onPress={ajouter} />
          </Ligne>
        </Carte>

        {msg ? <Info><Text style={{ fontSize: 15 }}>{msg}</Text></Info> : null}
        <Bouton type="principal" titre={choisis.length ? `Enregistrer ${choisis.length} personne${choisis.length > 1 ? 's' : ''}` : 'Enregistrer'} onPress={enregistrer} />
        <Note>Chaque personne devient une saisie à part, modifiable ensuite dans le Journal (coût horaire, panier…).</Note>
      </Ecran>
    </>
  );
}
