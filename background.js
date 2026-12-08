const NATIVE_HOST_NAME = "com.strava.gpx_sorter";

// Pack Studio : traces que l'utilisateur choisit d'envoyer vers Race Replay Studio (myKairn).
// Gardé en mémoire de session (effacé à la fermeture du navigateur), remis une seule fois
// au studio, qui lit les GPX dans le navigateur sans les envoyer à un serveur.
const STUDIO_URL = "https://www.mykairn.fr/replay-studio";
const STUDIO_ORIGINS = ["https://www.mykairn.fr", "https://mykairn.fr"];
const STUDIO_PACK_KEY = "studioPack";
const STUDIO_MAX_TRACES = 8;
const STUDIO_PACK_TTL_MS = 6 * 60 * 60 * 1000;
const STUDIO_PROTOCOL_VERSION = 1;

const DEFAULT_SETTINGS = {
  rootFolder: "GPX_Track_Pack",
  sortStrategy: "event",
  saveAs: false,
  useNative: false,
  destination: "download"
};

function sanitizeSegment(segment, fallback = "") {
  const cleaned = String(segment || "")
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/[^a-zA-Z0-9._-]+/g, "_")
    .replace(/^[._]+|[._]+$/g, "")
    .slice(0, 80);
  if (!cleaned || cleaned === "." || cleaned === "..") {
    return fallback;
  }
  return cleaned;
}

function sanitizeFolderPath(rawPath) {
  return String(rawPath || "")
    .replace(/\\/g, "/")
    .split("/")
    .map((part) => sanitizeSegment(part, ""))
    .filter(Boolean)
    .join("/");
}

function buildDownloadPath(rootFolder, folder, fileBaseName) {
  const root = sanitizeFolderPath(rootFolder);
  const sub = sanitizeFolderPath(folder);
  let file = sanitizeSegment(fileBaseName, "trace.gpx");
  if (!file.toLowerCase().endsWith(".gpx")) {
    file += ".gpx";
  }

  return [root, sub, file].filter(Boolean).join("/");
}

function encodeUtf8Base64(text) {
  const bytes = new TextEncoder().encode(String(text || ""));
  const chunkSize = 8192;
  let binary = "";
  for (let i = 0; i < bytes.length; i += chunkSize) {
    const chunk = bytes.subarray(i, i + chunkSize);
    binary += String.fromCharCode(...chunk);
  }
  return btoa(binary);
}

function downloadViaChrome(filename, gpxXml, saveAs) {
  return new Promise((resolve) => {
    try {
      const base64 = encodeUtf8Base64(gpxXml);
      const url = `data:application/gpx+xml;base64,${base64}`;

      chrome.downloads.download(
        {
          url,
          filename,
          conflictAction: "uniquify",
          saveAs: Boolean(saveAs)
        },
        (downloadId) => {
          if (chrome.runtime.lastError) {
            resolve({
              ok: false,
              error: chrome.runtime.lastError.message
            });
            return;
          }
          if (typeof downloadId !== "number") {
            resolve({
              ok: false,
              error: "Téléchargement annulé ou bloqué par Chrome."
            });
            return;
          }
          resolve({
            ok: true,
            downloadId,
            path: filename
          });
        }
      );
    } catch (err) {
      resolve({
        ok: false,
        error: err?.message || "Erreur lors de la préparation du fichier GPX."
      });
    }
  });
}

function sendViaNativeHost(payload) {
  return new Promise((resolve) => {
    if (typeof chrome.runtime.sendNativeMessage !== "function") {
      resolve({
        ok: false,
        error: "Permission nativeMessaging non active."
      });
      return;
    }

    chrome.runtime.sendNativeMessage(NATIVE_HOST_NAME, payload, (response) => {
      if (chrome.runtime.lastError) {
        resolve({
          ok: false,
          error: chrome.runtime.lastError.message
        });
        return;
      }
      if (!response || !response.ok) {
        resolve({
          ok: false,
          error: response?.error || "Réponse invalide de l'hôte natif."
        });
        return;
      }
      resolve({
        ok: true,
        path: response.path
      });
    });
  });
}

async function handleDownloadGpx(msg) {
  const stored = await chrome.storage.local.get("settings");
  const settings = { ...DEFAULT_SETTINGS, ...(stored.settings || {}) };

  const rootFolder =
    msg.rootFolder !== undefined ? msg.rootFolder : settings.rootFolder;
  const saveAs = msg.saveAs !== undefined ? Boolean(msg.saveAs) : Boolean(settings.saveAs);
  const relativePath = buildDownloadPath(rootFolder, msg.folder, msg.fileBaseName);

  if (settings.useNative) {
    const hasNativePermission = await chrome.permissions.contains({
      permissions: ["nativeMessaging"]
    });

    if (hasNativePermission) {
      const nativeResult = await sendViaNativeHost({
        folder: msg.folder,
        fileBaseName: msg.fileBaseName,
        startIso: msg.startIso,
        gpxXml: msg.gpxXml
      });

      if (nativeResult.ok) {
        return {
          ok: true,
          mode: "native",
          path: nativeResult.path
        };
      }

      const fallbackResult = await downloadViaChrome(
        relativePath,
        msg.gpxXml,
        saveAs
      );
      if (fallbackResult.ok) {
        return {
          ok: true,
          mode: "downloads",
          fallback: true,
          nativeError: nativeResult.error,
          path: fallbackResult.path
        };
      }
      return fallbackResult;
    }

    const fallbackResult = await downloadViaChrome(
      relativePath,
      msg.gpxXml,
      saveAs
    );
    if (fallbackResult.ok) {
      return {
        ok: true,
        mode: "downloads",
        fallback: true,
        nativeError: "Permission Native Messaging absente.",
        path: fallbackResult.path
      };
    }
    return fallbackResult;
  }

  const standardResult = await downloadViaChrome(
    relativePath,
    msg.gpxXml,
    saveAs
  );
  if (standardResult.ok) {
    return {
      ok: true,
      mode: "downloads",
      path: standardResult.path
    };
  }
  return standardResult;
}

async function readStudioPack() {
  const stored = await chrome.storage.session.get(STUDIO_PACK_KEY);
  const pack = stored[STUDIO_PACK_KEY];
  if (!pack || !Array.isArray(pack.traces)) return [];
  if (Date.now() - Number(pack.updatedAt || 0) > STUDIO_PACK_TTL_MS) {
    await chrome.storage.session.remove(STUDIO_PACK_KEY);
    return [];
  }
  return pack.traces;
}

async function writeStudioPack(traces) {
  if (!traces.length) {
    await chrome.storage.session.remove(STUDIO_PACK_KEY);
    return;
  }
  await chrome.storage.session.set({
    [STUDIO_PACK_KEY]: { traces, updatedAt: Date.now() }
  });
}

async function addToStudioPack(msg) {
  const name = sanitizeSegment(msg.fileBaseName, "trace.gpx");
  const gpx = String(msg.gpxXml || "");
  if (!gpx.includes("<gpx")) {
    return { ok: false, error: "Trace GPX invalide." };
  }
  const traces = (await readStudioPack()).filter((t) => t.name !== name);
  if (traces.length >= STUDIO_MAX_TRACES) {
    return {
      ok: false,
      error: `Pack Studio plein (${STUDIO_MAX_TRACES} traces). Ouvrez-le ou videz-le.`
    };
  }
  traces.push({ name, gpx });
  await writeStudioPack(traces);
  return { ok: true, count: traces.length, max: STUDIO_MAX_TRACES };
}

async function openStudio() {
  const traces = await readStudioPack();
  if (!traces.length) {
    return { ok: false, error: "Le pack Studio est vide." };
  }
  const url = `${STUDIO_URL}?source=gpx-track-pack&ext=${encodeURIComponent(chrome.runtime.id)}`;
  await chrome.tabs.create({ url });
  return { ok: true, count: traces.length };
}

// Le studio (et lui seul) récupère le pack, une fois : il est vidé après l'envoi.
chrome.runtime.onMessageExternal.addListener((msg, sender, sendResponse) => {
  let origin = sender.origin || "";
  if (!origin && sender.url) {
    try {
      origin = new URL(sender.url).origin;
    } catch {
      origin = "";
    }
  }
  if (!STUDIO_ORIGINS.includes(origin)) {
    sendResponse({ ok: false, error: "Origine non autorisée." });
    return false;
  }
  if (!msg || msg.type !== "MYKAIRN_STUDIO_TAKE_PACK" || msg.version !== STUDIO_PROTOCOL_VERSION) {
    sendResponse({ ok: false, error: "Demande inconnue." });
    return false;
  }
  readStudioPack()
    .then(async (traces) => {
      await chrome.storage.session.remove(STUDIO_PACK_KEY);
      sendResponse({ ok: true, version: STUDIO_PROTOCOL_VERSION, files: traces });
    })
    .catch(() => sendResponse({ ok: false, error: "Pack illisible." }));
  return true;
});

chrome.runtime.onMessage.addListener((msg, _sender, sendResponse) => {
  if (!msg || typeof msg !== "object") return false;

  if (msg.type === "STUDIO_ADD_TRACE") {
    addToStudioPack(msg).then(sendResponse);
    return true;
  }

  if (msg.type === "STUDIO_PACK_STATUS") {
    readStudioPack().then((traces) =>
      sendResponse({ ok: true, count: traces.length, max: STUDIO_MAX_TRACES })
    );
    return true;
  }

  if (msg.type === "STUDIO_OPEN") {
    openStudio().then(sendResponse);
    return true;
  }

  if (msg.type === "STUDIO_CLEAR") {
    writeStudioPack([]).then(() => sendResponse({ ok: true, count: 0 }));
    return true;
  }

  if (msg.type === "DOWNLOAD_GPX") {
    handleDownloadGpx(msg).then(sendResponse);
    return true;
  }

  if (msg.type === "OPEN_DOWNLOAD_SETTINGS") {
    chrome.tabs.create({ url: "chrome://settings/downloads" });
    sendResponse({ ok: true });
    return false;
  }

  return false;
});
