// Onglet « Flotte » : alertes (échéances, pannes), actions rapides et liste du parc.
import { useState } from 'react';
import { Pressable, Text, View } from 'react-native';
import { router } from 'expo-router';
import { useData } from '../../lib/store';
import { fmtDate, fmtEuro, fmtNum, today } from '../../lib/calc';
import { CATEGORIES, alertes, compteurActuel, couts, prochaineEcheance, rentabilite, unite } from '../../lib/flotte';
import { genererPdfFlotte, libelleMoisFlotte, nomFichierFlotte } from '../../lib/flotte-pdf';
import { partagerPdf } from '../../lib/partage';
import { Bouton, C, Carte, Ecran, Ligne, Note, Titre, s } from '../../components/ui';

const moisPrecedent = (auj: string) => { const d = new Date(auj.slice(0, 7) + '-01T12:00:00Z'); d.setUTCMonth(d.getUTCMonth() - 1); return d.toISOString().slice(0, 7); };

export default function Flotte() {
  const { flotte, journalFlotte, chantiers, saisies, profil, synchroniser, enAttente, enLigne } = useData();
  const [pdfMsg, setPdfMsg] = useState<string>();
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
          <Ligne>
            {[auj.slice(0, 7), moisPrecedent(auj)].map((m, i) => (
              <Bouton key={m} petit titre={`PDF ${i ? 'du mois dernier' : 'de ce mois'}`} onPress={async () => {
                setPdfMsg('Préparation du PDF…');
                try {
                  const octets = await genererPdfFlotte(m, flotte, journalFlotte, saisies, id => chantiers.find(c => c.id === id)?.nom);
                  const r = await partagerPdf(octets, nomFichierFlotte(m), `Récap flotte ${libelleMoisFlotte(m)} – RBTP65`);
                  setPdfMsg(r === 'telecharge' ? 'PDF téléchargé.' : 'PDF prêt à envoyer.');
                } catch (e) { setPdfMsg('PDF impossible : ' + (e as Error).message); }
              }} />
            ))}
          </Ligne>
          {pdfMsg ? <Note>{pdfMsg}</Note> : null}
        </Carte>
      )}

      {admin && actifs.some(v => v.coutJour || v.coutFixeAn || saisies.some(x => x.vehicule === v.id)) && (
        <Carte style={{ gap: 4 }}>
          <Titre>Rentabilité {auj.slice(0, 4)}</Titre>
          <Note>Imputé aux chantiers (Saisir → Location) moins carburant, entretien et coût fixe.</Note>
          {actifs.map(v => {
            const r = rentabilite(v, journalFlotte, saisies, auj.slice(0, 4) + '-01-01', auj);
            if (!r.jours && !r.depenses) return null;
            return (
              <Pressable key={v.id} onPress={() => router.push({ pathname: '/vehicule', params: { id: v.id } })}
                style={{ flexDirection: 'row', justifyContent: 'space-between', paddingVertical: 6, borderTopWidth: 1, borderTopColor: C.soft, gap: 8 }}>
                <View style={{ flexShrink: 1 }}>
                  <Text style={{ fontSize: 15, fontWeight: '600', color: C.ink }}>{v.nom}</Text>
                  <Note>{fmtNum(r.jours, 1)} j imputés · coût réel {r.coutReelJour != null ? `${fmtEuro(r.coutReelJour)}/j` : '—'}{v.coutJour ? ` (imputé ${fmtEuro(v.coutJour)}/j)` : ''}</Note>
                </View>
                <Text style={{ fontSize: 16, fontWeight: '700', color: r.resultat >= 0 ? '#2e7d32' : C.err }}>{fmtEuro(r.resultat)}</Text>
              </Pressable>
            );
          })}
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
