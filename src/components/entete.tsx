// En-tête commun des écrans : fond de l'application, sans trait, titre affirmé, logo RBTP65 discret à droite.
import { Image, View } from 'react-native';
import { C, F } from './ui';

export function LogoEntete() {
  return (
    <View style={{ paddingRight: 14 }}>
      <Image source={require('../../assets/logo.png')} style={{ width: 64, height: 28 }} resizeMode="contain" accessibilityLabel="RBTP65 Travaux publics" />
    </View>
  );
}

export const STYLE_ENTETE = {
  headerStyle: { backgroundColor: C.bg },
  headerTintColor: C.ink,
  headerTitleStyle: { fontFamily: F.titre, fontSize: 20, color: C.ink },
  headerShadowVisible: false,
  headerRight: () => <LogoEntete />,
};
