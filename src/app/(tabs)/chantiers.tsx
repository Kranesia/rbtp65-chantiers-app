import { useMemo, useState } from 'react';
import { Pressable, Text, View } from 'react-native';
import { router } from 'expo-router';
import { useData, useSelection, nouvelId } from '../../lib/store';
import { cout, distanceKm, fmtEuro, fmtNum, num, zoneLabel, zoneOf, type Chantier } from '../../lib/calc';
import { chercherCommunes, libelle, trouverCommune } from '../../lib/communes';
import { Bouton, C, Carte, Champ, Choix, Ecran, Info, Ligne, Note, Titre } from '../../components/ui';

const VIDE = { nom: '', client: '', ville: '', adresse: '', km: '', statut: 'en cours' };

export default function Chantiers() {
  const { chantiers, saisies, reglages, enregistrerChantier, supprimerChantier } = useData();
  const { cur, setCur } = useSelection();
  const [f, setF] = useState(VIDE);
  const [editId, setEditId] = useState<string>();
  const [confirmer, setConfirmer] = useState<string>();
  const [msg, setMsg] = useState<string>();
  const set = (k: keyof typeof VIDE, v: string) => setF(p => ({ ...p, [k]: v }));

  const commune = trouverCommune(f.ville);
  const propositions = commune ? [] : chercherCommunes(f.ville);
  const dist = useMemo(() => {
    if (f.km.trim()) return { km: num(f.km), force: true };
    if (!commune) return null;
    const d = reglages.depart;
    return { km: Math.round(distanceKm([d.lat, d.lon], [commune[2], commune[3]]) * 10) / 10, force: false };
  }, [f.km, commune, reglages.depart]);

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
    setF(VIDE); setEditId(undefined);
  };
  const modifier = (c: Chantier) => {
    setEditId(c.id);
    setF({ nom: c.nom, client: c.client ?? '', ville: c.ville ?? '', adresse: c.adresse ?? '', km: c.km_force && c.km != null ? String(c.km).replace('.', ',') : '', statut: c.statut });
  };

  return (
    <Ecran>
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
              <Pressable key={libelle(c)} onPress={() => set('ville', libelle(c))} style={{ padding: 10, backgroundColor: C.soft, borderRadius: 5 }}>
                <Text style={{ fontSize: 15 }}>{libelle(c)}</Text>
              </Pressable>
            ))}
          </View>
        )}
        <Champ label="Adresse" value={f.adresse} onChangeText={v => set('adresse', v)} />
        <Champ label="Distance forcée (km)" value={f.km} onChangeText={v => set('km', v)} clavier="decimal-pad" placeholder="Automatique" />
        <Info>
          {dist
            ? <Text style={{ fontSize: 16 }}><Text style={{ fontWeight: '700' }}>{zoneLabel(zoneOf(dist.km))}</Text> · {fmtNum(dist.km, 1)} km {dist.force ? '(distance forcée)' : `à vol d'oiseau de ${reglages.depart.nom}`}</Text>
            : <Text style={{ fontSize: 15 }}>Choisissez la commune : la distance et la zone se calculent seules.</Text>}
        </Info>
        <Ligne style={{ justifyContent: 'flex-end' }}>
          {editId && <Bouton titre="Annuler" onPress={() => { setEditId(undefined); setF(VIDE); }} />}
          <Bouton type="principal" titre={editId ? 'Enregistrer' : 'Créer le chantier'} onPress={enregistrer} />
        </Ligne>
        {msg ? <Text style={{ fontSize: 15 }}>{msg}</Text> : null}
      </Carte>

      <Carte>
        <Titre>Liste des chantiers</Titre>
        {!chantiers.length && <Note>Aucun chantier pour le moment.</Note>}
        {chantiers.map(c => {
          const l = saisies.filter(e => e.chantier_id === c.id);
          const total = l.reduce((s, e) => s + cout(e), 0);
          return (
            <View key={c.id} style={{ paddingVertical: 10, borderBottomWidth: 1, borderBottomColor: C.line, gap: 4 }}>
              <Text style={{ fontSize: 17, fontWeight: '700' }}>{c.nom} <Text style={{ fontSize: 13, color: c.statut === 'terminé' ? C.mute : C.acc }}>{c.statut}</Text></Text>
              <Note>{[c.client, c.adresse, c.ville].filter(Boolean).join(' · ') || '—'}</Note>
              <Note>{c.km != null ? `${zoneLabel(zoneOf(c.km))} · ${fmtNum(c.km, 1)} km · ` : ''}{l.length} saisie{l.length > 1 ? 's' : ''} · {fmtEuro(total)} HT</Note>
              <Text style={{ fontSize: 13, color: c.costructor_id ? C.mute : C.acc }}>
                {c.costructor_id ? '✓ Relié à Costructor' : c.statut === 'en cours' ? 'Sera créé dans Costructor cette nuit' : 'Non relié à Costructor'}
              </Text>
              <Ligne style={{ justifyContent: 'flex-end' }}>
                <Bouton petit titre="Ouvrir" onPress={() => { setCur(c.id); router.navigate('/'); }} />
                <Bouton petit titre="Rapports" onPress={() => { setCur(c.id); router.push('/rapports'); }} />
                <Bouton petit titre="Modifier" onPress={() => modifier(c)} />
                <Bouton petit type={confirmer === c.id ? 'principal' : 'danger'}
                  titre={confirmer === c.id ? (l.length ? `Confirmer (+${l.length} saisies)` : 'Confirmer') : 'Supprimer'}
                  onPress={() => {
                    if (confirmer === c.id) { supprimerChantier(c.id); setConfirmer(undefined); if (cur === c.id) setCur(''); }
                    else { setConfirmer(c.id); setTimeout(() => setConfirmer(x => (x === c.id ? undefined : x)), 5000); }
                  }} />
              </Ligne>
            </View>
          );
        })}
      </Carte>
    </Ecran>
  );
}
