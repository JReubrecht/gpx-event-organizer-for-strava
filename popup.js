// Remplacer par votre identifiant Buy Me a Coffee avant publication :
const BUY_ME_A_COFFEE_USER = "Zach_myKairn";

const DEFAULT_SETTINGS = {
  rootFolder: "GPX_Organizer",
  saveAs: false,
  useNative: false
};

function cleanSegment(str) {
  return String(str || "")
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/[^a-zA-Z0-9._-]+/g, "_")
    .replace(/^[._]+|[._]+$/g, "")
    .slice(0, 80);
}

function cleanFolderPath(str) {
  return String(str || "")
    .replace(/\\/g, "/")
    .split("/")
    .map(cleanSegment)
    .filter(Boolean)
    .join("/");
}

document.addEventListener("DOMContentLoaded", async () => {
  const rootFolderEl = document.getElementById("opt-root-folder");
  const saveAsEl = document.getElementById("opt-save-as");
  const useNativeEl = document.getElementById("opt-use-native");
  const previewEl = document.getElementById("opt-preview");
  const statusEl = document.getElementById("opt-status");
  const saveBtn = document.getElementById("btn-save");
  const downloadsBtn = document.getElementById("btn-downloads");
  const bmcLink = document.getElementById("bmc-link");

  if (bmcLink) {
    bmcLink.href = `https://buymeacoffee.com/${encodeURIComponent(
      BUY_ME_A_COFFEE_USER
    )}`;
  }

  const stored = await chrome.storage.local.get("settings");
  const current = { ...DEFAULT_SETTINGS, ...(stored.settings || {}) };

  const hasNativePermission = await chrome.permissions.contains({
    permissions: ["nativeMessaging"]
  });

  rootFolderEl.value = current.rootFolder;
  saveAsEl.checked = Boolean(current.saveAs);
  useNativeEl.checked = Boolean(current.useNative) && hasNativePermission;

  function renderPreview() {
    const root = cleanFolderPath(rootFolderEl.value);
    const sampleFile = "2026-08-28_0800_UTMB_2026_Reco.gpx";
    if (useNativeEl.checked) {
      previewEl.textContent = `<Dossier Natif>/UTMB_2026/${sampleFile}`;
      return;
    }

    const parts = [root, "UTMB_2026", sampleFile].filter(Boolean);
    const suffix = saveAsEl.checked ? " (fenêtre Enregistrer sous)" : "";
    previewEl.textContent = `Téléchargements/${parts.join("/")}${suffix}`;
  }

  useNativeEl.addEventListener("change", async () => {
    statusEl.className = "status";
    statusEl.textContent = "";

    if (useNativeEl.checked) {
      try {
        const granted = await chrome.permissions.request({
          permissions: ["nativeMessaging"]
        });
        if (!granted) {
          useNativeEl.checked = false;
          statusEl.className = "status err";
          statusEl.textContent =
            "Permission nativeMessaging refusée — mode Standard conservé.";
        }
      } catch (err) {
        useNativeEl.checked = false;
        statusEl.className = "status err";
        statusEl.textContent =
          err?.message || "Impossible d'activer la permission nativeMessaging.";
      }
    }
    renderPreview();
  });

  [rootFolderEl, saveAsEl].forEach((el) => {
    el.addEventListener("input", renderPreview);
    el.addEventListener("change", renderPreview);
  });

  saveBtn.addEventListener("click", async () => {
    statusEl.className = "status";
    statusEl.textContent = "";

    const nextSettings = {
      rootFolder: cleanFolderPath(rootFolderEl.value),
      saveAs: saveAsEl.checked,
      useNative: useNativeEl.checked
    };

    await chrome.storage.local.set({ settings: nextSettings });
    statusEl.className = "status ok";
    statusEl.textContent = "Réglages enregistrés ✓";
    setTimeout(() => {
      statusEl.textContent = "";
    }, 2500);
  });

  downloadsBtn.addEventListener("click", () => {
    chrome.runtime.sendMessage({ type: "OPEN_DOWNLOAD_SETTINGS" });
  });

  renderPreview();
});
