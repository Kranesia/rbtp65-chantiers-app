// Signature au doigt (plein écran) : tracé enregistré en chemin SVG, réutilisé tel quel dans le PDF.
import { useMemo, useRef, useState } from 'react';
import { Modal, PanResponder, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import Svg, { Path } from 'react-native-svg';
import { Bouton, C, Ligne } from './ui';

import { recadrer, type TraceSignature } from '../lib/trace';
export type { TraceSignature };

export function ApercuSignature({ trace, hauteur = 60 }: { trace: TraceSignature; hauteur?: number }) {
  const largeur = (hauteur * trace.largeur) / trace.hauteur;
  return (
    <Svg width={largeur} height={hauteur} viewBox={`0 0 ${trace.largeur} ${trace.hauteur}`}>
      <Path d={trace.chemin} stroke={C.ink} strokeWidth={3} fill="none" strokeLinecap="round" strokeLinejoin="round" />
    </Svg>
  );
}

export function PadSignature({ visible, titre, texte, onValider, onFermer }: {
  visible: boolean; titre: string; texte?: string; onValider: (t: TraceSignature) => void; onFermer: () => void;
}) {
  const [traits, setTraits] = useState<string[]>([]);
  const courant = useRef('');
  const [, rafraichir] = useState(0);
  const r = (n: number) => Math.round(n * 10) / 10;

  const pan = useMemo(() => PanResponder.create({
    onStartShouldSetPanResponder: () => true,
    onMoveShouldSetPanResponder: () => true,
    onPanResponderGrant: e => { courant.current = `M${r(e.nativeEvent.locationX)} ${r(e.nativeEvent.locationY)}`; rafraichir(x => x + 1); },
    onPanResponderMove: e => { courant.current += ` L${r(e.nativeEvent.locationX)} ${r(e.nativeEvent.locationY)}`; rafraichir(x => x + 1); },
    onPanResponderRelease: () => {
      const t = courant.current;
      // Un simple toucher devient un point visible.
      const m = t.match(/^M(-?[\d.]+) (-?[\d.]+)/);
      const trait = /L/.test(t) || !m ? t : `${t} L${Number(m[1]) + 1} ${Number(m[2]) + 1}`;
      setTraits(x => [...x, trait]); courant.current = ''; rafraichir(x => x + 1);
    },
    onPanResponderTerminationRequest: () => false,
  }), []);

  const chemin = [...traits, courant.current].filter(Boolean).join(' ');
  const fermer = () => { setTraits([]); courant.current = ''; onFermer(); };

  return (
    <Modal visible={visible} animationType="slide" onRequestClose={fermer}>
      <SafeAreaView style={{ flex: 1, backgroundColor: C.bg }}>
        <View style={{ padding: 16, gap: 6 }}>
          <Text style={{ fontSize: 20, fontWeight: '700', color: C.ink }}>{titre}</Text>
          {texte ? <Text style={{ fontSize: 15, color: C.mute }}>{texte}</Text> : null}
        </View>
        <View style={{ flex: 1, marginHorizontal: 16, backgroundColor: '#fff', borderRadius: 8, borderWidth: 2, borderColor: C.acc, overflow: 'hidden' }} {...pan.panHandlers}>
          <Svg width="100%" height="100%" pointerEvents="none">
            <Path d={chemin || 'M0 0'} stroke={C.ink} strokeWidth={3} fill="none" strokeLinecap="round" strokeLinejoin="round" />
          </Svg>
          {!chemin ? <Text pointerEvents="none" style={{ position: 'absolute', alignSelf: 'center', top: '45%', color: '#b9b2a8', fontSize: 18 }}>Signez ici avec le doigt</Text> : null}
        </View>
        <Ligne style={{ padding: 16, justifyContent: 'space-between' }}>
          <Bouton titre="Annuler" onPress={fermer} />
          <Bouton titre="Effacer" onPress={() => { setTraits([]); courant.current = ''; rafraichir(x => x + 1); }} />
          <Bouton type="principal" titre="Valider la signature" disabled={!traits.length}
            onPress={() => { onValider(recadrer(traits)); setTraits([]); }} />
        </Ligne>
      </SafeAreaView>
    </Modal>
  );
}
