# Politique de confidentialité / Privacy Policy

**Dernière mise à jour / Last updated:** 2026-12-07  
**Extension :** GPX Event Organizer for Strava

---

## Version française

### 1. Traitement 100 % local
**GPX Event Organizer for Strava** fonctionne entièrement en local dans votre navigateur Chrome. Aucune donnée n'est envoyée vers un serveur tiers, une base de données distante ou un service d'analyse.

### 2. Données lues et non collectées
Lorsque vous cliquez explicitement sur **« Exporter le GPX »** sur une page d'activité Strava (`https://www.strava.com/activities/*`), l'extension lit uniquement les flux strictement nécessaires à la construction du fichier GPX 1.1 :
- coordonnées géographiques (`latlng`),
- altitude (`altitude`),
- horodatage relatif (`time`).

**Aucune donnée personnelle, d'identité ou biométrique n'est collectée, stockée ni incluse dans le fichier exporté** (pas de fréquence cardiaque, pas de cadence, pas de puissance, pas de nom d'athlète, pas d'identifiant d'activité).

### 3. Stockage local des préférences
L'extension utilise `chrome.storage.local` exclusivement sur votre appareil afin de mémoriser vos préférences de classement :
- nom du sous-dossier racine dans *Téléchargements* (par défaut `GPX_Organizer`),
- dernier nom d'événement et dernière étiquette saisis,
- état d'affichage de la barre flottante (repliée ou dépliée),
- options de téléchargement (`saveAs`, activation éventuelle du mode avancé `nativeMessaging`).

Ces données ne quittent jamais votre navigateur et ne sont ni partagées ni revendues.

### 4. Lien externe volontaire (Buy Me a Coffee)
La fenêtre popup de l'extension contient un lien HTML statique et facultatif vers **Buy Me a Coffee** (`https://buymeacoffee.com/Zach_myKairn`) pour soutenir volontairement le développement open-source. Aucun script externe n'est chargé par l'extension. Si vous cliquez volontairement sur ce lien, vous êtes redirigé vers un site tiers soumis à sa propre politique de confidentialité.

---

## English Version

### 1. 100% Local Processing
**GPX Event Organizer for Strava** runs completely locally inside your Chrome browser. No data is ever transmitted to any external server, remote database, or analytics service.

### 2. Minimal Data Access & Zero Collection
Only when you explicitly click **"Exporter le GPX"** on a Strava activity page (`https://www.strava.com/activities/*`), the extension reads strictly the stream data required to generate a valid GPX 1.1 file:
- geographic coordinates (`latlng`),
- elevation (`altitude`),
- relative timestamps (`time`).

**No personal, identity, health, or biometric data is collected, transmitted, or written into the exported GPX file** (no heart rate, no cadence, no power, no athlete name, and no activity ID).

### 3. Local Preferences Storage
The extension uses `chrome.storage.local` solely on your device to remember your local organization preferences:
- root subfolder name inside *Downloads* (default: `GPX_Organizer`),
- last entered event name and label,
- floating toolbar collapsed/expanded state,
- download preferences (`saveAs`, optional `nativeMessaging` toggle).

This data never leaves your browser and is never sold or shared with third parties.

### 4. Voluntary External Link (Buy Me a Coffee)
The extension popup includes an optional static HTML link to **Buy Me a Coffee** (`https://buymeacoffee.com/Zach_myKairn`) for voluntary open-source support. No external script or tracking widget is loaded by the extension. If you choose to click that link, you will be directed to a third-party website governed by its own privacy policy.
