# GPX Track Pack for Strava

[![Support on Buy Me a Coffee](https://img.shields.io/badge/Buy%20Me%20a%20Coffee-Soutenir%20le%20projet-FFDD00?style=flat&logo=buy-me-a-coffee&logoColor=000000)](https://buymeacoffee.com/Zach_myKairn)
[![License: MIT](https://img.shields.io/badge/License-MIT-blue.svg)](LICENSE)

Extension Chrome (Manifest V3) open-source pour **collecter, horodater et classer localement** vos packs de traces GPX depuis les pages d'activités Strava (préparation de course, reconnaissance, comparaison multi-traces ou replay).

> **Mention de non-affiliation :** Ce projet est un outil indépendant et communautaire. Il n'est ni développé, ni approuvé, ni affilié à Strava, Inc.

---

## Respect de la vie privée (100 % local)

- **Traitement 100 % local dans votre navigateur** : aucun serveur externe, aucune télémétrie, aucun suivi.
- **Collecte strictement minimale** : seules les données géométriques et temporelles indispensables au fichier GPX 1.1 sont lues (`latlng`, `altitude`, `time`).
- **Zéro donnée personnelle ou biométrique** : aucune fréquence cardiaque, aucune cadence, aucune puissance, aucun nom d'athlète et aucun identifiant d'activité Strava ne sont écrits dans le GPX ni dans le nom du fichier.
- Consultez la politique complète dans [PRIVACY.md](PRIVACY.md).

---

## Fonctionnalités

- **Pilule discrète & Export rapide 1-clic** : aucune fenêtre ne s'ouvre automatiquement au chargement d'une activité Strava. La pilule en bas à droite permet d'ouvrir le panneau (`Alt+G`, fermeture par `×` ou `Échap` global) ou de déclencher un **export GPX en 1 clic** via l'icône `↓`.
- **Suivi visuel de collecte (100 % local)** :
  - Pastille / badge **`Déjà exportée`** si l'activité affichée a déjà été exportée localement.
  - **5 derniers événements** accessibles en 1 clic avec compteur de traces collectées par pack.
  - **Étiquettes rapides** (`Ref 1`, `Top 10`, `Reco`, `Allure cible`, `Course`) pour qualifier rapidement une trace lors d'une collecte multi-athlètes.
- **Alignement optionnel de l'heure de départ** : cochez *Aligner le départ sur l'événement* pour attribuer un horodatage de départ commun à toutes les traces d'une même course (utile pour comparer ou superposer des traces dans un outil de replay).
- **4 stratégies de rangement claires** (sauvegardées automatiquement dans la popup et ajustables avant chaque export) :
  - **Événement** : `<Racine>/<Événement>/<Date>_<Distance>_<Nom>.gpx`
  - **Date** : `<Racine>/<AAAA>/<AAAA-MM>/<Date>_<Événement>_<Distance>_<Nom>.gpx`
  - **Distance** : `<Racine>/<Tranche km>/<Distance>_<Date>_<Événement>_<Nom>.gpx`
  - **Nom (à plat)** : `<Racine>/<Nom>_<Événement>_<Distance>_<Date>.gpx`
- **Champs préremplis et re-détectables (`↺`)** : Événement, Nom de la trace, Date & heure de départ, Distance (détectée automatiquement sur la page Strava), aperçu en direct du chemin final et option **Enregistrer sous** (`saveAs`).
- **Envoi direct vers Race Replay Studio (myKairn)**, au choix de l'utilisateur : destination *Télécharger*, *Studio* ou *Les deux*. Les traces s'ajoutent à un **pack Studio** (8 au plus, mémoire de session) puis *Ouvrir dans Race Replay Studio* ouvre `https://www.mykairn.fr/replay-studio` qui récupère le pack une seule fois (`externally_connectable`, origine vérifiée) et lit les GPX dans le navigateur. Compte myKairn gratuit demandé.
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
4. Cliquez sur **Charger l'extension non empaquetée** et sélectionnez le dossier racine contenant `manifest.json`.
5. Épinglez l'icône de l'extension pour ajuster si besoin le sous-dossier racine dans *Téléchargements* (par défaut `GPX_Track_Pack`) ou réinitialiser l'historique local.

---

## Mode avancé (Linux / macOS — dossier personnalisé)

Par défaut, l'extension classe vos fichiers dans votre dossier *Téléchargements* via `chrome.downloads` et ne nécessite rien d'autre.

Si vous souhaitez enregistrer directement les GPX dans un autre dossier du système (par exemple `~/GPX_Track_Pack` ou un partage local) et aligner la date système du fichier sur la date GPS :

1. Récupérez l'**ID de l'extension** affiché dans `chrome://extensions/`.
2. Rendez le script exécutable puis installez l'hôte natif :
   ```bash
   chmod +x native/install_host.sh
   ./native/install_host.sh <CHROME_EXTENSION_ID> ~/GPX_Track_Pack
   ```
3. Ouvrez la popup de l'extension, cochez **Hôte natif local (avancé)** et acceptez la permission optionnelle `nativeMessaging` (sauvegarde instantanée).
4. Si l'hôte natif n'est pas joignable à un moment donné, l'extension bascule automatiquement sur le téléchargement standard Chrome afin de ne jamais bloquer l'export.

---

## Packaging pour le Chrome Web Store

Pour générer l'archive prête à téléverser sur le Chrome Web Store Developer Dashboard (avec `manifest.json` à la racine et uniquement les fichiers de l'extension) :

```bash
chmod +x scripts/build_store_zip.sh
./scripts/build_store_zip.sh
```

L'archive est générée dans `dist/gpx-track-pack-v<version>.zip`.

---

## Soutenir le projet

L'extension est **100 % gratuite et open-source** ([licence MIT](LICENSE)).  
Si elle vous fait gagner du temps dans la constitution de vos packs de traces GPX, vous pouvez offrir un café de manière totalement libre et facultative :

👉 **[Offrir un café sur Buy Me a Coffee](https://buymeacoffee.com/Zach_myKairn)**

---

## English Summary

**GPX Track Pack for Strava** is an independent, open-source Chrome extension (Manifest V3, not affiliated with Strava) to collect, timestamp-align, and locally organize GPX 1.1 track packs from Strava activity pages for race prep, scouting, and multi-track comparison/replay.

- **100% local & privacy-first**: reads only `latlng`, `altitude`, and `time` streams directly in your browser. No heart rate, cadence, power, athlete name, activity ID, analytics, or external servers.
- **Built for fast multi-track collection**: floating pill with **1-click quick export**, `Alt+G` shortcut, local **`Already exported`** indicator, 5 recent event chips with counters, quick label chips (`Ref 1`, `Top 10`, `Reco`, `Allure cible`, `Course`), and optional shared event start-time alignment for comparison/replay.
- **4 sorting strategies**: Event (`<Root>/<Event>/<Date>_<Distance>_<Name>.gpx`), Date (`<YYYY>/<YYYY-MM>`), Distance (`00-15km` ... `100km_plus`), and Name (flat), saved to `Downloads/GPX_Track_Pack/` by default (plus optional `saveAs` and optional local Native Messaging host in `native/`).
- See [PRIVACY.md](PRIVACY.md) and [LICENSE](LICENSE) (MIT).
