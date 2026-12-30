// Menu de gauche sur ordinateur : toujours visible, rubriques dépliantes (une seule ouverte à la fois).
// Remplace la barre d'onglets et la page « Plus », qui restent celles du téléphone.
import { useEffect, useState } from 'react';
import { Image, Pressable, ScrollView, Text, View } from 'react-native';
import { router, useGlobalSearchParams, usePathname, type Href } from 'expo-router';
import { Ionicons } from '@expo/vector-icons';
import { useData } from '../lib/store';
import { aValider } from '../lib/validation';
import { ouvrirConfidentialite, ouvrirTuto } from '../lib/liens';
import { StatutSynchro } from './commun';
import { C, F, useLarge, type NomIcone } from './ui';

type Lien = { titre: string; chemin?: string; params?: Record<string, string>; action?: () => void; admin?: boolean; badge?: number };
type Rubrique = { titre: string; icone: NomIcone; chemin?: string; liens?: Lien[]; aussi?: string[]; badge?: number };

const ONGLETS = ['/', '/saisir', '/chantiers', '/flotte', '/plus'];

function rubriques(role: string | undefined, nb: number): Rubrique[] {
  const admin = role === 'admin';
  const flotte: Rubrique = { titre: 'Flotte', icone: 'car-outline', aussi: ['/vehicule', '/evenement'], liens: [
    { titre: 'Véhicules et engins', chemin: '/flotte' },
    { titre: 'Faire le plein', chemin: '/evenement', params: { id: 'nouveau', type: 'plein' } },
    { titre: 'Relevé de compteur', chemin: '/evenement', params: { id: 'nouveau', type: 'releve' } },
    { titre: 'Signaler une panne', chemin: '/evenement', params: { id: 'nouveau', type: 'panne' } },
  ] };
  const aide: Lien[] = [{ titre: 'Voir le tuto', action: ouvrirTuto }, { titre: 'Confidentialité', action: ouvrirConfidentialite }];
  if (role === 'conducteur') return [flotte, { titre: 'Mon compte', icone: 'person-circle-outline', liens: [{ titre: 'Mot de passe, déconnexion', chemin: '/reglages' }, ...aide] }];
  const l: Rubrique[] = [
    { titre: 'Accueil', icone: 'home-outline', chemin: '/' },
    { titre: 'Saisir', icone: 'add-circle-outline', liens: [
      { titre: "Heures de l'équipe", chemin: '/equipe' },
      { titre: 'Matériaux et livraisons', chemin: '/saisir', params: { type: 'mat' } },
      { titre: 'Heures, une personne', chemin: '/saisir', params: { type: 'mo' } },
      { titre: 'Location', chemin: '/saisir', params: { type: 'loc' } },
      { titre: 'Journal des saisies', chemin: '/journal' },
    ] },
    { titre: 'Chantiers', icone: 'business-outline', aussi: ['/affectation', '/rapport'], liens: [
      { titre: 'Tous les chantiers', chemin: '/chantiers' },
      { titre: 'Planning', chemin: '/planning' },
      { titre: 'Rapports de chantier', chemin: '/rapports' },
      { titre: 'Récapitulatif', chemin: '/recap' },
    ] },
    { titre: 'Stock', icone: 'cube-outline', aussi: ['/stock-article'], liens: [
      { titre: 'Articles du dépôt', chemin: '/stock' },
      { titre: 'Sortie vers un chantier', chemin: '/stock-mouvement', params: { type: 'sortie' } },
      { titre: 'Entrée', chemin: '/stock-mouvement', params: { type: 'entree' } },
      { titre: 'Retour de chantier', chemin: '/stock-mouvement', params: { type: 'retour' } },
      { titre: 'Transfert', chemin: '/stock-mouvement', params: { type: 'transfert' } },
      { titre: 'Inventaire', chemin: '/inventaire' },
    ] },
    { titre: 'Achats', icone: 'cart-outline', aussi: ['/commande'], liens: [
      { titre: 'Bons de commande', chemin: '/commandes' },
      { titre: 'Commandes à préparer', chemin: '/reappro' },
      { titre: 'Contrôle des factures', chemin: '/factures', admin: true },
    ] },
    flotte,
    { titre: 'Bureau', icone: 'briefcase-outline', badge: nb, liens: [
      { titre: 'Heures à valider', chemin: '/validation', admin: true, badge: nb },
      { titre: 'Récap pour la paie', chemin: '/paie', admin: true },
      { titre: "Relevés d'intérim", chemin: '/releve' },
      { titre: 'Comptes et accès', chemin: '/comptes', admin: true },
    ] },
    { titre: 'Réglages et aide', icone: 'settings-outline', liens: [{ titre: admin ? 'Réglages' : 'Mon compte', chemin: '/reglages' }, ...aide] },
  ];
  return l.map(r => ({ ...r, liens: r.liens?.filter(x => admin || !x.admin) }));
}

/** Va à un écran sans empiler les pages : depuis le menu, on remplace la page ouverte. */
function aller(chemin: string, params: Record<string, string> | undefined, ici: string) {
  const href = (params ? { pathname: chemin, params } : chemin) as Href;
  if (ONGLETS.includes(chemin)) {
    if (router.canDismiss()) router.dismissAll();
    router.navigate(href);
  } else if (ONGLETS.includes(ici)) router.push(href);
  else router.replace(href);
}

export function MenuLateral() {
  const { pret, session, profil, saisies, reglages } = useData();
  const large = useLarge();
  const ici = usePathname();
  const { type } = useGlobalSearchParams<{ type?: string }>();
  const nb = profil?.role === 'admin' && reglages.validationHeures !== false ? aValider(saisies).length : 0;
  const liste = rubriques(profil?.role, nb);
  const estIci = (l: Lien) => l.chemin === ici && (!l.params?.type || ONGLETS.includes(ici) ? !l.params?.type : l.params.type === type);
  const contient = (r: Rubrique) => r.chemin === ici || Boolean(r.aussi?.includes(ici)) || Boolean(r.liens?.some(l => l.chemin === ici));
  const active = liste.find(contient)?.titre;
  const [ouverte, setOuverte] = useState<string | undefined>(active);
  // La rubrique de la page affichée se déplie d'elle-même.
  useEffect(() => { if (active) setOuverte(active); }, [active, ici]);

  if (!large || !pret || !session || ici === '/login') return null;
  return (
    <View role="navigation" aria-label="Menu" style={{ width: 256, backgroundColor: C.nuit }}>
      <View style={{ margin: 12, paddingVertical: 10, backgroundColor: '#ffffff', borderRadius: 8, alignItems: 'center' }}>
        <Image source={require('../../assets/logo.png')} style={{ width: 128, height: 58 }} resizeMode="contain" accessibilityLabel="RBTP65 Travaux publics" />
      </View>
      <ScrollView contentContainerStyle={{ paddingHorizontal: 8, paddingBottom: 16, gap: 2 }}>
        {liste.map(r => {
          const deplie = ouverte === r.titre && Boolean(r.liens);
          const courante = active === r.titre;
          return (
            <View key={r.titre}>
              <Pressable accessibilityRole="button" aria-expanded={r.liens ? deplie : undefined} aria-label={r.titre}
                onPress={() => (r.liens ? setOuverte(deplie ? undefined : r.titre) : aller(r.chemin!, undefined, ici))}
                style={(e) => ({ minHeight: 46, flexDirection: 'row', alignItems: 'center', gap: 12, paddingHorizontal: 12, borderRadius: 8,
                  backgroundColor: courante && !r.liens ? C.acc : (e as { hovered?: boolean }).hovered ? C.nuitTrait : 'transparent' })}>
                <Ionicons name={r.icone} size={21} color={courante ? (r.liens ? C.acc : C.accTxt) : C.nuitTxt} />
                <Text style={{ flex: 1, fontFamily: F.sb, fontSize: 15.5, color: courante && !r.liens ? C.accTxt : '#ffffff' }}>{r.titre}</Text>
                {r.badge && !deplie ? <Compteur n={r.badge} /> : null}
                {r.liens ? <Ionicons name={deplie ? 'chevron-up' : 'chevron-down'} size={16} color={C.nuitTxt} /> : null}
              </Pressable>
              {deplie ? (
                <View style={{ marginLeft: 22, paddingLeft: 10, marginBottom: 6, borderLeftWidth: 1, borderLeftColor: C.nuitTrait, gap: 1 }}>
                  {r.liens!.map(l => {
                    const actif = estIci(l);
                    return (
                      <Pressable key={l.titre} accessibilityRole="link" aria-current={actif ? 'page' : undefined}
                        onPress={() => (l.action ? l.action() : aller(l.chemin!, l.params, ici))}
                        style={(e) => ({ minHeight: 38, flexDirection: 'row', alignItems: 'center', gap: 8, paddingHorizontal: 12, borderRadius: 8,
                          backgroundColor: actif ? C.acc : (e as { hovered?: boolean }).hovered ? C.nuitTrait : 'transparent' })}>
                        <Text style={{ flex: 1, fontFamily: actif ? F.sb : F.r, fontSize: 14.5, color: actif ? C.accTxt : '#e4e7e9' }}>{l.titre}</Text>
                        {l.badge ? <Compteur n={l.badge} inverse={actif} /> : null}
                      </Pressable>
                    );
                  })}
                </View>
              ) : null}
            </View>
          );
        })}
      </ScrollView>
      <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 8, paddingLeft: 20, paddingRight: 10, paddingVertical: 10, borderTopWidth: 1, borderTopColor: C.nuitTrait }}>
        <Text style={{ flexShrink: 1, fontFamily: F.m, fontSize: 14, color: C.nuitTxt }} numberOfLines={1}>{profil?.nom ?? ''}</Text>
        <StatutSynchro sombre />
      </View>
    </View>
  );
}

function Compteur({ n, inverse }: { n: number; inverse?: boolean }) {
  return (
    <View style={{ minWidth: 22, height: 22, borderRadius: 11, paddingHorizontal: 6, alignItems: 'center', justifyContent: 'center', backgroundColor: inverse ? C.nuit : C.acc }}>
      <Text style={{ fontFamily: F.b, fontSize: 12.5, color: inverse ? '#ffffff' : C.accTxt }}>{n}</Text>
    </View>
  );
}
