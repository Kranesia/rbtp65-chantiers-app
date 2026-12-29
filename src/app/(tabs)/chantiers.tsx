import { useMemo, useState } from 'react';
import { Pressable, Text, TextInput, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { router } from 'expo-router';
import { useData, useSelection, nouvelId } from '../../lib/store';
import { cout, distanceKm, fmtEuro, fmtNum, num, zoneLabel, zoneOf, type Chantier } from '../../lib/calc';
import { chercherCommunes, libelle, trouverCommune } from '../../lib/communes';
import { Badge, Bouton, C, Carte, Champ, Choix, Ecran, EtatVide, F, Info, Ligne, Segments, Titre, s as st } from '../../components/ui';

const VIDE = { nom: '', client: '', ville: '', adresse: '', km: '', statut: 'en cours' };

export default function Chantiers() {
  const { chantiers, saisies, reglages, enregistrerChantier, supprimerChantier } = useData();
  const { cur, setCur } = useSelection();
  const [f, setF] = useState(VIDE);
  const [editId, setEditId] = useState<string>();
  const [confirmer, setConfirmer] = useState<string>();
  const [msg, setMsg] = useState<string>();
  const [ouvert, setOuvert] = useState(false);
  const [q, setQ] = useState('');
  const [filtre, setFiltre] = useState<'en cours' | 'terminé' | 'tous'>('en cours');
  const set = (k: keyof typeof VIDE, v: string) => setF(p => ({ ...p, [k]: v }));

  const commune = trouverCommune(f.ville);
  const propositions = commune ? [] : chercherCommunes(f.ville);
  const dist = useMemo(() => {
    if (f.km.trim()) return { km: num(f.km), force: true };
    if (!commune) return null;
    const d = reglages.depart;
    return { km: Math.round(distanceKm([d.lat, d.lon], [commune[2], commune[3]]) * 10) / 10, force: false };
  }, [f.km, commune, reglages.depart]);

  const n = q.toLowerCase().trim();
  const liste = chantiers.filter(c => (filtre === 'tous' || (filtre === 'terminé') === (c.statut === 'terminé'))
    && (!n || `${c.nom} ${c.client ?? ''} ${c.ville ?? ''} ${c.adresse ?? ''}`.toLowerCase().includes(n)));

  const enregistrer = () => {
    if (!f.nom.trim()) { setMsg('Donnez un nom au chantier.'); return; }
    const c: Chantier = {
      id: editId ?? nouvelId(), nom: f.nom.trim(), client: f.client.trim(), ville: f.ville.trim(), adresse: f.adresse.trim(),
      statut: f.statut as Chantier['statut'], km: dist?.km ?? null, km_force: dist?.force ?? false,
      lat: commune?.[2] ?? null, lon: commune?.[3] ?? null,
    };
    enregistrerChantier(c);
    if (!cur) setCur(c.id);
    setMsg(`${editId ? 'Chantier modifié' : 'Chantier créé'} · ${dist ? zoneLabel(zoneOf(dist.km)) : 'zone inconnue'}`);
    setF(VIDE); setEditId(undefined); setOuvert(false);
  };
  const modifier = (c: Chantier) => {
    setEditId(c.id); setOuvert(true); setMsg(undefined);
    setF({ nom: c.nom, client: c.client ?? '', ville: c.ville ?? '', adresse: c.adresse ?? '', km: c.km_force && c.km != null ? String(c.km).replace('.', ',') : '', statut: c.statut });
  };

  return (
    <Ecran>
      {!ouvert ? (
        <Bouton type="principal" icone="add" titre="Nouveau chantier" onPress={() => { setOuvert(true); setEditId(undefined); setF(VIDE); setMsg(undefined); }} />
      ) : (
      <Carte>
        <Titre>{editId ? 'Modifier le chantier' : 'Nouveau chantier'}</Titre>
        <Champ label="Nom du chantier" requis value={f.nom} onChangeText={v => set('nom', v)} placeholder="Ex. VRD lotissement Les Tilleuls" />
        <Ligne>
          <Champ label="Client" value={f.client} onChangeText={v => set('client', v)} />
          <Choix label="Statut" value={f.statut} onChange={v => set('statut', v)} options={[{ value: 'en cours', label: 'En cours' }, { value: 'terminé', label: 'Terminé' }]} />
        </Ligne>
        <Champ label="Commune" requis value={f.ville} onChangeText={v => set('ville', v)} placeholder="Ex. Argelès-Gazost" />
        {propositions.length > 0 && (
          <View style={{ gap: 4 }}>
            {propositions.map(c => (
              <Pressable key={libelle(c)} onPress={() => set('ville', libelle(c))} style={{ paddingVertical: 11, paddingHorizontal: 14, backgroundColor: C.champ, borderRadius: 12, flexDirection: 'row', alignItems: 'center', gap: 8 }}>
                <Ionicons name="location-outline" size={16} color={C.mute} />
                <Text style={{ fontFamily: F.r, fontSize: 15, color: C.ink }}>{libelle(c)}</Text>
              </Pressable>
            ))}
          </View>
        )}
        <Champ label="Adresse" value={f.adresse} onChangeText={v => set('adresse', v)} />
        <Champ label="Distance forcée (km)" value={f.km} onChangeText={v => set('km', v)} clavier="decimal-pad" placeholder="Automatique" />
        <Info>
          {dist
            ? <Text style={{ fontFamily: F.r, fontSize: 15, color: C.ink }}><Text style={{ fontFamily: F.b }}>{zoneLabel(zoneOf(dist.km))}</Text> · {fmtNum(dist.km, 1)} km {dist.force ? '(distance forcée)' : `à vol d'oiseau de ${reglages.depart.nom}`}</Text>
            : <Text style={{ fontFamily: F.r, fontSize: 15, color: C.ink }}>Choisissez la commune : la distance et la zone se calculent seules.</Text>}
        </Info>
        <Ligne style={{ justifyContent: 'flex-end' }}>
          {editId ? <SupprimerChantier id={editId} nb={saisies.filter(e => e.chantier_id === editId).length} confirmer={confirmer} setConfirmer={setConfirmer}
            onSupprime={() => { supprimerChantier(editId); if (cur === editId) setCur(''); setEditId(undefined); setF(VIDE); setOuvert(false); }} /> : null}
          <Bouton titre="Annuler" onPress={() => { setEditId(undefined); setF(VIDE); setOuvert(false); }} />
          <Bouton type="principal" icone="checkmark" titre={editId ? 'Enregistrer' : 'Créer le chantier'} onPress={enregistrer} />
        </Ligne>
      </Carte>
      )}
      {msg ? <Badge icone="checkmark-circle" texte={msg} ton="ok" /> : null}

      <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8, backgroundColor: C.panel, borderRadius: 14, paddingHorizontal: 14, minHeight: 48 }}>
        <Ionicons name="search" size={18} color={C.faible} />
        <TextInput value={q} onChangeText={setQ} placeholder="Rechercher (nom, client, commune)" placeholderTextColor={C.faible}
          style={{ flex: 1, fontFamily: F.r, fontSize: 15.5, color: C.ink, paddingVertical: 10, ...({ outlineStyle: 'none' } as object) }} />
      </View>
      <Segments value={filtre} onChange={setFiltre} options={[
        { value: 'en cours', label: `En cours (${chantiers.filter(c => c.statut !== 'terminé').length})` },
        { value: 'terminé', label: `Terminés (${chantiers.filter(c => c.statut === 'terminé').length})` },
        { value: 'tous', label: 'Tous' }]} />

      {!liste.length ? <Carte><EtatVide icone="business-outline" titre={chantiers.length ? 'Aucun chantier ne correspond' : 'Aucun chantier pour le moment'} /></Carte> : null}
      {liste.map(c => {
        const l = saisies.filter(e => e.chantier_id === c.id);
        const total = l.reduce((x, e) => x + cout(e), 0);
        const actif = cur === c.id;
        return (
          <Carte key={c.id} style={actif ? { borderWidth: 2, borderColor: C.acc, padding: 16 } : undefined}>
            <Pressable onPress={() => { setCur(c.id); router.navigate('/'); }} style={({ pressed }) => ({ gap: 8, opacity: pressed ? 0.7 : 1 })}>
              <View style={{ flexDirection: 'row', alignItems: 'flex-start', gap: 12 }}>
                <View style={{ width: 42, height: 42, borderRadius: 13, backgroundColor: c.statut === 'terminé' ? C.gris : C.accDoux, alignItems: 'center', justifyContent: 'center' }}>
                  <Ionicons name={c.statut === 'terminé' ? 'checkmark-done' : 'construct'} size={20} color={c.statut === 'terminé' ? C.mute : C.accFonce} />
                </View>
                <View style={{ flex: 1, gap: 2 }}>
                  <Text style={{ fontFamily: F.titre, fontSize: 17, color: C.ink, letterSpacing: -0.3 }}>{c.nom}</Text>
                  <Text style={{ fontFamily: F.r, fontSize: 13.5, color: C.mute }} numberOfLines={1}>{[c.client, c.ville].filter(Boolean).join(' · ') || 'Client et commune à compléter'}</Text>
                </View>
                <Text style={{ fontFamily: F.chiffre, fontSize: 16, color: C.ink }}>{fmtEuro(total)}</Text>
              </View>
              <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 6 }}>
                {actif ? <Badge icone="star" texte="Chantier du jour" ton="alerte" /> : null}
                {c.km != null ? <Badge icone="navigate-outline" texte={`${zoneLabel(zoneOf(c.km))} · ${fmtNum(c.km, 0)} km`} /> : null}
                <Badge icone="list-outline" texte={`${l.length} saisie${l.length > 1 ? 's' : ''}`} />
                <Badge icone={c.costructor_id ? 'link' : 'time-outline'} ton={c.costructor_id ? 'ok' : c.statut === 'en cours' ? 'info' : 'neutre'}
                  texte={c.costructor_id ? 'Costructor' : c.statut === 'en cours' ? 'Costructor à la prochaine synchro' : 'Non relié'} />
              </View>
            </Pressable>
            <View style={{ flexDirection: 'row', gap: 8, borderTopWidth: 1, borderTopColor: C.soft, paddingTop: 10 }}>
              <Bouton petit icone="document-text-outline" titre="Rapports" onPress={() => { setCur(c.id); router.push('/rapports'); }} />
              <Bouton petit icone="stats-chart-outline" titre="Récap" onPress={() => { setCur(c.id); router.push('/recap'); }} />
              <Bouton petit icone="create-outline" titre="Modifier" onPress={() => modifier(c)} />
            </View>
          </Carte>
        );
      })}
    </Ecran>
  );
}

/** Suppression d'un chantier, dans le formulaire de modification (confirmation en deux temps). */
function SupprimerChantier({ id, nb, confirmer, setConfirmer, onSupprime }: {
  id: string; nb: number; confirmer?: string; setConfirmer: (f: (x?: string) => string | undefined) => void; onSupprime: () => void;
}) {
  const ok = confirmer === id;
  return (
    <Bouton type={ok ? 'principal' : 'danger'} icone="trash-outline" titre={ok ? (nb ? `Confirmer (+${nb} saisies)` : 'Confirmer') : 'Supprimer'}
      onPress={() => {
        if (ok) { onSupprime(); setConfirmer(() => undefined); }
        else { setConfirmer(() => id); setTimeout(() => setConfirmer(x => (x === id ? undefined : x)), 5000); }
      }} />
  );
}
