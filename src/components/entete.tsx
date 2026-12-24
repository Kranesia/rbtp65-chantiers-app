// En-tête commun des écrans : fond blanc, fin liseré orange, logo RBTP65 à droite.
import { Image, View } from 'react-native';
import { C, F } from './ui';

export function LogoEntete() {
  return (
    <View style={{ paddingRight: 14 }}>
      <Image source={require('../../assets/logo.png')} style={{ width: 76, height: 34 }} resizeMode="contain" accessibilityLabel="RBTP65 Travaux publics" />
    </View>
  );
}

export const STYLE_ENTETE = {
  headerStyle: { backgroundColor: '#ffffff', borderBottomWidth: 2, borderBottomColor: C.acc },
  headerTintColor: C.ink,
  headerTitleStyle: { fontFamily: F.titre, fontSize: 18, color: C.ink },
  headerShadowVisible: false,
  headerRight: () => <LogoEntete />,
};
