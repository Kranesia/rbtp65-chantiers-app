import { Redirect } from 'expo-router';
import { Tabs } from 'expo-router/tabs';
import { Ionicons } from '@expo/vector-icons';
import { ActivityIndicator, View } from 'react-native';
import { useData } from '../../lib/store';
import { C } from '../../components/ui';

type NomIcone = React.ComponentProps<typeof Ionicons>['name'];
const icone = (n: NomIcone) => ({ color, size }: { color: unknown; size: number }) => <Ionicons name={n} color={typeof color === "string" ? color : undefined} size={size} />;

export default function Onglets() {
  const { pret, session } = useData();
  if (!pret) return <View style={{ flex: 1, justifyContent: 'center', backgroundColor: C.ink }}><ActivityIndicator color="#fff" /></View>;
  if (!session) return <Redirect href="/login" />;
  return (
    <Tabs screenOptions={{
      headerStyle: { backgroundColor: C.ink }, headerTintColor: '#fff', headerTitleStyle: { fontWeight: '700' },
      tabBarStyle: { backgroundColor: C.ink, borderTopColor: '#444' },
      tabBarActiveTintColor: C.acc, tabBarInactiveTintColor: '#a7a097',
    }}>
      <Tabs.Screen name="index" options={{ title: 'Saisir', tabBarIcon: icone('add-circle-outline') }} />
      <Tabs.Screen name="commandes" options={{ title: 'Commandes', headerTitle: 'Bons de commande', tabBarIcon: icone('document-text-outline') }} />
      <Tabs.Screen name="journal" options={{ title: 'Journal', tabBarIcon: icone('list-outline') }} />
      <Tabs.Screen name="recap" options={{ title: 'Récap', headerTitle: 'Récapitulatif', tabBarIcon: icone('stats-chart-outline') }} />
      <Tabs.Screen name="chantiers" options={{ title: 'Chantiers', tabBarIcon: icone('business-outline') }} />
      <Tabs.Screen name="reglages" options={{ title: 'Réglages', tabBarIcon: icone('options-outline') }} />
    </Tabs>
  );
}
