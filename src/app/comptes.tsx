// Gestion des accès : réservé au responsable (rôle admin). Nécessite une connexion internet.
import { useCallback, useEffect, useState } from 'react';
import { ActivityIndicator, Platform, Share, Text, View } from 'react-native';
import { STYLE_ENTETE } from '../components/entete';
import { Stack } from 'expo-router';
import { useData } from '../lib/store';
import { appelComptes, messageAcces, motDePasseProvisoire, type Compte } from '../lib/comptes';
import { Bouton, C, Carte, Champ, Ecran, Info, Ligne, Note, Segments, Titre } from '../components/ui';

type Role = 'chef' | 'conducteur' | 'admin';
const ROLES: { value: Role; label: string }[] = [{ value: 'chef', label: 'Chef de chantier' }, { value: 'conducteur', label: 'Conducteur' }, { value: 'admin', label: 'Responsable' }];
const LIBELLE: Record<Role, string> = { chef: 'Chef de chantier', conducteur: 'Conducteur (flotte)', admin: 'Responsable' };
const AIDE: Record<Role, string> = {
  admin: 'Responsable : accès complet, réglages et gestion des comptes.',
  chef: 'Chef de chantier : chantiers, saisies, journal, récap et flotte.',
  conducteur: 'Conducteur : flotte seulement. Il voit les véhicules et note les pleins, relevés et pannes. Il ne voit ni les chantiers, ni les heures, ni les prix.',
};

async function partager(texte: string) {
  if (Platform.OS === 'web') {
    const nav = navigator as Navigator & { share?: (d: { text: string }) => Promise<void> };
    if (nav.share) { await nav.share({ text: texte }).catch(() => {}); return; }
    await navigator.clipboard?.writeText(texte).catch(() => {});
    window.alert('Message copié : collez-le dans un SMS ou un e-mail.');
    return;
  }
  await Share.share({ message: texte }).catch(() => {});
}

const quand = (iso: string | null) => (iso ? new Date(iso).toLocaleString('fr-FR', { dateStyle: 'short', timeStyle: 'short' }) : 'jamais');

export default function Comptes() {
  const { profil, enLigne } = useData();
  const [comptes, setComptes] = useState<Compte[]>();
  const [charge, setCharge] = useState(false);
  const [erreur, setErreur] = useState<string>();

  const recharger = useCallback(async () => {
    setCharge(true); setErreur(undefined);
    try { setComptes((await appelComptes<{ comptes: Compte[] }>('liste')).comptes); }
    catch (e) { setErreur((e as Error).message); }
    finally { setCharge(false); }
  }, []);
  useEffect(() => { if (profil?.role === 'admin') recharger(); }, [profil?.role, recharger]);

  return (
    <>
      <Stack.Screen options={{
        headerShown: true, title: 'Comptes et accès', headerBackTitle: 'Réglages',
        ...STYLE_ENTETE,
      }} />
      {profil?.role !== 'admin' ? (
        <Ecran><Carte><Note>Page réservée au responsable.</Note></Carte></Ecran>
      ) : (
        <Ecran>
          {!enLigne ? <Info><Text style={{ color: C.err }}>Pas de réseau : la gestion des accès nécessite une connexion internet.</Text></Info> : null}
          <Ajout onCree={recharger} />
          <Carte>
            <Ligne style={{ alignItems: 'center', justifyContent: 'space-between' }}>
              <Titre>Comptes{comptes ? ` (${comptes.length})` : ''}</Titre>
              <Bouton petit titre="Actualiser" onPress={recharger} disabled={charge} />
            </Ligne>
            {charge && !comptes ? <ActivityIndicator color={C.acc} /> : null}
            {erreur ? <Text style={{ color: C.err, fontSize: 15 }}>{erreur}</Text> : null}
            {comptes?.map(c => <FicheCompte key={c.id} compte={c} onChange={recharger} />)}
            <Note>Un compte désactivé ne peut plus se connecter ni voir les données ; ses saisies restent dans l'historique.</Note>
          </Carte>
        </Ecran>
      )}
    </>
  );
}

function Ajout({ onCree }: { onCree: () => void }) {
  const [nom, setNom] = useState('');
  const [email, setEmail] = useState('');
  const [mdp, setMdp] = useState(motDePasseProvisoire);
  const [role, setRole] = useState<Role>('chef');
  const [envoi, setEnvoi] = useState(false);
  const [msg, setMsg] = useState<string>();
  const [cree, setCree] = useState<string>();

  const creer = async () => {
    if (!nom.trim() || !email.trim()) { setMsg('Indiquez le nom et l\'e-mail.'); return; }
    setEnvoi(true); setMsg(undefined);
    try {
      await appelComptes('creer', { nom: nom.trim(), email: email.trim(), motDePasse: mdp, role });
      setCree(messageAcces(nom.trim(), email.trim().toLowerCase(), mdp));
      setNom(''); setEmail(''); setMdp(motDePasseProvisoire()); setRole('chef');
      onCree();
    } catch (e) { setMsg((e as Error).message); }
    finally { setEnvoi(false); }
  };

  return (
    <Carte>
      <Titre>Ajouter un compte</Titre>
      <Champ label="Nom et prénom" value={nom} onChangeText={setNom} requis />
      <Champ label="E-mail (identifiant)" value={email} onChangeText={setEmail} clavier="email-address" sansMajuscule requis />
      <Ligne style={{ alignItems: 'flex-end' }}>
        <Champ label="Mot de passe provisoire" value={mdp} onChangeText={setMdp} sansMajuscule />
        <Bouton petit titre="Générer" onPress={() => setMdp(motDePasseProvisoire())} />
      </Ligne>
      <Segments options={ROLES} value={role} onChange={setRole} />
      <Note>{AIDE[role]}</Note>
      <Bouton type="principal" titre={envoi ? 'Création…' : 'Créer le compte'} onPress={creer} disabled={envoi} />
      {msg ? <Text style={{ color: C.err, fontSize: 15 }}>{msg}</Text> : null}
      {cree ? (
        <Info>
          <Text style={{ fontWeight: '700', marginBottom: 4 }}>Compte créé. Message à transmettre :</Text>
          <Text selectable style={{ fontSize: 14 }}>{cree}</Text>
          <View style={{ height: 8 }} />
          <Bouton titre="Envoyer les accès (SMS, mail…)" onPress={() => partager(cree)} />
        </Info>
      ) : null}
    </Carte>
  );
}

function FicheCompte({ compte: c, onChange }: { compte: Compte; onChange: () => void }) {
  const [mode, setMode] = useState<'' | 'modifier' | 'mdp' | 'desactiver'>('');
  const [nom, setNom] = useState(c.nom);
  const [role, setRole] = useState<Role>(c.role);
  const [mdp, setMdp] = useState('');
  const [envoi, setEnvoi] = useState(false);
  const [msg, setMsg] = useState<string>();
  const [nouveau, setNouveau] = useState<string>();

  const action = async (f: () => Promise<unknown>, apres?: () => void) => {
    setEnvoi(true); setMsg(undefined);
    try { await f(); apres?.(); setMode(''); onChange(); }
    catch (e) { setMsg((e as Error).message); }
    finally { setEnvoi(false); }
  };

  return (
    <View style={{ borderTopWidth: 1, borderTopColor: C.line, paddingTop: 12, gap: 8, opacity: c.actif ? 1 : 0.65 }}>
      <View>
        <Text style={{ fontSize: 17, fontWeight: '700', color: C.ink }}>
          {c.nom || c.email}{c.moi ? ' (vous)' : ''}{'  '}
          <Text style={{ fontSize: 13, color: c.role === 'admin' ? C.acc : C.mute }}>{LIBELLE[c.role] ?? c.role}</Text>
          {!c.actif ? <Text style={{ fontSize: 13, color: C.err }}>  · désactivé</Text> : null}
        </Text>
        <Text selectable style={{ color: C.mute, fontSize: 14 }}>{c.email}</Text>
        <Text style={{ color: C.mute, fontSize: 13 }}>Dernière connexion : {quand(c.derniereConnexion)}</Text>
      </View>

      {mode === '' ? (
        <Ligne>
          <Bouton petit titre="Modifier" onPress={() => { setNom(c.nom); setRole(c.role); setMode('modifier'); }} />
          <Bouton petit titre="Nouveau mot de passe" onPress={() => { setMdp(motDePasseProvisoire()); setNouveau(undefined); setMode('mdp'); }} />
          {!c.moi ? (c.actif
            ? <Bouton petit type="danger" titre="Désactiver" onPress={() => setMode('desactiver')} />
            : <Bouton petit titre="Réactiver" disabled={envoi} onPress={() => action(() => appelComptes('modifier', { id: c.id, actif: true }))} />) : null}
        </Ligne>
      ) : null}

      {mode === 'modifier' ? (
        <View style={{ gap: 8 }}>
          <Champ label="Nom et prénom" value={nom} onChangeText={setNom} />
          {!c.moi ? <Segments options={ROLES} value={role} onChange={setRole} /> : null}
          <Ligne>
            <Bouton petit type="principal" titre="Enregistrer" disabled={envoi}
              onPress={() => action(() => appelComptes('modifier', { id: c.id, nom, ...(c.moi ? {} : { role }) }))} />
            <Bouton petit titre="Annuler" onPress={() => setMode('')} />
          </Ligne>
        </View>
      ) : null}

      {mode === 'mdp' ? (
        <View style={{ gap: 8 }}>
          <Ligne style={{ alignItems: 'flex-end' }}>
            <Champ label="Nouveau mot de passe" value={mdp} onChangeText={setMdp} sansMajuscule />
            <Bouton petit titre="Générer" onPress={() => setMdp(motDePasseProvisoire())} />
          </Ligne>
          <Ligne>
            <Bouton petit type="principal" titre="Enregistrer" disabled={envoi}
              onPress={() => action(() => appelComptes('motdepasse', { id: c.id, motDePasse: mdp }), () => setNouveau(messageAcces(c.nom, c.email, mdp)))} />
            <Bouton petit titre="Annuler" onPress={() => setMode('')} />
          </Ligne>
        </View>
      ) : null}

      {mode === 'desactiver' ? (
        <Info>
          <Text>Désactiver {c.nom || c.email} ? Il ne pourra plus se connecter. Vous pourrez le réactiver plus tard.</Text>
          <View style={{ height: 6 }} />
          <Ligne>
            <Bouton petit type="danger" titre="Confirmer la désactivation" disabled={envoi}
              onPress={() => action(() => appelComptes('modifier', { id: c.id, actif: false }))} />
            <Bouton petit titre="Annuler" onPress={() => setMode('')} />
          </Ligne>
        </Info>
      ) : null}

      {nouveau ? (
        <Info>
          <Text style={{ fontWeight: '700' }}>Mot de passe changé.</Text>
          <Bouton petit titre="Envoyer les nouveaux accès" onPress={() => partager(nouveau)} />
        </Info>
      ) : null}
      {msg ? <Text style={{ color: C.err, fontSize: 15 }}>{msg}</Text> : null}
    </View>
  );
}
