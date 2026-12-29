import { useMemo, useState } from 'react';
import { Text, View } from 'react-native';
import { aValider } from '../lib/validation';
import { useData, useSelection } from '../lib/store';
import { cout, fmtEuro, fmtNum, num, ymd, type Saisie } from '../lib/calc';
import { Bouton, C, Carte, Ecran, Ligne, Note, Segments, Titre, Actions } from '../components/ui';
import { router } from 'expo-router';
import { EnTete } from '../components/commun';
import { BudgetChantier } from '../components/budget';

type Periode = 'all' | 'week' | 'month' | 'last';
function bornes(p: Periode): [string, string] {
  const d = new Date();
  if (p === 'week') { const m = new Date(d); m.setDate(d.getDate() - ((d.getDay() + 6) % 7)); return [ymd(m), '9999']; }
  if (p === 'month') return [ymd(new Date(d.getFullYear(), d.getMonth(), 1)), '9999'];
  if (p === 'last') return [ymd(new Date(d.getFullYear(), d.getMonth() - 1, 1)), ymd(new Date(d.getFullYear(), d.getMonth(), 0))];
  return ['', '9999'];
}
type Groupe = { nom: string; unite: string; q: number; c: number; paniers: number; jours: Set<string>; zones: Record<string, number>; interim: boolean };
function grouper(l: Saisie[], cle: 'salarie' | 'designation' | 'materiel', qte: 'heures' | 'qte' | 'duree'): Groupe[] {
  const m = new Map<string, Groupe>();
  for (const e of l) {
    const u = e.unite ?? e.lunite ?? 'h';
    const k = `${e[cle] ?? '—'}|${e.type === 'mo' ? '' : u}`;
    const g = m.get(k) ?? { nom: String(e[cle] ?? '—'), unite: u, q: 0, c: 0, paniers: 0, jours: new Set(), zones: {}, interim: e.statut === 'Intérimaire' };
    g.q += num(e[qte]); g.c += cout(e); if (e.panier) g.paniers++; g.jours.add(e.date);
    if (e.zone) g.zones[e.zone] = (g.zones[e.zone] ?? 0) + 1;
    m.set(k, g);
  }
  return [...m.values()].sort((a, b) => b.c - a.c || b.q - a.q);
}
function Barres({ groupes, couleur, texte }: { groupes: Groupe[]; couleur: string; texte: (g: Groupe) => string }) {
  if (!groupes.length) return <Note>Rien sur la période.</Note>;
  const max = Math.max(...groupes.map(g => g.c || g.q)) || 1;
  return (
    <View style={{ gap: 12 }}>
      {groupes.map(g => (
        <View key={g.nom + g.unite} style={{ gap: 3 }}>
          <Ligne style={{ justifyContent: 'space-between', flexWrap: 'nowrap' }}>
            <Text style={{ fontSize: 15, flexShrink: 1 }}><Text style={{ fontWeight: '700' }}>{g.nom}</Text> <Text style={{ color: C.mute }}>{texte(g)}</Text></Text>
            <Text style={{ fontSize: 15 }}>{g.c ? fmtEuro(g.c) : '—'}</Text>
          </Ligne>
          <View style={{ height: 8, backgroundColor: C.soft, borderRadius: 2 }}>
            <View style={{ height: 8, width: `${((g.c || g.q) / max) * 100}%`, backgroundColor: couleur, borderRadius: 2 }} />
          </View>
        </View>
      ))}
    </View>
  );
}

export default function Recap() {
  const { saisies } = useData();
  const { cur } = useSelection();
  const { profil } = useData();
  const [p, setP] = useState<Periode>('all');
  const nbAValider = aValider(saisies).length;
  const l = useMemo(() => { const [a, b] = bornes(p); return saisies.filter(e => (!cur || e.chantier_id === cur) && e.date >= a && e.date <= b); }, [saisies, cur, p]);
  const parType = (t: Saisie['type']) => l.filter(e => e.type === t);
  const somme = (t: Saisie['type']) => parType(t).reduce((s, e) => s + cout(e), 0);
  const heures = parType('mo').reduce((s, e) => s + num(e.heures), 0);
  const paniers = parType('mo').filter(e => e.panier).length;
  const [mo, mat, loc] = [somme('mo'), somme('mat'), somme('loc')];
  const chiffres: [string, string][] = [['Heures', `${fmtNum(heures)} h`], ['Paniers', String(paniers)], ['Main-d\'œuvre', fmtEuro(mo)], ['Matériaux', fmtEuro(mat)], ['Locations', fmtEuro(loc)]];
  return (
    <Ecran>
      <EnTete />
      <Actions actions={[
        { titre: nbAValider ? `Heures à valider (${nbAValider})` : 'Validation des heures', icone: 'checkmark-done-outline', principal: nbAValider > 0, masque: profil?.role !== 'admin', onPress: () => router.push('/validation') },
        { titre: 'Relevé intérimaires', icone: 'people-outline', detail: 'Par semaine, signé', onPress: () => router.push('/releve') },
        { titre: 'Récap paie', icone: 'wallet-outline', detail: 'Mensuel, PDF et Excel', masque: profil?.role !== 'admin', onPress: () => router.push('/paie') },
        { titre: 'Factures fournisseurs', icone: 'receipt-outline', detail: 'Contrôle des prix', masque: profil?.role !== 'admin', onPress: () => router.push('/factures') },
      ]} />
      {cur ? <BudgetChantier chantierId={cur} /> : null}
      <Segments value={p} onChange={setP} options={[{ value: 'all', label: 'Tout' }, { value: 'week', label: 'Semaine' }, { value: 'month', label: 'Mois' }, { value: 'last', label: 'M-1' }]} />
      <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 1, backgroundColor: C.line, borderRadius: 8, overflow: 'hidden', borderWidth: 1, borderColor: C.line }}>
        {chiffres.map(([a, b]) => (
          <View key={a} style={{ backgroundColor: C.panel, padding: 12, flexBasis: '49.5%', flexGrow: 1 }}>
            <Text style={{ fontSize: 14, color: C.mute }}>{a}</Text>
            <Text style={{ fontSize: 24, fontWeight: '700' }}>{b}</Text>
          </View>
        ))}
        <View style={{ backgroundColor: C.ink, padding: 12, flexBasis: '49.5%', flexGrow: 1 }}>
          <Text style={{ fontSize: 14, color: '#cfc8bf' }}>Total HT</Text>
          <Text style={{ fontSize: 24, fontWeight: '700', color: '#fff' }}>{fmtEuro(mo + mat + loc)}</Text>
        </View>
      </View>
      <Carte>
        <Titre>Heures par personne</Titre>
        <Barres groupes={grouper(parType('mo'), 'salarie', 'heures').sort((a, b) => b.q - a.q)} couleur={C.ink}
          texte={g => [`${g.interim ? 'intérim · ' : ''}${fmtNum(g.q)} h sur ${g.jours.size} j`, g.paniers ? `${g.paniers} panier${g.paniers > 1 ? 's' : ''}` : '',
            Object.entries(g.zones).map(([z, n]) => `${z === 'GD' ? 'GD' : 'zone ' + z} ×${n}`).join(', ')].filter(Boolean).join(' · ')} />
      </Carte>
      <Carte>
        <Titre>Locations d'engins</Titre>
        <Barres groupes={grouper(parType('loc'), 'materiel', 'duree')} couleur={C.acc} texte={g => `${fmtNum(g.q)} ${g.unite}`} />
      </Carte>
      <Carte>
        <Titre>Matériaux et fournitures</Titre>
        <Barres groupes={grouper(parType('mat'), 'designation', 'qte')} couleur={C.brun} texte={g => `${fmtNum(g.q)} ${g.unite}`} />
      </Carte>
    </Ecran>
  );
}
