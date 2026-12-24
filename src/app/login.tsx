import { useState } from 'react';
import { Image, KeyboardAvoidingView, Platform, ScrollView, Text, View } from 'react-native';
import { Redirect, useLocalSearchParams, type Href } from 'expo-router';
import { SafeAreaView } from 'react-native-safe-area-context';
import { ouvrirConfidentialite } from '../lib/liens';
import { supabase, configured } from '../lib/supabase';
import { useData } from '../lib/store';
import { Bouton, C, Champ, F, Info, s } from '../components/ui';

export default function Connexion() {
  const { session, pret } = useData();
  const { retour } = useLocalSearchParams<{ retour?: string }>();
  const [email, setEmail] = useState('');
  const [mdp, setMdp] = useState('');
  const [msg, setMsg] = useState<{ texte: string; ok?: boolean }>();
  const [attente, setAttente] = useState(false);
  // Retour à la page demandée (ex. fiche d'un article ouverte par le QR code d'une étiquette).
  if (pret && session) return <Redirect href={(retour && retour.startsWith('/') ? retour : '/') as Href} />;

  const connecter = async () => {
    setAttente(true); setMsg(undefined);
    const { error } = await supabase.auth.signInWithPassword({ email: email.trim(), password: mdp });
    setAttente(false);
    if (error) setMsg({ texte: error.message === 'Invalid login credentials' ? 'E-mail ou mot de passe incorrect.' : 'Connexion impossible : vérifiez le réseau.' });
  };
  const oubli = async () => {
    if (!email.trim()) { setMsg({ texte: 'Indiquez votre e-mail, puis touchez « Mot de passe oublié ».' }); return; }
    const { error } = await supabase.auth.resetPasswordForEmail(email.trim());
    setMsg(error ? { texte: 'Envoi impossible pour le moment.' } : { texte: 'Un e-mail de réinitialisation vous a été envoyé.', ok: true });
  };

  return (
    <SafeAreaView style={{ flex: 1, backgroundColor: C.nuit }}>
      <KeyboardAvoidingView style={{ flex: 1 }} behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
        <ScrollView contentContainerStyle={{ flexGrow: 1, justifyContent: 'center', padding: 20 }} keyboardShouldPersistTaps="handled">
          <View style={{ width: '100%', maxWidth: 420, alignSelf: 'center', gap: 18 }}>
            <View style={[s.carte, { padding: 0, overflow: 'hidden', gap: 0 }]}>
              <View style={{ backgroundColor: '#fff', alignItems: 'center', paddingTop: 26, paddingBottom: 18, borderBottomWidth: 3, borderBottomColor: C.acc }}>
                <Image source={require('../../assets/logo.png')} accessibilityLabel="RBTP65 Travaux publics" style={{ width: 220, height: 100 }} resizeMode="contain" />
              </View>
              <View style={{ padding: 22, gap: 14 }}>
                <View style={{ gap: 4 }}>
                  <Text style={{ fontFamily: F.titre, fontSize: 24, color: C.ink, letterSpacing: -0.3 }}>Connexion</Text>
                  <Text style={{ fontFamily: F.r, fontSize: 14.5, color: C.mute }}>Suivi de chantier : heures, rapports, achats et flotte.</Text>
                </View>
                {!configured && <Info ton="danger"><Text style={{ fontFamily: F.r, color: C.err }}>Application non configurée : renseignez EXPO_PUBLIC_SUPABASE_URL et EXPO_PUBLIC_SUPABASE_ANON_KEY.</Text></Info>}
                <Champ label="E-mail" value={email} onChangeText={setEmail} clavier="email-address" sansMajuscule placeholder="prenom.nom@rbtp65.fr" />
                <Champ label="Mot de passe" value={mdp} onChangeText={setMdp} secret onBlur={() => {}} />
                {msg ? <Info ton={msg.ok ? 'ok' : 'danger'}><Text style={{ fontFamily: F.m, fontSize: 14.5, color: msg.ok ? C.ok : C.err }}>{msg.texte}</Text></Info> : null}
                <Bouton type="principal" icone="log-in-outline" titre={attente ? 'Connexion…' : 'Se connecter'} onPress={connecter} disabled={attente || !email || !mdp} />
                <Bouton type="discret" titre="Mot de passe oublié ?" onPress={oubli} />
              </View>
            </View>
            <View style={{ alignItems: 'center', gap: 6 }}>
              <Text style={{ fontFamily: F.r, fontSize: 13.5, color: '#b8b2aa', textAlign: 'center' }}>Les comptes sont créés par le responsable de l'entreprise.</Text>
              <Text accessibilityRole="link" onPress={ouvrirConfidentialite} style={{ fontFamily: F.m, fontSize: 13.5, color: '#d8d2ca', textDecorationLine: 'underline' }}>Politique de confidentialité</Text>
            </View>
          </View>
        </ScrollView>
      </KeyboardAvoidingView>
    </SafeAreaView>
  );
}
