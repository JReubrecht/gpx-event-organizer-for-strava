const BUY_ME_A_COFFEE_USER = "Zach_myKairn";

const DEFAULT_SETTINGS = {
  rootFolder: "GPX_Organizer",
  sortStrategy: "event",
  saveAs: false,
  useNative: false
};

const STRATEGY_PREVIEW = {
  event: {
    pattern: "Événement / Date_Dist_Nom",
    folder: "UTMB_2026",
    file: "2026-08-28_42km_Reco_Col_Bonhomme.gpx"
  },
  date: {
    pattern: "Année / Mois / Date_Évén_Dist_Nom",
    folder: "2026/2026-08",
    file: "2026-08-28_UTMB_2026_42km_Reco_Col_Bonhomme.gpx"
  },
  distance: {
    pattern: "Tranche / Dist_Date_Évén_Nom",
    folder: "30-50km",
    file: "42km_2026-08-28_UTMB_2026_Reco_Col_Bonhomme.gpx"
  },
  name: {
    pattern: "À plat / Nom_Évén_Dist_Date",
    folder: "",
    file: "Reco_Col_Bonhomme_UTMB_2026_42km_2026-08-28.gpx"
  }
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
  const patternEl = document.getElementById("opt-pattern");
  const statusEl = document.getElementById("opt-status");
  const saveBtn = document.getElementById("btn-save");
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

  strategyRadios.forEach((radio) => {
    radio.addEventListener("change", () => {
      if (radio.checked && STRATEGY_PREVIEW[radio.value]) {
        activeStrategy = radio.value;
        syncStrategyUi();
        renderPreview();
      }
    });
  });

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
            "Permission nativeMessaging refusée — mode standard conservé.";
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
      sortStrategy: activeStrategy,
      saveAs: saveAsEl.checked,
      useNative: useNativeEl.checked
    };

    await chrome.storage.local.set({ settings: nextSettings });
    statusEl.className = "status ok";
    statusEl.textContent = "Réglages enregistrés.";
    setTimeout(() => {
      statusEl.textContent = "";
    }, 2400);
  });

  downloadsBtn.addEventListener("click", () => {
    chrome.runtime.sendMessage({ type: "OPEN_DOWNLOAD_SETTINGS" });
  });

  syncStrategyUi();
  renderPreview();
});
