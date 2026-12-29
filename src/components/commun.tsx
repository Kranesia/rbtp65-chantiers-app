import React, { useState } from 'react';
import { Pressable, Text, View } from 'react-native';
import { router } from 'expo-router';
import { Agrandir, Vignette } from './photos';
import { useData, useSelection } from '../lib/store';
import { cout, fmtDate, fmtEuro, fmtNum, zoneLabel, type Saisie } from '../lib/calc';
import { Bouton, C, Choix, F, Ligne, Note, s } from './ui';

export const TYPES = { mat: 'Matériaux', mo: 'Heures', loc: 'Location' } as const;
const COULEUR = { mat: C.brun, mo: C.ink, loc: C.acc } as const;

/** Choix du chantier courant + état de la synchronisation, en tête des écrans. */
export function EnTete({ tous = true }: { tous?: boolean }) {
  const { chantiers } = useData();
  const { cur, setCur } = useSelection();
  const options = [
    ...(tous ? [{ value: '', label: 'Tous les chantiers' }] : []),
    ...chantiers.map(c => ({ value: c.id, label: c.nom, groupe: c.statut === 'terminé' ? 'Terminés' : 'En cours', detail: c.ville })),
  ];
  return (
    <View style={{ gap: 8 }}>
      <Choix label="Chantier" value={cur} options={options} onChange={setCur} recherche placeholder="Choisir un chantier" />
      <StatutSynchro />
    </View>
  );
}

/** Pastille d'état de la synchronisation (point coloré + texte court), touchable pour synchroniser. */
export function StatutSynchro({ sombre }: { sombre?: boolean }) {
  const { enLigne, enAttente, synchro, erreur, synchroniser } = useData();
  const [couleur, texte] = !enLigne ? [C.err, enAttente ? `Hors ligne, ${enAttente} en attente` : 'Hors ligne']
    : erreur ? [C.err, `Synchronisation en échec · toucher pour réessayer`]
      : synchro ? [C.acc, 'Synchronisation…']
        : enAttente ? [C.acc, `${enAttente} modification${enAttente > 1 ? 's' : ''} en attente d'envoi`]
          : [C.ok, 'À jour'];
  return (
    <Pressable onPress={synchroniser} accessibilityRole="button" accessibilityLabel={`Synchronisation : ${texte}`}
      style={({ pressed }) => ({ flexDirection: 'row', alignItems: 'center', gap: 7, alignSelf: sombre ? 'center' : 'flex-start', backgroundColor: sombre ? 'transparent' : C.panel, borderRadius: 999, paddingHorizontal: 11, paddingVertical: 5, opacity: pressed ? 0.7 : 1 })}>
      <View style={{ width: 7, height: 7, borderRadius: 4, backgroundColor: sombre && couleur === C.ok ? '#6cc070' : sombre && couleur === C.err ? '#ff7a63' : couleur }} />
      <Text style={{ fontFamily: F.m, fontSize: 12.5, color: sombre ? '#ffffff' : erreur || !enLigne ? C.err : C.mute }} numberOfLines={1}>{texte}</Text>
    </Pressable>
  );
}

export function detail(e: Saisie): [string, string, string] {
  if (e.type === 'mat') return [e.designation ?? '', [e.fournisseur, e.bon && `BL ${e.bon}`].filter(Boolean).join(' · '), `${fmtNum(e.qte ?? 0)} ${e.unite ?? ''}`];
  if (e.type === 'mo') return [e.salarie ?? '', [
    e.statut === 'Intérimaire' && `intérim${e.agence ? ' ' + e.agence : ''}${e.coef ? ' ×' + fmtNum(e.coef) : ''}`,
    e.debut && e.fin && `${e.debut}–${e.fin}`, e.tache, e.zone && zoneLabel(e.zone), e.panier && 'panier',
  ].filter(Boolean).join(' · '), `${fmtNum(e.heures ?? 0)} h`];
  return [e.materiel ?? '', [e.loueur, e.chauffeur && 'avec chauffeur', e.bon && `n° ${e.bon}`].filter(Boolean).join(' · '), `${fmtNum(e.duree ?? 0)} ${e.lunite ?? ''}`];
}

/** Liste de saisies avec Modifier / Supprimer (suppression en deux temps). */
export function ListeSaisies({ saisies, nomChantier }: { saisies: Saisie[]; nomChantier?: (id: string) => string }) {
  const { supprimerSaisie } = useData();
  const [confirmer, setConfirmer] = useState<string>();
  const [grande, setGrande] = useState<string>();
  if (!saisies.length) return <Note>Aucune saisie.</Note>;
  return (
    <View>
      {saisies.map(e => {
        const [a, b, q] = detail(e);
        const c = cout(e);
        return (
          <View key={e.id} style={{ paddingVertical: 10, borderBottomWidth: 1, borderBottomColor: C.line, gap: 4 }}>
            <Ligne style={{ justifyContent: 'space-between', alignItems: 'center' }}>
              <Ligne style={{ alignItems: 'center', gap: 8 }}>
                <Text style={[s.tag, { backgroundColor: COULEUR[e.type] }]}>{TYPES[e.type]}</Text>
                <Text style={s.note}>{fmtDate(e.date)}</Text>
              </Ligne>
              <Text style={{ fontSize: 16, fontWeight: '600' }}>{c ? fmtEuro(c) : '—'}</Text>
            </Ligne>
            <Text style={{ fontSize: 16, fontWeight: '700' }}>{a} <Text style={{ fontWeight: '400' }}>· {q}</Text></Text>
            {(b || nomChantier || e.note) ? <Text style={s.note}>{[nomChantier?.(e.chantier_id), b, e.note].filter(Boolean).join(' — ')}</Text> : null}
            {e.photos?.length ? <Ligne>{e.photos.map(p => <Vignette key={p} chemin={p} taille={56} onPress={() => setGrande(p)} />)}</Ligne> : null}
            <Ligne style={{ justifyContent: 'flex-end' }}>
              <Bouton petit titre="Modifier" onPress={() => router.navigate({ pathname: '/saisir', params: { edit: e.id } })} />
              <Bouton petit type={confirmer === e.id ? 'principal' : 'danger'} titre={confirmer === e.id ? 'Confirmer' : 'Supprimer'}
                onPress={() => {
                  if (confirmer === e.id) { supprimerSaisie(e.id); setConfirmer(undefined); }
                  else { setConfirmer(e.id); setTimeout(() => setConfirmer(x => (x === e.id ? undefined : x)), 4000); }
                }} />
            </Ligne>
          </View>
        );
      })}
      <Agrandir chemin={grande} onClose={() => setGrande(undefined)} />
    </View>
  );
}
