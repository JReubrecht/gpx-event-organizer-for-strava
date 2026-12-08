# Chrome Web Store Listing — GPX Track Pack for Strava

Document prêt à copier-coller dans le **Chrome Web Store Developer Dashboard**.

---

## 1. Informations générales

- **Titre de l'extension :**
  ```text
  GPX Track Pack for Strava
  ```

- **Résumé court (FR — 126 caractères / max 132) :**
  ```text
  Outil indépendant (non affilié à Strava) pour collecter, horodater et classer localement vos packs de traces GPX par course.
  ```

- **Short summary (EN — 126 chars / max 132) :**
  ```text
  Independent tool (not affiliated with Strava) to collect, timestamp-align, and locally organize GPX track packs for race prep.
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
GPX Track Pack for Strava vous permet de constituer rapidement des packs de traces GPX 1.1 propres depuis n'importe quelle page d'activité Strava (préparation de course, reconnaissance, comparaison multi-traces ou replay) et de les classer automatiquement sur votre ordinateur.

⚠️ Outil indépendant et open-source : cette extension n'est ni développée, ni approuvée, ni affiliée à Strava, Inc.

FONCTIONNALITÉS PRINCIPALES
• Discret & rapide : simple pilule flottante avec ouverture à la demande (Alt+G) et bouton d'export rapide en 1 clic.
• 4 stratégies de rangement automatique : par Événement (<Racine>/<Événement>/<Date>_<Distance>_<Nom>.gpx), par Date (<AAAA>/<AAAA-MM>), par Distance (tranches km) ou par Nom (à plat).
• Pensé pour la collecte multi-traces : pastille locale « Déjà exportée », historique des 5 derniers événements avec compteur, et étiquettes rapides (Ref 1, Top 10, Reco, Allure cible, Course).
• Alignement optionnel du départ : synchronisez l'heure de départ d'un même événement sur toutes ses traces pour les comparer ou les superposer facilement en replay.
• Export GPX 1.1 propre : tracé GPS (lat/lon), altitude et horodatage, avec aperçu en direct du chemin final et option « Enregistrer sous ».
• Envoi direct vers Race Replay Studio (myKairn), au choix : destination « Télécharger », « Studio » ou « Les deux ». Jusqu'à 8 traces dans un pack Studio, ouvert en un clic dans le studio vidéo 3D.
• Mode avancé optionnel : prise en charge facultative d'un hôte natif local (Native Messaging) pour écrire hors du dossier Téléchargements.

CONFIDENTIALITÉ & RESPECT DES DONNÉES
• 100 % local : aucun serveur externe, aucune analyse d'audience, aucune revente de données.
• Collecte minimale : seules les coordonnées GPS, l'altitude et le temps sont lus lors d'un clic sur Exporter. Aucune donnée biométrique (fréquence cardiaque, cadence, puissance), aucun nom d'athlète ni identifiant d'activité n'est collecté ni écrit dans le GPX.

CODE SOURCE & SOUTIEN
• Code source ouvert (licence MIT) : https://github.com/JReubrecht/gpx-event-organizer-for-strava
• Extension 100 % gratuite. Un lien facultatif permet de soutenir le projet sur Buy Me a Coffee : https://buymeacoffee.com/Zach_myKairn
```

### English version
```text
GPX Track Pack for Strava helps you quickly collect clean GPX 1.1 track packs from Strava activity pages (for race prep, route scouting, multi-track comparison, or replay) and automatically organize them locally on your computer.

⚠️ Independent open-source tool: this extension is not developed by, endorsed by, or affiliated with Strava, Inc.

KEY FEATURES
• Discreet & fast: unobtrusive floating pill with on-demand panel (Alt+G) and 1-click quick export button.
• 4 automatic local sorting strategies: by Event (<Root>/<Event>/<Date>_<Distance>_<Name>.gpx), by Date (<YYYY>/<YYYY-MM>), by Distance bucket, or flat by Name.
• Built for multi-track packs: local "Already exported" indicator, last 5 recent events with track counters, and quick label chips (Ref 1, Top 10, Reco, Allure cible, Course).
• Optional start-time alignment: lock a shared start timestamp per event so multiple collected tracks align cleanly for comparison or replay tools.
• Clean GPX 1.1 export: GPS track (lat/lon), elevation, and timestamps, with live path preview and optional "Save As" picker.
• Optional advanced mode: supports an optional local Native Messaging host to save directly outside Chrome's Downloads directory.

PRIVACY FIRST
• 100% local processing: no external servers, no telemetry, no data sharing.
• Minimal access: reads only GPS coordinates, elevation, and timestamps when you click Export. No heart rate, cadence, power, athlete name, or activity ID is collected or written to the GPX file.

OPEN SOURCE & SUPPORT
• Source code (MIT License): https://github.com/JReubrecht/gpx-event-organizer-for-strava
• 100% free. An optional link lets users support development via Buy Me a Coffee: https://buymeacoffee.com/Zach_myKairn
```

---

## 3. Single Purpose (Finalité unique)

- **FR :**
  ```text
  Exporter la trace GPX (coordonnées GPS, altitude et horodatage) d'une activité Strava affichée à l'écran et la classer localement sur l'ordinateur de l'utilisateur par événement, date, distance ou nom.
  ```

- **EN (recommandé dans le champ Dashboard) :**
  ```text
  Export the GPX track (GPS coordinates, elevation, and timestamps) of the currently viewed Strava activity and save it locally organized by event, date, distance, or name.
  ```

---

## 4. Justification des permissions (Permission Justifications)

### `downloads`
```text
Required to save the generated GPX 1.1 file locally into the user's Downloads folder organized according to the chosen strategy (e.g., GPX_Track_Pack/Event_Name/YYYY-MM-DD_42km_Track_Name.gpx), or to prompt a "Save As" dialog when the user enables manual folder selection.
```

### `storage`
```text
Required to persist the user's local preferences inside chrome.storage.local (root subfolder name, sorting strategy, last 5 event names and local counts, optional shared event start time, non-reversible local exported indicator hashes, and optional Save As / Native Messaging toggles). It also keeps the optional Studio pack (up to 8 GPX tracks the user chose to send to Race Replay Studio) in chrome.storage.session, cleared when the browser closes or once the studio retrieves it. No data leaves the browser without an explicit user action.
```

### `optional_permissions: ["nativeMessaging"]`
```text
Optional permission requested only when the user explicitly enables the advanced "Native Messaging" mode in the popup settings. It allows power users who install the companion local Python host script to save GPX files directly into a custom local directory outside Chrome's Downloads folder. Standard users never need this permission.
```

### `host_permissions: ["https://www.strava.com/*"]`
```text
Required so the content script on https://www.strava.com/activities/* can inject the floating export pill/panel and fetch the activity's minimal GPS streams (latlng, altitude, time) using the user's active same-origin Strava session when the user clicks Export.
```

### `externally_connectable: ["https://www.mykairn.fr/*", "https://mykairn.fr/*"]`
```text
Used only when the user chooses the "Studio" destination and clicks "Ouvrir dans Race Replay Studio". The extension opens the myKairn Race Replay Studio page, which asks the extension (chrome.runtime.sendMessage) for the GPX tracks the user put in the Studio pack. The background script checks the sender origin, answers once, then clears the pack. No other site can connect, and no data is sent without this explicit user action.
```

---

## 5. Réponses recommandées — Onglet Confidentialité (*Data usage*)

1. **Are you using remote code?**
   - **Réponse :** `No, I am not using Remote code`
   - *Raison :* Tout le code JS/HTML/CSS (y compris la popup et le bouton Buy Me a Coffee en HTML/CSS pur) est embarqué localement dans l'archive.
2. **What user data do you collect? (Data collection disclosures)**
   - **Cocher uniquement `Location`** (en précisant que l'extension traite localement les coordonnées GPS de l'activité exportée à la demande de l'utilisateur, sans transmission à aucun serveur).
   - **Ne PAS cocher** : Personally identifiable information, Health information, Financial information, Authentication information, Personal communications, Web history, User activity, Website content (préciser : *Processed strictly locally to generate the downloaded GPX file; never transmitted off-device*).
3. **Certify disclosures (3 cases de certification Chrome Web Store) :**
   - [x] I do not sell or transfer user data to third parties, outside of the approved use cases
   - [x] I do not use or transfer user data for purposes that are unrelated to my item's single purpose
   - [x] I do not use or transfer user data to determine creditworthiness or for lending purposes
