# Chrome Web Store Listing — GPX Event Organizer for Strava

Document prêt à copier-coller dans le **Chrome Web Store Developer Dashboard**.

---

## 1. Informations générales

- **Titre de l'extension :**
  ```text
  GPX Event Organizer for Strava
  ```

- **Résumé court (FR — 118 caractères / max 132) :**
  ```text
  Outil indépendant (non affilié à Strava) pour exporter et classer localement vos traces GPX par événement et par date.
  ```

- **Short summary (EN — 119 chars / max 132) :**
  ```text
  Independent tool (not affiliated with Strava) to export and locally organize your GPX tracks by event folder and date.
  ```

- **Catégorie recommandée :** `Productivity` (Productivité) ou `Sports`

- **URL du dépôt GitHub public :**
  ```text
  https://github.com/JReubrecht/gpx-event-organizer-for-strava
  ```

- **URL de la politique de confidentialité (à coller dans le Dashboard) :**
  ```text
  https://github.com/JReubrecht/gpx-event-organizer-for-strava/blob/main/PRIVACY.md
  ```

---

## 2. Description complète (FR + EN)

### Version française
```text
GPX Event Organizer for Strava vous permet d'exporter rapidement une trace GPX 1.1 propre depuis n'importe quelle page d'activité Strava et de la classer automatiquement par dossier d'événement et par date sur votre ordinateur.

⚠️ Outil indépendant et open-source : cette extension n'est ni développée, ni approuvée, ni affiliée à Strava, Inc.

FONCTIONNALITÉS PRINCIPALES
• Export GPX 1.1 complet : tracé GPS (lat/lon), altitude et horodatage.
• Classement automatique : range vos fichiers dans Téléchargements/<Dossier_Racine>/<Evenement>/<AAAA-MM-JJ_HHMM>_<Evenement>_<Etiquette>.gpx.
• Champs personnalisables : nom de l'événement (mémorisé), étiquette/type (Course, Reco, Sortie_Longue, etc.), date et heure de départ modifiables, et aperçu en direct du chemin final.
• Choix du dossier : classement automatique par défaut, avec possibilité d'activer la fenêtre « Enregistrer sous » pour choisir un dossier spécifique.
• Mode avancé optionnel : prise en charge facultative d'un hôte natif local (Native Messaging) pour les utilisateurs souhaitant écrire hors du dossier Téléchargements.

CONFIDENTIALITÉ & RESPECT DES DONNÉES
• 100 % local : aucun serveur externe, aucune analyse d'audience, aucune revente de données.
• Collecte minimale : seules les coordonnées GPS, l'altitude et le temps sont lus lors d'un clic sur « Exporter le GPX ». Aucune donnée biométrique (fréquence cardiaque, cadence, puissance), aucun nom d'athlète ni identifiant d'activité n'est collecté.

CODE SOURCE & SOUTIEN
• Code source ouvert (licence MIT) : https://github.com/JReubrecht/gpx-event-organizer-for-strava
• Extension 100 % gratuite. Un lien facultatif dans la fenêtre de réglages permet de soutenir le projet sur Buy Me a Coffee : https://buymeacoffee.com/Zach_myKairn
```

### English version
```text
GPX Event Organizer for Strava helps you export clean GPX 1.1 tracks from Strava activity pages and automatically organize them locally into event folders with standardized date prefixes.

⚠️ Independent open-source tool: this extension is not developed by, endorsed by, or affiliated with Strava, Inc.

KEY FEATURES
• Clean GPX 1.1 export: GPS track (lat/lon), elevation, and timestamps.
• Automatic local sorting: saves files to Downloads/<RootFolder>/<Event>/<YYYY-MM-DD_HHMM>_<Event>_<Label>.gpx.
• Customizable naming: event/folder name (remembered), label presets (Course, Reco, etc.), editable departure date/time, and live path preview.
• Flexible folder handling: silent Downloads subfolder sorting by default, plus an optional "Save As" toggle to pick any custom folder.
• Optional advanced mode: supports an optional local Native Messaging host for users who want to write outside Chrome's Downloads directory.

PRIVACY FIRST
• 100% local processing: no external servers, no telemetry, no data sharing.
• Minimal access: reads only GPS coordinates, elevation, and timestamps when you click Export. No heart rate, cadence, power, athlete name, or activity ID is collected.

OPEN SOURCE & SUPPORT
• Source code (MIT License): https://github.com/JReubrecht/gpx-event-organizer-for-strava
• 100% free. An optional link in the extension popup lets users support development via Buy Me a Coffee: https://buymeacoffee.com/Zach_myKairn
```

---

## 3. Single Purpose (Finalité unique)

- **FR :**
  ```text
  Exporter la trace GPX (coordonnées GPS, altitude et horodatage) d'une activité Strava affichée à l'écran et la classer localement sur l'ordinateur de l'utilisateur par dossier d'événement et par date.
  ```

- **EN (recommandé dans le champ Dashboard) :**
  ```text
  Export the GPX track (GPS coordinates, elevation, and timestamps) of the currently viewed Strava activity and save it locally organized by event folder and date.
  ```

---

## 4. Justification des permissions (Permission Justifications)

### `downloads`
```text
Required to save the generated GPX 1.1 file locally into the user's Downloads folder organized by root subfolder and event name (e.g., GPX_Organizer/Event_Name/YYYY-MM-DD_HHMM_Event_Label.gpx), or to prompt a "Save As" dialog when the user enables manual folder selection.
```

### `storage`
```text
Required to persist the user's local preferences inside chrome.storage.local (root subfolder name, last used event/label, toolbar collapsed state, and optional Save As / Native Messaging toggles). No data leaves the browser.
```

### `optional_permissions: ["nativeMessaging"]`
```text
Optional permission requested only when the user explicitly enables the advanced "Native Messaging" mode in the popup settings. It allows power users who install the companion local Python host script to save GPX files directly into a custom local directory outside Chrome's Downloads folder. Standard users never need this permission.
```

### `host_permissions: ["https://www.strava.com/*"]`
```text
Required so the content script on https://www.strava.com/activities/* can inject the floating export toolbar and fetch the activity's minimal GPS streams (latlng, altitude, time) using the user's active same-origin Strava session when the user clicks "Export GPX".
```

---

## 5. Réponses recommandées — Onglet Confidentialité (*Data usage*)

1. **Are you using remote code?**
   - **Réponse :** `No, I am not using Remote code`
   - *Raison :* Tout le code JS/HTML/CSS (y compris la popup et le bouton Buy Me a Coffee en HTML/CSS pur) est embarqué localement dans l'archive.
2. **What user data do you collect? (Data collection disclosures)**
   - **Cocher uniquement `Location`** (ou expliquer dans la déclaration que l'extension traite localement les coordonnées GPS de l'activité exportée à la demande de l'utilisateur, sans transmission à aucun serveur).
   - **Ne PAS cocher** : Personally identifiable information, Health information, Financial information, Authentication information, Personal communications, Web history, User activity, Website content (sauf si Google exige de déclarer le traitement local des streams de l'activité — dans tous les cas, préciser : *Processed strictly locally to generate the downloaded GPX file; never transmitted off-device*).
3. **Certify disclosures (3 cases de certification Chrome Web Store) :**
   - [x] I do not sell or transfer user data to third parties, outside of the approved use cases
   - [x] I do not use or transfer user data for purposes that are unrelated to my item's single purpose
   - [x] I do not use or transfer user data to determine creditworthiness or for lending purposes
