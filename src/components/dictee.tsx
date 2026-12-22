// Dictée vocale (application iPhone / Android) : on utilise le micro du clavier du téléphone,
// qui marche dans tous les champs et sans réseau sur les téléphones récents.
import { useState } from 'react';
import { Text, View } from 'react-native';
import { Bouton, C } from './ui';

export { ajouterTexte, phrase } from './dictee-texte';

export function BoutonDictee(_: { valeur: string; onChange: (v: string) => void }) {
  const [aide, setAide] = useState(false);
  return (
    <View style={{ gap: 4, alignItems: 'flex-start' }}>
      <Bouton petit titre="🎤 Dicter" onPress={() => setAide(x => !x)} />
      {aide ? <Text style={{ fontSize: 13, color: C.mute }}>Touchez le champ, puis le micro 🎤 en bas du clavier : parlez, le texte s'écrit tout seul. Touchez à nouveau le micro pour arrêter.</Text> : null}
    </View>
  );
}
