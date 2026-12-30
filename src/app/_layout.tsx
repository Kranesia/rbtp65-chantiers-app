import { useEffect } from 'react';
import { Text, View } from 'react-native';
import { Stack, router, type ErrorBoundaryProps } from 'expo-router';
import { Ionicons } from '@expo/vector-icons';
import { ecouterErreursGlobales, signalerErreur } from '../lib/erreurs';
import { StatusBar } from 'expo-status-bar';
import { SafeAreaProvider } from 'react-native-safe-area-context';
import { useFonts, Archivo_400Regular, Archivo_500Medium, Archivo_600SemiBold, Archivo_700Bold, Archivo_800ExtraBold } from '@expo-google-fonts/archivo';
import { DataProvider, SelectionProvider } from '../lib/store';
import { Bouton, C, ToastProvider } from '../components/ui';
import { STYLE_ENTETE } from '../components/entete';
import { MenuLateral } from '../components/menu-lateral';

// Écrans secondaires (ouverts depuis l'accueil ou « Plus ») : en-tête avec retour.
const PAGES: Record<string, string> = { commandes: 'Bons de commande', journal: 'Journal des saisies', recap: 'Récapitulatif', reglages: 'Réglages' };

ecouterErreursGlobales();

// Un écran plante : au lieu d'une page blanche, un message, « Réessayer », et l'erreur est envoyée au journal.
export function ErrorBoundary({ error, retry }: ErrorBoundaryProps) {
  useEffect(() => { signalerErreur(error); }, [error]);
  return (
    <View style={{ flex: 1, backgroundColor: C.bg, alignItems: 'center', justifyContent: 'center', padding: 24, gap: 14 }}>
      <View style={{ width: 64, height: 64, borderRadius: 32, backgroundColor: C.accDoux, alignItems: 'center', justifyContent: 'center' }}>
        <Ionicons name="construct-outline" size={32} color={C.accFonce} />
      </View>
      <Text style={{ fontSize: 20, fontWeight: '700', color: C.ink, textAlign: 'center' }}>Un souci sur cet écran</Text>
      <Text style={{ fontSize: 15, color: C.mute, textAlign: 'center', maxWidth: 420 }}>
        L'erreur a été envoyée automatiquement pour être corrigée. Vos saisies déjà enregistrées ne sont pas perdues.
      </Text>
      <View style={{ flexDirection: 'row', gap: 10, flexWrap: 'wrap', justifyContent: 'center' }}>
        <Bouton type="principal" icone="refresh" titre="Réessayer" onPress={retry} />
        <Bouton icone="home-outline" titre="Accueil" onPress={() => { router.replace('/'); retry(); }} />
      </View>
      <Text style={{ fontSize: 12, color: C.faible, textAlign: 'center', maxWidth: 420 }} numberOfLines={3}>{error.message}</Text>
    </View>
  );
}

export default function Racine() {
  // Polices de la marque (comme la plaquette) ; l'appli s'affiche avec la police du système en attendant.
  useFonts({ Archivo_400Regular, Archivo_500Medium, Archivo_600SemiBold, Archivo_700Bold, Archivo_800ExtraBold });
  return (
    <SafeAreaProvider>
      <DataProvider>
        <SelectionProvider>
          <ToastProvider>
            <StatusBar style="dark" />
            <View style={{ flex: 1, flexDirection: 'row' }}>
              <MenuLateral />
              <View style={{ flex: 1, minWidth: 0 }}>
                <Stack screenOptions={{ headerShown: false }}>
                  {Object.entries(PAGES).map(([name, title]) => (
                    <Stack.Screen key={name} name={name} options={{ headerShown: true, title, headerBackTitle: 'Retour', ...STYLE_ENTETE }} />
                  ))}
                </Stack>
              </View>
            </View>
          </ToastProvider>
        </SelectionProvider>
      </DataProvider>
    </SafeAreaProvider>
  );
}
