// Fiche d'un véhicule ou engin : identité, affectation, échéances, carnet de bord et dépenses.
import { useMemo, useState } from 'react';
import { Pressable, Text, View } from 'react-native';
import { Stack, router, useLocalSearchParams } from 'expo-router';
import { STYLE_ENTETE } from '../components/entete';
import { nouvelId, useData } from '../lib/store';
import { fmtDate, fmtEuro, fmtNum, num, today } from '../lib/calc';
import {
  CATEGORIES, ECHEANCES, EVENEMENTS, alertes, compteurActuel, consommation, couts, unite,
  type Categorie, type Vehicule,
} from '../lib/flotte';
import { Bouton, C, Carte, Case, Champ, ChampDate, Choix, Ecran, Info, Ligne, Note, Segments, Titre, s } from '../components/ui';

const str = (v: unknown) => (v == null ? '' : String(v));

export default function EcranVehicule() {
  const { id } = useLocalSearchParams<{ id?: string }>();
  const { flotte, journalFlotte, chantiers, profil, enregistrerVehicule, supprimerVehicule } = useData();
  const admin = profil?.role === 'admin';
  const existant = flotte.find(v => v.id === id);
  const initial = useMemo<Vehicule>(() => existant ?? {
    id: nouvelId(), nom: '', categorie: 'Utilitaire', compteur: 'km', echeances: {}, actif: true,
  }, []); // eslint-disable-line react-hooks/exhaustive-deps
  const [v, setV] = useState<Vehicule>(initial);
  const [txt, setTxt] = useState<Record<string, string>>({
    compteurInitial: str(initial.compteurInitial), coutJour: str(initial.coutJour), annee: str(initial.annee), entretienCompteur: str(initial.entretienCompteur),
  });
  const [msg, setMsg] = useState<string>();
  const [confirmer, setConfirmer] = useState(false);
  const [modif, setModif] = useState(!existant);
  const set = <K extends keyof Vehicule>(k: K, x: Vehicule[K]) => setV(p => ({ ...p, [k]: x }));
  const setEch = (k: string, d: string) => setV(p => ({ ...p, echeances: { ...p.echeances, [k]: d || undefined } }));

  const carnet = journalFlotte.filter(e => e.vehicule_id === v.id);
  const compteur = existant ? compteurActuel(existant, journalFlotte) : null;
  const conso = existant ? consommation(existant, journalFlotte) : null;
  const an = today().slice(0, 4);
  const depAnnee = couts(journalFlotte, v.id, `${an}-01-01`, `${an}-12-31`);
  const lesAlertes = existant ? alertes([existant], journalFlotte, today()) : [];
  const nomChantier = (cid?: string | null) => chantiers.find(c => c.id === cid)?.nom;
  const u = unite(v);

  const enregistrer = () => {
    if (!v.nom.trim()) { setMsg('Donnez un nom au véhicule (ex. « Master benne », « Pelle 8 t »).'); return; }
    const n = (k: string) => (txt[k]?.trim() ? num(txt[k]) : undefined);
    enregistrerVehicule({ ...v, nom: v.nom.trim(), compteurInitial: n('compteurInitial'), coutJour: n('coutJour'), annee: n('annee'), entretienCompteur: n('entretienCompteur') });
    setMsg('Fiche enregistrée.');
    if (!existant) router.back(); else setModif(false);
  };

  const chantiersOpt = [{ value: '', label: 'Au dépôt / non affecté' }, ...chantiers.filter(c => c.statut !== 'terminé').map(c => ({ value: c.id, label: c.nom, detail: c.ville }))];

  return (
    <>
      <Stack.Screen options={{ headerShown: true, title: existant ? v.nom : 'Nouveau véhicule', headerBackTitle: 'Retour', ...STYLE_ENTETE }} />
      <Ecran>
        {existant && (
          <Carte>
            <Titre>{v.nom}</Titre>
            <Note>{[v.categorie, v.marque, v.immat, v.serie && `n° ${v.serie}`, v.annee].filter(Boolean).join(' · ')}</Note>
            <Ligne style={{ gap: 18 }}>
              <View><Note>Compteur</Note><Text style={st.chiffre}>{compteur != null ? `${fmtNum(compteur, 0)} ${u}` : '—'}</Text></View>
              <View><Note>Consommation</Note><Text style={st.chiffre}>{conso != null ? `${fmtNum(conso, 1)} ${v.compteur === 'h' ? 'L/h' : 'L/100 km'}` : '—'}</Text></View>
              <View><Note>Dépenses {an}</Note><Text style={st.chiffre}>{fmtEuro(depAnnee.total)}</Text></View>
            </Ligne>
            <Note>{[v.conducteur && `Conducteur : ${v.conducteur}`, `Affectation : ${nomChantier(v.chantier_id) ?? 'dépôt'}`, v.coutJour ? `Coût imputé : ${fmtEuro(v.coutJour)} / jour` : null].filter(Boolean).join('\n')}</Note>
            {lesAlertes.map((a, i) => (
              <Text key={i} style={{ fontSize: 15, fontWeight: '600', color: a.etat === 'depasse' ? C.err : C.brun }}>● {a.libelle} : {a.detail}</Text>
            ))}
            <Ligne>
              <Bouton type="principal" titre="Ajouter au carnet" onPress={() => router.push({ pathname: '/evenement', params: { id: 'nouveau', vehicule: v.id } })} />
              {admin && !modif && <Bouton titre="Modifier la fiche" onPress={() => setModif(true)} />}
            </Ligne>
          </Carte>
        )}

        {admin && modif && (
          <Carte>
            <Titre>{existant ? 'Modifier la fiche' : 'Nouveau véhicule ou engin'}</Titre>
            <Choix label="Catégorie" value={v.categorie} options={CATEGORIES.map(c => ({ value: c, label: c }))}
              onChange={c => setV(p => ({ ...p, categorie: c as Categorie, compteur: c === 'Engin' || c === 'Petit matériel' ? 'h' : p.compteur }))} />
            <Champ label="Nom" requis value={v.nom} onChangeText={x => set('nom', x)} placeholder="Ex. Master benne, Pelle 8 t" />
            <Ligne>
              <Champ label="Immatriculation" value={v.immat ?? ''} onChangeText={x => set('immat', x.toUpperCase())} placeholder="AB-123-CD" />
              <Champ label="Marque / modèle" value={v.marque ?? ''} onChangeText={x => set('marque', x)} />
            </Ligne>
            <Ligne>
              <Champ label="N° de série" value={v.serie ?? ''} onChangeText={x => set('serie', x)} />
              <Champ label="Année" clavier="number-pad" value={txt.annee} onChangeText={x => setTxt(t => ({ ...t, annee: x }))} />
            </Ligne>
            <Note>Compteur</Note>
            <Segments value={v.compteur} onChange={x => set('compteur', x)} options={[{ value: 'km', label: 'Kilomètres' }, { value: 'h', label: 'Heures moteur' }]} />
            <Ligne>
              <Champ label={`Compteur actuel (${u})`} clavier="decimal-pad" value={txt.compteurInitial} onChangeText={x => setTxt(t => ({ ...t, compteurInitial: x }))} />
              <Champ label="Coût imputé au chantier (€ HT / jour)" clavier="decimal-pad" value={txt.coutJour} onChangeText={x => setTxt(t => ({ ...t, coutJour: x }))} />
            </Ligne>
            <Ligne>
              <Champ label="Conducteur habituel" value={v.conducteur ?? ''} onChangeText={x => set('conducteur', x)} />
              <Choix label="Affectation" value={v.chantier_id ?? ''} options={chantiersOpt} onChange={x => set('chantier_id', x || null)} recherche />
            </Ligne>

            <Titre>Échéances</Titre>
            <Note>Laissez vide ce qui ne concerne pas ce véhicule. L'application prévient 30 jours avant.</Note>
            {ECHEANCES.filter(e => e.pour.includes(v.categorie) || v.echeances[e.cle]).map(e => (
              <View key={e.cle} style={{ gap: 4 }}>
                <Ligne style={{ alignItems: 'flex-end' }}>
                  {v.echeances[e.cle]
                    ? <ChampDate label={e.libelle} value={v.echeances[e.cle] ?? ''} onChange={d => setEch(e.cle, d)} />
                    : <View style={{ flexGrow: 1, minWidth: 150 }}><Text style={s.label}>{e.libelle}</Text><Bouton petit titre="Ajouter une date" onPress={() => setEch(e.cle, today())} /></View>}
                  {v.echeances[e.cle] ? <Bouton petit titre="Retirer" onPress={() => setEch(e.cle, '')} /> : null}
                </Ligne>
                <Note>{e.aide}</Note>
              </View>
            ))}
            <Champ label={`Prochaine révision à (${u})`} clavier="decimal-pad" value={txt.entretienCompteur} onChangeText={x => setTxt(t => ({ ...t, entretienCompteur: x }))} placeholder={v.compteur === 'h' ? 'Ex. 2500' : 'Ex. 120000'} />
            <Champ label="Notes" multiline value={v.note ?? ''} onChangeText={x => set('note', x)} placeholder="Pneus, particularités, contrat de location longue durée…" />
            {existant && <Case label="Dans le parc (décocher s'il est vendu ou rendu)" value={v.actif} onChange={x => set('actif', x)} />}
            {msg && <Info><Text>{msg}</Text></Info>}
            <Ligne>
              <Bouton type="principal" titre="Enregistrer" onPress={enregistrer} />
              {existant && <Bouton titre="Annuler" onPress={() => { setV(existant); setModif(false); }} />}
            </Ligne>
          </Carte>
        )}

        {!admin && !existant && <Info><Text>Seul le responsable peut ajouter un véhicule.</Text></Info>}

        {existant && v.note && !modif ? <Carte><Note>{v.note}</Note></Carte> : null}

        {existant && (
          <Carte>
            <Titre>Carnet de bord</Titre>
            {!carnet.length && <Note>Rien de noté pour le moment.</Note>}
            {carnet.map(e => (
              <Pressable key={e.id} onPress={() => router.push({ pathname: '/evenement', params: { id: e.id } })}
                style={({ pressed }) => ({ paddingVertical: 9, borderBottomWidth: 1, borderBottomColor: C.line, gap: 2, opacity: pressed ? 0.6 : 1 })}>
                <Ligne style={{ justifyContent: 'space-between' }}>
                  <Text style={{ fontSize: 15, fontWeight: '700', color: e.type === 'panne' && !e.resolu ? C.err : C.ink }}>
                    {EVENEMENTS[e.type]}{e.type === 'panne' ? (e.resolu ? ' (réglée)' : ' (en cours)') : ''}
                  </Text>
                  {e.montant ? <Text style={{ fontSize: 15, fontWeight: '700', color: C.ink }}>{fmtEuro(e.montant)}</Text> : null}
                </Ligne>
                <Note>{[fmtDate(e.date), e.compteur != null && `${fmtNum(e.compteur, 0)} ${u}`, e.litres && `${fmtNum(e.litres, 1)} L`, nomChantier(e.chantier_id), e.auteur].filter(Boolean).join(' · ')}</Note>
                {e.note ? <Note>{e.note}</Note> : null}
              </Pressable>
            ))}
          </Carte>
        )}

        {admin && existant && (
          <Bouton type={confirmer ? 'principal' : 'danger'} titre={confirmer ? 'Confirmer la suppression (le carnet reste archivé)' : 'Supprimer la fiche'}
            onPress={() => { if (confirmer) { supprimerVehicule(v.id); router.back(); } else { setConfirmer(true); setTimeout(() => setConfirmer(false), 5000); } }} />
        )}
      </Ecran>
    </>
  );
}

const st = { chiffre: { fontSize: 18, fontWeight: '700' as const, color: C.ink } };
