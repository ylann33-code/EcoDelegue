# Mise en service de l'administration sécurisée

Cette version ajoute une administration séparée du site public, accessible directement par `/Admin/`. Elle utilise la valeur déjà présente dans Realtime Database à la racine sous le nom exact `motDePasseAdmin`. Le mot de passe n'est pas intégré au JavaScript public : la vérification est faite par une Cloud Function.

## Ce qui est prêt dans cette branche

- Connexion via la Cloud Function `verifyAdminPassword`, qui lit `motDePasseAdmin` côté serveur et renvoie un jeton Firebase avec le rôle `admin`.
- Limitation temporaire des tentatives de connexion (5 échecs par adresse IP sur une fenêtre de 15 minutes).
- Publication d'annonces par une Cloud Function, sans redemander le code habituel `motDePasse`.
- Édition des informations du catalogue de documents dans Firebase.
- Édition et création des fiches projets dans Firebase, choix parmi les 21 icônes SVG, dates, bannière, emojis et blocs de contenu réorganisables.
- Pages génériques pour les nouveaux projets. Les anciennes pages spéciales des boîtes de Noël sont conservées lors de leur édition.
- Lecture des catalogues Firebase par l'accueil et la page Documents, avec repli sur les fichiers JSON existants.

## Important : configuration Firebase à faire avant utilisation

**Cette branche n'est pas encore opérationnelle en production tant que les étapes suivantes ne sont pas faites.** Aucun déploiement Firebase n'a été lancé et aucune règle Firebase n'a été modifiée.

### 1. Vérifier la valeur du mot de passe

Dans Firebase Console → Realtime Database → Données, vérifie que la valeur est bien à la racine et que le nom est exactement `motDePasseAdmin`. Tu peux conserver cette entrée existante. Choisis ensuite un mot de passe long et difficile à deviner : un code à six chiffres est beaucoup trop facile à essayer, même avec une limitation des tentatives.

### 2. Vérifier les règles Realtime Database

C'est l'étape de sécurité la plus importante. Le nœud `motDePasseAdmin` ne doit jamais être lisible depuis un navigateur. Les règles doivent refuser sa lecture et son écriture aux clients. **Si une règle `.read: true` est définie à la racine, elle donne aussi accès à ce nœud : une règle plus basse ne peut pas annuler cette autorisation.** Il faut donc que la lecture soit refusée par défaut à la racine, puis autorisée uniquement sur les branches publiques nécessaires au site.

À intégrer dans les règles existantes, en conservant les autorisations nécessaires aux fonctionnalités déjà en place :

- `motDePasseAdmin` : lecture et écriture client refusées.
- `siteContent` : lecture pour les utilisateurs authentifiés si le site public doit afficher les catalogues ; écriture seulement si `auth.token.admin === true`.
- `_adminLoginAttempts` : aucune lecture ni écriture depuis les clients (les Cloud Functions utilisent le SDK Admin et ne sont pas bloquées par les règles).
- `announcements` : lecture selon le fonctionnement actuel du site ; aucune écriture directe client si toutes les nouvelles publications doivent passer par les fonctions.
- Ne pas supprimer les règles de `boitesNoel`, `boitesNoelEtape2`, `dashboard/content` ou des autres fonctionnalités existantes sans les avoir vérifiées.

Exemple de logique pour les deux branches nouvelles (à adapter à la structure réelle des règles, sans remplacer aveuglément tout le document) :

```json
{
  "siteContent": {
    ".read": "auth != null",
    ".write": "auth != null && auth.token.admin === true"
  },
  "motDePasseAdmin": {
    ".read": false,
    ".write": false
  },
  "_adminLoginAttempts": {
    ".read": false,
    ".write": false
  }
}
```

Si les règles actuelles autorisent la lecture globale à la racine, elles doivent être réorganisées pour retirer cette lecture globale et autoriser explicitement les seules branches publiques nécessaires. Il faut vérifier les règles complètes avant de les publier : les données de suivi existantes ne doivent pas être cassées.

### 3. Déployer les Cloud Functions

Le déploiement des fonctions nécessite généralement le plan Firebase **Blaze** (facturation activée). Le code de cette branche utilise Node.js 20.

Depuis un terminal avec Firebase CLI installé et connecté :

```bash
firebase login
firebase deploy --only functions --project eco-delegue
```

Le projet Firebase est `eco-delegue`. Vérifie que le terminal déploie bien ce projet. Le déploiement crée les fonctions dans la région `europe-west1`.

### 3 bis. Corriger l’accès CORS de la connexion

La fonction callable de connexion est configurée avec CORS activé et une invocation publique (nécessaire avant la connexion). Les autres fonctions restent protégées par le jeton administrateur vérifié dans le code. Après récupération de cette branche, redéploie les fonctions :

```bash
firebase deploy --only functions --project eco-delegue
```

Cette commande ne déploie **pas** les règles Realtime Database. Ne lance pas `firebase deploy --only database` pour cette correction : les règles existantes doivent rester inchangées. Le navigateur continuera d’afficher l’ancienne version tant que les fonctions n’auront pas été redéployées sur le projet Firebase.

### 4. Tester avant de publier le site

1. Déployer les fonctions.
2. Appliquer et tester les règles Realtime Database.
3. Ouvrir directement `https://<adresse-du-site>/Admin/`.
4. Se connecter avec la valeur actuelle de `motDePasseAdmin`.
5. Publier une annonce de test et vérifier son affichage dans Messagerie.
6. Modifier un document et vérifier qu'il apparaît dans Documents et sur l'accueil.
7. Créer un projet de test avec une date future, vérifier qu'il n'apparaît pas avant cette date, puis le supprimer depuis l'administration.
8. Vérifier que la lecture de `motDePasseAdmin` depuis une session anonyme est refusée.

## Limites de cette première version

- Les images sont déposées manuellement dans `images/`. L'éditeur permet de saisir leur nom de fichier, mais la liste déroulante automatique des images du dépôt reste à faire.
- Les blocs de contenu peuvent être ajoutés et réorganisés par glisser-déposer ; l'éditeur visuel ne génère pas encore librement du HTML.
- Les sept modèles sont proposés et les pages génériques affichent les contenus configurés. Les interactions métier des nouveaux modèles (compteur, historique, validation de tâches, etc.) restent à raccorder une par une à leurs propres données Firebase.
- Les modèles historiques des deux étapes des boîtes de Noël restent sur leurs pages actuelles et leurs systèmes de suivi ne sont pas remplacés.
- La connexion Google pourra remplacer le mot de passe dans une étape ultérieure, en attribuant le rôle administrateur côté serveur.

Ne fusionne pas cette branche dans `main` avant d'avoir effectué la configuration et les tests ci-dessus.
