const NATIVE_HOST_NAME = "com.strava.gpx_sorter";

const DEFAULT_SETTINGS = {
  rootFolder: "GPX_Track_Pack",
  sortStrategy: "event",
  saveAs: false,
  useNative: false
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

chrome.runtime.onMessage.addListener((msg, _sender, sendResponse) => {
  if (!msg || typeof msg !== "object") return false;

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
