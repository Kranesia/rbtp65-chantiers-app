import { Redirect } from 'expo-router';
import { Tabs } from 'expo-router/tabs';
import { Ionicons } from '@expo/vector-icons';
import { ActivityIndicator, View } from 'react-native';
import { useData } from '../../lib/store';
import { C } from '../../components/ui';
import { STYLE_ENTETE } from '../../components/entete';

type NomIcone = React.ComponentProps<typeof Ionicons>['name'];
const icone = (n: NomIcone) => ({ color, size }: { color: unknown; size: number }) => <Ionicons name={n} color={typeof color === "string" ? color : undefined} size={size} />;

export default function Onglets() {
  const { pret, session, profil } = useData();
  // Conducteur : onglets Flotte et Compte seulement.
  const cache = profil?.role === 'conducteur' ? { href: null } : {};
  if (!pret) return <View style={{ flex: 1, justifyContent: 'center', backgroundColor: C.ink }}><ActivityIndicator color="#fff" /></View>;
  if (!session) return <Redirect href="/login" />;
  return (
    <Tabs screenOptions={{
      ...STYLE_ENTETE,
      tabBarStyle: { backgroundColor: C.ink, borderTopColor: '#444' },
      tabBarActiveTintColor: C.acc, tabBarInactiveTintColor: '#a7a097',
      tabBarLabelStyle: { fontSize: 10, letterSpacing: -0.3 },
      tabBarItemStyle: { paddingHorizontal: 0 },
    }}>
      <Tabs.Screen name="index" options={{ ...cache, title: 'Saisir', tabBarIcon: icone('add-circle-outline') }} />
      <Tabs.Screen name="commandes" options={{ ...cache, title: 'Achats', headerTitle: 'Bons de commande', tabBarIcon: icone('document-text-outline') }} />
      <Tabs.Screen name="journal" options={{ ...cache, title: 'Journal', tabBarIcon: icone('list-outline') }} />
      <Tabs.Screen name="recap" options={{ ...cache, title: 'Récap', headerTitle: 'Récapitulatif', tabBarIcon: icone('stats-chart-outline') }} />
      <Tabs.Screen name="flotte" options={{ title: 'Flotte', headerTitle: 'Flotte et engins', tabBarIcon: icone('car-outline') }} />
      <Tabs.Screen name="chantiers" options={{ ...cache, title: 'Chantiers', tabBarIcon: icone('business-outline') }} />
      <Tabs.Screen name="reglages" options={{ title: profil?.role === 'conducteur' ? 'Mon compte' : 'Réglages', tabBarIcon: icone('options-outline') }} />
    </Tabs>
  );
}
