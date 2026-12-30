// Accueil : la journée en un coup d'œil, selon le rôle.
// En haut, le chantier du jour et l'équipe sur la mire. Responsable : en plus, ce qui demande une action et les chantiers en cours.
import { useEffect, useMemo, useState } from 'react';
import { Pressable, Text, View } from 'react-native';
import { Redirect, router, type Href } from 'expo-router';
import { Ionicons } from '@expo/vector-icons';
import { useData, useSelection } from '../../lib/store';
import { fmtEuro, fmtNum, today } from '../../lib/calc';
import { alertesBudget } from '../../lib/budget';
import { controleFactures } from '../../lib/controle';
import { alertes as alertesFlotte } from '../../lib/flotte';
import { aValider } from '../../lib/validation';
import { aCommander } from '../../lib/stock';
import { chantiersEnCours, heuresParSemaine, salutation } from '../../lib/accueil';
import { prochainJourOuvre } from '../../lib/planning';
import { friseDuJour } from '../../lib/frise';
import { Mire } from '../../components/mire';
import {
  Actions, Bouton, C, Carte, Ecran, EtatVide, F, Jauge, SectionTitre, useLarge,
} from '../../components/ui';
import { StatutSynchro } from '../../components/commun';

const JOURS = ['dimanche', 'lundi', 'mardi', 'mercredi', 'jeudi', 'vendredi', 'samedi'];
const MOIS = ['janvier', 'février', 'mars', 'avril', 'mai', 'juin', 'juillet', 'août', 'septembre', 'octobre', 'novembre', 'décembre'];
const dateLongue = (d = new Date()) => `${JOURS[d.getDay()]} ${d.getDate()} ${MOIS[d.getMonth()]}`;

const heureActuelle = () => { const x = new Date(); return x.getHours() + x.getMinutes() / 60; };

/** Bouton posé sur le bandeau sombre. */
function BoutonBandeau({ titre, onPress, principal }: { titre: string; onPress: () => void; principal?: boolean }) {
  return (
    <Pressable onPress={onPress} accessibilityRole="button"
      style={({ pressed }) => ({ flexGrow: 1, minHeight: 52, paddingHorizontal: 16, borderRadius: 8, alignItems: 'center', justifyContent: 'center', backgroundColor: principal ? C.acc : C.nuitTrait, opacity: pressed ? 0.8 : 1 })}>
      <Text style={{ fontFamily: F.sb, fontSize: 16, color: principal ? C.accTxt : '#ffffff' }}>{titre}</Text>
    </Pressable>
  );
}

/** Petit histogramme des heures par semaine. */
function Histogramme({ donnees }: { donnees: { lundi: string; heures: number }[] }) {
  const max = Math.max(1, ...donnees.map(d => d.heures));
  return (
    <View style={{ flexDirection: 'row', alignItems: 'flex-end', gap: 8, height: 130, paddingTop: 18 }}>
      {donnees.map((d, i) => {
        const derniere = i === donnees.length - 1;
        return (
          <View key={d.lundi} style={{ flex: 1, alignItems: 'center', gap: 4 }}>
            <Text style={{ fontFamily: F.sb, fontSize: 11, color: derniere ? C.accFonce : C.mute }}>{d.heures ? fmtNum(d.heures, 0) : ''}</Text>
            <View style={{ width: '100%', maxWidth: 34, height: Math.max(3, (d.heures / max) * 84), backgroundColor: derniere ? C.acc : C.gris }} />
            <Text style={{ fontFamily: F.r, fontSize: 11, color: C.mute }}>{d.lundi.slice(8, 10)}/{d.lundi.slice(5, 7)}</Text>
          </View>
        );
      })}
    </View>
  );
}

export default function Accueil() {
  const d = useData();
  const { profil, chantiers, saisies, rapports, reglages } = d;
  const { cur, setCur } = useSelection();
  const large = useLarge();
  const auj = today();
  const admin = profil?.role === 'admin';

  const chantier = chantiers.find(c => c.id === cur && c.statut !== 'terminé');
  const [choisir, setChoisir] = useState(false);
  const rapport = chantier ? rapports.find(r => r.chantier_id === chantier.id && r.date === auj) : undefined;
  const prevu = chantier ? d.planning.find(a => a.chantier_id === chantier.id && a.date === auj) : undefined;
  const frise = useMemo(() => (chantier ? friseDuJour(saisies, chantier.id, auj, prevu?.personnes.map(p => p.nom)) : null), [saisies, chantier, auj, prevu]);
  // Trait « maintenant » sur la mire, avancé toutes les minutes.
  const [maintenant, setMaintenant] = useState(heureActuelle);
  useEffect(() => { const t = setInterval(() => setMaintenant(heureActuelle()), 60000); return () => clearInterval(t); }, []);
  const demain = prochainJourOuvre(auj);
  const nbDemain = d.planning.filter(a => a.date === demain).length;

  const stats = useMemo(() => {
    if (!admin) return null;
    const semaine = heuresParSemaine(saisies, auj, 8);
    return {
      semaine,
      aValider: reglages.validationHeures !== false ? aValider(saisies).length : 0,
      budget: alertesBudget(chantiers, d.devis, saisies),
      factures: controleFactures(d.factures, d.commandes, saisies, d.fournisseurs.map(f => ({ id: f.id ?? '', nom: f.nom })), auj, undefined, undefined, d.stockMouvements).filter(l => l.etat !== 'ok'),
      stock: aCommander(d.stockArticles, d.stockMouvements, d.commandes),
      flotte: alertesFlotte(d.flotte, d.journalFlotte, auj),
      enCours: chantiersEnCours(chantiers, saisies, d.devis, auj),
    };
  }, [admin, saisies, auj, reglages, chantiers, d.devis, d.factures, d.commandes, d.fournisseurs, d.flotte, d.journalFlotte, d.stockArticles, d.stockMouvements]);

  if (profil?.role === 'conducteur') return <Redirect href="/flotte" />;
  const prenom = (profil?.nom ?? '').split(' ')[0];
  // Chantiers proposés pour la journée : ceux du planning d'abord.
  const prevusAuj = new Set(d.planning.filter(a => a.date === auj).map(a => a.chantier_id));
  const aChoisir = chantiers.filter(c => c.statut !== 'terminé').sort((a, b) => Number(prevusAuj.has(b.id)) - Number(prevusAuj.has(a.id)));

  // Sous la mire : rendez-vous et engins du planning, livraisons déjà saisies.
  const engins = (prevu?.vehicules ?? []).map(v => d.flotte.find(x => x.id === v)?.nom).filter(Boolean).join(', ');
  const livraisons = chantier ? saisies.filter(x => x.type === 'mat' && !x.stock_mouvement && !x.supprime && x.chantier_id === chantier.id && x.date === auj).length : 0;
  const infosJour = [prevu?.debut && `Rendez-vous à ${prevu.debut}.`, engins && `Engins prévus : ${engins}.`, livraisons && `${livraisons} livraison${livraisons > 1 ? 's' : ''} saisie${livraisons > 1 ? 's' : ''}.`].filter(Boolean).join(' ');

  const alertesDuJour = !stats ? [] : ([
    { n: stats.aValider, titre: 'Heures à valider', detail: 'Avant l\'envoi dans Costructor', lien: '/validation', grave: false },
    { n: new Set(stats.budget.map(a => a.chantierId)).size, titre: 'Chantiers qui dérapent', detail: stats.budget[0]?.message, lien: '/recap', grave: true },
    { n: stats.flotte.length, titre: 'Flotte à surveiller', detail: stats.flotte[0] && `${stats.flotte[0].vehicule.nom} : ${stats.flotte[0].libelle}`, lien: '/flotte', grave: stats.flotte.some(a => a.etat === 'depasse') },
    { n: stats.factures.length, titre: 'Factures à regarder', detail: stats.factures[0]?.fournisseur, lien: '/factures', grave: false },
    { n: stats.stock.length, titre: 'Articles à commander', detail: stats.stock[0] && `${stats.stock[0].article.nom} : reste ${fmtNum(stats.stock[0].etat.qte)} ${stats.stock[0].article.unite}`, lien: '/stock', grave: stats.stock.some(x => x.etat.qte <= 0) },
  ] as { n: number; titre: string; detail?: string; lien: Href; grave: boolean }[]).filter(a => a.n > 0);

  // Bandeau du jour : couleur enrobé, pleine largeur. C'est la seule pièce forte de l'écran, le reste est sobre.
  const bandeau = (
    <View style={{ backgroundColor: C.nuit, paddingHorizontal: large ? 28 : 18, paddingTop: 18, paddingBottom: 22 }}>
      <View style={{ width: '100%', maxWidth: 1080, alignSelf: 'center', gap: 18 }}>
        <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 10 }}>
          <Text style={{ fontFamily: F.m, fontSize: 15, color: C.nuitTxt, flexShrink: 1 }}>{salutation()}{prenom ? ` ${prenom}` : ''}, {dateLongue()}</Text>
          {large ? null : <StatutSynchro sombre />}
        </View>
        {chantier && !choisir ? (
          <>
            <Pressable onPress={() => setChoisir(true)} accessibilityRole="button" accessibilityLabel={`Chantier du jour : ${chantier.nom}. Changer de chantier`} style={({ pressed }) => ({ gap: 4, opacity: pressed ? 0.7 : 1 })}>
              <Text style={{ fontFamily: F.chiffre, fontSize: large ? 44 : 34, lineHeight: large ? 48 : 37, letterSpacing: -0.8, color: '#ffffff' }}>{chantier.nom}</Text>
              <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}>
                <Text style={{ fontFamily: F.m, fontSize: 15, color: C.nuitTxt }}>{chantier.ville ? `${chantier.ville}, changer de chantier` : 'Changer de chantier'}</Text>
                <Ionicons name="chevron-down" size={16} color={C.nuitTxt} />
              </View>
            </Pressable>
            <Mire frise={frise!} maintenant={maintenant} />
            {infosJour ? <Text style={{ fontFamily: F.r, fontSize: 15, lineHeight: 21, color: C.nuitTxt }}>{infosJour}</Text> : null}
            {!frise!.lignes.length ? <Text style={{ fontFamily: F.r, fontSize: 15, color: C.nuitTxt }}>Personne n'est pointé aujourd'hui.</Text> : null}
            <View style={{ flexDirection: 'row', gap: 10, flexWrap: 'wrap' }}>
              <BoutonBandeau principal titre="Heures de l'équipe" onPress={() => router.push('/equipe')} />
              <BoutonBandeau titre={rapport ? 'Voir le rapport' : 'Faire le rapport'} onPress={() => router.push('/rapport')} />
            </View>
          </>
        ) : (
          <View style={{ gap: 10 }}>
            <Text style={{ fontFamily: F.chiffre, fontSize: large ? 44 : 34, lineHeight: large ? 48 : 37, letterSpacing: -0.8, color: '#ffffff' }}>Quel chantier aujourd'hui ?</Text>
            <View>
              {aChoisir.slice(0, 5).map(c => (
                <Pressable key={c.id} onPress={() => { setCur(c.id); setChoisir(false); }} accessibilityRole="button"
                  style={({ pressed }) => ({ minHeight: 58, flexDirection: 'row', alignItems: 'center', gap: 12, borderBottomWidth: 1, borderBottomColor: C.nuitTrait, opacity: pressed ? 0.6 : 1 })}>
                  <View style={{ flex: 1, paddingVertical: 8 }}>
                    <Text style={{ fontFamily: F.sb, fontSize: 17, color: '#ffffff' }} numberOfLines={1}>{c.nom}</Text>
                    <Text style={{ fontFamily: F.r, fontSize: 14, color: C.nuitTxt }} numberOfLines={1}>{prevusAuj.has(c.id) ? 'Prévu au planning' : c.ville || 'Commune à compléter'}</Text>
                  </View>
                  <Ionicons name="chevron-forward" size={18} color={C.acc} />
                </Pressable>
              ))}
            </View>
            <View style={{ flexDirection: 'row', gap: 10, flexWrap: 'wrap' }}>
              {!aChoisir.length ? <BoutonBandeau principal titre="Créer un chantier" onPress={() => router.push('/chantiers')} /> : null}
              {aChoisir.length > 5 ? <BoutonBandeau titre={`Voir les ${aChoisir.length} chantiers`} onPress={() => router.push('/chantiers')} /> : null}
              {chantier ? <BoutonBandeau titre={`Garder ${chantier.nom}`} onPress={() => setChoisir(false)} /> : null}
            </View>
          </View>
        )}
      </View>
    </View>
  );

  return (
    <Ecran tete={bandeau}>
      {stats ? (
        <Carte style={{ paddingVertical: 6, gap: 0 }}>
          {!alertesDuJour.length ? <Text style={{ fontFamily: F.r, fontSize: 15, color: C.mute, paddingVertical: 12 }}>Rien à traiter. Les alertes sur les heures, les budgets, la flotte, les factures et le stock s'affichent ici.</Text> : null}
          {alertesDuJour.map((a, i) => (
            <Pressable key={a.titre} onPress={() => router.push(a.lien)} accessibilityRole="button"
              style={({ pressed }) => ({ flexDirection: 'row', alignItems: 'center', gap: 14, paddingVertical: 11, borderBottomWidth: i === alertesDuJour.length - 1 ? 0 : 1, borderBottomColor: C.line, opacity: pressed ? 0.6 : 1 })}>
              <Text style={{ fontFamily: F.chiffre, fontSize: 26, minWidth: 34, textAlign: 'center', color: a.grave ? C.err : C.accFonce, fontVariant: ['tabular-nums'] }}>{a.n}</Text>
              <View style={{ flex: 1, gap: 1 }}>
                <Text style={{ fontFamily: F.sb, fontSize: 16, color: C.ink }}>{a.titre}</Text>
                {a.detail ? <Text style={{ fontFamily: F.r, fontSize: 14, color: C.mute }} numberOfLines={2}>{a.detail}</Text> : null}
              </View>
              <Ionicons name="chevron-forward" size={18} color={C.faible} />
            </Pressable>
          ))}
        </Carte>
      ) : null}

      <Actions actions={[
        { titre: 'Livraison', icone: 'cube-outline', detail: 'Matériaux, photo du BL', onPress: () => router.push({ pathname: '/saisir', params: { type: 'mat' } }) },
        { titre: 'Planning', icone: 'calendar-outline', detail: nbDemain ? `${nbDemain} chantier${nbDemain > 1 ? 's' : ''} le ${demain.slice(8, 10)}/${demain.slice(5, 7)}` : 'Équipes et engins', onPress: () => router.push('/planning') },
        { titre: 'Bon de commande', icone: 'cart-outline', detail: 'PDF fournisseur', onPress: () => router.push({ pathname: '/commande', params: { id: 'nouveau' } }) },
        { titre: 'Stock', icone: 'file-tray-full-outline', detail: 'Sortie, inventaire', onPress: () => router.push('/stock') },
      ]} />

      {stats && (
        <View style={{ flexDirection: large ? 'row' : 'column', gap: large ? 18 : 14, alignItems: 'flex-start' }}>
          <View style={{ flex: large ? 1 : undefined, width: large ? undefined : '100%', gap: 12 }}>
            <SectionTitre>{`Heures par semaine, ${fmtNum(stats.semaine[stats.semaine.length - 1].heures, 0)} h en cours`}</SectionTitre>
            <Carte><Histogramme donnees={stats.semaine} /></Carte>
          </View>
          <View style={{ flex: large ? 1.1 : undefined, width: large ? undefined : '100%', gap: 12 }}>
            <SectionTitre action={<Bouton type="discret" petit titre="Tous" onPress={() => router.push('/chantiers')} />}>Chantiers en cours</SectionTitre>
            <Carte style={{ paddingVertical: 6, gap: 0 }}>
              {!stats.enCours.length ? <EtatVide icone="business-outline" titre="Aucun chantier en cours" action={<Bouton titre="Créer un chantier" icone="add" onPress={() => router.push('/chantiers')} />} /> : null}
              {stats.enCours.slice(0, 6).map((r, i, l) => (
                <Pressable key={r.chantier.id} onPress={() => { setCur(r.chantier.id); router.push('/recap'); }}
                  style={({ pressed }) => ({ paddingVertical: 12, gap: 6, borderBottomWidth: i === l.length - 1 ? 0 : 1, borderBottomColor: C.line, opacity: pressed ? 0.6 : 1 })}>
                  <View style={{ flexDirection: 'row', justifyContent: 'space-between', gap: 8 }}>
                    <Text style={{ fontFamily: F.sb, fontSize: 15.5, color: C.ink, flexShrink: 1 }} numberOfLines={1}>{r.chantier.nom}</Text>
                    <Text style={{ fontFamily: F.sb, fontSize: 14, color: r.consomme != null && r.consomme > 1 ? C.err : C.ink }}>
                      {r.consomme != null ? `${Math.round(r.consomme * 100)} % du budget` : fmtEuro(r.coutTotal)}
                    </Text>
                  </View>
                  {r.consomme != null ? <Jauge part={r.consomme} /> : null}
                  <Text style={{ fontFamily: F.r, fontSize: 13, color: C.mute }}>
                    {fmtNum(r.heuresSemaine)} h cette semaine, {r.margeProjetee != null ? `marge projetée ${fmtEuro(r.margeProjetee)}` : 'pas de devis relié'}
                  </Text>
                </Pressable>
              ))}
            </Carte>
          </View>
        </View>
      )}
    </Ecran>
  );
}
