// Onglet « Plus » : tous les autres écrans, rangés par usage, selon le rôle.
import { Text, View } from 'react-native';
import { router, type Href } from 'expo-router';
import { useData } from '../../lib/store';
import { aValider } from '../../lib/validation';
import { ouvrirConfidentialite, ouvrirTuto } from '../../lib/liens';
import { Badge, C, Carte, Ecran, F, LigneListe, SectionTitre, type NomIcone } from '../../components/ui';

type Entree = { icone: NomIcone; titre: string; sousTitre: string; lien?: Href; action?: () => void; badge?: number; admin?: boolean };

export default function Plus() {
  const { profil, saisies, reglages, enLigne, enAttente, synchro, derniereSynchro, synchroniser } = useData();
  const admin = profil?.role === 'admin';
  const conducteur = profil?.role === 'conducteur';
  const nb = admin && reglages.validationHeures !== false ? aValider(saisies).length : 0;

  const sections: [string, Entree[]][] = conducteur ? [
    ['Aide', [{ icone: 'play-circle-outline', titre: 'Voir le tuto', sousTitre: 'Vidéo de 2 minutes', action: ouvrirTuto }]],
    ['Compte', [{ icone: 'person-circle-outline', titre: 'Mon compte', sousTitre: 'Mot de passe, déconnexion', lien: '/reglages' }]],
  ] : [
    ['Chantier', [
      { icone: 'calendar-outline', titre: 'Planning', sousTitre: 'Équipes et engins de la semaine', lien: '/planning' },
      { icone: 'people-outline', titre: "Heures de l'équipe", sousTitre: 'Toute l\'équipe en une fois', lien: '/equipe' },
      { icone: 'document-text-outline', titre: 'Rapports de chantier', sousTitre: 'Rapports journaliers et PDF', lien: '/rapports' },
      { icone: 'cart-outline', titre: 'Bons de commande', sousTitre: 'Commandes fournisseurs en PDF', lien: '/commandes' },
      { icone: 'file-tray-full-outline', titre: 'Stock du dépôt', sousTitre: 'Entrées, sorties chantier, inventaire', lien: '/stock' },
      { icone: 'list-outline', titre: 'Journal des saisies', sousTitre: 'Recherche, filtres, export', lien: '/journal' },
      { icone: 'stats-chart-outline', titre: 'Récapitulatif', sousTitre: 'Totaux, budget prévu / réel', lien: '/recap' },
      { icone: 'create-outline', titre: "Relevés d'intérim", sousTitre: 'Par semaine, signés au doigt', lien: '/releve' },
    ]],
    ['Bureau', [
      { icone: 'checkmark-done-outline', titre: 'Heures à valider', sousTitre: 'Avant l\'envoi dans Costructor', lien: '/validation', badge: nb, admin: true },
      { icone: 'wallet-outline', titre: 'Récap mensuel pour la paie', sousTitre: 'PDF et tableau pour le comptable', lien: '/paie', admin: true },
      { icone: 'receipt-outline', titre: 'Contrôle des factures', sousTitre: 'Factures fournisseurs face aux livraisons', lien: '/factures', admin: true },
      { icone: 'key-outline', titre: 'Comptes et accès', sousTitre: 'Chefs de chantier, conducteurs', lien: '/comptes', admin: true },
    ]],
    ['Application', [
      { icone: 'play-circle-outline', titre: 'Voir le tuto', sousTitre: 'Vidéo de 2 minutes', action: ouvrirTuto },
      { icone: 'settings-outline', titre: admin ? 'Réglages' : 'Mon compte', sousTitre: admin ? 'Barème, agences, rappel, mot de passe' : 'Rappel, mot de passe, déconnexion', lien: '/reglages' },
      { icone: 'shield-checkmark-outline', titre: 'Confidentialité', sousTitre: 'Données collectées et hébergement', action: ouvrirConfidentialite },
    ]],
  ];

  return (
    <Ecran>
      <Carte style={{ flexDirection: 'row', alignItems: 'center', gap: 12 }}>
        <View style={{ width: 44, height: 44, borderRadius: 22, backgroundColor: C.nuit, alignItems: 'center', justifyContent: 'center' }}>
          <Text style={{ fontFamily: F.titre, fontSize: 18, color: C.acc }}>{(profil?.nom ?? '?').slice(0, 1).toUpperCase()}</Text>
        </View>
        <View style={{ flex: 1 }}>
          <Text style={{ fontFamily: F.sb, fontSize: 16, color: C.ink }}>{profil?.nom ?? '…'}</Text>
          <Text style={{ fontFamily: F.r, fontSize: 13.5, color: C.mute }}>{admin ? 'Responsable' : conducteur ? 'Conducteur' : 'Chef de chantier'}</Text>
        </View>
        <Text onPress={synchroniser} style={{ fontFamily: F.m, fontSize: 13, color: !enLigne ? C.err : C.mute, textAlign: 'right' }}>
          {!enLigne ? `Hors ligne${enAttente ? ` · ${enAttente} en attente` : ''}` : synchro ? 'Synchro…' : enAttente ? `${enAttente} en attente` : derniereSynchro ? `À jour ${new Date(derniereSynchro).toLocaleTimeString('fr-FR', { hour: '2-digit', minute: '2-digit' })}` : 'À jour'}
        </Text>
      </Carte>
      {sections.map(([titre, entrees]) => {
        const visibles = entrees.filter(e => !e.admin || admin);
        if (!visibles.length) return null;
        return (
          <View key={titre} style={{ gap: 8 }}>
            <SectionTitre>{titre}</SectionTitre>
            <Carte style={{ paddingVertical: 4, gap: 0 }}>
              {visibles.map((e, i) => (
                <LigneListe key={e.titre} icone={e.icone} titre={e.titre} sousTitre={e.sousTitre} derniere={i === visibles.length - 1}
                  ton={e.badge ? 'alerte' : 'neutre'}
                  droite={e.badge ? <Badge texte={String(e.badge)} ton="alerte" /> : undefined}
                  onPress={() => (e.action ? e.action() : router.push(e.lien!))} />
              ))}
            </Carte>
          </View>
        );
      })}
    </Ecran>
  );
}
