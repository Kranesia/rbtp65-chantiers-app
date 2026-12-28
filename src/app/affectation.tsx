// Affectation d'un jour : chantier, heure de rendez-vous, équipe (cases à cocher) et engins ; copie sur les jours suivants.
import { useMemo, useState } from 'react';
import { Pressable, Text, View } from 'react-native';
import { Stack, router, useLocalSearchParams } from 'expo-router';
import { STYLE_ENTETE } from '../components/entete';
import { AttendreFiche } from '../components/attente';
import { nouvelId, useData } from '../lib/store';
import { fmtDate, today, ymd } from '../lib/calc';
import { personnesConnues, type Personne } from '../lib/equipe';
import { decalerJour, duJour, joursSemaine, lundiDe, prochainJourOuvre, type Affectation } from '../lib/planning';
import { CATEGORIES } from '../lib/flotte';
import { Bouton, C, Carte, Champ, ChampDate, Choix, Ecran, F, SectionTitre, Segments, s, useToast } from '../components/ui';

const il_y_a = (j: number) => { const d = new Date(); d.setDate(d.getDate() - j); return ymd(d); };

function CaseLigne({ coche, titre, detail, alerte, onPress }: { coche: boolean; titre: string; detail?: string; alerte?: string; onPress: () => void }) {
  return (
    <Pressable onPress={onPress} accessibilityRole="checkbox" accessibilityState={{ checked: coche }}
      style={{ flexDirection: 'row', alignItems: 'center', gap: 12, minHeight: 46, paddingVertical: 6, borderBottomWidth: 1, borderBottomColor: C.soft }}>
      <View style={{ width: 26, height: 26, borderRadius: 7, borderWidth: 2, borderColor: coche ? C.acc : C.line, backgroundColor: coche ? C.acc : C.panel, alignItems: 'center', justifyContent: 'center' }}>
        {coche ? <Text style={{ color: C.accTxt, fontFamily: F.b }}>✓</Text> : null}
      </View>
      <View style={{ flex: 1 }}>
        <Text style={{ fontFamily: F.sb, fontSize: 15.5, color: C.ink }}>{titre}</Text>
        {detail ? <Text style={{ fontFamily: F.r, fontSize: 13, color: C.mute }}>{detail}</Text> : null}
        {alerte ? <Text style={{ fontFamily: F.sb, fontSize: 13, color: C.err }}>{alerte}</Text> : null}
      </View>
    </Pressable>
  );
}

function FicheAffectation() {
  const p = useLocalSearchParams<{ id?: string; date?: string; chantier?: string }>();
  const { planning, chantiers, flotte, equipe, saisies, reglages, profil, enregistrerAffectation, supprimerAffectation } = useData();
  const toast = useToast();
  const existante = planning.find(a => a.id === p.id)
    ?? (p.date && p.chantier ? planning.find(a => a.date === p.date && a.chantier_id === p.chantier) : undefined);
  const initial = useMemo<Affectation>(() => existante ?? {
    id: nouvelId(), date: p.date || today(), chantier_id: p.chantier || '', debut: '07:30', personnes: [], vehicules: [], auteur: profil?.nom,
  }, []); // eslint-disable-line react-hooks/exhaustive-deps
  const [a, setA] = useState<Affectation>(initial);
  const [nouveau, setNouveau] = useState({ nom: '', statut: 'Intérimaire' as Personne['statut'] });
  const [suppr, setSuppr] = useState(false);
  const [msg, setMsg] = useState<string>();
  const set = <K extends keyof Affectation>(k: K, v: Affectation[K]) => setA(x => ({ ...x, [k]: v }));

  const connues = useMemo(() => {
    const l = personnesConnues(equipe, saisies, il_y_a(90));
    for (const x of a.personnes) if (!l.some(y => y.cle === x.cle)) l.push({ cle: x.cle, nom: x.nom, statut: x.statut ?? 'Intérimaire', agence: x.agence, coef: x.coef, taux: x.taux });
    return l;
  }, [equipe, saisies, a.personnes]);
  const autres = duJour(planning, a.date).filter(x => x.id !== a.id);
  const nomCh = (id: string) => chantiers.find(c => c.id === id)?.nom ?? 'un autre chantier';
  const ailleursP = (cle: string) => autres.find(x => x.personnes.some(y => y.cle === cle));
  const ailleursV = (id: string) => autres.find(x => x.vehicules.includes(id));
  const vehicules = flotte.filter(v => v.actif).sort((x, y) => CATEGORIES.indexOf(x.categorie) - CATEGORIES.indexOf(y.categorie) || x.nom.localeCompare(y.nom));

  const basculerP = (pers: Personne) => setA(x => x.personnes.some(y => y.cle === pers.cle)
    ? { ...x, personnes: x.personnes.filter(y => y.cle !== pers.cle) }
    : { ...x, personnes: [...x.personnes, { cle: pers.cle, nom: pers.nom, statut: pers.statut, ...(pers.agence ? { agence: pers.agence } : {}), ...(pers.coef ? { coef: pers.coef } : {}), ...(pers.taux ? { taux: pers.taux } : {}) }] });
  const basculerV = (id: string) => setA(x => ({ ...x, vehicules: x.vehicules.includes(id) ? x.vehicules.filter(v => v !== id) : [...x.vehicules, id] }));
  const ajouter = () => {
    const nom = nouveau.nom.trim(); if (!nom) return;
    const ag = reglages.agences[0];
    basculerP({ cle: 'nom:' + nom, nom, statut: nouveau.statut, ...(nouveau.statut === 'Intérimaire' && ag ? { agence: ag.nom, coef: ag.coef } : {}) });
    setNouveau(x => ({ ...x, nom: '' }));
  };

  const valider = (): Affectation | null => {
    if (!a.chantier_id) { setMsg('Choisissez le chantier.'); return null; }
    const doublon = planning.find(x => x.id !== a.id && x.date === a.date && x.chantier_id === a.chantier_id);
    if (doublon) { setMsg(`Ce chantier a déjà une affectation ce jour-là : ouvrez-la depuis le planning.`); return null; }
    return { ...a, note: a.note?.trim() || undefined };
  };
  const enregistrer = () => { const x = valider(); if (!x) return; enregistrerAffectation(x); toast('Affectation enregistrée'); router.back(); };
  // Copie sur d'autres jours (sans écraser une affectation existante du même chantier).
  const copierVers = (dates: string[]) => {
    const x = valider(); if (!x) return;
    enregistrerAffectation(x);
    let n = 0;
    for (const d of dates) {
      if (d === x.date || planning.some(y => y.date === d && y.chantier_id === x.chantier_id)) continue;
      const { updated_at: _u, ...reste } = x;
      enregistrerAffectation({ ...reste, id: nouvelId(), date: d }); n++;
    }
    toast(n ? `Copiée sur ${n} jour${n > 1 ? 's' : ''}` : 'Déjà planifié ces jours-là', n ? 'ok' : 'alerte');
    router.back();
  };
  const finSemaine = joursSemaine(lundiDe(a.date)).filter(d => d > a.date);

  const salaries = connues.filter(x => x.statut === 'Salarié');
  const interims = connues.filter(x => x.statut === 'Intérimaire');

  return (
    <>
      <Stack.Screen options={{ headerShown: true, title: existante ? 'Affectation' : 'Nouvelle affectation', headerBackTitle: 'Retour', ...STYLE_ENTETE }} />
      <Ecran pied={<>
        {existante ? <Bouton type={suppr ? 'principal' : 'danger'} titre={suppr ? 'Confirmer' : 'Supprimer'} onPress={() => { if (suppr) { supprimerAffectation(a.id); toast('Affectation supprimée'); router.back(); } else { setSuppr(true); setTimeout(() => setSuppr(false), 5000); } }} /> : null}
        <Bouton type="principal" icone="checkmark" titre={`Enregistrer (${a.personnes.length} pers.)`} onPress={enregistrer} />
      </>}>
        <Carte>
          <Choix label="Chantier" value={a.chantier_id} onChange={v => set('chantier_id', v)} recherche placeholder="Choisir le chantier"
            options={chantiers.filter(c => c.statut !== 'terminé' || c.id === a.chantier_id).map(c => ({ value: c.id, label: c.nom, detail: c.ville }))} />
          <View style={{ flexDirection: 'row', gap: 10, flexWrap: 'wrap' }}>
            <ChampDate label="Jour" value={a.date} onChange={v => set('date', v)} />
            <ChampDate mode="time" label="Rendez-vous" value={a.debut ?? '07:30'} onChange={v => set('debut', v)} />
          </View>
          <Champ label="Consigne (facultatif)" value={a.note ?? ''} onChangeText={v => set('note', v)} placeholder="Ex. rendez-vous au dépôt, prendre le Ø200" />
          {msg ? <Text style={{ fontFamily: F.m, color: C.err }}>{msg}</Text> : null}
        </Carte>

        <SectionTitre>Équipe · {a.personnes.length} personne{a.personnes.length > 1 ? 's' : ''}</SectionTitre>
        <Carte style={{ gap: 0, paddingVertical: 6 }}>
          {salaries.map(x => {
            const ail = ailleursP(x.cle);
            return <CaseLigne key={x.cle} coche={a.personnes.some(y => y.cle === x.cle)} titre={x.nom} detail={x.costructor_user ? 'Salarié' : 'Salarié (hors Costructor)'}
              alerte={ail ? `Déjà sur ${nomCh(ail.chantier_id)} ce jour` : undefined} onPress={() => basculerP(x)} />;
          })}
          {interims.length ? <Text style={s.groupe}>Intérimaires</Text> : null}
          {interims.map(x => {
            const ail = ailleursP(x.cle);
            return <CaseLigne key={x.cle} coche={a.personnes.some(y => y.cle === x.cle)} titre={x.nom} detail={`Intérim${x.agence ? ' ' + x.agence : ''}`}
              alerte={ail ? `Déjà sur ${nomCh(ail.chantier_id)} ce jour` : undefined} onPress={() => basculerP(x)} />;
          })}
          <View style={{ gap: 8, paddingTop: 10 }}>
            <Segments value={nouveau.statut} onChange={v => setNouveau(x => ({ ...x, statut: v }))} options={[{ value: 'Intérimaire', label: 'Intérimaire' }, { value: 'Salarié', label: 'Autre salarié' }]} />
            <View style={{ flexDirection: 'row', gap: 10, alignItems: 'flex-end' }}>
              <Champ label="Ajouter quelqu'un" value={nouveau.nom} onChangeText={v => setNouveau(x => ({ ...x, nom: v }))} placeholder="Nom" />
              <Bouton petit icone="add" titre="Ajouter" onPress={ajouter} />
            </View>
          </View>
        </Carte>

        <SectionTitre>Engins et véhicules · {a.vehicules.length}</SectionTitre>
        <Carte style={{ gap: 0, paddingVertical: 6 }}>
          {!vehicules.length ? <Text style={{ fontFamily: F.r, color: C.mute, padding: 8 }}>Aucun véhicule dans la flotte.</Text> : null}
          {vehicules.map(v => {
            const ail = ailleursV(v.id);
            return <CaseLigne key={v.id} coche={a.vehicules.includes(v.id)} titre={v.nom} detail={[v.categorie, v.immat].filter(Boolean).join(' · ')}
              alerte={ail ? `Déjà sur ${nomCh(ail.chantier_id)} ce jour` : undefined} onPress={() => basculerV(v.id)} />;
          })}
        </Carte>

        <SectionTitre>Copier</SectionTitre>
        <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 10 }}>
          <Bouton icone="arrow-forward-outline" titre={`Aussi le ${fmtDate(prochainJourOuvre(a.date)).slice(0, 5)}`} onPress={() => copierVers([prochainJourOuvre(a.date)])} />
          {finSemaine.length ? <Bouton icone="calendar-outline" titre="Jusqu'à vendredi" onPress={() => copierVers(finSemaine)} /> : null}
          <Bouton icone="repeat-outline" titre="Semaine suivante (même jour)" onPress={() => copierVers([decalerJour(a.date, 7)])} />
        </View>
      </Ecran>
    </>
  );
}

// Attend les données avant d'ouvrir la fiche (lien direct ou application rechargée sur cet écran).
export default function EcranAffectation() {
  const p = useLocalSearchParams<{ id?: string }>();
  const { planning } = useData();
  const attendu = Boolean(p.id);
  const trouve = planning.some(a => a.id === p.id);
  return (
    <AttendreFiche attendu={attendu} trouve={trouve} titre="Affectation" retour={'/planning'}>
      <FicheAffectation key={trouve ? 'pret' : 'attente'} />
    </AttendreFiche>
  );
}
