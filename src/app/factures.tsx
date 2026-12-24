// Contrôle des factures fournisseurs (responsable) : facturé dans Costructor face aux commandes et livraisons de l'appli.
import { useMemo, useState } from 'react';
import { Linking, Pressable, Text, View } from 'react-native';
import { Stack } from 'expo-router';
import { STYLE_ENTETE } from '../components/entete';
import { useData } from '../lib/store';
import { cout, fmtDate, fmtEuro, today } from '../lib/calc';
import { controleFactures, type LigneControle } from '../lib/controle';
import { Bouton, C, Carte, Ecran, Info, Ligne, Note, Segments, Titre, s } from '../components/ui';

const COULEUR: Record<LigneControle['etat'], string> = { doublon: C.err, ecart: C.err, sans_trace: C.acc, non_facture: C.acc, ok: '#2e7d32' };
const LIBELLE: Record<LigneControle['etat'], string> = { doublon: 'DOUBLON ?', ecart: 'ÉCART', sans_trace: 'SANS TRACE', non_facture: 'NON FACTURÉ', ok: 'OK' };
const NOMS_MOIS = ['janvier', 'février', 'mars', 'avril', 'mai', 'juin', 'juillet', 'août', 'septembre', 'octobre', 'novembre', 'décembre'];
const moisFr = (m: string) => `${NOMS_MOIS[Number(m.slice(5, 7)) - 1]} ${m.slice(0, 4)}`;

export default function EcranFactures() {
  const { factures, commandes, saisies, fournisseurs, chantiers, profil, stockMouvements, stockArticles } = useData();
  const [filtre, setFiltre] = useState<'pb' | 'tout'>('pb');
  const [ouvert, setOuvert] = useState<string>();
  const lignes = useMemo(() => controleFactures(factures, commandes, saisies, fournisseurs.map(f => ({ id: f.id ?? '', nom: f.nom })), today(), undefined, undefined, stockMouvements), [factures, commandes, saisies, fournisseurs, stockMouvements]);
  const visibles = filtre === 'pb' ? lignes.filter(l => l.etat !== 'ok') : lignes;
  const mois = [...new Set(visibles.map(l => l.mois))];
  const nomChantier = (id: string | null) => chantiers.find(c => c.id === id)?.nom ?? '—';

  if (profil?.role !== 'admin') return <Ecran><Carte><Note>Page réservée au responsable.</Note></Carte></Ecran>;

  return (
    <>
      <Stack.Screen options={{ headerShown: true, title: 'Contrôle des factures', headerBackTitle: 'Retour', ...STYLE_ENTETE }} />
      <Ecran>
        <Info>
          <Text style={{ fontSize: 15, color: C.ink }}>Pour chaque fournisseur et chaque mois : le montant facturé dans Costructor face à ce que l'application attendait (livraisons et locations saisies, bons de commande pas encore livrés).</Text>
          <Text style={s.note}>Costructor ne transmet que le total des factures, pas leurs lignes : un écart dit où regarder, pas quelle ligne est fausse. Factures des 6 derniers mois, mises à jour à chaque synchronisation.</Text>
        </Info>
        <Segments value={filtre} onChange={setFiltre} options={[{ value: 'pb', label: `À regarder (${lignes.filter(l => l.etat !== 'ok').length})` }, { value: 'tout', label: 'Tout' }]} />
        {!factures.length ? <Carte><Note>Aucune facture reçue pour le moment : elles arrivent avec la prochaine synchronisation Costructor.</Note></Carte> : null}
        {factures.length > 0 && !visibles.length ? <Carte><Note>Rien à signaler.</Note></Carte> : null}

        {mois.map(m => (
          <Carte key={m} style={{ gap: 4 }}>
            <Titre>{moisFr(m)}</Titre>
            {visibles.filter(l => l.mois === m).map(l => {
              const k = `${l.cle}|${l.mois}`;
              return (
                <View key={k} style={{ borderTopWidth: 1, borderTopColor: C.line, paddingTop: 8, paddingBottom: 4, gap: 4 }}>
                  <Pressable onPress={() => setOuvert(ouvert === k ? undefined : k)} style={{ gap: 3 }}>
                    <Ligne style={{ justifyContent: 'space-between', alignItems: 'center' }}>
                      <Text style={{ fontSize: 16, fontWeight: '700', color: C.ink, flexShrink: 1 }}>{l.fournisseur}</Text>
                      <Text style={[s.tag, { backgroundColor: COULEUR[l.etat] }]}>{LIBELLE[l.etat]}</Text>
                    </Ligne>
                    <Text style={{ fontSize: 14, color: C.ink }}>Facturé {fmtEuro(l.facture)} · attendu {fmtEuro(l.attendu)}{l.ecart ? ` · écart ${l.ecart > 0 ? '+' : ''}${fmtEuro(l.ecart)}` : ''}</Text>
                    <Text style={[s.note, { color: l.etat === 'ok' ? C.mute : COULEUR[l.etat] }]}>{l.message}</Text>
                    <Text style={s.note}>{ouvert === k ? 'Masquer le détail ▲' : 'Voir le détail ▼'}</Text>
                  </Pressable>
                  {ouvert === k && (
                    <View style={{ gap: 6, paddingLeft: 8, borderLeftWidth: 3, borderLeftColor: C.soft }}>
                      <Text style={s.groupe}>Factures ({l.factures.length})</Text>
                      {!l.factures.length ? <Note>Aucune.</Note> : l.factures.map(f => (
                        <Ligne key={f.id} style={{ justifyContent: 'space-between', alignItems: 'center' }}>
                          <Text style={{ fontSize: 14, color: C.ink, flexShrink: 1 }}>{f.type === 'credit' ? 'Avoir' : 'Facture'} {f.numero ?? ''} du {fmtDate(f.date)} · {fmtEuro(f.ht)} HT{f.doublon ? ' · doublon ?' : ''}</Text>
                          {f.url ? <Bouton petit titre="Ouvrir" onPress={() => Linking.openURL(f.url!)} /> : null}
                        </Ligne>
                      ))}
                      <Text style={s.groupe}>Livraisons et locations saisies ({l.saisies.length})</Text>
                      {!l.saisies.length ? <Note>Aucune.</Note> : l.saisies.map(x => (
                        <Text key={x.id} style={{ fontSize: 14, color: C.ink }}>{fmtDate(x.date)} · {x.type === 'mat' ? `${x.designation} ${x.qte ?? ''} ${x.unite ?? ''}` : `${x.materiel} ${x.duree ?? ''} ${x.lunite ?? ''}`}{x.bon ? ` · BL ${x.bon}` : ''} · {fmtEuro(cout(x))} · {nomChantier(x.chantier_id)}</Text>
                      ))}
                      {l.entrees.length ? <Text style={s.groupe}>Entrées au dépôt ({l.entrees.length})</Text> : null}
                      {l.entrees.map(m => {
                        const a = stockArticles.find(x => x.id === m.article_id);
                        return <Text key={m.id} style={{ fontSize: 14, color: C.ink }}>{fmtDate(m.date)} · {a?.nom ?? '?'} {m.qte} {a?.unite ?? ''}{m.bon ? ` · ${m.bon}` : ''} · {fmtEuro(m.qte * (m.pu ?? 0))}</Text>;
                      })}
                      <Text style={s.groupe}>Bons de commande ({l.commandes.length})</Text>
                      {!l.commandes.length ? <Note>Aucun.</Note> : l.commandes.map(c => (
                        <Text key={c.id} style={{ fontSize: 14, color: C.ink }}>{c.numero} du {fmtDate(c.date)} · {c.statut}{c.saisiesCreees ? ' (déjà compté dans les livraisons)' : ''} · {nomChantier(c.chantier_id)}</Text>
                      ))}
                    </View>
                  )}
                </View>
              );
            })}
          </Carte>
        ))}
      </Ecran>
    </>
  );
}
