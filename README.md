# GPX Event Organizer for Strava

[![Support on Buy Me a Coffee](https://img.shields.io/badge/Buy%20Me%20a%20Coffee-Soutenir%20le%20projet-FFDD00?style=flat&logo=buy-me-a-coffee&logoColor=000000)](https://buymeacoffee.com/Zach_myKairn)
[![License: MIT](https://img.shields.io/badge/License-MIT-blue.svg)](LICENSE)

Extension Chrome (Manifest V3) open-source pour **exporter, nommer proprement et classer localement** vos traces GPX depuis les pages d'activités Strava par événement et par date.

> **Mention de non-affiliation :** Ce projet est un outil indépendant et communautaire. Il n'est ni développé, ni approuvé, ni affilié à Strava, Inc.

---

## Respect de la vie privée (100 % local)

- **Traitement 100 % local dans votre navigateur** : aucun serveur externe, aucune télémétrie, aucun suivi.
- **Collecte strictement minimale** : seules les données géométriques et temporelles indispensables au fichier GPX 1.1 sont lues (`latlng`, `altitude`, `time`).
- **Zéro donnée personnelle ou biométrique** : aucune fréquence cardiaque, aucune cadence, aucune puissance, aucun nom d'athlète et aucun identifiant d'activité Strava ne sont ajoutés au GPX ni au nom du fichier.
- Consultez la politique complète dans [PRIVACY.md](PRIVACY.md).

---

## Fonctionnalités

- **Discret par défaut** : aucune fenêtre ne s'ouvre automatiquement au chargement d'une activité Strava. Un simple bouton discret `GPX` reste disponible en bas à droite et n'ouvre le panneau qu'à la demande (fermeture par `×` ou `Échap`, compatible avec la navigation SPA).
- **4 stratégies de rangement claires** (configurables dans la popup et ajustables avant chaque export) :
  - **Par événement** : `<Racine>/<Événement>/<Date>_<Distance>_<Nom>.gpx`
  - **Par date** : `<Racine>/<AAAA>/<AAAA-MM>/<Date>_<Événement>_<Distance>_<Nom>.gpx`
  - **Par distance** : `<Racine>/<Tranche km>/<Distance>_<Date>_<Événement>_<Nom>.gpx`
  - **Par nom (à plat)** : `<Racine>/<Nom>_<Événement>_<Distance>_<Date>.gpx`
- **Champs préremplis et modifiables** : Événement, Nom de la trace, Date & heure de départ, Distance (détectée automatiquement sur la page Strava).
- **Aperçu en direct** du chemin complet avant export et option **Enregistrer sous** (`saveAs`, désactivée par défaut).
- Fonctionne immédiatement via l'API standard `chrome.downloads`, sans script externe ni configuration.

---

## Installation

### 1. Depuis le Chrome Web Store *(recommandé)*
*(Lien à ajouter après publication sur le Chrome Web Store.)*

### 2. Installation manuelle depuis GitHub (Mode développeur)
1. Téléchargez ou clonez ce dépôt :
   ```bash
   git clone https://github.com/JReubrecht/gpx-event-organizer-for-strava.git
   ```
2. Ouvrez Google Chrome et accédez à `chrome://extensions/`.
3. Activez le **Mode développeur** en haut à droite.
4. Cliquez sur **Charger l'extension non empaquetée** et sélectionnez le dossier racine `gpx-event-organizer-for-strava/` (celui contenant `manifest.json`).
5. Épinglez l'icône de l'extension si vous souhaitez personnaliser le sous-dossier racine dans *Téléchargements* (par défaut `GPX_Organizer`).

---

## Mode avancé (Linux / macOS — dossier personnalisé)

Par défaut, l'extension classe vos fichiers dans votre dossier *Téléchargements* via `chrome.downloads` et ne nécessite rien d'autre.

Si vous souhaitez enregistrer directement les GPX dans un autre dossier du système (par exemple `~/GPX_Organizer` ou un partage local) et aligner la date système du fichier sur la date GPS :

1. Récupérez l'**ID de l'extension** affiché dans `chrome://extensions/`.
2. Rendez le script exécutable puis installez l'hôte natif :
   ```bash
   chmod +x native/install_host.sh
   ./native/install_host.sh <CHROME_EXTENSION_ID> ~/GPX_Organizer
   ```
3. Ouvrez la popup de l'extension, cochez **Enregistrement personnalisé (Native Messaging)** et acceptez la permission optionnelle `nativeMessaging`, puis cliquez sur **Enregistrer**.
4. Si l'hôte natif n'est pas joignable à un moment donné, l'extension bascule automatiquement sur le téléchargement standard Chrome afin de ne jamais bloquer l'export.

---

## Packaging pour le Chrome Web Store

Pour générer l'archive prête à téléverser sur le Chrome Web Store Developer Dashboard (avec `manifest.json` à la racine et uniquement les fichiers de l'extension) :

```bash
chmod +x scripts/build_store_zip.sh
./scripts/build_store_zip.sh
```

L'archive est générée dans `dist/gpx-event-organizer-v<version>.zip`.

---

## Soutenir le projet

L'extension est **100 % gratuite et open-source** ([licence MIT](LICENSE)).  
Si elle vous fait gagner du temps dans l'organisation de vos traces GPS, vous pouvez offrir un café de manière totalement libre et facultative :

👉 **[Offrir un café sur Buy Me a Coffee](https://buymeacoffee.com/Zach_myKairn)**

---

## English Summary

**GPX Event Organizer for Strava** is an independent, open-source Chrome extension (Manifest V3, not affiliated with Strava) that exports and organizes GPX 1.1 tracks locally by event folder and departure date.

- **100% local & privacy-first**: reads only `latlng`, `altitude`, and `time` streams directly in your browser. No heart rate, cadence, athlete name, activity ID, analytics, or external servers.
- **Out-of-the-box**: saves directly to `Downloads/<rootFolder>/<Event>/<YYYY-MM-DD_HHMM>_<Event>_<Label>.gpx` via `chrome.downloads`, with an optional manual folder picker (`saveAs`) and an optional local Native Messaging host (`native/`).
- See [PRIVACY.md](PRIVACY.md) and [LICENSE](LICENSE) (MIT).
