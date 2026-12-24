import { Stack } from 'expo-router';
import { StatusBar } from 'expo-status-bar';
import { SafeAreaProvider } from 'react-native-safe-area-context';
import { useFonts, Inter_400Regular, Inter_500Medium, Inter_600SemiBold, Inter_700Bold } from '@expo-google-fonts/inter';
import { Archivo_600SemiBold, Archivo_700Bold, Archivo_800ExtraBold } from '@expo-google-fonts/archivo';
import { DataProvider, SelectionProvider } from '../lib/store';
import { ToastProvider } from '../components/ui';
import { STYLE_ENTETE } from '../components/entete';

// Écrans secondaires (ouverts depuis l'accueil ou « Plus ») : en-tête avec retour.
const PAGES: Record<string, string> = { commandes: 'Bons de commande', journal: 'Journal des saisies', recap: 'Récapitulatif', reglages: 'Réglages' };

export default function Racine() {
  // Polices de la marque (comme la plaquette) ; l'appli s'affiche avec la police du système en attendant.
  useFonts({ Inter_400Regular, Inter_500Medium, Inter_600SemiBold, Inter_700Bold, Archivo_600SemiBold, Archivo_700Bold, Archivo_800ExtraBold });
  return (
    <SafeAreaProvider>
      <DataProvider>
        <SelectionProvider>
          <ToastProvider>
            <StatusBar style="dark" />
            <Stack screenOptions={{ headerShown: false }}>
              {Object.entries(PAGES).map(([name, title]) => (
                <Stack.Screen key={name} name={name} options={{ headerShown: true, title, headerBackTitle: 'Retour', ...STYLE_ENTETE }} />
              ))}
            </Stack>
          </ToastProvider>
        </SelectionProvider>
      </DataProvider>
    </SafeAreaProvider>
  );
}
