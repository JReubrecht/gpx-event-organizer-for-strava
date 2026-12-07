const BUY_ME_A_COFFEE_USER = "Zach_myKairn";

const DEFAULT_SETTINGS = {
  rootFolder: "GPX_Track_Pack",
  sortStrategy: "event",
  saveAs: false,
  useNative: false
};

const STRATEGY_PREVIEW = {
  event: {
    pattern: "Événement / Date_Dist_Nom",
    folder: "UTMB_2026",
    file: "2026-08-28_42km_Ref_1_Col_Bonhomme.gpx"
  },
  date: {
    pattern: "Année / Mois / Date_Évén_Dist_Nom",
    folder: "2026/2026-08",
    file: "2026-08-28_UTMB_2026_42km_Ref_1_Col_Bonhomme.gpx"
  },
  distance: {
    pattern: "Tranche / Dist_Date_Évén_Nom",
    folder: "30-50km",
    file: "42km_2026-08-28_UTMB_2026_Ref_1_Col_Bonhomme.gpx"
  },
  name: {
    pattern: "À plat / Nom_Évén_Dist_Date",
    folder: "",
    file: "Ref_1_Col_Bonhomme_UTMB_2026_42km_2026-08-28.gpx"
  }
};

const HISTORY_STORAGE_KEYS = [
  "lastEvent",
  "recentEvents",
  "eventCounts",
  "exportedActivityHashes",
  "lockedStartByEvent",
  "lockStartEnabled"
];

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
  const patternEl = document.getElementById("opt-pattern");
  const statusEl = document.getElementById("opt-status");
  const clearHistoryBtn = document.getElementById("btn-clear-history");
  const downloadsBtn = document.getElementById("btn-downloads");
  const bmcLink = document.getElementById("bmc-link");
  const strategyCards = Array.from(
    document.querySelectorAll(".strategy-card")
  );
  const strategyRadios = Array.from(
    document.querySelectorAll('input[name="sort-strategy"]')
  );

  if (bmcLink) {
    bmcLink.href = `https://buymeacoffee.com/${encodeURIComponent(
      BUY_ME_A_COFFEE_USER
    )}`;
  }

  const stored = await chrome.storage.local.get("settings");
  const current = { ...DEFAULT_SETTINGS, ...(stored.settings || {}) };
  if (!STRATEGY_PREVIEW[current.sortStrategy]) {
    current.sortStrategy = "event";
  }

  const hasNativePermission = await chrome.permissions.contains({
    permissions: ["nativeMessaging"]
  });

  rootFolderEl.value = current.rootFolder;
  saveAsEl.checked = Boolean(current.saveAs);
  useNativeEl.checked = Boolean(current.useNative) && hasNativePermission;

  let activeStrategy = current.sortStrategy;
  let statusResetTimer = null;
  let rootDebounceTimer = null;

  function showStatus(text, tone = "default", autoReset = true) {
    if (statusResetTimer) {
      clearTimeout(statusResetTimer);
      statusResetTimer = null;
    }
    statusEl.className = tone === "default" ? "status" : `status ${tone}`;
    statusEl.textContent = text;
    if (autoReset) {
      statusResetTimer = setTimeout(() => {
        statusEl.className = "status";
        statusEl.textContent = "Enregistré automatiquement";
      }, 2200);
    }
  }

  function syncStrategyUi() {
    strategyCards.forEach((card) => {
      const isSelected = card.dataset.strategy === activeStrategy;
      card.classList.toggle("is-active", isSelected);
      const radio = card.querySelector('input[type="radio"]');
      if (radio) radio.checked = isSelected;
    });
  }

  function renderPreview() {
    const spec = STRATEGY_PREVIEW[activeStrategy] || STRATEGY_PREVIEW.event;
    patternEl.textContent = spec.pattern;

    const root = cleanFolderPath(rootFolderEl.value);
    const basePrefix = useNativeEl.checked ? "<Dossier natif>" : "Téléchargements";
    const folders = useNativeEl.checked
      ? [spec.folder].filter(Boolean)
      : [root, spec.folder].filter(Boolean);

    const dirText = [basePrefix, ...folders].join("/") + "/";
    const stem = spec.file.replace(/\.gpx$/i, "");

    previewEl.textContent = "";
    previewEl.append(document.createTextNode(dirText));

    const fileSpan = document.createElement("span");
    fileSpan.className = "p-file";
    fileSpan.textContent = stem;
    previewEl.append(fileSpan);

    const extSpan = document.createElement("span");
    extSpan.className = "p-ext";
    extSpan.textContent = ".gpx";
    previewEl.append(extSpan);

    if (saveAsEl.checked && !useNativeEl.checked) {
      previewEl.append(document.createTextNode(" (Enregistrer sous)"));
    }
  }

  async function saveSettingsNow() {
    const latest = await chrome.storage.local.get("settings");
    const nextSettings = {
      ...DEFAULT_SETTINGS,
      ...(latest.settings || {}),
      rootFolder: cleanFolderPath(rootFolderEl.value),
      sortStrategy: activeStrategy,
      saveAs: saveAsEl.checked,
      useNative: useNativeEl.checked
    };
    await chrome.storage.local.set({ settings: nextSettings });
    showStatus("Enregistré.", "ok");
  }

  strategyRadios.forEach((radio) => {
    radio.addEventListener("change", async () => {
      if (radio.checked && STRATEGY_PREVIEW[radio.value]) {
        activeStrategy = radio.value;
        syncStrategyUi();
        renderPreview();
        await saveSettingsNow();
      }
    });
  });

  useNativeEl.addEventListener("change", async () => {
    if (useNativeEl.checked) {
      try {
        const granted = await chrome.permissions.request({
          permissions: ["nativeMessaging"]
        });
        if (!granted) {
          useNativeEl.checked = false;
          renderPreview();
          showStatus(
            "Permission nativeMessaging refusée — mode standard conservé.",
            "err",
            false
          );
          return;
        }
      } catch (err) {
        useNativeEl.checked = false;
        renderPreview();
        showStatus(
          err?.message || "Impossible d'activer la permission nativeMessaging.",
          "err",
          false
        );
        return;
      }
    }
    renderPreview();
    await saveSettingsNow();
  });

  saveAsEl.addEventListener("change", async () => {
    renderPreview();
    await saveSettingsNow();
  });

  rootFolderEl.addEventListener("input", () => {
    renderPreview();
    if (rootDebounceTimer) clearTimeout(rootDebounceTimer);
    rootDebounceTimer = setTimeout(() => {
      saveSettingsNow();
    }, 250);
  });

  rootFolderEl.addEventListener("blur", () => {
    if (rootDebounceTimer) {
      clearTimeout(rootDebounceTimer);
      rootDebounceTimer = null;
    }
    saveSettingsNow();
  });

  clearHistoryBtn.addEventListener("click", async () => {
    await chrome.storage.local.remove(HISTORY_STORAGE_KEYS);
    showStatus("Historique local effacé.", "ok");
  });

  downloadsBtn.addEventListener("click", () => {
    chrome.runtime.sendMessage({ type: "OPEN_DOWNLOAD_SETTINGS" });
  });

  syncStrategyUi();
  renderPreview();
});
