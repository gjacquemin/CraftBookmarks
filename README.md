# Craft Bookmarks

Craft Bookmarks permet de retrouver les liens de ses documents Craft depuis la barre d’adresse de Chrome et de les synchroniser avec ses favoris.

**Version 1.0.1** · Chrome 120 ou plus récent · Manifest V3 · Interface en français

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
4. Si vous souhaitez retrouver les liens dans la barre des favoris, cochez **Créer le dossier « Craft »**.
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

La synchronisation des favoris va **de Craft vers Chrome**. Les modifications faites dans Chrome ne sont jamais envoyées à Craft.

- Retirer un lien dans Craft ou désélectionner un document supprime les favoris correspondants gérés par l’extension lors de la prochaine synchronisation réussie.
- Renommer ou déplacer un favori manuellement peut entraîner la création d’une deuxième copie.
- Désactiver l’option ou déconnecter Craft laisse les favoris existants en place.
- Si Chrome synchronise vos favoris entre plusieurs ordinateurs, activez cette option sur un seul appareil pour éviter les doublons.

## Autorisations et données locales

| Autorisation | Utilisation |
| --- | --- |
| `https://connect.craft.do/*` | Lire la liste des documents accessibles et le contenu des documents sélectionnés via l’[API Craft](https://connect.craft.do/api-docs/documents/). |
| `storage` | Conserver les réglages et l’index dans le profil Chrome. |
| `alarms` | Planifier l’actualisation périodique. |
| `favicon` | Afficher les icônes de sites disponibles dans Chrome. |
| `bookmarks` (facultative) | Créer et actualiser les favoris du dossier Craft. |

L’extension effectue uniquement des requêtes GET vers l’API Craft. Les recherches sont locales. L’URL de connexion, la clé éventuelle et l’index sont enregistrés sans chiffrement supplémentaire dans le profil Chrome. Les favoris suivent les paramètres de synchronisation de Chrome.

**Déconnecter** efface la configuration et l’index. L’extension conserve les références aux favoris qu’elle a créés, dont les titres et les URL, pour les reconnaître après reconnexion. Pour révoquer l’accès, supprimez également la connexion dans Craft.

## Limites et dépannage

- L’index couvre les liens HTTP et HTTPS, les cartes web et les sous-pages. Les blocs de code, les pièces jointes et les liens internes de type `block://` sont exclus. Les dossiers parents apparaissent si Craft transmet leur chemin.
- Si un document devient inaccessible, rechargez la liste des documents et enregistrez une nouvelle sélection.
- Si Craft signale une limite de requêtes, attendez quelques minutes avant de relancer la synchronisation. Pour les grands espaces, réduisez le nombre de documents sélectionnés.

## Développement

| Fichiers | Rôle |
| --- | --- |
| [core.js](core.js) | Accès à l’API, extraction des liens, recherche et détection des doublons |
| [worker.js](worker.js) | Actualisation, gestion des favoris et suggestions dans la barre d’adresse |
| [popup.html](popup.html) et [popup.js](popup.js) | Fenêtre de recherche |
| [options.html](options.html) et [options.js](options.js) | Configuration de la connexion et sélection des documents |
| [style.css](style.css) | Styles communs |

Après une modification, ouvrez `chrome://extensions`, cliquez sur **Actualiser** sur la fiche de Craft Bookmarks, puis rouvrez la fenêtre de recherche ou les réglages.

Projet indépendant, sans affiliation avec Craft ou Google.
