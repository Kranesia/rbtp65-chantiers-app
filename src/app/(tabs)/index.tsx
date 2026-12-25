// Accueil : la journée en un coup d'œil, selon le rôle.
// Chef : son chantier du jour, l'équipe pointée, le rapport, les actions rapides.
// Responsable : en plus, les chiffres clés (heures à valider, dérapages, factures, flotte) et les chantiers en cours.
import { useMemo } from 'react';
import { Pressable, Text, View } from 'react-native';
import { Redirect, router, type Href } from 'expo-router';
import { Ionicons } from '@expo/vector-icons';
import { useData, useSelection } from '../../lib/store';
import { fmtEuro, fmtNum, today } from '../../lib/calc';
import { alertesBudget } from '../../lib/budget';
import { controleFactures } from '../../lib/controle';
import { alertes as alertesFlotte } from '../../lib/flotte';
import { aValider } from '../../lib/validation';
import { stockBas } from '../../lib/stock';
import { chantiersEnCours, heuresParSemaine, journee, lundi, salutation } from '../../lib/accueil';
import { prochainJourOuvre } from '../../lib/planning';
import {
  Badge, Bouton, C, Carte, Choix, Ecran, EtatVide, F, Jauge, LigneListe, SectionTitre, Tuile, useLarge, type NomIcone,
} from '../../components/ui';

const JOURS = ['dimanche', 'lundi', 'mardi', 'mercredi', 'jeudi', 'vendredi', 'samedi'];
const MOIS = ['janvier', 'février', 'mars', 'avril', 'mai', 'juin', 'juillet', 'août', 'septembre', 'octobre', 'novembre', 'décembre'];
const dateLongue = (d = new Date()) => `${JOURS[d.getDay()]} ${d.getDate()} ${MOIS[d.getMonth()]}`;

function Action({ icone, titre, detail, lien }: { icone: NomIcone; titre: string; detail: string; lien: Href }) {
  return (
    <Pressable onPress={() => router.push(lien)} accessibilityRole="button"
      style={({ pressed }) => ({ flexGrow: 1, flexBasis: 150, minWidth: 150, backgroundColor: C.panel, borderRadius: 14, borderWidth: 1, borderColor: C.line, padding: 14, gap: 8, opacity: pressed ? 0.75 : 1 })}>
      <View style={{ width: 40, height: 40, borderRadius: 12, backgroundColor: C.accDoux, alignItems: 'center', justifyContent: 'center' }}>
        <Ionicons name={icone} size={22} color={C.accFonce} />
      </View>
      <Text style={{ fontFamily: F.sb, fontSize: 15.5, color: C.ink }}>{titre}</Text>
      <Text style={{ fontFamily: F.r, fontSize: 13, color: C.mute }}>{detail}</Text>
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
            <View style={{ width: '100%', maxWidth: 34, height: Math.max(3, (d.heures / max) * 84), borderRadius: 6, backgroundColor: derniere ? C.acc : '#d9d3cb' }} />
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
  const jour = useMemo(() => (chantier ? journee(saisies, chantier.id, auj) : null), [saisies, chantier, auj]);
  const rapport = chantier ? rapports.find(r => r.chantier_id === chantier.id && r.date === auj) : undefined;
  const prevu = chantier ? d.planning.find(a => a.chantier_id === chantier.id && a.date === auj) : undefined;
  const demain = prochainJourOuvre(auj);
  const nbDemain = d.planning.filter(a => a.date === demain).length;

  const stats = useMemo(() => {
    if (!admin) return null;
    const semaine = heuresParSemaine(saisies, auj, 8);
    const l0 = lundi(auj);
    const personnesSemaine = new Set(saisies.filter(s => s.type === 'mo' && !s.supprime && s.date >= l0).map(s => s.costructor_user || s.salarie)).size;
    return {
      semaine, personnesSemaine,
      aValider: reglages.validationHeures !== false ? aValider(saisies).length : 0,
      budget: alertesBudget(chantiers, d.devis, saisies),
      factures: controleFactures(d.factures, d.commandes, saisies, d.fournisseurs.map(f => ({ id: f.id ?? '', nom: f.nom })), auj, undefined, undefined, d.stockMouvements).filter(l => l.etat !== 'ok'),
      stock: stockBas(d.stockArticles, d.stockMouvements),
      flotte: alertesFlotte(d.flotte, d.journalFlotte, auj),
      enCours: chantiersEnCours(chantiers, saisies, d.devis, auj),
    };
  }, [admin, saisies, auj, reglages, chantiers, d.devis, d.factures, d.commandes, d.fournisseurs, d.flotte, d.journalFlotte, d.stockArticles, d.stockMouvements]);

  if (profil?.role === 'conducteur') return <Redirect href="/flotte" />;
  const prenom = (profil?.nom ?? '').split(' ')[0];
  const chantiersOpt = chantiers.filter(c => c.statut !== 'terminé').map(c => ({ value: c.id, label: c.nom, detail: c.ville }));

  return (
    <Ecran>
      <View style={{ gap: 2 }}>
        <Text style={{ fontFamily: F.titre, fontSize: large ? 30 : 26, color: C.ink, letterSpacing: -0.4 }}>{salutation()}{prenom ? ` ${prenom}` : ''}</Text>
        <Text style={{ fontFamily: F.r, fontSize: 15, color: C.mute }}>{dateLongue().replace(/^./, c => c.toUpperCase())}{!d.enLigne ? ' · hors ligne' : d.enAttente ? ` · ${d.enAttente} envoi${d.enAttente > 1 ? 's' : ''} en attente` : ''}</Text>
      </View>

      {stats && (
        <>
          <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 12 }}>
            <Tuile icone="checkmark-done-outline" titre="Heures à valider" valeur={String(stats.aValider)} ton={stats.aValider ? 'alerte' : 'ok'}
              detail={stats.aValider ? 'avant envoi dans Costructor' : 'tout est validé'} onPress={() => router.push('/validation')} />
            <Tuile icone="time-outline" titre="Heures cette semaine" valeur={`${fmtNum(stats.semaine[stats.semaine.length - 1].heures, 0)} h`}
              detail={`${stats.personnesSemaine} personne${stats.personnesSemaine > 1 ? 's' : ''}`} onPress={() => router.push('/recap')} />
            <Tuile icone="trending-up-outline" titre="Chantiers qui dérapent" valeur={String(new Set(stats.budget.map(a => a.chantierId)).size)}
              ton={stats.budget.length ? 'danger' : 'ok'} detail={stats.budget[0]?.message ?? 'budgets tenus'} onPress={() => router.push('/recap')} />
            <Tuile icone="receipt-outline" titre="Factures à regarder" valeur={String(stats.factures.length)} ton={stats.factures.length ? 'alerte' : 'ok'}
              detail={stats.factures[0] ? `${stats.factures[0].fournisseur}` : 'rien à signaler'} onPress={() => router.push('/factures')} />
            <Tuile icone="car-outline" titre="Flotte à surveiller" valeur={String(stats.flotte.length)} ton={stats.flotte.some(a => a.etat === 'depasse') ? 'danger' : stats.flotte.length ? 'alerte' : 'ok'}
              detail={stats.flotte[0] ? `${stats.flotte[0].vehicule.nom} · ${stats.flotte[0].libelle}` : 'échéances à jour'} onPress={() => router.push('/flotte')} />
            {d.stockArticles.length ? <Tuile icone="cube-outline" titre="Stock bas" valeur={String(stats.stock.length)} ton={stats.stock.some(x => x.etat.qte <= 0) ? 'danger' : stats.stock.length ? 'alerte' : 'ok'}
              detail={stats.stock[0] ? `${stats.stock[0].article.nom} : ${fmtNum(stats.stock[0].etat.qte)} ${stats.stock[0].article.unite}` : 'au-dessus des seuils'} onPress={() => router.push('/stock')} /> : null}
          </View>
        </>
      )}

      <View style={{ flexDirection: large ? 'row' : 'column', gap: large ? 18 : 14, alignItems: 'flex-start' }}>
        <View style={{ flex: large ? 1.1 : undefined, width: large ? undefined : '100%', gap: 12 }}>
          <SectionTitre>Aujourd'hui sur le chantier</SectionTitre>
          <Carte>
            <Choix label="Chantier" value={chantier?.id ?? ''} options={chantiersOpt} onChange={setCur} recherche placeholder="Choisir le chantier du jour" />
            {!chantier ? (
              <EtatVide icone="business-outline" titre="Aucun chantier choisi" texte="Choisissez le chantier du jour pour voir l'équipe pointée et le rapport." />
            ) : (
              <>
                <View style={{ flexDirection: 'row', gap: 10, flexWrap: 'wrap' }}>
                  <Badge icone="people" texte={`${jour!.personnes.length} pointé${jour!.personnes.length > 1 ? 's' : ''} · ${fmtNum(jour!.heures)} h`} ton={jour!.personnes.length ? 'ok' : 'neutre'} />
                  <Badge icone="document-text" texte={rapport ? 'Rapport fait' : 'Rapport à faire'} ton={rapport ? 'ok' : 'alerte'} />
                  {jour!.livraisons ? <Badge icone="cube" texte={`${jour!.livraisons} livraison${jour!.livraisons > 1 ? 's' : ''}`} ton="info" /> : null}
                </View>
                {prevu ? (
                  <Text style={{ fontFamily: F.r, fontSize: 13.5, color: C.mute }}>
                    Prévu au planning{prevu.debut ? ` (${prevu.debut})` : ''} : {prevu.personnes.map(p => {
                      const ok = jour!.personnes.some(x => x.nom === p.nom);
                      return `${p.nom}${ok ? ' ✓' : ''}`;
                    }).join(', ') || 'personne'}{prevu.vehicules.length ? ` · ${prevu.vehicules.map(v => d.flotte.find(x => x.id === v)?.nom ?? '').join(', ')}` : ''}
                  </Text>
                ) : null}
                {jour!.personnes.length ? (
                  <View>
                    {jour!.personnes.map((p, i) => (
                      <LigneListe key={p.nom} icone={p.interim ? 'person-outline' : 'person'} titre={p.nom} sousTitre={p.interim ? 'Intérim' : 'Salarié'}
                        droite={`${fmtNum(p.heures)} h`} derniere={i === jour!.personnes.length - 1} />
                    ))}
                  </View>
                ) : (
                  <EtatVide icone="people-outline" titre="Personne n'est pointé aujourd'hui"
                    action={<Bouton type="principal" icone="people" titre="Saisir les heures de l'équipe" onPress={() => router.push('/equipe')} />} />
                )}
              </>
            )}
          </Carte>
        </View>

        <View style={{ flex: large ? 1 : undefined, width: large ? undefined : '100%', gap: 12 }}>
          <SectionTitre>Actions rapides</SectionTitre>
          <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 12 }}>
            <Action icone="calendar" titre="Planning" detail={nbDemain ? `${nbDemain} chantier${nbDemain > 1 ? 's' : ''} prévu${nbDemain > 1 ? 's' : ''} le ${demain.slice(8, 10)}/${demain.slice(5, 7)}` : 'Équipes et engins de la semaine'} lien="/planning" />
            <Action icone="people" titre="Heures de l'équipe" detail="Tout le monde en une fois" lien="/equipe" />
            <Action icone="document-text" titre={rapport ? 'Rapport du jour' : 'Faire le rapport'} detail="Météo, travaux, photos" lien="/rapport" />
            <Action icone="cube" titre="Livraison" detail="Matériaux, photo du BL" lien={{ pathname: '/saisir', params: { type: 'mat' } }} />
            <Action icone="cart" titre="Bon de commande" detail="PDF pour le fournisseur" lien={{ pathname: '/commande', params: { id: 'nouveau' } }} />
            <Action icone="file-tray-stacked" titre="Sortie de stock" detail="Du dépôt vers le chantier" lien={{ pathname: '/stock-mouvement', params: { type: 'sortie' } }} />
            <Action icone="file-tray-full" titre="Stock du dépôt" detail="Entrées, inventaire, alertes" lien="/stock" />
          </View>
        </View>
      </View>

      {stats && (
        <View style={{ flexDirection: large ? 'row' : 'column', gap: large ? 18 : 14, alignItems: 'flex-start' }}>
          <View style={{ flex: large ? 1 : undefined, width: large ? undefined : '100%', gap: 12 }}>
            <SectionTitre>Heures par semaine</SectionTitre>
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
                    {fmtNum(r.heuresSemaine)} h cette semaine{r.margeProjetee != null ? ` · marge projetée ${fmtEuro(r.margeProjetee)}` : ' · pas de devis relié'}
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
