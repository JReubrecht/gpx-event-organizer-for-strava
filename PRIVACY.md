# Politique de confidentialité / Privacy Policy

**Dernière mise à jour / Last updated:** 2026-12-08  
**Extension :** GPX Track Pack for Strava

---

## Version française

### 1. Traitement 100 % local
**GPX Track Pack for Strava** fonctionne entièrement en local dans votre navigateur Chrome. Aucune donnée n'est envoyée vers un serveur tiers, une base de données distante ou un service d'analyse.

### 2. Données lues et non collectées
Lorsque vous cliquez explicitement sur **« Exporter le GPX »** (ou sur l'icône d'export rapide) sur une page d'activité Strava (`https://www.strava.com/activities/*`), l'extension lit uniquement les flux strictement nécessaires à la construction du fichier GPX 1.1 :
- coordonnées géographiques (`latlng`),
- altitude (`altitude`),
- horodatage relatif (`time`).

**Aucune donnée personnelle, d'identité ou biométrique n'est collectée, transmise ni incluse dans le fichier exporté** (pas de fréquence cardiaque, pas de cadence, pas de puissance, pas de nom d'athlète, pas d'identifiant d'activité).

### 3. Stockage local des préférences et de l'historique
L'extension utilise `chrome.storage.local` exclusivement sur votre appareil afin de mémoriser vos préférences de classement et de faciliter la collecte multi-traces :
- nom du sous-dossier racine dans *Téléchargements* (par défaut `GPX_Track_Pack`) et stratégie de tri active,
- 5 derniers noms d'événements utilisés et compteurs locaux de traces par événement,
- option d'alignement d'heure de départ par événement (pour comparaison / replay),
- empreintes locales non réversibles (hash) des activités déjà exportées afin d'afficher le badge *« Déjà exportée »* (jamais écrites dans les fichiers GPX ni dans leurs noms),
- options de téléchargement (`saveAs`, activation éventuelle du mode avancé `nativeMessaging`).

Ces données ne quittent jamais votre navigateur, peuvent être effacées en 1 clic depuis la popup (*« Réinitialiser l'historique local »*) et ne sont ni partagées ni revendues.

### 4. Lien externe volontaire (Buy Me a Coffee)
La fenêtre popup et le panneau de l'extension contiennent un lien HTML statique et facultatif vers **Buy Me a Coffee** (`https://buymeacoffee.com/Zach_myKairn`) pour soutenir volontairement le développement open-source. Aucun script externe n'est chargé par l'extension. Si vous cliquez volontairement sur ce lien, vous êtes redirigé vers un site tiers soumis à sa propre politique de confidentialité.

### 5. Envoi volontaire vers Race Replay Studio (myKairn)
Si vous choisissez la destination **« Studio »** ou **« Les deux »** dans le panneau, la trace GPX générée est ajoutée à un **pack Studio** gardé dans `chrome.storage.session` (mémoire de session, effacée à la fermeture du navigateur, au plus 8 traces, expirée après 6 h). Rien n'est envoyé tant que vous ne cliquez pas sur **« Ouvrir dans Race Replay Studio »** : l'extension ouvre alors `https://www.mykairn.fr/replay-studio`, et seule cette page (déclarée dans `externally_connectable`) peut récupérer le pack, **une seule fois** ; il est vidé aussitôt. Le studio lit les GPX dans votre navigateur pour calculer la vidéo, sans les téléverser sur un serveur. Le studio demande la connexion à un compte myKairn, soumis à sa propre politique de confidentialité. Le bouton **« Vider »** efface le pack à tout moment.

---

## English Version

### 1. 100% Local Processing
**GPX Track Pack for Strava** runs completely locally inside your Chrome browser. No data is ever transmitted to any external server, remote database, or analytics service.

### 2. Minimal Data Access & Zero Collection
Only when you explicitly click **"Exporter le GPX"** (or the 1-click quick export button) on a Strava activity page (`https://www.strava.com/activities/*`), the extension reads strictly the stream data required to generate a valid GPX 1.1 file:
- geographic coordinates (`latlng`),
- elevation (`altitude`),
- relative timestamps (`time`).

**No personal, identity, health, or biometric data is collected, transmitted, or written into the exported GPX file** (no heart rate, no cadence, no power, no athlete name, and no activity ID).

### 3. Local Preferences & History Storage
The extension uses `chrome.storage.local` solely on your device to remember your local organization preferences and streamline multi-track collection:
- root subfolder name inside *Downloads* (default: `GPX_Track_Pack`) and active sorting strategy,
- last 5 entered event names and local per-event export counts,
- optional per-event start-time alignment setting (for comparison / replay),
- local non-reversible activity hashes solely to display the *"Already exported"* indicator on-device (never written to GPX files or filenames),
- download preferences (`saveAs`, optional `nativeMessaging` toggle).

This data never leaves your browser, can be cleared in 1 click from the popup, and is never sold or shared with third parties.

### 5. Voluntary hand-off to Race Replay Studio (myKairn)
If you pick the **"Studio"** or **"Les deux"** (both) destination in the panel, the generated GPX track is added to a **Studio pack** kept in `chrome.storage.session` (session memory, cleared when the browser closes, at most 8 tracks, expiring after 6 hours). Nothing is sent until you click **"Ouvrir dans Race Replay Studio"**: the extension then opens `https://www.mykairn.fr/replay-studio`, and only that page (declared in `externally_connectable`) can retrieve the pack, **once**; it is cleared right away. The studio reads the GPX files inside your browser to render the video and does not upload them to a server. The studio requires signing in to a myKairn account, governed by its own privacy policy. The **"Vider"** (clear) button empties the pack at any time.

### 4. Voluntary External Link (Buy Me a Coffee)
The extension popup and panel include an optional static HTML link to **Buy Me a Coffee** (`https://buymeacoffee.com/Zach_myKairn`) for voluntary open-source support. No external script or tracking widget is loaded by the extension. If you choose to click that link, you will be directed to a third-party website governed by its own privacy policy.
