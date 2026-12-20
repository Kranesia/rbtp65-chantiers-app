// En-tête commun des écrans : fond blanc, liseré orange, logo RBTP65 à droite.
import { Image, View } from 'react-native';
import { C } from './ui';

export function LogoEntete() {
  return (
    <View style={{ paddingRight: 14 }}>
      <Image source={require('../../assets/logo.png')} style={{ width: 82, height: 38 }} resizeMode="contain" accessibilityLabel="RBTP65 Travaux publics" />
    </View>
  );
}

export const STYLE_ENTETE = {
  headerStyle: { backgroundColor: '#ffffff', borderBottomWidth: 3, borderBottomColor: C.acc },
  headerTintColor: C.ink,
  headerTitleStyle: { fontWeight: '700' as const, color: C.ink },
  headerShadowVisible: false,
  headerRight: () => <LogoEntete />,
};
