// Carnet de bord : plein, relevé de compteur, entretien, réparation, panne, contrôle.
import { useMemo, useState } from 'react';
import { Text } from 'react-native';
import { Stack, router, useLocalSearchParams } from 'expo-router';
import { STYLE_ENTETE } from '../components/entete';
import { AttendreFiche } from '../components/attente';
import { nouvelId, useData, useSelection } from '../lib/store';
import { fmtEuro, fmtNum, num, today } from '../lib/calc';
import { EVENEMENTS, compteurActuel, unite, type Evenement, type TypeEvenement } from '../lib/flotte';
import { Bouton, Carte, Case, Champ, ChampDate, Choix, Ecran, Info, Ligne, Note, Titre } from '../components/ui';
import { ChampPhotos } from '../components/photos';

const str = (v: unknown) => (v == null ? '' : String(v));

function FicheEvenement() {
  const p = useLocalSearchParams<{ id?: string; vehicule?: string; type?: string }>();
  const { flotte, journalFlotte, chantiers, profil, enregistrerEvenement, supprimerEvenement } = useData();
  const { cur } = useSelection();
  const existant = journalFlotte.find(e => e.id === p.id);
  const initial = useMemo<Evenement>(() => existant ?? {
    id: nouvelId(), vehicule_id: p.vehicule ?? '', date: today(),
    type: (p.type && p.type in EVENEMENTS ? p.type : 'plein') as TypeEvenement,
    chantier_id: cur || null, photos: [], auteur: profil?.nom,
  }, []); // eslint-disable-line react-hooks/exhaustive-deps
  const [e, setE] = useState<Evenement>(initial);
  const [txt, setTxt] = useState({ compteur: str(initial.compteur), litres: str(initial.litres), montant: str(initial.montant) });
  const [msg, setMsg] = useState<string>();
  const [confirmer, setConfirmer] = useState(false);
  const [suppr, setSuppr] = useState(false);
  const set = <K extends keyof Evenement>(k: K, x: Evenement[K]) => setE(o => ({ ...o, [k]: x }));

  const v = flotte.find(x => x.id === e.vehicule_id);
  const u = v ? unite(v) : 'km';
  const dernier = v ? compteurActuel(v, journalFlotte.filter(x => x.id !== e.id)) : null;
  const prixLitre = num(txt.litres) > 0 && num(txt.montant) > 0 ? num(txt.montant) / num(txt.litres) : null;

  const vehicules = flotte.filter(x => x.actif || x.id === e.vehicule_id).map(x => ({ value: x.id, label: x.nom, groupe: x.categorie, detail: x.immat }));
  const chantiersOpt = [{ value: '', label: 'Aucun' }, ...chantiers.filter(c => c.statut !== 'terminé' || c.id === e.chantier_id).map(c => ({ value: c.id, label: c.nom, detail: c.ville }))];

  const enregistrer = () => {
    if (!e.vehicule_id) { setMsg('Choisissez le véhicule.'); return; }
    if ((e.type === 'plein' || e.type === 'releve') && !txt.compteur.trim()) { setMsg(`Indiquez le compteur (${u}).`); return; }
    if (e.type === 'plein' && !txt.litres.trim()) { setMsg('Indiquez le nombre de litres.'); return; }
    if (e.type === 'panne' && !e.note?.trim()) { setMsg('Décrivez la panne en quelques mots.'); return; }
    const n = (k: keyof typeof txt) => (txt[k].trim() ? num(txt[k]) : undefined);
    const compteur = n('compteur');
    if (compteur != null && dernier != null && compteur < dernier && !confirmer) {
      setMsg(`Le compteur est plus bas que le dernier relevé (${fmtNum(dernier, 0)} ${u}). Touchez « Enregistrer » à nouveau pour confirmer.`);
      setConfirmer(true); return;
    }
    const x: Evenement = { ...e, compteur, litres: e.type === 'plein' ? n('litres') : undefined, montant: n('montant'), note: e.note?.trim() || undefined };
    if (!x.photos?.length) delete x.photos;
    enregistrerEvenement(x);
    router.back();
  };

  return (
    <>
      <Stack.Screen options={{ headerShown: true, title: EVENEMENTS[e.type], headerBackTitle: 'Retour', ...STYLE_ENTETE }} />
      <Ecran>
        <Carte>
          <Titre>{existant ? 'Modifier' : 'Noter au carnet de bord'}</Titre>
          <Choix label="Véhicule / engin" value={e.vehicule_id} options={vehicules} onChange={x => set('vehicule_id', x)} recherche placeholder={flotte.length ? 'Choisir…' : "Aucun véhicule : le responsable doit d'abord créer le parc"} />
          <Ligne>
            <Choix label="Quoi ?" value={e.type} options={(Object.keys(EVENEMENTS) as TypeEvenement[]).map(k => ({ value: k, label: EVENEMENTS[k] }))} onChange={x => set('type', x as TypeEvenement)} />
            <ChampDate label="Date" value={e.date} onChange={x => set('date', x)} />
          </Ligne>
          <Champ label={`Compteur (${u})`} requis={e.type === 'plein' || e.type === 'releve'} clavier="decimal-pad" value={txt.compteur}
            onChangeText={x => { setTxt(t => ({ ...t, compteur: x })); setConfirmer(false); }}
            placeholder={dernier != null ? `Dernier relevé : ${fmtNum(dernier, 0)}` : undefined} />
          {e.type === 'plein' && (
            <Ligne>
              <Champ label="Litres" requis clavier="decimal-pad" value={txt.litres} onChangeText={x => setTxt(t => ({ ...t, litres: x }))} />
              <Champ label="Montant (€ HT)" clavier="decimal-pad" value={txt.montant} onChangeText={x => setTxt(t => ({ ...t, montant: x }))} />
            </Ligne>
          )}
          {prixLitre != null && <Note>Soit {fmtEuro(prixLitre)} le litre.</Note>}
          {e.type !== 'plein' && e.type !== 'releve' && (
            <Champ label="Montant (€ HT)" clavier="decimal-pad" value={txt.montant} onChangeText={x => setTxt(t => ({ ...t, montant: x }))} placeholder={e.type === 'panne' ? 'Si déjà connu' : undefined} />
          )}
          {chantiers.length > 0 && <Choix label="Chantier" value={e.chantier_id ?? ''} options={chantiersOpt} onChange={x => set('chantier_id', x || null)} recherche />}
          <Champ label={e.type === 'panne' ? 'Que se passe-t-il ?' : 'Note'} requis={e.type === 'panne'} multiline value={e.note ?? ''} onChangeText={x => set('note', x)}
            placeholder={e.type === 'panne' ? 'Ex. fuite hydraulique sur le vérin du bras, engin à l\'arrêt' : e.type === 'entretien' ? 'Ex. vidange + filtres, garage X' : undefined} />
          {e.type === 'panne' && <Case label="Panne réglée" value={Boolean(e.resolu)} onChange={x => set('resolu', x)} />}
          <ChampPhotos label="Photos" valeur={e.photos ?? []} onChange={x => set('photos', x)} dossier="flotte" max={6}
            aide={e.type === 'plein' ? 'Le ticket de carburant' : e.type === 'panne' ? 'La pièce ou le problème' : 'Facture, rapport de contrôle…'} />
          {msg && <Info><Text>{msg}</Text></Info>}
          <Bouton type="principal" titre="Enregistrer" onPress={enregistrer} />
        </Carte>
        {existant && (
          <Bouton type={suppr ? 'principal' : 'danger'} titre={suppr ? 'Confirmer la suppression' : 'Supprimer cette ligne'}
            onPress={() => { if (suppr) { supprimerEvenement(e.id); router.back(); } else { setSuppr(true); setTimeout(() => setSuppr(false), 5000); } }} />
        )}
      </Ecran>
    </>
  );
}

// Attend les données avant d'ouvrir la fiche (lien direct ou application rechargée sur cet écran).
export default function EcranEvenement() {
  const p = useLocalSearchParams<{ id?: string; vehicule?: string }>();
  const { flotte, journalFlotte } = useData();
  const attendu = Boolean((p.id && p.id !== 'nouveau') || p.vehicule);
  const trouve = (!p.id || p.id === 'nouveau' || journalFlotte.some(e => e.id === p.id)) && (!p.vehicule || flotte.some(v => v.id === p.vehicule));
  return (
    <AttendreFiche attendu={attendu} trouve={trouve} titre="Carnet de bord" retour={'/flotte'}>
      <FicheEvenement key={trouve ? 'pret' : 'attente'} />
    </AttendreFiche>
  );
}
