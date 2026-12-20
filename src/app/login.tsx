import { useState } from 'react';
import { Image, Text, View } from 'react-native';
import { ouvrirConfidentialite } from '../lib/liens';
import { Redirect } from 'expo-router';
import { SafeAreaView } from 'react-native-safe-area-context';
import { supabase, configured } from '../lib/supabase';
import { useData } from '../lib/store';
import { Bouton, C, Carte, Champ, Ecran, Note } from '../components/ui';

export default function Connexion() {
  const { session, pret } = useData();
  const [email, setEmail] = useState('');
  const [mdp, setMdp] = useState('');
  const [msg, setMsg] = useState<string>();
  const [attente, setAttente] = useState(false);
  if (pret && session) return <Redirect href="/" />;

  const connecter = async () => {
    setAttente(true); setMsg(undefined);
    const { error } = await supabase.auth.signInWithPassword({ email: email.trim(), password: mdp });
    setAttente(false);
    if (error) setMsg(error.message === 'Invalid login credentials' ? 'E-mail ou mot de passe incorrect.' : 'Connexion impossible : vérifiez le réseau.');
  };
  const oubli = async () => {
    if (!email.trim()) { setMsg('Indiquez votre e-mail, puis touchez « Mot de passe oublié ».'); return; }
    const { error } = await supabase.auth.resetPasswordForEmail(email.trim());
    setMsg(error ? 'Envoi impossible pour le moment.' : 'Un e-mail de réinitialisation vous a été envoyé.');
  };

  return (
    <SafeAreaView style={{ flex: 1, backgroundColor: C.ink }}>
      <View style={{ backgroundColor: '#fff', paddingHorizontal: 24, paddingTop: 28, paddingBottom: 18, alignItems: 'center' }}>
        <Image source={require('../../assets/logo.png')} accessibilityLabel="RBTP65 Travaux publics"
          style={{ width: 280, height: 130 }} resizeMode="contain" />
      </View>
      <View style={{ padding: 20, paddingBottom: 8 }}>
        <Text style={{ color: '#fff', fontSize: 28, fontWeight: '700' }}>Suivi de chantiers</Text>
        <Text style={{ color: '#cfc8bf', fontSize: 16, marginTop: 6 }}>Matériaux, heures, locations</Text>
      </View>
      <Ecran>
        <Carte>
          {!configured && <Note>Application non configurée : renseignez EXPO_PUBLIC_SUPABASE_URL et EXPO_PUBLIC_SUPABASE_ANON_KEY.</Note>}
          <Champ label="E-mail" value={email} onChangeText={setEmail} clavier="email-address" />
          <Champ label="Mot de passe" value={mdp} onChangeText={setMdp} />
          {msg ? <Text style={{ color: C.err, fontSize: 15 }}>{msg}</Text> : null}
          <Bouton type="principal" titre={attente ? 'Connexion…' : 'Se connecter'} onPress={connecter} disabled={attente || !email || !mdp} />
          <Bouton titre="Mot de passe oublié" onPress={oubli} />
          <Note>Les comptes sont créés par le responsable de l'entreprise.</Note>
          <Text accessibilityRole="link" onPress={ouvrirConfidentialite} style={{ color: C.mute, fontSize: 14, textDecorationLine: 'underline' }}>Politique de confidentialité</Text>
        </Carte>
      </Ecran>
    </SafeAreaView>
  );
}
