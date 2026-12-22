// Onglet « Flotte » : alertes (échéances, pannes), actions rapides et liste du parc.
import { useState } from 'react';
import { Pressable, Text, View } from 'react-native';
import { router } from 'expo-router';
import { useData } from '../../lib/store';
import { fmtDate, fmtEuro, fmtNum, today } from '../../lib/calc';
import { CATEGORIES, alertes, compteurActuel, couts, prochaineEcheance, unite } from '../../lib/flotte';
import { Bouton, C, Carte, Ecran, Ligne, Note, Titre, s } from '../../components/ui';

export default function Flotte() {
  const { flotte, journalFlotte, chantiers, profil, synchroniser, enAttente, enLigne } = useData();
  const admin = profil?.role === 'admin';
  const [sortis, setSortis] = useState(false);
  const auj = today();
  const liste = alertes(flotte, journalFlotte, auj);
  const mois = couts(journalFlotte, null, auj.slice(0, 8) + '01', auj);
  const nomChantier = (id?: string | null) => chantiers.find(c => c.id === id)?.nom;
  const actifs = flotte.filter(v => v.actif);
  const horsParc = flotte.filter(v => !v.actif);
  const action = (type: string) => router.push({ pathname: '/evenement', params: { id: 'nouveau', type } });

  return (
    <Ecran>
      <Pressable onPress={synchroniser}>
        <Text style={[s.note, !enLigne && { color: C.err }]}>{!enLigne ? `Hors ligne · ${enAttente} en attente d'envoi` : enAttente ? `${enAttente} modification(s) en attente d'envoi` : 'À jour'}</Text>
      </Pressable>

      <Ligne>
        <Bouton type="principal" titre="Faire le plein" onPress={() => action('plein')} />
        <Bouton titre="Relevé compteur" onPress={() => action('releve')} />
        <Bouton titre="Signaler une panne" type="danger" onPress={() => action('panne')} />
      </Ligne>

      {liste.length > 0 && (
        <Carte>
          <Titre>À surveiller</Titre>
          {liste.map((a, i) => (
            <Pressable key={i} onPress={() => router.push({ pathname: '/vehicule', params: { id: a.vehicule.id } })}
              style={{ flexDirection: 'row', gap: 10, alignItems: 'flex-start', paddingVertical: 6 }}>
              <View style={{ width: 10, height: 10, borderRadius: 5, marginTop: 6, backgroundColor: a.etat === 'depasse' ? C.err : C.acc }} />
              <View style={{ flex: 1 }}>
                <Text style={{ fontSize: 16, fontWeight: '700', color: C.ink }}>{a.vehicule.nom} · {a.libelle}</Text>
                <Text style={[s.note, a.etat === 'depasse' && { color: C.err }]}>{a.detail}</Text>
              </View>
            </Pressable>
          ))}
        </Carte>
      )}

      {admin && (
        <Carte style={{ gap: 6 }}>
          <Titre>Dépenses du mois</Titre>
          <Ligne style={{ gap: 18 }}>
            <View><Note>Carburant</Note><Text style={{ fontSize: 18, fontWeight: '700', color: C.ink }}>{fmtEuro(mois.carburant)}</Text><Note>{fmtNum(mois.litres, 0)} L</Note></View>
            <View><Note>Entretien et réparations</Note><Text style={{ fontSize: 18, fontWeight: '700', color: C.ink }}>{fmtEuro(mois.entretien)}</Text></View>
            <View><Note>Total HT</Note><Text style={{ fontSize: 18, fontWeight: '700', color: C.acc }}>{fmtEuro(mois.total)}</Text></View>
          </Ligne>
        </Carte>
      )}

      <Carte>
        <Ligne style={{ justifyContent: 'space-between', alignItems: 'center' }}>
          <Titre>Le parc</Titre>
          {admin && <Bouton petit titre="Ajouter" onPress={() => router.push({ pathname: '/vehicule', params: { id: 'nouveau' } })} />}
        </Ligne>
        {!actifs.length && <Note>{admin ? 'Aucun véhicule pour le moment. Ajoutez vos véhicules, camions et engins.' : 'Aucun véhicule. Le responsable ajoute le parc depuis cet écran.'}</Note>}
        {CATEGORIES.map(cat => {
          const vs = actifs.filter(v => v.categorie === cat);
          if (!vs.length) return null;
          return (
            <View key={cat}>
              <Text style={s.groupe}>{cat === 'Petit matériel' ? cat : `${cat}s`}</Text>
              {vs.map(v => {
                const c = compteurActuel(v, journalFlotte);
                const p = prochaineEcheance(v);
                const alerte = liste.find(a => a.vehicule.id === v.id);
                return (
                  <Pressable key={v.id} onPress={() => router.push({ pathname: '/vehicule', params: { id: v.id } })}
                    style={({ pressed }) => ({ paddingVertical: 10, borderBottomWidth: 1, borderBottomColor: C.line, gap: 2, opacity: pressed ? 0.6 : 1 })}>
                    <Ligne style={{ justifyContent: 'space-between', alignItems: 'center' }}>
                      <Text style={{ fontSize: 16, fontWeight: '700', color: C.ink, flexShrink: 1 }}>{v.nom}</Text>
                      {alerte && <Text style={[s.tag, { backgroundColor: alerte.etat === 'depasse' ? C.err : C.acc }]}>{alerte.etat === 'depasse' ? 'URGENT' : 'BIENTÔT'}</Text>}
                    </Ligne>
                    <Note>{[v.immat, c != null && `${fmtNum(c, 0)} ${unite(v)}`, v.conducteur, nomChantier(v.chantier_id) && `sur ${nomChantier(v.chantier_id)}`].filter(Boolean).join(' · ') || '—'}</Note>
                    {p && <Note>{p.libelle} : {fmtDate(p.date)}</Note>}
                  </Pressable>
                );
              })}
            </View>
          );
        })}
        {horsParc.length > 0 && (
          <>
            <Bouton petit titre={sortis ? 'Masquer les véhicules sortis du parc' : `Sortis du parc (${horsParc.length})`} onPress={() => setSortis(!sortis)} />
            {sortis && horsParc.map(v => (
              <Pressable key={v.id} onPress={() => router.push({ pathname: '/vehicule', params: { id: v.id } })} style={{ paddingVertical: 8 }}>
                <Text style={{ fontSize: 15, color: C.mute }}>{v.nom}{v.immat ? ` · ${v.immat}` : ''}</Text>
              </Pressable>
            ))}
          </>
        )}
      </Carte>
    </Ecran>
  );
}
