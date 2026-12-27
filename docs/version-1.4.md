# Afriki Achats 1.4 — bilan et mise en service

## Fonctionnalités
- Tableau de bord analytique : filtres de période, fournisseur, statut et devise, graphique mensuel (12 mois maximum), classement des cinq fournisseurs principaux et suivi des statuts. Toutes les analyses excluent les archives ; les monnaies ne sont jamais additionnées.
- Page Rapports : même périmètre, aperçu paginé et export de toutes les lignes filtrées en classeur XLSX (Commandes et Synthèse), CSV UTF-8 et PDF A4 paysage. Le PDF est rendu en images pour préserver les caractères Unicode ; les textes de cellules particulièrement longs peuvent être abrégés. Le classeur et le CSV conservent les valeurs.
- Commandes : filtres complémentaires par période et devise, tri par date ou montant (par devise), accès aux rapports. Accès rapides à la création et navigation entre les photos d'un article.
- Sauvegardes protégées : chiffrement authentifié AES-GCM 256 bits, dérivation PBKDF2-SHA256 600 000 itérations, sel et IV aléatoires. Le mot de passe n'est pas conservé dans les préférences. Les copies protégées peuvent être enregistrées ou envoyées vers Drive via le partage Android ; sur ordinateur, téléchargement puis dépôt dans Drive. La présence dans Drive doit être vérifiée par l'utilisateur. La restauration accepte l'ancien JSON et le nouveau format chiffré, avec aperçu et confirmation avant remplacement.

## Protection des données
Les mécanismes existants (migration protégée, instantanés locaux, sauvegardes externes Android vérifiées, historique et restauration) sont conservés. Aucune nouvelle migration de base. Les dossiers Drive Téléphone et Ordinateur doivent rester distincts ; aucun rapprochement ni synchronisation des bases. Les copies locales ordinaires ne sont pas chiffrées. Ne pas envoyer ces fichiers ordinaires dans un espace non maîtrisé. Garder le mot de passe des copies protégées dans un gestionnaire de mots de passe : sa perte est irréversible.

L'accès automatique à Drive n'est pas configuré : il nécessite une application OAuth Google autorisée et un consentement pour le compte choisi. La fonction de partage ne garantit pas l'achèvement du téléversement. Après partage, ouvrir Drive et vérifier le fichier ; faire un essai de déchiffrement avec aperçu, sans confirmer la restauration.

## Vérifications avant distribution
1. Sauvegarder les données dans Documents et Drive, conserver le fichier de signature d'origine.
2. Installer l'APK signé par-dessus la 1.3 sans désinstaller. Vérifier commandes, archives, catégories, fournisseurs et photos.
3. Filtrer les commandes et contrôler les totaux par devise sur le tableau de bord, le rapport et Excel.
4. Ouvrir le PDF et CSV ; tester une période vide, une longue liste et les accents.
5. Créer une copie protégée, l'envoyer dans Drive, ouvrir le fichier depuis le sélecteur de restauration ; vérifier le mauvais puis le bon mot de passe, sans remplacer les données.
6. Faire le même test sur ordinateur avec un dossier distinct.

## Pistes restant possibles
- Automatisation Drive OAuth avec jetons stockés en stockage sécurisé ; vérification distante et gestion explicite des erreurs réseau.
- Rapports détaillés par article et frais de transport, éventuellement graphiques supplémentaires.
- Tests instrumentés Android sur téléphone réel (partage Drive, sélecteur de documents, restauration et mise à jour APK), et contrôle d'accessibilité.
