# Craft Bookmarks

Craft Bookmarks permet de retrouver les liens de ses documents Craft depuis la barre d’adresse de Chrome et de les synchroniser avec ses favoris.

**Version 1.2.0** · Chrome 120 ou plus récent · Manifest V3 · Interface en français

## Rechercher un lien

Dans la barre d’adresse de Chrome, tapez `craft`, appuyez sur **Tab**, puis saisissez un mot-clé comme `esp32`. Appuyez sur **Entrée** pour ouvrir le premier résultat ou utilisez les flèches pour en sélectionner un autre.

L’icône de l’extension donne accès à deux vues.

- **Récents** regroupe les doublons et affiche chaque adresse une seule fois.
- **Par document** indique où chaque lien apparaît dans Craft. La flèche ↗ ouvre le document d’origine lorsque Craft fournit les informations nécessaires.

La recherche porte sur le titre du lien, son URL et les noms des documents et sous-pages. Elle ignore les accents et les majuscules.

## Installation

1. Téléchargez le dépôt via **Code → Download ZIP**, puis décompressez-le dans un dossier que vous conserverez. Vous pouvez aussi cloner le dépôt.
2. Ouvrez `chrome://extensions` et activez le **Mode développeur**.
3. Cliquez sur **Charger l’extension non empaquetée** et sélectionnez le dossier contenant [manifest.json](manifest.json).
4. Épinglez **Craft Bookmarks** dans le menu des extensions de Chrome.

L’extension fonctionne directement à partir des sources, sans compilation ni dépendance à installer.

## Connexion à Craft

1. Dans Craft, ouvrez **Connexions** et créez une connexion API pour les documents à consulter. Consultez le [guide de configuration de Craft](https://support.craft.do/en/integrate/api/setup-guides) si nécessaire.
2. Dans les réglages de l’extension, collez l’URL fournie par Craft et, si la connexion l’exige, la clé API dans le champ dédié.
3. Cliquez sur **Charger les documents**. Sélectionnez les documents à indexer ou cochez **Tous les documents accessibles** pour inclure aussi les futurs ajouts à cette connexion.
4. Si vous souhaitez retrouver les liens dans la barre des favoris, cochez **Synchroniser le dossier « Craft »**.
5. Cliquez sur **Enregistrer et synchroniser**. Chrome demande l’accès aux favoris si vous avez activé cette option.

Les deux formats d’URL suivants sont acceptés. Conservez celui fourni par Craft.

```text
https://connect.craft.do/link/<identifiant>/api/v1
https://connect.craft.do/links/<identifiant>/api/v1
```

> [!IMPORTANT]
> L’URL de connexion peut à elle seule donner accès à vos documents. Gardez cette URL et votre clé API privées, y compris dans les captures d’écran, les rapports de bogue et les commits.

## Synchronisation

L’extension vérifie les modifications toutes les cinq minutes environ lorsque Chrome est ouvert. Cliquez sur **↻** pour forcer une relecture. En cas d’erreur réseau, les derniers liens enregistrés restent consultables.

### ⭐ Favoris

Dans les réglages, cliquez sur ☆ devant un document ou collez plusieurs liens internes Craft dans « Importer plusieurs favoris ». Activez la synchronisation des favoris Chrome et cliquez sur **Enregistrer et synchroniser**. Un document étoilé avec des liens apparaît aussi dans **Craft → ⭐ Favoris → Nom du document**. Retirer son étoile locale conserve son dossier d’origine. Un document décoché est exclu des deux emplacements.

L’API publique ne documente pas la liste des étoiles de la barre latérale Craft. La sélection locale reste donc indépendante de Craft. Si une réponse contient un indicateur de favori reconnu, l’extension le prend aussi en compte. Les liens collés servent seulement à identifier les documents de la connexion. Les changements de contenu et les suppressions se répercutent dans les deux emplacements.

### Corbeille

Les documents dans la corbeille sont exclus de la sélection, de la recherche et des favoris à la prochaine synchronisation réussie. Avec une connexion à tout l’espace, l’extension vérifie aussi la liste des identifiants de la corbeille avant de lire les documents. Avec une connexion restreinte sans accès aux dossiers, elle utilise les indications de suppression fournies par Craft.

Un lien partagé avec un document actif reste dans ce dernier. Si tous les documents précédemment indexés sont confirmés dans la corbeille, leurs liens sont retirés. Une lecture incomplète de la corbeille interrompt la mise à jour pour conserver les favoris existants.

### En cas d’erreur 502

L’extension réessaie uniquement la lecture en échec, jusqu’à trois tentatives au total. Après une erreur 502, 503 ou 504 sur un document, elle demande à nouveau toutes les pages sans leurs métadonnées facultatives. Pour les nouveaux liens sans date, la vue Récents utilise alors la date de détection.

Si la lecture échoue encore, le message indique l’étape concernée. L’index précédent et les favoris restent en place. Le bouton ↻ permet de réessayer manuellement. La vérification automatique se poursuit toutes les cinq minutes pour la connexion enregistrée.

### Arborescence des favoris

La synchronisation va **de Craft vers Chrome**. Par exemple, un lien situé dans une sous-page du document « Capteurs » se retrouve dans **Craft → Projets → Électronique → Capteurs**. Les dossiers et sous-dossiers de Craft sont conservés. Les sous-pages restent consultables dans la recherche et leurs liens sont regroupés directement dans le dossier du document.

Pour récupérer les dossiers, utilisez une connexion qui expose leurs chemins ou autorise la lecture de [l’arborescence de l’espace](https://connect.craft.do/api-docs/space/). Une connexion limitée à certains documents peut masquer leurs dossiers. Dans ce cas, les documents sans chemin apparaissent directement sous « Craft ». Une connexion à tout l’espace donne accès à davantage de données. Vérifiez la portée avant de la choisir.

### Mise à jour depuis la version 1.0.1

> [!WARNING]
> Si la synchronisation est déjà activée, déplacez vos favoris personnels hors des dossiers « Craft » de la barre avant la mise à jour. Chrome peut répercuter les suppressions sur vos autres appareils.

- L’extension réutilise le premier dossier « Craft » de la barre et y rassemble le contenu attendu. Les autres dossiers « Craft » de cette barre sont supprimés après nettoyage.
- Une URL apparaît une seule fois par document. Deux documents qui citent le même site conservent chacun leur favori. Les liens déplacés ou renommés dans Craft sont mis à jour.
- Les favoris absents de la sélection sont supprimés, y compris les ajouts manuels. Les dossiers vides disparaissent. Les autres emplacements de Chrome restent intacts.
- Si aucun document n’est accessible et que sa suppression ne peut pas être confirmée, la synchronisation est suspendue. Si des documents accessibles ne contiennent plus aucun lien, le dossier « Craft » reste vide.
- Désactiver la synchronisation conserve les favoris existants. Si Chrome synchronise vos favoris entre appareils, activez cette option sur un seul ordinateur.

### Récupération des favoris

Les réglages proposent la première et la dernière sauvegarde locale avant déplacement, renommage ou suppression de favoris existants. Téléchargez le fichier HTML avant de déconnecter Craft. Pour restaurer les liens, désactivez la synchronisation dans l’extension et importez le fichier via le gestionnaire de favoris Chrome. Déplacez les liens personnels récupérés hors de « Craft » avant de réactiver la synchronisation.

## Autorisations et données locales

| Autorisation | Utilisation |
| --- | --- |
| `https://connect.craft.do/*` | Lire la liste des documents accessibles et le contenu des documents sélectionnés via l’[API Craft](https://connect.craft.do/api-docs/documents/). |
| `storage` | Conserver les réglages et l’index dans le profil Chrome. |
| `alarms` | Planifier l’actualisation périodique. |
| `favicon` | Afficher les icônes de sites disponibles dans Chrome. |
| `bookmarks` (facultative) | Créer et actualiser les favoris du dossier Craft. |

L’extension effectue uniquement des requêtes GET vers l’API Craft. Les recherches sont locales. L’URL de connexion, la clé éventuelle et l’index sont enregistrés sans chiffrement supplémentaire dans le profil Chrome. Les favoris suivent les paramètres de synchronisation de Chrome.

**Déconnecter** efface la configuration, l’index et les sauvegardes locales. Celles-ci contiennent les titres et les URL des favoris. Pour révoquer l’accès, supprimez également la connexion dans Craft.

## Limites et dépannage

- L’index couvre les liens HTTP et HTTPS, les cartes web et les sous-pages. Les blocs de code, les pièces jointes et les liens internes de type `block://` sont exclus. Les dossiers parents apparaissent si Craft transmet leur chemin.
- Si un document devient inaccessible, rechargez la liste des documents et enregistrez une nouvelle sélection.
- Si Craft signale une limite de requêtes, attendez quelques minutes avant de relancer la synchronisation. Pour les grands espaces, réduisez le nombre de documents sélectionnés.

## Développement

| Fichiers | Rôle |
| --- | --- |
| [core.js](core.js) | Accès à l’API, extraction des liens, recherche et détection des doublons |
| [sync.js](sync.js) | Réconciliation des favoris et export des sauvegardes |
| [worker.js](worker.js) | Actualisation, gestion des favoris et suggestions dans la barre d’adresse |
| [popup.html](popup.html) et [popup.js](popup.js) | Fenêtre de recherche |
| [options.html](options.html) et [options.js](options.js) | Configuration de la connexion et sélection des documents |
| [style.css](style.css) | Styles communs |

Après une modification, ouvrez `chrome://extensions`, cliquez sur **Actualiser** sur la fiche de Craft Bookmarks, puis rouvrez la fenêtre de recherche ou les réglages.

Projet indépendant, sans affiliation avec Craft ou Google.

Les tests utilisent des données fictives et se lancent avec `node --test tests/*.mjs` sous Node.js 24.
