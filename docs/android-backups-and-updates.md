# Android : sauvegardes externes et mises à jour

## Sauvegarder et retrouver les données

Sur Android, ouvrir Tableau > Sauvegarde et restauration, puis choisir un dossier
partagé, par exemple Documents/Afriki Achats (créer le sous-dossier dans le
sélecteur Android). La sélection active les copies automatiques externes.
Chaque fichier JSON est créé via Android, fermé, relu et vérifié avant que
l'application annonce sa réussite. Les anciennes copies externes ne sont jamais
écrasées ni purgées par l'application.

Les sauvegardes externes automatiques sont programmées au démarrage et après
chaque écriture native réussie, pendant que l'application fonctionne. Les
écritures rapprochées sont regroupées ; les copies vides et identiques dans
la journée sont ignorées. Un échec est signalé sur la page de sauvegarde.
Avant de désinstaller ou de changer de téléphone, créer explicitement une
copie externe et la retrouver dans le gestionnaire de fichiers.
Les sauvegardes JSON contiennent des données non chiffrées : choisir un
emplacement privé approprié et conserver une copie sur un autre appareil
ou un stockage cloud de confiance. L'application ne garantit pas la
synchronisation d'un fournisseur cloud ni les sauvegardes si elle est arrêtée.

Après réinstallation, choisir le fichier JSON dans le dossier partagé et contrôler
les nombres d'enregistrements avant la restauration. Le choix du dossier automatique
doit être effectué à nouveau après désinstallation. La copie quotidienne interne
reste disponible, mais ne constitue pas une sauvegarde indépendante.

## Signature permanente

Pour une application distribuée directement par APK, conserver impérativement
l'identifiant Android historique `io.ionic.starter`. Ne pas changer de clé entre versions.
Les APK debug précédemment générés sur des machines GitHub éphémères ne sont
pas une base de distribution fiable : leur clé peut différer. Une nouvelle clé
permanente ne peut pas mettre à jour un ancien APK signé autrement. La première
transition doit donc se faire exclusivement après export et vérification d'une
sauvegarde externe indépendante. Ne jamais désinstaller pour contourner une
erreur de signature sans cette sauvegarde.

### Configuration unique sur le compte du propriétaire

1. Générer et garder une clé de signature sur un ordinateur de confiance (Android
   Studio ou JDK). Exemple, dans un terminal local sur cet ordinateur :

   ```
   keytool -genkeypair -v -keystore afriki-release.jks -storetype JKS -alias afriki -keyalg RSA -keysize 3072 -validity 10000
   ```

   Ne pas mettre le fichier ou ses mots de passe dans Git, une conversation ou
   un emplacement public. Garder des copies protégées de la clé. Sa perte rendra
   la mise à jour des APK signés avec elle impossible en distribution directe.
2. Configurer les secrets GitHub Actions dans Settings > Secrets and variables >
   Actions > Secrets, à partir de la clé du propriétaire :
   - `ANDROID_KEYSTORE_BASE64` (contenu du fichier converti en Base64 ; sur PowerShell,
     `[Convert]::ToBase64String([IO.File]::ReadAllBytes((Resolve-Path 'afriki-release.jks').Path)) | Set-Clipboard`).
   - `ANDROID_KEYSTORE_PASSWORD`
   - `ANDROID_KEY_ALIAS` (par exemple `afriki`)
   - `ANDROID_KEY_PASSWORD`
3. Lire l'empreinte publique SHA-256 du certificat avec
   `keytool -list -v -keystore afriki-release.jks -alias afriki`.
   Dans Settings > Secrets and variables > Actions > Variables, créer
   `ANDROID_SIGNING_CERT_SHA256` avec cette empreinte exacte. Cette valeur n'est
   pas le mot de passe ni la clé privée.
4. Le workflow de production échoue si un secret ou l'empreinte manque,
   signe le nouvel APK avec la clé configurée, vérifie son certificat et
   publie uniquement l'artefact `afriki-achats-signed-apk`. Le code de version
   provient du numéro croissant d'exécution du workflow. Les APK de validation
   debug ne sont pas publiés.

Avant de diffuser : tester sur un Android réel la création de données,
l'export dans Documents, une mise à jour installée par-dessus avec le même
certificat, puis la restauration à partir du fichier externe dans un environnement
de test. Ne jamais tester la désinstallation sur les seules données réelles.

## Version 1.3 : historique et catégories
La page Sauvegardes affiche les fichiers réels du dossier choisi Android, du plus récent
au plus ancien. « Vérifier / restaurer » relit le fichier et contrôle sa structure ainsi
que son empreinte avant d'afficher les quantités. Une restauration remplace les données ;
elle crée aussi une copie externe préalable si le dossier est autorisé. Les fichiers
ne sont jamais supprimés automatiquement. Les sauvegardes v3 incluent le catalogue
de catégories (même inutilisées), et les fichiers v1/v2 restent importables avec
reconstruction des catégories d'origine. Après une mise à jour depuis 1.2, vérifier
l'archivage, les catégories et la sauvegarde existante avant toute restauration.
