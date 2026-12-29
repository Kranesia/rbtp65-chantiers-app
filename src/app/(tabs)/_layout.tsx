import { Redirect } from 'expo-router';
import { Tabs } from 'expo-router/tabs';
import { Ionicons } from '@expo/vector-icons';
import { ActivityIndicator, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useData } from '../../lib/store';
import { aValider } from '../../lib/validation';
import { C, F, useLarge, type NomIcone } from '../../components/ui';
import { STYLE_ENTETE } from '../../components/entete';

// Onglet actif : icône pleine ; au téléphone, sur une pastille orange pâle (sur ordinateur, c'est la ligne entière qui est colorée).
function IconeOnglet({ nom, color, size, focused }: { nom: NomIcone; color: unknown; size: number; focused: boolean }) {
  const large = useLarge();
  const icone = <Ionicons name={nom} color={typeof color === 'string' ? color : undefined} size={Math.min(size, 23)} />;
  if (large) return icone;
  return <View style={{ width: 54, height: 30, borderRadius: 15, alignItems: 'center', justifyContent: 'center', backgroundColor: focused ? C.accDoux : 'transparent' }}>{icone}</View>;
}
const icone = (actif: NomIcone, inactif: NomIcone) => function Icone(p: { color: unknown; size: number; focused: boolean }) {
  return <IconeOnglet nom={p.focused ? actif : inactif} {...p} />;
};

// 5 onglets (Accueil, Saisir, Chantiers, Flotte, Plus). Sur ordinateur : menu latéral.
// Conducteur : Flotte et Plus seulement.
export default function Onglets() {
  const { pret, session, profil, saisies, reglages } = useData();
  const large = useLarge();
  // Barre du bas : place pour l'icône et le libellé, plus la barre d'accueil de l'iPhone (zone sûre du bas).
  const insets = useSafeAreaInsets();
  const bas = Math.min(insets.bottom, 34);
  if (!pret) return <View style={{ flex: 1, justifyContent: 'center', backgroundColor: C.nuit }}><ActivityIndicator color="#fff" /></View>;
  if (!session) return <Redirect href="/login" />;
  const conducteur = profil?.role === 'conducteur';
  const cache = conducteur ? { href: null } : {};
  const nb = profil?.role === 'admin' && reglages.validationHeures !== false ? aValider(saisies).length : 0;
  return (
    <Tabs screenOptions={{
      ...STYLE_ENTETE,
      tabBarPosition: large ? 'left' : 'bottom',
      tabBarVariant: large ? 'material' : 'uikit',
      tabBarStyle: large
        ? { backgroundColor: C.nuit, borderRightColor: C.nuitTrait, width: 230, minWidth: 230, maxWidth: 230, paddingTop: 16 }
        : { backgroundColor: '#ffffff', borderTopColor: C.line, height: (bas ? 60 : 66) + bas, paddingTop: 6, paddingBottom: bas ? bas - 4 : 10 },
      tabBarActiveTintColor: large ? C.acc : C.accFonce,
      tabBarInactiveTintColor: large ? C.nuitTxt : '#70777c',
      tabBarLabelStyle: large ? { fontFamily: F.sb, fontSize: 14 } : { fontFamily: F.sb, fontSize: 11, lineHeight: 14, height: 15, marginTop: 2, flexShrink: 0 },
      // L'icône ne doit pas prendre toute la hauteur (sinon le libellé est écrasé).
      tabBarIconStyle: large ? undefined : { flexGrow: 0, flexShrink: 0, height: 30, width: 54 },
      tabBarItemStyle: large ? { borderRadius: 8, marginHorizontal: 8, marginVertical: 2, justifyContent: 'flex-start' } : { paddingVertical: 2, justifyContent: 'center' },
      tabBarActiveBackgroundColor: large ? 'rgba(240,135,0,0.14)' : undefined,
    }}>
      <Tabs.Screen name="index" options={{ ...cache, title: 'Accueil', tabBarIcon: icone('home', 'home-outline'), tabBarBadge: large ? undefined : nb || undefined, tabBarBadgeStyle: { backgroundColor: C.acc, color: C.accTxt, fontFamily: F.b } }} />
      <Tabs.Screen name="saisir" options={{ ...cache, title: 'Saisir', tabBarIcon: icone('add-circle', 'add-circle-outline') }} />
      <Tabs.Screen name="chantiers" options={{ ...cache, title: 'Chantiers', tabBarIcon: icone('business', 'business-outline') }} />
      <Tabs.Screen name="flotte" options={{ title: 'Flotte', headerTitle: 'Flotte et engins', tabBarIcon: icone('car', 'car-outline') }} />
      <Tabs.Screen name="plus" options={{ title: conducteur ? 'Mon compte' : 'Plus', tabBarIcon: icone(conducteur ? 'person-circle' : 'grid', conducteur ? 'person-circle-outline' : 'grid-outline') }} />
    </Tabs>
  );
}
