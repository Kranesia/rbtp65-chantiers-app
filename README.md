# Chantiers RBTP65 : application mobile

Application iOS et Android de suivi de chantier pour RBTP65 (Lourdes). C'est la version « store » de l'outil web : même fonctionnement, avec en plus un compte par utilisateur et la saisie **hors ligne**.

- **Saisir** : matériaux et fournitures (prix du catalogue Costructor), feuilles d'heures (salariés et intérimaires), locations (pelle, camion…).
- **Heures** : la zone de déplacement est calculée depuis la commune du chantier. Le panier est coché d'office si la fin est après 14 h.
- **Coûts** : un intérimaire coûte heures × brut horaire × coefficient de l'agence, plus panier, trajet et transport.
- **Journal** : filtres, recherche et export CSV. **Récap** : totaux par période, par personne, par engin et par matériau.
- **Chantiers** : création, modification et suppression ; distance et zone automatiques.
- **Planning** (Accueil ou Plus → Planning) : par semaine, une affectation par chantier et par jour (heure de rendez-vous, équipe, engins et véhicules) ; vue par jour (téléphone) ou tableau chantiers × jours (ordinateur) ; conflits signalés (même personne ou même engin sur deux chantiers) ; copie au jour suivant, jusqu'à vendredi, semaine suivante, ou reprise de la semaine précédente ; PDF de la semaine à partager. La veille à 16 h 30, chacun reçoit son chantier du lendemain (chefs et conducteurs ayant un compte) et le responsable un résumé. Le jour J, « Heures de l'équipe » coche l'équipe prévue.
- **Stock du dépôt** (Plus → Stock du dépôt) : articles (catégorie, emplacement, seuil d'alerte, lien au catalogue), entrées chiffrées (ou un bon de commande entier « livré au dépôt »), sorties vers un chantier et retours, inventaire avec écarts, prix moyen pondéré et valeur du stock, état du stock et feuille de comptage en PDF. Une sortie charge le chantier au prix moyen (saisie « matériaux » liée), un retour le décharge ; les entrées comptent dans le contrôle des factures. Stock bas sur l'accueil et le lundi dans le rappel du responsable.
  - **Étiquettes QR** (PDF, 21 par planche A4) : scannées avec l'appareil photo du téléphone, elles ouvrent la fiche de l'article ; bouton « Scanner » dans l'appli (QR RBTP65, code-barres du fabricant ou référence).
  - **Commandes à préparer** : articles sous le seuil regroupés par fournisseur habituel, quantité à recommander, bon de commande en brouillon livré au dépôt.
  - **Stock par emplacement** : dépôt, container et chaque véhicule de la flotte ; transferts dépôt ↔ camion, sorties depuis un camion, inventaire par emplacement, chargement visible sur la fiche du véhicule.
- **Flotte** : fiches des véhicules, camions et engins, avec leurs échéances (contrôle technique, assurance, VGP, chronotachygraphe, révision) et une alerte 30 jours avant. Le carnet de bord, rempli par les équipes, note les pleins, les relevés de compteur, les entretiens et les pannes, avec photos. On y voit la consommation et les dépenses. Un engin du parc se choisit dans « Location » : son coût du jour est alors imputé au chantier. Seul le patron crée et modifie les fiches.
- **Réglages** (patron uniquement) : point de départ, panier, barème des zones, agences d'intérim et leur coefficient.

## Architecture

| Élément | Choix |
|---|---|
| Application | Expo SDK 58 (React Native 0.88), Expo Router, TypeScript |
| Serveur | Supabase : base Postgres, comptes et règles d'accès (RLS) |
| Hors ligne | Les données sont stockées sur le téléphone (expo-sqlite). Les saisies faites sans réseau partent en file d'attente et sont envoyées dès le retour du réseau. |
| Build et publication | EAS Build et EAS Submit, sans Mac ni Android Studio |

```
src/app/            écrans (login, onglets Saisir / Journal / Récap / Chantiers / Réglages)
src/components/     composants d'interface
src/lib/calc.ts     règles métier : zones, heures, paniers, coûts (testées par vitest)
src/lib/store.tsx   données locales et synchronisation avec Supabase
src/data/           communes des départements 65, 64, 32 et 31 (coordonnées)
supabase/migrations schéma de la base
scripts/            import du catalogue Costructor et reprise des données de la version web
data/               export de la version web (non versionné)
```

## Version site web installable (iPhone et Android, sans store)

L'application est aussi publiée comme site web : https://kranesia.github.io/rbtp65-chantiers-app/
Sur iPhone : l'ouvrir dans **Safari**, bouton **Partager** → **Sur l'écran d'accueil**. Elle s'ouvre ensuite en plein écran comme une application, et fonctionne sans réseau (saisies envoyées au retour du réseau).
Sur Android : Chrome → menu ⋮ → **Ajouter à l'écran d'accueil** (ou **Installer l'application**).

- Publication automatique : chaque envoi sur `main` reconstruit le site (`.github/workflows/site.yml`, GitHub Pages).
- En local : `npm run build:web` produit le site dans `dist/`.
- Fichiers propres au web : `public/` (icônes, manifeste, service worker hors ligne), `src/lib/kv.web.ts` (stockage IndexedDB).
- Pour un autre hébergement, changer `experiments.baseUrl` dans `app.json` (chemin du site, vide pour un domaine dédié).

## 1. Mettre en place Supabase (une fois)

1. Créez un projet sur supabase.com. La région Europe (Paris ou Francfort) convient pour le RGPD.
2. Dans **SQL Editor**, collez et exécutez `supabase/migrations/0001_init.sql`, puis `supabase/migrations/0002_droits.sql`.
3. Dans **Authentication → Providers → Email**, désactivez l'inscription libre (« Allow new users to sign up »). Seul le responsable crée les comptes.
4. Créez les comptes dans **Authentication → Users → Add user**, avec e-mail et mot de passe. Chaque compte reçoit le rôle « chef ».
5. Passez votre propre compte en administrateur. Dans le SQL Editor :
   ```sql
   update profils set role = 'admin' where id = (select id from auth.users where email = 'votre@email.fr');
   ```
   Pour retirer l'accès à quelqu'un : `update profils set actif = false where …`.
6. Copiez `.env.example` en `.env`, puis renseignez l'URL du projet et la clé `anon` (Project Settings → API). La clé `service_role` sert seulement aux scripts d'import : elle ne doit jamais aller dans l'application ni sur GitHub.

## 2. Reprendre les données et le catalogue

```bash
npm install
npm run import:artifact -- data      # réglages (dont l'agence Crit intérim, coef 2,02), 185 articles du catalogue, chantiers
```

**Mettre à jour les prix Costructor.** Costructor n'offre pas d'API publique. Demandez à Claude, avec le connecteur Costructor : « exporte product_list (supply et material) en JSON ». Lancez ensuite :

```bash
npm run import:catalogue -- export-supply.json export-material.json
```

Les règles sont les mêmes que dans la version web :
- les unités j, SEM, mois et h, ou « Forfait » sur du matériel, vont en **location** ;
- les prestations « Pose… », « Tranchée… » et « Décapage… » sont exclues ;
- les articles absents des exports sont retirés (option `--garder` pour les conserver).

## 3. Essayer l'application

```bash
npm start            # puis scanner le QR code avec Expo Go (Android / iPhone)
npm run typecheck    # contrôle TypeScript
npm test             # tests des règles de calcul
```

Toutes les bibliothèques utilisées sont incluses dans Expo Go : aucun build n'est nécessaire pour tester.

### Tester sur iPhone sans compte Apple (Expo Go)

```bash
npx eas-cli@latest update --branch preview --environment preview --platform ios --message "…"
```

Puis, sur l'iPhone : installer **Expo Go** (App Store), se connecter avec le compte Expo **rbtp65**, ouvrir l'onglet du projet « rbtp65-chantiers » et lancer la dernière mise à jour de la branche `preview`.
`app.json` contient pour cela `"runtimeVersion": "exposdk:58.0.0"` : avant le premier build pour les stores, le remplacer par `{ "policy": "appVersion" }`.
L'adresse et la clé publique Supabase sont enregistrées dans les variables d'environnement EAS du projet (preview, production, development).

## 4. Publier sur les stores

### Comptes à ouvrir

- **Apple Developer Program** : 99 €/an. Inscrivez-vous au nom de la société, ce qui demande un numéro **D-U-N-S**, gratuit mais avec plusieurs jours de délai.
- **Google Play Console** : 25 € une fois. Un compte d'organisation demande aussi un D-U-N-S.
- **Expo** (expo.dev) : gratuit. L'offre gratuite d'EAS suffit pour quelques builds par mois.

### Builds et envoi

```bash
npx eas-cli@latest login
npx eas-cli@latest init                                   # relie le projet à votre compte Expo
npx eas-cli@latest env:create --name EXPO_PUBLIC_SUPABASE_URL --value https://….supabase.co --environment production
npx eas-cli@latest env:create --name EXPO_PUBLIC_SUPABASE_ANON_KEY --value … --environment production
npx eas-cli@latest build --profile preview --platform android   # APK à installer directement sur les téléphones
npx eas-cli@latest build --profile production --platform all
npx eas-cli@latest submit --platform ios
npx eas-cli@latest submit --platform android
```

Les identifiants sont `fr.rbtp65.chantiers`. EAS gère les certificats et les clés de signature.

### Application réservée à l'entreprise

L'application ne sert qu'à vos équipes. Apple refuse en général ce type d'application sur l'App Store public (règle 3.2). Trois voies sont possibles :

- **iPhone** : publier en **app non répertoriée** (« unlisted »), sur demande à Apple ; seuls ceux qui ont le lien la trouvent. On peut aussi passer par **TestFlight** (jusqu'à 100 testeurs internes, builds valables 90 jours).
- **Android** : utiliser la piste **tests internes** (jusqu'à 100 testeurs) ou une publication privée par Managed Google Play. Encore plus simple : l'**APK** du profil `preview`, envoyé directement aux téléphones.
- Dans tous les cas, prévoyez un **compte de démonstration** pour la vérification Apple et Google (un compte « chef » avec un chantier test).

### Fiches store : ce qu'il faut fournir

- **Politique de confidentialité**, à une adresse web : les données sont les noms des salariés, leurs heures et leurs coûts, hébergés chez Supabase. Il n'y a ni pistage ni publicité.
- **Questionnaires** : « App Privacy » chez Apple, « Sécurité des données » chez Google. Les données sont liées à un compte professionnel et ne servent pas au suivi publicitaire.
- **Visuels** : icône 1024×1024 (`assets/icon.png`, logo RBTP65) et captures d'écran iPhone et Android, avec des données fictives : `communication/stores/`. Fiche complète et liste de contrôle : `communication/stores/FICHE-STORES.md`.
- **Suppression de compte** : elle n'est pas obligatoire, car on ne peut pas créer de compte depuis l'application.

## Points à vérifier

- **Barème 2026 des indemnités TP Occitanie** (ouvriers, accord du 8 décembre 2025) : panier 14,10 €, et pour les zones 1 à 5 un trajet de 2,20 à 9,45 € et un transport de 3,63 à 18,09 €. Les montants viennent de sources secondaires concordantes, pas du texte officiel : comparez-les avec votre fédération (FRTP Occitanie). Le bouton « Remplir avec le barème » des Réglages se met à jour dans `src/lib/calc.ts`, à revoir chaque année.
- **Zones** : distance à vol d'oiseau entre le point de départ et le centre de la commune du chantier. Pour un cas particulier, la distance peut être forcée sur la fiche chantier.
- **Intérim** : le coefficient s'applique au salaire brut uniquement. Les indemnités sont ajoutées sans coefficient.

## Gestion des comptes depuis l'application

Réglages → **Gérer les comptes** (responsable uniquement) : créer un compte avec mot de passe provisoire et envoyer les accès par SMS ou e-mail, changer le nom ou le rôle, donner un nouveau mot de passe, désactiver ou réactiver un accès. Chacun peut changer son propre mot de passe dans Réglages.

Côté serveur : fonction Supabase `supabase/functions/comptes` (seule à utiliser la clé secrète) et migrations `0003_comptes.sql` et `0004_droits_serveur.sql`. Redéployer après modification :

```bash
npx supabase@latest functions deploy comptes --remote=pfxaslhjaxwyyzvsurmi --use-api --no-verify-jwt
```

## Mise à jour automatique avec Costructor (3 fois par jour : 6 h, 12 h, 17 h)

Une tâche programmée Claude lit à 6 h, 12 h et 17 h (heure de Paris) le catalogue Costructor (fournitures et matériels) et lance
`node scripts/sync-catalogue.mjs --auto` : nouveaux articles ajoutés, prix modifiés mis à jour, articles supprimés retirés de la liste
(les saisies déjà faites gardent leur prix). Sécurité : si la lecture semble incomplète (moins de 70 % des articles actuels), rien n'est modifié.
Essai sans écriture : `node scripts/sync-catalogue.mjs --auto --essai`.

## Liaison des heures avec Costructor (à chaque synchronisation)

La même tâche (6 h, 12 h, 17 h) :
- **Équipe** : récupère les salariés Costructor, proposés dans la feuille d'heures (« Salarié »). Un nom hors liste (« Autre ») n'est pas envoyé.
- **Chantiers** : chaque chantier « en cours » de l'application est créé dans Costructor (ou relié à un chantier actif du même nom).
- **Salariés** : chaque feuille d'heures devient des pointages Costructor (travail coupé à 12 h par la pause, panier, déplacement avec zone z1a/z1b/z2… selon la distance), à valider dans Costructor.
- **Intérimaires** : envoyés en heures manuelles du chantier (« [App] Intérim … »), coût horaire = coût complet de l'application / heures (brut × coef + panier + trajet + transport). Les heures manuelles saisies à la main dans Costructor sont conservées.
- Modification dans l'application → pointages mis à jour. Suppression → pointages marqués « ⚠ À SUPPRIMER » (rien n'est supprimé automatiquement dans Costructor) et listés dans le compte rendu.
- Seules les saisies créées à partir du 21/12/2026 sont envoyées (`DEBUT` dans `scripts/costructor.mjs`).

Commandes : `node scripts/costructor.mjs plan` (ce qui reste à envoyer), `node scripts/costructor.mjs bilan`. Tests : `npm test`.

## Politique de confidentialité

Page publique : https://kranesia.github.io/rbtp65-chantiers-app/confidentialite.html (fichier `public/confidentialite.html`),
accessible depuis l'écran de connexion et Réglages. À indiquer dans App Store Connect et Google Play Console.
Mettre à jour la date et le contenu si l'application traite de nouvelles données ou change de prestataire.

## Bons de commande (onglet « Commandes »)

- Création d'un bon par chantier : fournisseur (liste des fournisseurs Costructor mise à jour à 6 h, 12 h et 17 h, ou saisie libre), livraison (sur chantier, enlèvement, autre adresse, date souhaitée, contact), articles du catalogue ou lignes libres, remarques.
- **PDF** au format du bon de commande Costructor (logo, mentions légales, tableau, totaux HT/TVA/TTC, cadre « Bon pour accord ») : bouton « PDF : envoyer par e-mail ou SMS » → menu de partage du téléphone (Mail, Messages, WhatsApp…) ; sur ordinateur, le PDF est téléchargé.
- Numérotation propre à l'application : `BCA<année>-<initiales><rang>` (ex. BCA2026-BR001), distincte des numéros Costructor (BCF…).
- Statuts : brouillon → envoyée → livrée (ajoute les articles aux saisies matériaux/locations du chantier) ou annulée.
- Les bons ne sont pas envoyés dans Costructor (ils ne comptent pas dans sa rentabilité). Mentions légales : `src/lib/entreprise.ts` ; mise en page : `src/lib/commande.ts`.

## Rapports de chantier, photos, budget, rappel de 16 h 30

- **Rapport journalier** (Saisir → « Rapport de chantier du jour », ou Chantiers → Rapports) : météo, intempéries (heures d'arrêt), travaux réalisés, problèmes, sécurité, visites, jusqu'à 10 photos. Effectif, engins et livraisons sont repris des saisies du jour. PDF partageable (client, maître d'œuvre). Le texte du rapport est publié sur le fil du chantier dans Costructor à la synchronisation de 17 h (ou au matin pour un rapport fini plus tard) (privé, sans les photos : Costructor n'accepte pas l'envoi automatique de fichiers).
- **Photos** : stockage Supabase privé (`photos`), compressées à 1600 px ; prises hors ligne, elles partent au retour du réseau. Photo du **bon de livraison** sur les saisies matériaux (vignettes dans le journal).
- **Budget prévu / réel** (Récap, chantier sélectionné) : le responsable choisit le devis Costructor accepté du chantier ; à la synchronisation suivante (6 h, 12 h ou 17 h), le détail du devis est lu (`quote_get`) et transformé en postes (fournitures, engins, main-d'œuvre, sous-traitance, prix d'achat). L'application compare avec les saisies : quantités, coûts, heures, dépenses hors devis, marge projetée.
- **Rappel 16 h 30** (Réglages, chacun sur son téléphone) : sur le site installé, notification Web Push envoyée par la fonction Supabase `rappel` (pg_cron, lundi–vendredi) seulement si les heures du jour ou le rapport ne sont pas saisis ; iPhone : iOS 16.4+ et application ajoutée à l'écran d'accueil. Dans l'application native : notification locale programmée.
  Clés VAPID : publique dans `src/lib/rappel.web.ts`, privée et secret d'appel dans les secrets des fonctions Supabase.

## Relevé d'heures hebdomadaire des intérimaires

Récap → « Relevé d'heures intérimaires (par semaine) » : semaine dernière par défaut (ou cette semaine, ou n'importe quelle semaine).
Un PDF par agence : chaque intérimaire jour par jour (chantier, début, fin, pause, heures, panier, zone), total de la semaine, heures au-delà de 35 h,
paniers, jours par zone, cadre de visa. Envoi par le menu de partage (Mail…). L'e-mail de chaque agence se renseigne dans Réglages → Agences d'intérim.
Signatures : sur l'écran du relevé, « Faire signer » ouvre une zone de signature au doigt pour chaque intérimaire (table `signatures`, une par intérimaire, agence et semaine).
Si les heures changent après signature, l'application demande de refaire signer. Le cadre de visa porte le cachet RBTP65 (`assets/cachet-entreprise.png`, intégré dans `src/lib/signature-entreprise.ts`).

## Récap mensuel pour la paie

Récap → « Récap mensuel pour la paie » (responsable uniquement). Par salarié (hors intérimaires) : jours travaillés, heures, heures supplémentaires
par semaine civile (au-delà de 35 h : 25 % jusqu'à 43 h, 50 % au-delà), paniers (un par jour), jours par zone (zone la plus éloignée du jour),
indemnités de trajet et de transport (montants figés à la saisie). Export PDF (A4 paysage, détail par semaine) et tableau Excel (CSV `;`).
E-mail du comptable : Réglages → Paie.
