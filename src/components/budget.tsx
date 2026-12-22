// Carte « Budget prévu / réel » d'un chantier, d'après son devis Costructor.
import { Text, View } from 'react-native';
import { useData } from '../lib/store';
import { comparer } from '../lib/budget';
import { fmtEuro, fmtNum } from '../lib/calc';
import { C, Carte, Choix, Info, Ligne, Note, Titre } from './ui';

const pct = (x: number | null) => (x == null ? '—' : `${Math.round(x * 100)} %`);
const couleur = (x: number | null) => (x == null ? C.mute : x > 1 ? C.err : x > 0.9 ? '#b86400' : '#2e7d32');
const TITRES: Record<string, string> = { workforce: 'Main-d\'œuvre', material: 'Engins', supply: 'Fournitures', subcontract: 'Sous-traitance', autre: 'Divers' };

export function BudgetChantier({ chantierId }: { chantierId: string }) {
  const { chantiers, devis, saisies, enregistrerChantier, profil } = useData();
  const chantier = chantiers.find(c => c.id === chantierId);
  if (!chantier) return null;
  const d = devis.find(x => x.id === chantier.devis_id);
  const admin = profil?.role === 'admin';

  const choix = admin ? (
    <Choix label="Devis Costructor du chantier" value={chantier.devis_id ?? ''} recherche placeholder="Choisir le devis"
      options={[{ value: '', label: 'Aucun devis' }, ...devis.map(x => ({ value: x.id, label: `${x.numero} – ${x.client ?? ''}`, detail: `${x.objet ?? ''} · ${fmtEuro(Number(x.montant_ht) || 0)} HT` }))]}
      onChange={v => enregistrerChantier({ ...chantier, devis_id: v || null })} />
  ) : null;

  if (!d) return (
    <Carte>
      <Titre>Budget prévu / réel</Titre>
      <Note>{admin ? 'Choisissez le devis accepté de ce chantier pour comparer le prévu et le réel.' : 'Aucun devis relié à ce chantier.'}</Note>
      {choix}
    </Carte>
  );
  if (!d.budget) return (
    <Carte>
      <Titre>Budget prévu / réel</Titre>
      <Note>Devis {d.numero} relié. Le détail du budget est récupéré dans Costructor à la prochaine synchronisation (6 h, 12 h ou 17 h).</Note>
      {choix}
    </Carte>
  );

  const c = comparer(d.budget, saisies.filter(s => s.chantier_id === chantierId), Number(d.montant_ht) || 0);
  const groupes = ['workforce', 'material', 'supply', 'subcontract', 'autre'].map(t => [t, c.lignes.filter(l => l.type === t)] as const).filter(([, l]) => l.length);

  return (
    <Carte>
      <Titre>Budget prévu / réel</Titre>
      <Note>Devis {d.numero} · {d.client} · prix d'achat HT</Note>
      <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>
        {[
          ['Vente HT (devis)', fmtEuro(c.venteHT), C.ink],
          ['Coût prévu', fmtEuro(c.coutPrevu), C.ink],
          ['Dépensé', `${fmtEuro(c.coutReel)} · ${pct(c.consomme)}`, couleur(c.consomme)],
          ['Marge projetée', `${fmtEuro(c.margeProjetee)} (devis : ${fmtEuro(c.margePrevue)})`, c.margeProjetee < c.margePrevue ? (c.margeProjetee < 0 ? C.err : '#b86400') : '#2e7d32'],
        ].map(([a, b, col]) => (
          <View key={a} style={{ flexGrow: 1, minWidth: 140, backgroundColor: C.soft, borderRadius: 6, padding: 10 }}>
            <Text style={{ fontSize: 13, color: C.mute }}>{a}</Text>
            <Text style={{ fontSize: 17, fontWeight: '700', color: col }}>{b}</Text>
          </View>
        ))}
      </View>
      <Note>Marge projetée : chaque poste est compté au prévu tant qu'il n'est pas dépassé, au réel s'il l'est, plus les dépenses hors devis.</Note>
      {c.heuresPrevues ? (
        <Info><Text style={{ fontSize: 15 }}>Heures : <Text style={{ fontWeight: '700', color: couleur(c.heuresReelles / c.heuresPrevues) }}>{fmtNum(c.heuresReelles)} h</Text> sur {fmtNum(c.heuresPrevues)} h prévues ({pct(c.heuresReelles / c.heuresPrevues)})</Text></Info>
      ) : null}
      {groupes.map(([t, lignes]) => (
        <View key={t} style={{ gap: 10 }}>
          <Text style={{ fontSize: 15, fontWeight: '700', color: C.acc }}>{TITRES[t]}</Text>
          {lignes.map(l => (
            <View key={l.cle} style={{ gap: 3 }}>
              <Ligne style={{ justifyContent: 'space-between', flexWrap: 'nowrap' }}>
                <Text style={{ fontSize: 15, flexShrink: 1 }} numberOfLines={2}>{l.nom}</Text>
                <Text style={{ fontSize: 14, fontWeight: '700', color: couleur(l.avancement) }}>{pct(l.avancement)}</Text>
              </Ligne>
              <Text style={{ fontSize: 13, color: C.mute }}>
                {fmtNum(l.qteReelle)} / {fmtNum(l.qtePrevue)} {l.unite} · {fmtEuro(l.coutReel)} / {fmtEuro(l.coutPrevu)}
              </Text>
              <View style={{ height: 7, backgroundColor: C.soft, borderRadius: 2 }}>
                <View style={{ height: 7, width: `${Math.min(100, (l.avancement ?? 0) * 100)}%`, backgroundColor: couleur(l.avancement), borderRadius: 2 }} />
              </View>
            </View>
          ))}
        </View>
      ))}
      {c.horsDevis.length ? (
        <View style={{ gap: 4 }}>
          <Text style={{ fontSize: 15, fontWeight: '700', color: C.err }}>Hors devis ({fmtEuro(c.horsDevis.reduce((a, h) => a + h.coutReel, 0))})</Text>
          {c.horsDevis.map((h, i) => <Text key={i} style={{ fontSize: 14 }}>{h.nom} · {h.quantite} · {fmtEuro(h.coutReel)}</Text>)}
          <Note>Saisies sans poste correspondant dans le devis (article différent, ou travaux supplémentaires).</Note>
        </View>
      ) : null}
      {choix}
    </Carte>
  );
}
