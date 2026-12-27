# Audit fonctionnel et technique — Afriki Achats 1.3
Audit du code des écrans Tableau, Articles, Fournisseurs, Transport, Commandes, Archives,
Sauvegardes et de l'initialisation SQLite/Web/Electron. Les tests automatisés utilisent
des données fictives ; les performances et comportements natifs sur Redmi restent à mesurer.

## Version 1.3
- Catalogue des catégories : ajout, renommage transactionnel des articles associés,
  suppression des catégories inutilisées. Les catégories utilisées doivent être réaffectées
  avant suppression. Migration SQLite v2 → v3 protégée, sans réécrire les cinq tables
  métier ; inclusion du catalogue dans le JSON v3. Lecture des fichiers v1 et v2.
- Historique des fichiers JSON dans le dossier Android partagé, tri par date intégrée au
  nom, accès direct à la prévisualisation et validation SHA-256 avant confirmation de
  restauration ; copie préalable externe si le dossier est autorisé. Les téléchargements
  Web/Electron restent gérés par le navigateur, avec les instantanés locaux existants.
- Fournisseurs : ouverture des liens Maps/coordonnées GPS par intention Android,
  recherche d'adresse si aucun lien précis n'est enregistré, ouverture extérieure sur
  Electron, bouton de test du lien.
- Commandes : filtre fournisseur, état et numéro, total et nombre par devise, exclusion
  des archives ; depuis le tableau, sélection du fournisseur et accès à ses commandes.
- Retour sur les écrans Articles, Fournisseurs, Transport : relecture des données à
  l'entrée et suppression des délais arbitraires de 200 ms pour la modification.
- Signature Android inchangée ; nouvelle version affichée 1.3, versionCode issu de CI.

## Priorités d'amélioration
| Priorité | Module | Constat / suggestion |
|---|---|---|
| Haute | Sauvegardes | Les fichiers JSON non chiffrés ne protègent pas contre la perte du téléphone. Ajouter une copie cloud optionnelle, chiffrée, avec compte propriétaire, état visible et restauration testée. Ne pas activer une synchro bidirectionnelle destructive par défaut. |
| Haute | Fiabilité | Éviter les opérations simultanées de restauration/écriture, renforcer les tests sur Android réel (upgrade 1.2 → 1.3, perte d'autorisation, disque plein, restauration v2/v3). Ajouter badge de dernière copie dans le tableau et avertissement si obsolète. |
| Haute | Commandes | Ajouter filtre temporel, devise, statut; tri par date et total; exporter CSV/PDF d'un fournisseur. Conserver MAD et FCFA séparés sans taux explicite. |
| Haute | Stockage | Sur Web/Electron, localStorage a une petite capacité ; les photos Base64 et les journaux la saturent. Migrer avec protection vers IndexedDB/SQLite, compresser les images et contrôler l'espace libre. |
| Moyenne | Navigation | Les actions rapides du tableau ouvrent les listes plutôt que les formulaires. Ouvrir directement la création, afficher un bouton retour clair, préserver recherche/filtres et position de défilement. |
| Moyenne | Commandes | Ajout de plusieurs lignes, sélection d'article avec recherche et photo, suggestion de prix, avertissement si article d'un autre fournisseur, duplication de commande. |
| Moyenne | Tableau | Indicateurs mensuels par devise, graphiques d'évolution, classement fournisseurs, suivi des commandes en préparation/en retard. |
| Moyenne | Articles | Galerie actuelle n'affiche que la première image sur la fiche. Galerie multi-photos, zoom, miniatures compressées, filtres statut/fournisseur/prix ; éventuels SKU uniques et code-barres. |
| Moyenne | Fournisseurs | Raccourcis appel/WhatsApp, historique des commandes et achats, notes et favoris. La position exacte dépend d'un lien ou de coordonnées correctes. |
| Moyenne | Transport | Filtrer par pays/destination/type, comparer tarifs et délais, associer suivi et référence d'expédition aux commandes. |
| Moyenne | Toutes les listes | Pagination/requêtes ciblées (actuellement nombreuses lectures intégrales), indicateurs de chargement, erreurs/retry et états vides adaptés aux filtres. Mesurer sur grands volumes. |
| Moyenne | Ergonomie | Normaliser les boutons, libellés, tailles tactiles et focus clavier ; tester la lisibilité en mode sombre et petites tailles. |
| Basse | Analyse | Ajouter rapports mensuels et statistiques d'articles les plus achetés, sans modifier les données historiques. |
