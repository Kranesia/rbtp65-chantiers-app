import { useEffect, useMemo, useState } from 'react';
import { Text, View } from 'react-native';
import { Redirect, router, useLocalSearchParams } from 'expo-router';
import { useData, useSelection, nouvelId } from '../../lib/store';
import {
  cout, fmtDate, fmtEuro, fmtNum, heuresTravaillees, montantsZone, num, panierDu, today, zoneLabel, zoneOf,
  type Saisie, type TypeSaisie,
} from '../../lib/calc';
import { Bouton, C, Carte, Case, Champ, ChampDate, ChampSuggere, Choix, Ecran, F, Info, Ligne, Note, Segments, Titre, useToast } from '../../components/ui';
import { EnTete, ListeSaisies, TYPES } from '../../components/commun';
import { ChampPhotos } from '../../components/photos';
import { LOUEUR_PARC } from '../../lib/flotte';

type Form = Record<string, string | boolean>;
const UNITES = ['t', 'm³', 'm²', 'ml', 'u', 'kg', 'L', 'sac', 'palette', 'forfait'];
const LUNITES = ['jour', '½ journée', 'heure', 'semaine', 'mois', 'forfait'];
const PAUSES = ['0', '0.5', '0.75', '1', '1.5'];
const TACHES = ['Terrassement', 'Réseaux EU/EP', 'Empierrement', 'Enrobés', 'Bordures', 'Maçonnerie', 'Démolition', 'Nettoyage', 'Transport'];
const UMAT: Record<string, string> = { t: 't', 'm³': 'm³', 'm²': 'm²', ml: 'ml', u: 'u', kg: 'kg', Forfait: 'forfait', L: 'L' };
const ULOC: Record<string, string> = { j: 'jour', SEM: 'semaine', mois: 'mois', Forfait: 'forfait', h: 'heure' };

const vierge = (t: TypeSaisie): Form => ({
  date: today(),
  ...(t === 'mat' ? { unite: 't' } : {}),
  ...(t === 'mo' ? { statut: 'Salarié', debut: '07:30', fin: '16:30', pause: '1', heures: '8', panier: true } : {}),
  ...(t === 'loc' ? { lunite: 'jour' } : {}),
});
const AUTRE = '__autre';
const nomMembre = (m: { prenom: string; nom: string }) => `${m.prenom} ${m.nom}`.trim();
const sansAccent = (x: string) => x.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().trim();
/** Salarié Costructor dont le nom correspond à ce qui a été tapé (prénom, nom, ou les deux). */
const salarieCorrespondant = <M extends { prenom: string; nom: string }>(tape: string, equipe: M[]): M | undefined => {
  const t = sansAccent(tape); if (t.length < 3) return undefined;
  return equipe.find(m => [m.prenom, m.nom, nomMembre(m), `${m.nom} ${m.prenom}`].some(x => sansAccent(x) === t));
};
const str = (v: unknown) => (v == null ? '' : typeof v === 'number' ? String(v).replace('.', ',') : String(v));

export default function Saisir() {
  const { saisies, chantiers, catalogue, equipe, reglages, flotte, profil, enregistrerSaisie } = useData();
  const { cur } = useSelection();
  const { edit, type: typeDemande } = useLocalSearchParams<{ edit?: string; type?: string }>();
  const [type, setType] = useState<TypeSaisie>('mat');
  const [f, setF] = useState<Form>(vierge('mat'));
  const [editId, setEditId] = useState<string>();
  const [photos, setPhotos] = useState<string[]>([]);
  const [msg, setMsg] = useState<string>();
  const toast = useToast();

  // Ouverture d'une saisie à modifier depuis le journal
  useEffect(() => {
    if (!edit) return;
    const e = saisies.find(x => x.id === edit);
    if (e) {
      const form: Form = {};
      for (const [k, v] of Object.entries(e)) if (k !== 'photos') form[k] = typeof v === 'boolean' ? v : str(v);
      setType(e.type); setF(form); setEditId(e.id); setPhotos(e.photos ?? []);
    }
    router.setParams({ edit: undefined });
  }, [edit, saisies]);
  // Ouverture directe sur un type (depuis l'accueil : « Livraison » → matériaux).
  useEffect(() => {
    if (typeDemande === 'mat' || typeDemande === 'mo' || typeDemande === 'loc') { setType(typeDemande); setF(vierge(typeDemande)); setEditId(undefined); setPhotos([]); router.setParams({ type: undefined }); }
  }, [typeDemande]);

  const set = (k: string, v: string | boolean) => setF(p => ({ ...p, [k]: v }));
  const changerType = (t: TypeSaisie) => { setType(t); setF(vierge(t)); setEditId(undefined); setPhotos([]); };

  const chantierId = editId ? String(f.chantier_id) : cur;
  const chantier = chantiers.find(c => c.id === chantierId);
  const zone = chantier?.km != null ? zoneOf(chantier.km) : null;
  const interim = f.statut === 'Intérimaire';

  const suggestions = (k: keyof Saisie) => [...new Set(saisies.map(e => e[k]).filter(Boolean).map(String))];
  const derniere = (k: keyof Saisie, v: string) =>
    saisies.filter(e => e.type === type && String(e[k] ?? '') === v).sort((a, b) => (b.updated_at ?? '').localeCompare(a.updated_at ?? ''))[0];

  // Heures et panier recalculés quand début, fin ou pause changent
  const majHoraire = (k: 'debut' | 'fin' | 'pause', v: string) => setF(p => {
    const n = { ...p, [k]: v };
    const h = heuresTravaillees(String(n.debut), String(n.fin), num(n.pause));
    if (h != null) n.heures = str(h);
    if (k === 'fin') n.panier = panierDu(v, reglages.panierHeure);
    return n;
  });

  const articles = (kind: 'mat' | 'loc') => catalogue.filter(a => a.kind === kind)
    .sort((a, b) => (a.fournisseur || 'zz').localeCompare(b.fournisseur || 'zz') || a.nom.localeCompare(b.nom))
    .map(a => ({ value: a.id, label: a.nom, groupe: a.fournisseur || 'Bibliothèque RBTP65', detail: `${a.prix ? fmtEuro(a.prix) : 'prix ?'} / ${a.unite ?? ''}${a.ref ? ' · ' + a.ref : ''}` }));
  const choisirArticle = (id: string) => {
    const a = catalogue.find(x => x.id === id); if (!a) return;
    if (type === 'mat') setF(p => ({ ...p, produit: id, designation: a.nom, unite: UMAT[a.unite ?? ''] ?? a.unite ?? 'u', pu: str(a.prix || ''), fournisseur: a.fournisseur || str(p.fournisseur) }));
    else setF(p => ({ ...p, produit: id, materiel: a.nom, lunite: ULOC[a.unite ?? ''] ?? a.unite ?? 'jour', pu: str(a.prix || ''), loueur: a.fournisseur || str(p.loueur) }));
  };

  // Engins et véhicules de l'entreprise : coût interne par jour, loueur « RBTP65 (parc) ».
  const parc = flotte.filter(v => v.actif)
    .map(v => ({ value: v.id, label: v.nom, groupe: v.categorie, detail: v.coutJour ? `${fmtEuro(v.coutJour)} / jour` : 'coût / jour à renseigner sur la fiche' }));
  const choisirParc = (id: string) => {
    const v = flotte.find(x => x.id === id); if (!v) return;
    setF(p => ({ ...p, vehicule: id, produit: '', materiel: v.nom, loueur: LOUEUR_PARC, lunite: 'jour', pu: str(v.coutJour ?? ''), transport: '' }));
  };

  const saisie = useMemo<Saisie>(() => {
    const nums = ['qte', 'pu', 'heures', 'taux', 'coef', 'pause', 'duree', 'transport'];
    const o: any = { id: editId ?? '', chantier_id: chantierId, type };
    for (const [k, v] of Object.entries(f)) o[k] = typeof v === 'boolean' ? v : nums.includes(k) ? (v === '' ? undefined : num(v)) : v;
    if (photos.length) o.photos = photos; else delete o.photos;
    if (!o.vehicule) delete o.vehicule;
    if (type === 'mo') {
      if (!interim) { delete o.agence; delete o.coef; }
      if (interim || !o.costructor_user || o.costructor_user === AUTRE) delete o.costructor_user;
      const ancien = editId ? saisies.find(x => x.id === editId) : undefined;
      if (ancien && ancien.zone !== undefined) Object.assign(o, { zone: ancien.zone, km: ancien.km, panierMt: ancien.panierMt, trajetMt: ancien.trajetMt, transportMt: ancien.transportMt });
      else {
        const m = montantsZone(reglages, zone);
        Object.assign(o, { zone, km: chantier?.km ?? null, panierMt: reglages.panier, trajetMt: m.trajet, transportMt: m.transport });
      }
    }
    return o as Saisie;
  }, [f, type, editId, chantierId, interim, zone, chantier, reglages, saisies, photos]);

  const requis: Record<TypeSaisie, [string, string][]> = {
    mat: [['designation', 'Désignation'], ['qte', 'Quantité']],
    mo: [['salarie', 'Nom'], ['heures', 'Heures']],
    loc: [['materiel', 'Engin'], ['duree', 'Durée']],
  };

  const enregistrer = () => {
    if (!chantierId) { setMsg('Choisissez d\'abord un chantier.'); return; }
    const manque = requis[type].find(([k]) => !f[k]);
    if (manque) { setMsg(`Champ obligatoire : ${manque[1]}`); return; }
    enregistrerSaisie({ ...saisie, id: editId ?? nouvelId() });
    setMsg(undefined);
    toast(editId ? 'Modification enregistrée' : 'Saisie enregistrée');
    // On garde la date et le contexte pour enchaîner la saisie suivante
    const garder: Record<TypeSaisie, string[]> = {
      mat: ['date', 'fournisseur', 'unite'],
      mo: ['date', 'statut', 'agence', 'coef', 'debut', 'fin', 'pause', 'heures', 'tache', 'panier'],
      loc: ['date', 'loueur', 'lunite'],
    };
    setF(p => ({ ...vierge(type), ...Object.fromEntries(garder[type].filter(k => p[k] !== undefined).map(k => [k, p[k]])) }));
    setEditId(undefined); setPhotos([]);
  };

  const duJour = saisies
    .filter(e => e.date === f.date && (!cur || e.chantier_id === cur))
    .sort((a, b) => (b.updated_at ?? '').localeCompare(a.updated_at ?? ''));
  const montant = cout(saisie);
  const m = montantsZone(reglages, zone);

  if (profil?.role === 'conducteur') return <Redirect href="/flotte" />;
  return (
    <Ecran pied={<>
      <View style={{ flex: 1, minWidth: 120 }}>
        <Text style={{ fontFamily: F.r, fontSize: 12.5, color: C.mute }}>Montant HT</Text>
        <Text style={{ fontFamily: F.chiffre, fontSize: 20, color: C.ink }}>{montant ? fmtEuro(montant) : '—'}</Text>
      </View>
      {editId ? <Bouton titre="Annuler" onPress={() => changerType(type)} /> : null}
      <Bouton type="principal" icone="checkmark" titre={editId ? 'Enregistrer la modification' : 'Enregistrer'} onPress={enregistrer} />
    </>}>
      <EnTete tous={false} />
      <Carte>
        <Segments value={type} onChange={changerType}
          options={(['mat', 'mo', 'loc'] as const).map(t => ({ value: t, label: TYPES[t] }))} />
        <Titre>{editId ? 'Modifier la saisie' : type === 'mat' ? 'Matériaux et fournitures' : type === 'mo' ? 'Feuille d\'heures' : 'Location d\'engins'}</Titre>
        {!chantierId && <Note>Choisissez un chantier en haut de l'écran.</Note>}
        <Ligne>
          <ChampDate label="Date" value={String(f.date)} onChange={v => set('date', v)} />
        </Ligne>

        {type === 'mat' && <>
          <Choix label="Catalogue Costructor" value={String(f.produit ?? '')} options={articles('mat')} onChange={choisirArticle} recherche placeholder="Choisir un article (ou saisir à la main)" />
          <ChampSuggere label="Désignation" requis value={String(f.designation ?? '')} onChangeText={v => set('designation', v)} suggestions={suggestions('designation')}
            onBlur={() => { const p = derniere('designation', String(f.designation ?? '')); if (p && !f.pu) setF(x => ({ ...x, pu: str(p.pu), fournisseur: x.fournisseur || str(p.fournisseur), unite: p.unite ?? x.unite })); }} />
          <Ligne>
            <Champ label="Quantité" requis value={String(f.qte ?? '')} onChangeText={v => set('qte', v)} clavier="decimal-pad" />
            <Choix label="Unité" value={String(f.unite ?? '')} options={UNITES.map(u => ({ value: u, label: u }))} onChange={v => set('unite', v)} />
          </Ligne>
          <Ligne>
            <Champ label="Prix unitaire HT (€)" value={String(f.pu ?? '')} onChangeText={v => set('pu', v)} clavier="decimal-pad" />
            <ChampSuggere label="Fournisseur" value={String(f.fournisseur ?? '')} onChangeText={v => set('fournisseur', v)} suggestions={suggestions('fournisseur')} />
          </Ligne>
          <Champ label="N° bon de livraison" value={String(f.bon ?? '')} onChangeText={v => set('bon', v)} />
          <ChampPhotos label="Photo du bon de livraison" valeur={photos} onChange={setPhotos} dossier="bl" max={4} aide="Photographiez le bon signé : il servira à vérifier la facture du fournisseur." />
        </>}

        {type === 'mo' && <>
          {!editId && <Bouton titre="Saisir toute l'équipe d'un coup" onPress={() => router.push('/equipe')} />}
          <Ligne>
            <Choix label="Statut" value={String(f.statut)} options={[{ value: 'Salarié', label: 'Salarié' }, { value: 'Intérimaire', label: 'Intérimaire' }]} onChange={v => set('statut', v)} />
            {!interim && equipe.length > 0 && (
              <Choix label="Salarié" value={String(f.costructor_user || (f.salarie ? AUTRE : ''))} recherche placeholder="Choisir dans l'équipe"
                options={[...equipe.map(m => ({ value: m.id, label: nomMembre(m) })), { value: AUTRE, label: 'Autre (non envoyé dans Costructor)' }]}
                onChange={v => {
                  if (v === AUTRE) { setF(p => ({ ...p, costructor_user: AUTRE, salarie: '' })); return; }
                  const nom = nomMembre(equipe.find(m => m.id === v)!);
                  const p = derniere('salarie', nom);
                  setF(x => ({ ...x, costructor_user: v, salarie: nom, taux: x.taux || str(p?.taux) }));
                }} />
            )}
            {(interim || equipe.length === 0 || f.costructor_user === AUTRE || (!f.costructor_user && f.salarie)) && (
            <ChampSuggere label="Nom" requis value={String(f.salarie ?? '')} onChangeText={v => set('salarie', v)} suggestions={suggestions('salarie')}
              onBlur={() => { const p = derniere('salarie', String(f.salarie ?? '')); if (p) setF(x => ({ ...x, taux: x.taux || str(p.taux), statut: p.statut ?? x.statut, agence: x.agence || str(p.agence), coef: x.coef || str(p.coef) })); }} />
            )}
          </Ligne>
          {!interim && f.costructor_user && f.costructor_user !== AUTRE ? <Note>Heures envoyées dans sa feuille d'heures Costructor à la prochaine synchronisation (6 h, 12 h ou 17 h), pointage à valider.</Note> : null}
          {(() => {
            const m = interim || f.costructor_user === AUTRE ? salarieCorrespondant(String(f.salarie ?? ''), equipe) : undefined;
            return m ? (
              <Info>
                <Text style={{ fontSize: 15, fontWeight: '700', color: C.ink }}>{nomMembre(m)} est salarié dans Costructor.</Text>
                <Text style={{ fontSize: 14, color: C.mute }}>{interim ? 'En intérimaire, ses heures ne vont pas dans sa feuille d\'heures.' : 'Avec « Autre », ses heures ne sont pas envoyées.'}</Text>
                <Bouton petit type="principal" titre="Le passer en salarié" onPress={() => setF(x => {
                  const { agence: _a, coef: _c, ...reste } = x;
                  return { ...reste, statut: 'Salarié', costructor_user: m.id, salarie: nomMembre(m) };
                })} />
              </Info>
            ) : null;
          })()}
          {interim ? <Note>Intérim : un intérimaire n'a pas de compte Costructor, donc pas de feuille d'heures. Ses heures et son coût vont sur le chantier Costructor (heures manuelles) à la prochaine synchronisation.</Note> : null}
          {interim && <Ligne>
            <ChampSuggere label="Agence d'intérim" value={String(f.agence ?? '')} onChangeText={v => set('agence', v)}
              suggestions={[...reglages.agences.map(a => a.nom), ...suggestions('agence')]}
              onBlur={() => { const a = reglages.agences.find(x => x.nom.toLowerCase() === String(f.agence ?? '').toLowerCase()); if (a?.coef) set('coef', str(a.coef)); }} />
            <Champ label="Coefficient agence" value={String(f.coef ?? '')} onChangeText={v => set('coef', v)} clavier="decimal-pad" placeholder="Ex. 2,05" />
          </Ligne>}
          <Ligne>
            <ChampDate mode="time" label="Début" value={String(f.debut ?? '')} onChange={v => majHoraire('debut', v)} />
            <ChampDate mode="time" label="Fin" value={String(f.fin ?? '')} onChange={v => majHoraire('fin', v)} />
            <Choix label="Pause" value={String(f.pause ?? '1')} options={PAUSES.map(p => ({ value: p, label: p === '0' ? 'Aucune' : `${p.replace('.', ',')} h` }))} onChange={v => majHoraire('pause', v)} />
          </Ligne>
          <Ligne>
            <Champ label="Heures travaillées" requis value={String(f.heures ?? '')} onChangeText={v => set('heures', v)} clavier="decimal-pad" />
            <Champ label={interim ? 'Salaire brut horaire (€/h)' : 'Coût horaire chargé (€/h)'} value={String(f.taux ?? '')} onChangeText={v => set('taux', v)} clavier="decimal-pad" />
          </Ligne>
          <ChampSuggere label="Tâche" value={String(f.tache ?? '')} onChangeText={v => set('tache', v)} suggestions={[...new Set([...suggestions('tache'), ...TACHES])]} />
          <Case label={`Panier repas (auto si fin après ${reglages.panierHeure.replace(':', 'h')})`} value={Boolean(f.panier)} onChange={v => set('panier', v)} />
          <Info>
            {chantier?.km != null ? <>
              <Text style={{ fontSize: 17, fontWeight: '700' }}>{zoneLabel(zone)} · {fmtNum(chantier.km, 1)} km de {reglages.depart.nom}</Text>
              <Text style={{ fontSize: 14, color: C.mute }}>Trajet {fmtEuro(m.trajet)} · transport {fmtEuro(m.transport)} · panier {fmtEuro(reglages.panier)}</Text>
            </> : <Text style={{ fontSize: 15 }}>Zone inconnue : indiquez la commune du chantier.</Text>}
          </Info>
        </>}

        {type === 'loc' && <>
          {parc.length > 0 && <Choix label="Engin de l'entreprise" value={String(f.vehicule ?? '')} options={parc} onChange={choisirParc} recherche placeholder="Choisir dans le parc RBTP65" />}
          <Choix label="Catalogue Costructor (location)" value={String(f.produit ?? '')} options={articles('loc')} onChange={id => { set('vehicule', ''); choisirArticle(id); }} recherche placeholder="Choisir un engin loué (ou saisir à la main)" />
          <ChampSuggere label="Engin / matériel" requis value={String(f.materiel ?? '')} onChangeText={v => set('materiel', v)} suggestions={suggestions('materiel')} />
          <Ligne>
            <Champ label="Durée" requis value={String(f.duree ?? '')} onChangeText={v => set('duree', v)} clavier="decimal-pad" />
            <Choix label="Unité" value={String(f.lunite ?? 'jour')} options={LUNITES.map(u => ({ value: u, label: u }))} onChange={v => set('lunite', v)} />
          </Ligne>
          <Ligne>
            <Champ label="Prix unitaire HT (€)" value={String(f.pu ?? '')} onChangeText={v => set('pu', v)} clavier="decimal-pad" />
            <Champ label="Transport aller/retour (€)" value={String(f.transport ?? '')} onChangeText={v => set('transport', v)} clavier="decimal-pad" />
          </Ligne>
          <Ligne>
            <ChampSuggere label="Loueur" value={String(f.loueur ?? '')} onChangeText={v => set('loueur', v)} suggestions={suggestions('loueur')} />
            <Champ label="N° bon / contrat" value={String(f.bon ?? '')} onChangeText={v => set('bon', v)} />
          </Ligne>
          <Case label="Avec chauffeur" value={Boolean(f.chauffeur)} onChange={v => set('chauffeur', v)} />
        </>}

        <Champ label="Remarque" multiline value={String(f.note ?? '')} onChangeText={v => set('note', v)} />
        {msg ? <Info ton="danger"><Text style={{ fontFamily: F.m, fontSize: 15, color: C.err }}>{msg}</Text></Info> : null}
      </Carte>
      <Carte>
        <Titre>Saisies du {fmtDate(String(f.date))}</Titre>
        <ListeSaisies saisies={duJour} />
      </Carte>
    </Ecran>
  );
}
