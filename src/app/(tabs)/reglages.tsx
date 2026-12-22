import { useEffect, useState } from 'react';
import { Text, View } from 'react-native';
import { router } from 'expo-router';
import { supabase } from '../../lib/supabase';
import { ouvrirConfidentialite } from '../../lib/liens';
import { activerRappel, desactiverRappel, rappelActif, rappelPossible, RAPPEL_TEXTE, RAPPEL_TEXTE_ADMIN } from '../../lib/rappel';
import { useData } from '../../lib/store';
import { BAREME_TP_OCCITANIE_2026, num, ZONES, type Reglages } from '../../lib/calc';
import { trouverCommune } from '../../lib/communes';
import { Bouton, C, Carte, Case, Champ, Ecran, Ligne, Note, Titre } from '../../components/ui';

function Rappel({ admin }: { admin?: boolean }) {
  const [actif, setActif] = useState(false);
  const [msg, setMsg] = useState<string>();
  const [occupe, setOccupe] = useState(false);
  useEffect(() => { rappelActif().then(setActif).catch(() => {}); }, []);
  const possible = rappelPossible();
  const changer = async (v: boolean) => {
    setOccupe(true); setMsg(undefined);
    try {
      if (v) { await activerRappel(); setMsg('Rappel activé sur ce téléphone.'); } else { await desactiverRappel(); setMsg('Rappel désactivé.'); }
      setActif(v);
    } catch (e) { setMsg((e as Error).message); }
    finally { setOccupe(false); }
  };
  return (
    <Carte>
      <Titre>Rappel à 16 h 30</Titre>
      <Note>{admin ? RAPPEL_TEXTE_ADMIN : RAPPEL_TEXTE}</Note>
      {possible.ok ? <Case label={occupe ? 'Patientez…' : 'Activer le rappel sur ce téléphone'} value={actif} onChange={v => { if (!occupe) changer(v); }} />
        : <Text style={{ fontSize: 15, color: C.err }}>{possible.raison}</Text>}
      {msg ? <Text style={{ fontSize: 15, color: /impossible|refusées|Ajoutez|indisponibles/.test(msg) ? C.err : C.ink }}>{msg}</Text> : null}
    </Carte>
  );
}

function MonMotDePasse() {
  const [a, setA] = useState('');
  const [b, setB] = useState('');
  const [msg, setMsg] = useState<string>();
  const [ok, setOk] = useState(false);
  const changer = async () => {
    setOk(false);
    if (a.length < 8) { setMsg('8 caractères minimum.'); return; }
    if (a !== b) { setMsg('Les deux saisies sont différentes.'); return; }
    const { error } = await supabase.auth.updateUser({ password: a });
    if (error) { setMsg(/different|same/i.test(error.message) ? 'Choisissez un mot de passe différent de l\'actuel.' : 'Changement impossible : vérifiez la connexion internet.'); return; }
    setA(''); setB(''); setOk(true); setMsg('Mot de passe changé.');
  };
  return (
    <Carte>
      <Titre>Mon mot de passe</Titre>
      <Ligne>
        <Champ label="Nouveau mot de passe" value={a} onChangeText={setA} secret />
        <Champ label="Confirmer" value={b} onChangeText={setB} secret />
      </Ligne>
      <Bouton titre="Changer mon mot de passe" onPress={changer} />
      {msg ? <Text style={{ fontSize: 15, color: ok ? C.ink : C.err }}>{msg}</Text> : null}
    </Carte>
  );
}

const txt = (v: number | undefined) => (v ? String(v).replace('.', ',') : '');

export default function ReglagesEcran() {
  const { reglages, enregistrerReglages, profil, deconnexion, catalogue, derniereSynchro } = useData();
  const [dep, setDep] = useState('');
  const [panier, setPanier] = useState('');
  const [heure, setHeure] = useState('');
  const [zones, setZones] = useState<Record<string, { trajet: string; transport: string }>>({});
  const [agences, setAgences] = useState<{ nom: string; coef: string; email: string }[]>([]);
  const [comptable, setComptable] = useState('');
  const [msg, setMsg] = useState<string>();

  useEffect(() => {
    setDep(`${reglages.depart.nom} (${reglages.depart.dep})`);
    setPanier(txt(reglages.panier)); setHeure(reglages.panierHeure);
    setZones(Object.fromEntries(ZONES.map(([z]) => [z, { trajet: txt(reglages.zones[z]?.trajet), transport: txt(reglages.zones[z]?.transport) }])));
    setAgences(reglages.agences.map(a => ({ nom: a.nom, coef: txt(a.coef), email: a.email ?? '' })));
    setComptable(reglages.emailComptable ?? '');
  }, [reglages]);

  const bareme = () => {
    setPanier(txt(BAREME_TP_OCCITANIE_2026.panier));
    setZones(Object.fromEntries(Object.entries(BAREME_TP_OCCITANIE_2026.zones).map(([z, m]) => [z, { trajet: txt(m.trajet), transport: txt(m.transport) }])));
    setMsg('Barème rempli : vérifiez puis enregistrez.');
  };
  const enregistrer = () => {
    const c = trouverCommune(dep);
    if (!c) { setMsg('Commune de départ non trouvée.'); return; }
    const r: Reglages = {
      depart: { nom: c[0], dep: c[1], lat: c[2], lon: c[3] },
      panier: num(panier), panierHeure: /^\d{1,2}:\d{2}$/.test(heure) ? heure : '14:00',
      zones: Object.fromEntries(Object.entries(zones).map(([z, m]) => [z, { trajet: num(m.trajet), transport: num(m.transport) }])),
      agences: agences.filter(a => a.nom.trim()).map(a => ({ nom: a.nom.trim(), coef: num(a.coef), ...(a.email.trim() ? { email: a.email.trim() } : {}) })),
      ...(comptable.trim() ? { emailComptable: comptable.trim() } : {}),
    };
    enregistrerReglages(r);
    setMsg('Réglages enregistrés.');
  };

  if (profil?.role !== 'admin') return (
    <Ecran>
      <Carte>
        <Titre>Mon compte</Titre>
        <Note>Connecté : {profil?.nom ?? '…'} ({profil?.role === 'conducteur' ? 'conducteur' : 'chef de chantier'}). Les réglages de l'entreprise sont gérés par le responsable.</Note>
        <Bouton titre="Se déconnecter" onPress={deconnexion} />
        <Bouton petit titre="Politique de confidentialité" onPress={ouvrirConfidentialite} />
      </Carte>
      {profil?.role !== 'conducteur' && <Rappel />}
      <MonMotDePasse />
    </Ecran>
  );

  return (
    <Ecran>
      <Carte>
        <Titre>Comptes et accès</Titre>
        <Note>Créer les comptes des chefs de chantier, changer un mot de passe, désactiver un accès.</Note>
        <Bouton type="principal" titre="Gérer les comptes" onPress={() => router.push('/comptes')} />
      </Carte>
      <Carte>
        <Titre>Déplacements et paniers</Titre>
        <Champ label="Point de départ des zones" value={dep} onChangeText={setDep} placeholder="Lourdes (65)" />
        <Ligne>
          <Champ label="Panier repas (€/jour)" value={panier} onChangeText={setPanier} clavier="decimal-pad" />
          <Champ label="Panier si fin après" value={heure} onChangeText={setHeure} placeholder="14:00" />
        </Ligne>
        <Note>Zones des travaux publics à vol d'oiseau (cercles de 10 km). Montants par jour travaillé.</Note>
        {ZONES.map(([z, a, b]) => (
          <Ligne key={z} style={{ alignItems: 'flex-end' }}>
            <View style={{ width: 70, paddingBottom: 12 }}><Text style={{ fontWeight: '700' }}>Zone {z}</Text><Text style={{ color: C.mute, fontSize: 12 }}>{a}–{b} km</Text></View>
            <Champ label="Trajet (€)" value={zones[z]?.trajet ?? ''} onChangeText={v => setZones(p => ({ ...p, [z]: { ...p[z], trajet: v } }))} clavier="decimal-pad" style={{ minWidth: 100 }} />
            <Champ label="Transport (€)" value={zones[z]?.transport ?? ''} onChangeText={v => setZones(p => ({ ...p, [z]: { ...p[z], transport: v } }))} clavier="decimal-pad" style={{ minWidth: 100 }} />
          </Ligne>
        ))}
        <Bouton titre="Remplir avec le barème TP Occitanie 2026" onPress={bareme} />
      </Carte>
      <Carte>
        <Titre>Paie</Titre>
        <Champ label="E-mail du comptable (récap mensuel)" value={comptable} onChangeText={setComptable} clavier="email-address" sansMajuscule />
      </Carte>
      <Carte>
        <Titre>Agences d'intérim</Titre>
        <Note>Coût intérimaire = salaire brut horaire × coefficient × heures. Indemnités et paniers ajoutés sans coefficient.</Note>
        {agences.map((a, i) => (
          <View key={i} style={{ gap: 8, borderBottomWidth: 1, borderBottomColor: C.line, paddingBottom: 10 }}>
            <Ligne style={{ alignItems: 'flex-end' }}>
              <Champ label="Agence" value={a.nom} onChangeText={v => setAgences(p => p.map((x, j) => (j === i ? { ...x, nom: v } : x)))} />
              <Champ label="Coefficient" value={a.coef} onChangeText={v => setAgences(p => p.map((x, j) => (j === i ? { ...x, coef: v } : x)))} clavier="decimal-pad" style={{ minWidth: 100 }} />
            </Ligne>
            <Ligne style={{ alignItems: 'flex-end' }}>
              <Champ label="E-mail pour les relevés d'heures" value={a.email} onChangeText={v => setAgences(p => p.map((x, j) => (j === i ? { ...x, email: v } : x)))} clavier="email-address" sansMajuscule />
              <Bouton petit type="danger" titre="Retirer" onPress={() => setAgences(p => p.filter((_, j) => j !== i))} />
            </Ligne>
          </View>
        ))}
        <Bouton titre="Ajouter une agence" onPress={() => setAgences(p => [...p, { nom: '', coef: '', email: '' }])} />
      </Carte>
      <Bouton type="principal" titre="Enregistrer les réglages" onPress={enregistrer} />
      {msg ? <Text style={{ fontSize: 15 }}>{msg}</Text> : null}
      <Carte>
        <Titre>Catalogue et compte</Titre>
        <Note>{catalogue.length} articles au catalogue Costructor. Mise à jour : voir le guide (script d'import).</Note>
        <Note>Connecté : {profil?.nom} (responsable){derniereSynchro ? ` · dernière synchro ${new Date(derniereSynchro).toLocaleString('fr-FR')}` : ''}</Note>
        <Bouton titre="Se déconnecter" onPress={deconnexion} />
        <Bouton petit titre="Politique de confidentialité" onPress={ouvrirConfidentialite} />
      </Carte>
      <Rappel admin />
      <MonMotDePasse />
    </Ecran>
  );
}
