# Mise en service de l'administration simple

L'espace d'administration est accessible directement par `/Admin/`. La connexion utilise volontairement une vérification simple côté navigateur : la page lit la valeur de `motDePasseAdmin` dans Realtime Database et la compare au code saisi.

## Fonctionnement

- Aucun Cloud Function, terminal, Firebase CLI, Node.js ou Google Cloud Shell n'est nécessaire.
- La page se connecte avec l'authentification anonyme Firebase déjà utilisée par le site.
- Les annonces sont ajoutées directement dans `announcements`.
- Les catalogues documents et projets sont lus et enregistrés dans `siteContent`.
- Les anciennes données JSON servent de catalogue initial si les nœuds Firebase n'existent pas encore.

## Règles Realtime Database

Le fichier `database.rules.json` contient les règles complètes fournies pour ce projet, avec deux adaptations :
- `motDePasseAdmin` est lisible par les utilisateurs authentifiés anonymement afin que la page puisse comparer le code. L'écriture client reste refusée.
- `siteContent` reste lisible par les utilisateurs authentifiés et devient modifiable par tout utilisateur authentifié, pour permettre à l'interface d'administration d'enregistrer directement les modifications.

**Conséquence assumée : cette méthode n'est pas une vraie protection.** Le code administrateur peut être récupéré par une personne qui inspecte les requêtes ou le JavaScript. Toute personne qui obtient une session anonyme peut aussi modifier `siteContent`. N'utilise pas ce mécanisme pour protéger des données sensibles ou des opérations importantes.

Les règles existantes de `boitesNoel`, `boitesNoelEtape2`, `announcements`, `motDePasse` et `dashboard/content` sont conservées.

## Mise en service

1. Vérifier le fichier `database.rules.json` dans Firebase Console → Realtime Database → Règles.
2. Publier ces règles dans la console Firebase. Cela ne nécessite ni terminal ni déploiement Cloud Functions.
3. Vérifier que l'authentification anonyme est activée dans Firebase Authentication.
4. Publier les changements du site GitHub Pages après les avoir vérifiés.

Le mot de passe administrateur est lu à la racine de la base, sous le nom exact `motDePasseAdmin`. Change le code qui a été partagé dans une conversation avant d'utiliser cette version.
