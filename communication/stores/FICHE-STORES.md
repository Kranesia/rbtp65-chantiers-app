# Sortie sur les stores : fiche et liste de contrôle

L'application est prête techniquement. Ce qui reste demande **vos comptes** (Apple, Google) : personne d'autre ne peut les ouvrir.

## 1. Ce que vous devez faire (une fois)

| Étape | Où | Délai | Coût |
|---|---|---|---|
| Numéro **D-U-N-S** de RBTP65 EURL | dnb.com (demande gratuite pour Apple) | 5 à 15 jours | gratuit |
| **Apple Developer Program**, au nom de l'entreprise | developer.apple.com | 1 à 3 jours après le D-U-N-S | 99 €/an |
| **Google Play Console**, compte organisation | play.google.com/console | 1 à 3 jours | 25 € une fois |
| Créer un **compte de démonstration** « chef de chantier » dans l'appli (Réglages → Gérer les comptes) | application | 2 min | — |

Quand les comptes existent, dites-le moi : je lance les builds (`eas build --profile production`) et l'envoi (`eas submit`). EAS gère seul les certificats et les clés de signature.

## 2. Mode de diffusion conseillé

L'application est réservée à vos équipes. Apple refuse en général les applis internes sur l'App Store public (règle 3.2).

- **iPhone** : **TestFlight** pour commencer (jusqu'à 100 testeurs internes, sans vérification longue), puis demande de **distribution non répertoriée** (« unlisted app ») : l'appli n'apparaît pas dans les recherches, seuls ceux qui ont le lien l'installent.
- **Android** : piste **tests internes** de Google Play (jusqu'à 100 testeurs), ou fichier **APK** envoyé directement aux téléphones (profil `preview`, aucun compte Google nécessaire).
- Le **site installable** (GitHub Pages) continue de marcher en parallèle.

## 3. Fiche (à copier dans App Store Connect / Play Console)

- **Nom** : Chantiers RBTP65
- **Sous-titre** (30 car.) : Heures, rapports et flotte TP
- **Catégorie** : Productivité (secondaire : Économie et entreprise)
- **Description courte** (Google, 80 car.) : Suivi de chantier pour les équipes RBTP65 : heures, rapports, budget, flotte.
- **Description** :

> L'application de suivi de chantier des équipes RBTP65 (travaux publics, Hautes-Pyrénées).
>
> • Heures de toute l'équipe en une fois : zones de déplacement et paniers calculés selon le barème des travaux publics.
> • Rapport de chantier du jour avec photos et dictée, PDF à envoyer au client.
> • Matériaux, locations et bons de commande, photo du bon de livraison.
> • Budget prévu face au réel, chantier par chantier.
> • Relevés d'intérim signés au doigt, récap mensuel pour la paie.
> • Flotte : pleins, relevés, pannes, échéances (contrôle technique, VGP…).
> • Fonctionne sans réseau : tout part dès que le téléphone capte.
>
> Réservée aux comptes créés par l'entreprise.

- **Mots-clés** (Apple, 100 car.) : chantier,BTP,travaux publics,heures,pointage,rapport,intérim,flotte,engins,panier
- **URL de confidentialité** : https://kranesia.github.io/rbtp65-chantiers-app/confidentialite.html
- **URL d'assistance** : https://kranesia.github.io/rbtp65-chantiers-app/ (ou une page du site RBTP65)
- **Âge** : 4+ / Tout public

## 4. Questionnaires de confidentialité

- **Données collectées** : nom et e-mail (compte), heures et coûts de travail, photos de chantier, position *non* collectée.
- **Usage** : fonctionnement de l'application uniquement. **Aucun pistage, aucune publicité, aucune revente.**
- **Liées à l'identité** : oui (compte professionnel). **Chiffrées en transit** : oui (HTTPS). **Suppression** : sur demande au responsable.
- **Chiffrement (export)** : uniquement HTTPS standard → « ITSAppUsesNonExemptEncryption = false » (déjà réglé).

## 5. Note pour la vérification Apple / Google

> Application interne de l'entreprise RBTP65 EURL (travaux publics). Les comptes sont créés par le responsable ; il n'y a pas d'inscription publique.
> Compte de démonstration : identifiant ……… / mot de passe ……… (rôle chef de chantier, avec un chantier d'essai).

## 6. Visuels

- Icône 1024×1024 : `assets/icon.png` (logo RBTP65).
- Captures **iPhone 6,7 pouces** (1290 × 2796) : `iphone-6.7/` — Apple les réutilise pour les autres tailles d'iPhone.
- Captures **Android** (1080 × 1920) : `android/`.
- Toutes les captures utilisent des **données fictives** (noms, client, devis).

## 7. Ce qui est déjà prêt dans le projet

- Identifiants `fr.rbtp65.chantiers` (iPhone et Android), numérotation automatique des builds.
- `app.config.js` : la version store suit la version de l'appli pour les mises à jour à distance, sans casser les essais dans Expo Go.
- Canaux de mise à jour `production` et `preview` (`eas.json`).
- Textes des autorisations (appareil photo, photos) en français.
- Mise à jour à distance de la version store : `RBTP65_STORE=1 npx eas-cli@latest update --branch production --environment production`.
