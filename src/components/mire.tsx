// Journée de l'équipe tracée sous une règle graduée, comme une mire de géomètre : une bande par heure.
import { Text, View } from 'react-native';
import { fmtNum } from '../lib/calc';
import type { Frise } from '../lib/frise';
import { C, F } from './ui';

export function Mire({ frise, maintenant }: { frise: Frise; maintenant?: number }) {
  const { de, a, lignes } = frise;
  const pct = (h: number) => `${((h - de) / (a - de)) * 100}%` as const;
  const heures = Array.from({ length: a - de }, (_, i) => de + i);
  const visible = maintenant != null && maintenant >= de && maintenant <= a;
  return (
    <View style={{ gap: 14 }}>
      <View accessible accessibilityLabel={`Journée de ${de} h à ${a} h`}>
        <View style={{ height: 18 }}>
          {heures.filter((h, i) => i % 2 === 0).map(h => (
            <Text key={h} style={{ position: 'absolute', left: pct(h), fontFamily: F.m, fontSize: 12, lineHeight: 15, color: C.nuitTxt }}>{h} h</Text>
          ))}
        </View>
        <View style={{ height: 10, flexDirection: 'row', backgroundColor: '#ffffff' }}>
          {heures.map((h, i) => <View key={h} style={{ flex: 1, backgroundColor: i % 2 ? '#ffffff' : C.nuitTrait }} />)}
        </View>
      </View>
      {lignes.map(l => (
        <View key={l.nom} style={{ gap: 6 }}>
          <View style={{ flexDirection: 'row', justifyContent: 'space-between', gap: 10 }}>
            <Text style={{ fontFamily: F.sb, fontSize: 15, color: l.prevu ? C.nuitTxt : '#ffffff', flexShrink: 1 }} numberOfLines={1}>{l.nom}{l.interim ? ' (intérim)' : ''}</Text>
            <Text style={{ fontFamily: l.prevu ? F.r : F.sb, fontSize: 15, color: l.prevu ? C.nuitTxt : '#ffffff', fontVariant: ['tabular-nums'] }}>{l.prevu ? 'Prévu, pas pointé' : `${fmtNum(l.heures)} h`}</Text>
          </View>
          <View style={{ height: 8, backgroundColor: C.nuitTrait }}>
            {l.plages.map((p, i) => <View key={i} style={{ position: 'absolute', top: 0, bottom: 0, left: pct(p.debut), width: `${((p.fin - p.debut) / (a - de)) * 100}%`, backgroundColor: C.acc }} />)}
            {visible ? <View style={{ position: 'absolute', top: -3, bottom: -3, left: pct(maintenant), width: 2, backgroundColor: '#ffffff' }} /> : null}
          </View>
        </View>
      ))}
    </View>
  );
}
