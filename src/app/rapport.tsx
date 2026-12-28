// Rapport de chantier journalier : météo, intempéries, travaux, problèmes, photos ; PDF à partager.
import { useMemo, useState } from 'react';
import { Pressable, Text, View } from 'react-native';
import { STYLE_ENTETE } from '../components/entete';
import { AttendreFiche } from '../components/attente';
import { Stack, router, useLocalSearchParams } from 'expo-router';
import { nouvelId, useData, useSelection } from '../lib/store';
import { fmtNum, today } from '../lib/calc';
import { dateFr } from '../lib/commande';
import { METEOS, genererPdfRapport, nomFichierRapport, resumeJournee, texteRapport, type Rapport } from '../lib/rapport';
import { octetsPhoto } from '../lib/photos';
import { partagerPdf } from '../lib/partage';
import { Bouton, C, Carte, Case, Champ, ChampDate, Choix, Ecran, Info, Note, Titre } from '../components/ui';
import { ChampPhotos } from '../components/photos';
import { BoutonDictee } from '../components/dictee';

function FicheRapport() {
  const { id } = useLocalSearchParams<{ id?: string }>();
  const { rapports, chantiers, saisies, profil, enregistrerRapport, supprimerRapport } = useData();
  const { cur } = useSelection();

  const initial = useMemo<Rapport>(() => {
    const existant = id ? rapports.find(r => r.id === id) : rapports.find(r => r.chantier_id === cur && r.date === today());
    return existant ?? { id: nouvelId(), chantier_id: cur, date: today(), meteo: [], intemperie: false, travaux: '', photos: [], auteur: profil?.nom };
  }, []); // eslint-disable-line react-hooks/exhaustive-deps
  const [r, setR] = useState<Rapport>(initial);
  const existe = rapports.some(x => x.id === r.id);
  const [msg, setMsg] = useState<string>();
  const [envoi, setEnvoi] = useState(false);
  const [confirmer, setConfirmer] = useState(false);
  const set = <K extends keyof Rapport>(k: K, v: Rapport[K]) => setR(x => ({ ...x, [k]: v }));

  const chantier = chantiers.find(c => c.id === r.chantier_id);
  const resume = resumeJournee(saisies, r.chantier_id, r.date);
  const complet: Rapport = { ...r, ...resume };

  const changerJour = (chantierId: string, date: string) => {
    // Un seul rapport par chantier et par jour : on ouvre celui qui existe déjà.
    const autre = rapports.find(x => x.chantier_id === chantierId && x.date === date && x.id !== r.id);
    if (autre) { setR(autre); setMsg('Rapport existant ouvert.'); return; }
    setR(x => ({ ...x, chantier_id: chantierId, date }));
  };

  const verifier = () => {
    if (!r.chantier_id) return 'Choisissez le chantier.';
    if (!r.travaux.trim()) return 'Décrivez les travaux réalisés.';
    return null;
  };
  const enregistrer = () => {
    const e = verifier(); if (e) { setMsg(e); return false; }
    enregistrerRapport({ ...complet, auteur: r.auteur || profil?.nom });
    setMsg('Rapport enregistré. Il sera publié à 17 h sur le fil du chantier dans Costructor.');
    return true;
  };
  const pdf = async () => {
    if (!enregistrer()) return;
    setEnvoi(true);
    try {
      const photos = (await Promise.all(r.photos.map(p => octetsPhoto(p).catch(() => null)))).filter(Boolean) as Uint8Array[];
      const octets = await genererPdfRapport(complet, chantier, photos);
      const res = await partagerPdf(octets, nomFichierRapport(r, chantier?.nom), texteRapport(complet, chantier?.nom));
      setMsg(res === 'telecharge' ? 'PDF téléchargé.' : 'Rapport prêt à envoyer.');
      if (photos.length < r.photos.length) setMsg(`PDF créé sans ${r.photos.length - photos.length} photo(s) pas encore disponible(s).`);
    } catch (err) {
      if ((err as Error)?.name !== 'AbortError') setMsg('Le PDF n\'a pas pu être créé.');
    } finally { setEnvoi(false); }
  };

  return (
    <>
      <Stack.Screen options={{
        headerShown: true, title: `Rapport du ${dateFr(r.date)}`, headerBackTitle: 'Retour',
        ...STYLE_ENTETE,
      }} />
      <Ecran>
        <Carte>
          <Titre>Rapport de chantier</Titre>
          <Choix label="Chantier" value={r.chantier_id} recherche placeholder="Choisir un chantier"
            options={chantiers.map(c => ({ value: c.id, label: c.nom, detail: c.ville }))} onChange={v => changerJour(v, r.date)} />
          <ChampDate label="Date" value={r.date} onChange={v => changerJour(r.chantier_id, v)} />
        </Carte>

        <Carte>
          <Titre>Météo</Titre>
          <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>
            {METEOS.map(m => {
              const actif = r.meteo.includes(m);
              return (
                <Pressable key={m} onPress={() => set('meteo', actif ? r.meteo.filter(x => x !== m) : [...r.meteo, m])}
                  style={{ paddingHorizontal: 12, paddingVertical: 9, borderRadius: 18, borderWidth: 1, borderColor: actif ? C.acc : C.line, backgroundColor: actif ? C.acc : C.panel }}>
                  <Text style={{ fontSize: 15, fontWeight: actif ? '700' : '500', color: actif ? C.accTxt : C.ink }}>{m}</Text>
                </Pressable>
              );
            })}
          </View>
          <Champ label="Température (facultatif)" value={r.temperature ?? ''} onChangeText={v => set('temperature', v)} placeholder="Ex. 4 °C le matin" />
          <Case label="Intempéries (arrêt de chantier)" value={r.intemperie} onChange={v => set('intemperie', v)} />
          {r.intemperie ? <Champ label="Heures d'arrêt pour intempéries" value={r.heuresIntemperie != null ? String(r.heuresIntemperie).replace('.', ',') : ''} clavier="decimal-pad"
            onChangeText={v => set('heuresIntemperie', v ? Number(v.replace(',', '.')) || 0 : undefined)} /> : null}
        </Carte>

        <Carte>
          <Titre>Journée</Titre>
          <Info>
            <Text style={{ fontWeight: '700' }}>Repris automatiquement des saisies du jour</Text>
            <Text>Effectif : {resume.effectif.length ? resume.effectif.map(e => `${e.nom} ${fmtNum(e.heures)} h`).join(', ') : 'aucune feuille d\'heures'}</Text>
            {resume.engins.length ? <Text>Engins : {resume.engins.map(e => `${e.nom} ${e.duree}`).join(', ')}</Text> : null}
            {resume.livraisons.length ? <Text>Livraisons : {resume.livraisons.map(e => `${e.nom} ${e.quantite}`).join(', ')}</Text> : null}
          </Info>
          <Champ label="Travaux réalisés" requis multiline value={r.travaux} onChangeText={v => set('travaux', v)} placeholder="Ex. Décapage 120 m², pose géotextile, mise en œuvre GNT 0/31,5…" />
          <BoutonDictee valeur={r.travaux} onChange={v => set('travaux', v)} />
          <Champ label="Problèmes, retards, observations" multiline value={r.problemes ?? ''} onChangeText={v => set('problemes', v)} />
          <BoutonDictee valeur={r.problemes ?? ''} onChange={v => set('problemes', v)} />
          <Champ label="Sécurité (incident, remarque)" multiline value={r.securite ?? ''} onChangeText={v => set('securite', v)} />
          <BoutonDictee valeur={r.securite ?? ''} onChange={v => set('securite', v)} />
          <Champ label="Visites (client, maître d'œuvre, concessionnaires…)" value={r.visites ?? ''} onChangeText={v => set('visites', v)} />
        </Carte>

        <Carte>
          <ChampPhotos label="Photos du chantier" valeur={r.photos} onChange={v => set('photos', v)} dossier="rapports" max={10}
            aide="Jusqu'à 10 photos : avancement, réseaux rencontrés, problèmes…" />
        </Carte>

        {msg ? <Text style={{ fontSize: 15, color: /Choisissez|Décrivez|pas pu/.test(msg) ? C.err : C.ink }}>{msg}</Text> : null}
        <Bouton type="principal" titre="Enregistrer le rapport" onPress={enregistrer} />
        <Bouton titre={envoi ? 'Création du PDF…' : 'PDF : envoyer au client ou au maître d\'œuvre'} onPress={pdf} disabled={envoi} />
        <Note>Le rapport est publié à 17 h (sans les photos) sur le fil du chantier dans Costructor, visible de l'équipe seulement. Un rapport terminé après 17 h part le lendemain à 6 h.</Note>
        {existe ? (
          <Bouton type={confirmer ? 'principal' : 'danger'} titre={confirmer ? 'Confirmer la suppression' : 'Supprimer le rapport'}
            onPress={() => { if (confirmer) { supprimerRapport(r.id); router.back(); } else { setConfirmer(true); setTimeout(() => setConfirmer(false), 5000); } }} />
        ) : null}
      </Ecran>
    </>
  );
}

// Attend les données avant d'ouvrir la fiche (lien direct ou application rechargée sur cet écran).
export default function EcranRapport() {
  const p = useLocalSearchParams<{ id?: string }>();
  const { rapports } = useData();
  const attendu = Boolean(p.id);
  const trouve = rapports.some(r => r.id === p.id);
  return (
    <AttendreFiche attendu={attendu} trouve={trouve} titre="Rapport" retour={'/rapports'}>
      <FicheRapport key={trouve ? 'pret' : 'attente'} />
    </AttendreFiche>
  );
}
