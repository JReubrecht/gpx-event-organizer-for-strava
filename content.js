(() => {
  const TOOLBAR_ID = "gpx-eo-toolbar";
  const STYLE_ID = "gpx-eo-styles";

  const DEFAULT_SETTINGS = {
    rootFolder: "GPX_Organizer",
    saveAs: false,
    useNative: false
  };

  let currentActivityId = null;
  let lastObservedPath = window.location.pathname;
  let storageListenerAttached = false;

  function getActivityIdFromPath(pathname) {
    const match = String(pathname || "").match(/^\/activities\/(\d+)/);
    return match ? match[1] : null;
  }

  function cleanFilePart(str, fallback = "Trace") {
    return (
      String(str || "")
        .normalize("NFD")
        .replace(/[\u0300-\u036f]/g, "")
        .replace(/[^a-zA-Z0-9_-]+/g, "_")
        .replace(/^_+|_+$/g, "")
        .slice(0, 60) || fallback
    );
  }

  function cleanFolderPath(str) {
    return String(str || "")
      .replace(/\\/g, "/")
      .split("/")
      .map((seg) => cleanFilePart(seg, ""))
      .filter(Boolean)
      .join("/");
  }

  function escapeXml(str) {
    return String(str || "")
      .replace(/&/g, "&amp;")
      .replace(/</g, "&lt;")
      .replace(/>/g, "&gt;")
      .replace(/"/g, "&quot;");
  }

  function scrapePageMeta() {
    const titleEl =
      document.querySelector("h1.activity-name") ||
      document.querySelector('[data-testid="activity-name"]') ||
      document.querySelector("h1");
    const timeEl = document.querySelector(".details-container time, time");

    const title = titleEl?.textContent?.trim() || "Evenement";
    const rawTime =
      timeEl?.getAttribute("datetime") || timeEl?.textContent?.trim() || "";

    return { title, rawTime };
  }

  function parseInitialDate(rawTime) {
    if (rawTime) {
      const parsed = Date.parse(rawTime);
      if (!Number.isNaN(parsed)) return new Date(parsed);
    }

    const months = {
      janv: 0,
      jan: 0,
      fev: 1,
      fevr: 1,
      feb: 1,
      mar: 2,
      mars: 2,
      avr: 3,
      apr: 3,
      mai: 4,
      may: 4,
      juin: 5,
      jun: 5,
      juil: 6,
      jul: 6,
      aout: 7,
      aug: 7,
      sep: 8,
      sept: 8,
      oct: 9,
      nov: 10,
      dec: 11
    };

    const norm = String(rawTime || "")
      .toLowerCase()
      .normalize("NFD")
      .replace(/[\u0300-\u036f]/g, "");
    const m = norm.match(
      /(\d{1,2})\s+([a-z]+)\.?\s+(\d{4})(?:.*?(\d{1,2})[:h](\d{2}))?/
    );
    if (m) {
      const day = Number(m[1]);
      const monthKey = Object.keys(months).find((k) => m[2].startsWith(k));
      const year = Number(m[3]);
      const hour = m[4] ? Number(m[4]) : 8;
      const min = m[5] ? Number(m[5]) : 0;
      if (monthKey !== undefined) {
        return new Date(year, months[monthKey], day, hour, min, 0);
      }
    }
    return new Date();
  }

  function toDatetimeLocalValue(date) {
    const pad = (n) => String(n).padStart(2, "0");
    return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(
      date.getDate()
    )}T${pad(date.getHours())}:${pad(date.getMinutes())}`;
  }

  function formatDatePrefix(date) {
    const pad = (n) => String(n).padStart(2, "0");
    return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(
      date.getDate()
    )}_${pad(date.getHours())}${pad(date.getMinutes())}`;
  }

  // Collecte strictement minimale : tracé GPS (latlng), altitude et horodatage uniquement.
  function buildGpx(streams, trackName, startDate) {
    const latlng = streams.latlng || [];
    if (!latlng.length) {
      throw new Error("Aucune donnée GPS (latlng) disponible sur cette activité.");
    }

    const time = streams.time || [];
    const altitude = streams.altitude || [];
    const startMs = startDate.getTime();

    const pointsXml = latlng.map(([lat, lon], i) => {
      const ptDate = new Date(startMs + (time[i] || 0) * 1000).toISOString();
      const eleTag = altitude[i] != null ? `<ele>${altitude[i]}</ele>` : "";
      return `<trkpt lat="${lat}" lon="${lon}">${eleTag}<time>${ptDate}</time></trkpt>`;
    });

    return `<?xml version="1.0" encoding="UTF-8"?>
<gpx version="1.1" creator="GPX Event Organizer for Strava"
  xmlns="http://www.topografix.com/GPX/1/1">
  <metadata>
    <name>${escapeXml(trackName)}</name>
    <time>${startDate.toISOString()}</time>
  </metadata>
  <trk>
    <name>${escapeXml(trackName)}</name>
    <trkseg>
      ${pointsXml.join("\n      ")}
    </trkseg>
  </trk>
</gpx>`;
  }

  function ensureStyles() {
    if (document.getElementById(STYLE_ID)) return;

    const style = document.createElement("style");
    style.id = STYLE_ID;
    style.textContent = `
      #${TOOLBAR_ID} {
        position: fixed;
        bottom: 16px;
        right: 16px;
        z-index: 99999;
        width: 372px;
        max-width: calc(100vw - 24px);
        background: #0f2942;
        color: #f8fafc;
        border: 1px solid rgba(255, 255, 255, 0.14);
        border-radius: 12px;
        box-shadow: 0 12px 30px rgba(15, 41, 66, 0.42);
        font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif;
        font-size: 12px;
        line-height: 1.4;
        overflow: hidden;
      }
      #${TOOLBAR_ID} * {
        box-sizing: border-box;
      }
      #${TOOLBAR_ID} .gpx-eo-header {
        display: flex;
        align-items: center;
        justify-content: space-between;
        gap: 8px;
        padding: 9px 12px;
        background: #0b1f33;
        border-bottom: 1px solid rgba(255, 255, 255, 0.1);
      }
      #${TOOLBAR_ID} .gpx-eo-brand {
        display: flex;
        align-items: center;
        gap: 8px;
        min-width: 0;
      }
      #${TOOLBAR_ID} .gpx-eo-brand img {
        width: 20px;
        height: 20px;
        border-radius: 4px;
        flex-shrink: 0;
      }
      #${TOOLBAR_ID} .gpx-eo-title {
        font-weight: 700;
        font-size: 12.5px;
        color: #ffffff;
        white-space: nowrap;
        overflow: hidden;
        text-overflow: ellipsis;
      }
      #${TOOLBAR_ID} .gpx-eo-badge {
        font-size: 10px;
        font-weight: 600;
        padding: 2px 6px;
        border-radius: 999px;
        background: rgba(249, 115, 22, 0.18);
        color: #fdba74;
        border: 1px solid rgba(249, 115, 22, 0.4);
        flex-shrink: 0;
      }
      #${TOOLBAR_ID} .gpx-eo-toggle {
        background: rgba(255, 255, 255, 0.08);
        color: #e2e8f0;
        border: 1px solid rgba(255, 255, 255, 0.18);
        border-radius: 6px;
        width: 24px;
        height: 24px;
        cursor: pointer;
        font-size: 14px;
        line-height: 1;
        display: inline-flex;
        align-items: center;
        justify-content: center;
        flex-shrink: 0;
      }
      #${TOOLBAR_ID} .gpx-eo-toggle:hover {
        background: rgba(255, 255, 255, 0.18);
      }
      #${TOOLBAR_ID}.gpx-eo-collapsed .gpx-eo-body {
        display: none;
      }
      #${TOOLBAR_ID} .gpx-eo-body {
        padding: 11px 12px;
        display: flex;
        flex-direction: column;
        gap: 9px;
      }
      #${TOOLBAR_ID} .gpx-eo-grid {
        display: grid;
        grid-template-columns: 1fr 1fr;
        gap: 8px;
      }
      #${TOOLBAR_ID} .gpx-eo-field {
        display: flex;
        flex-direction: column;
        gap: 3px;
      }
      #${TOOLBAR_ID} .gpx-eo-label {
        font-size: 11px;
        font-weight: 600;
        color: #cbd5e1;
      }
      #${TOOLBAR_ID} .gpx-eo-input {
        width: 100%;
        padding: 6px 8px;
        border-radius: 6px;
        border: 1px solid rgba(255, 255, 255, 0.18);
        background: #173a5c;
        color: #ffffff;
        font-size: 12px;
        outline: none;
      }
      #${TOOLBAR_ID} .gpx-eo-input:focus {
        border-color: #f97316;
      }
      #${TOOLBAR_ID} .gpx-eo-input::placeholder {
        color: #94a3b8;
      }
      #${TOOLBAR_ID} .gpx-eo-check {
        display: flex;
        align-items: center;
        gap: 7px;
        font-size: 11.5px;
        color: #e2e8f0;
        cursor: pointer;
        user-select: none;
        padding: 5px 8px;
        border-radius: 6px;
        background: rgba(255, 255, 255, 0.05);
      }
      #${TOOLBAR_ID} .gpx-eo-check input[type="checkbox"] {
        accent-color: #f97316;
        width: 14px;
        height: 14px;
        margin: 0;
        cursor: pointer;
      }
      #${TOOLBAR_ID} .gpx-eo-preview {
        background: #091827;
        border: 1px dashed rgba(255, 255, 255, 0.2);
        border-radius: 7px;
        padding: 6px 8px;
      }
      #${TOOLBAR_ID} .gpx-eo-preview-caption {
        font-size: 10px;
        text-transform: uppercase;
        letter-spacing: 0.04em;
        color: #94a3b8;
        margin-bottom: 2px;
      }
      #${TOOLBAR_ID} .gpx-eo-preview-path {
        font-family: ui-monospace, SFMono-Regular, Menlo, Consolas, monospace;
        font-size: 11px;
        color: #fdba74;
        word-break: break-all;
      }
      #${TOOLBAR_ID} .gpx-eo-btn {
        width: 100%;
        padding: 8px 12px;
        border: none;
        border-radius: 7px;
        background: #f97316;
        color: #ffffff;
        font-weight: 700;
        font-size: 12.5px;
        cursor: pointer;
        transition: background 0.15s ease, opacity 0.15s ease;
      }
      #${TOOLBAR_ID} .gpx-eo-btn:hover:not(:disabled) {
        background: #ea580c;
      }
      #${TOOLBAR_ID} .gpx-eo-btn:disabled {
        opacity: 0.65;
        cursor: wait;
      }
      #${TOOLBAR_ID} .gpx-eo-status {
        font-size: 11px;
        min-height: 15px;
        color: #cbd5e1;
        word-break: break-word;
      }
      #${TOOLBAR_ID} .gpx-eo-status.is-ok {
        color: #4ade80;
      }
      #${TOOLBAR_ID} .gpx-eo-status.is-warn {
        color: #fde047;
      }
      #${TOOLBAR_ID} .gpx-eo-status.is-err {
        color: #fca5a5;
      }
    `;
    (document.head || document.documentElement).appendChild(style);
  }

  function removeToolbar() {
    const existing = document.getElementById(TOOLBAR_ID);
    if (existing) existing.remove();
    currentActivityId = null;
  }

  async function mountToolbar(activityId) {
    removeToolbar();
    currentActivityId = activityId;
    ensureStyles();

    const meta = scrapePageMeta();
    const stored = await chrome.storage.local.get([
      "lastEvent",
      "lastLabel",
      "toolbarCollapsed",
      "settings"
    ]);

    if (getActivityIdFromPath(window.location.pathname) !== activityId) {
      return;
    }

    const settings = { ...DEFAULT_SETTINGS, ...(stored.settings || {}) };
    const initDate = parseInitialDate(meta.rawTime);

    const bar = document.createElement("div");
    bar.id = TOOLBAR_ID;
    if (stored.toolbarCollapsed) {
      bar.classList.add("gpx-eo-collapsed");
    }

    const iconUrl = chrome.runtime.getURL("icons/icon48.png");
    const modeLabel = settings.useNative ? "Natif" : "Downloads";

    bar.innerHTML = `
      <div class="gpx-eo-header">
        <div class="gpx-eo-brand">
          <img src="${escapeXml(iconUrl)}" alt="GPX Event Organizer" />
          <span class="gpx-eo-title">GPX Event Organizer</span>
          <span class="gpx-eo-badge" id="gpx-eo-mode-badge">${modeLabel}</span>
        </div>
        <button type="button" class="gpx-eo-toggle" id="gpx-eo-toggle" title="Replier / Déplier">
          ${stored.toolbarCollapsed ? "+" : "−"}
        </button>
      </div>
      <div class="gpx-eo-body">
        <div class="gpx-eo-grid">
          <div class="gpx-eo-field">
            <label class="gpx-eo-label" for="gpx-eo-event">Événement / Dossier</label>
            <input class="gpx-eo-input" id="gpx-eo-event" type="text" placeholder="Ex : UTMB_2026" value="${escapeXml(
              stored.lastEvent || meta.title
            )}" />
          </div>
          <div class="gpx-eo-field">
            <label class="gpx-eo-label" for="gpx-eo-label">Étiquette / Type</label>
            <input class="gpx-eo-input" id="gpx-eo-label" type="text" list="gpx-eo-label-presets" placeholder="Ex : Reco" value="${escapeXml(
              stored.lastLabel || "Trace"
            )}" />
            <datalist id="gpx-eo-label-presets">
              <option value="Course"></option>
              <option value="Reco"></option>
              <option value="Sortie_Longue"></option>
              <option value="Entrainement"></option>
              <option value="Trace_A"></option>
              <option value="Trace_B"></option>
            </datalist>
          </div>
        </div>

        <div class="gpx-eo-field">
          <label class="gpx-eo-label" for="gpx-eo-date">Date &amp; heure de départ</label>
          <input class="gpx-eo-input" id="gpx-eo-date" type="datetime-local" value="${toDatetimeLocalValue(
            initDate
          )}" />
        </div>

        <label class="gpx-eo-check">
          <input id="gpx-eo-save-as" type="checkbox" ${
            settings.saveAs ? "checked" : ""
          } />
          <span>Choisir le dossier manuellement (Enregistrer sous)</span>
        </label>

        <div class="gpx-eo-preview">
          <div class="gpx-eo-preview-caption">Aperçu du classement</div>
          <div class="gpx-eo-preview-path" id="gpx-eo-preview"></div>
        </div>

        <button type="button" class="gpx-eo-btn" id="gpx-eo-btn">Exporter le GPX</button>
        <div class="gpx-eo-status" id="gpx-eo-status" role="status"></div>
      </div>
    `;

    document.body.appendChild(bar);

    const eventInput = bar.querySelector("#gpx-eo-event");
    const labelInput = bar.querySelector("#gpx-eo-label");
    const dateInput = bar.querySelector("#gpx-eo-date");
    const saveAsCheck = bar.querySelector("#gpx-eo-save-as");
    const previewEl = bar.querySelector("#gpx-eo-preview");
    const statusEl = bar.querySelector("#gpx-eo-status");
    const btn = bar.querySelector("#gpx-eo-btn");
    const toggleBtn = bar.querySelector("#gpx-eo-toggle");
    const modeBadge = bar.querySelector("#gpx-eo-mode-badge");

    let activeSettings = { ...settings };

    function computeNaming() {
      const eventRaw = eventInput.value.trim() || "Evenement";
      const labelRaw = labelInput.value.trim() || "Trace";
      const rawDateInput = dateInput.value;
      const parsedDate = rawDateInput ? new Date(rawDateInput) : initDate;
      const startDate = Number.isNaN(parsedDate.getTime()) ? initDate : parsedDate;

      const folder = cleanFilePart(eventRaw, "Evenement");
      const label = cleanFilePart(labelRaw, "Trace");
      const datePrefix = formatDatePrefix(startDate);
      const fileBaseName = `${datePrefix}_${folder}_${label}.gpx`;

      const root = cleanFolderPath(activeSettings.rootFolder);
      const previewParts = activeSettings.useNative
        ? [folder, fileBaseName]
        : [root, folder, fileBaseName].filter(Boolean);

      return {
        eventRaw,
        labelRaw,
        startDate,
        folder,
        fileBaseName,
        previewPath: previewParts.join("/")
      };
    }

    function updatePreview() {
      const { previewPath } = computeNaming();
      previewEl.textContent = activeSettings.useNative
        ? `<Dossier Natif>/${previewPath}`
        : `Téléchargements/${previewPath}`;
    }

    async function persistSaveAsOption() {
      const latest = await chrome.storage.local.get("settings");
      const updated = {
        ...DEFAULT_SETTINGS,
        ...(latest.settings || {}),
        saveAs: saveAsCheck.checked
      };
      activeSettings = updated;
      await chrome.storage.local.set({ settings: updated });
    }

    [eventInput, labelInput, dateInput].forEach((el) =>
      el.addEventListener("input", updatePreview)
    );
    saveAsCheck.addEventListener("change", () => {
      persistSaveAsOption();
      updatePreview();
    });

    if (!storageListenerAttached) {
      storageListenerAttached = true;
      chrome.storage.onChanged.addListener((changes, area) => {
        if (area !== "local" || !changes.settings) return;
        const currentBar = document.getElementById(TOOLBAR_ID);
        if (!currentBar) return;

        activeSettings = {
          ...DEFAULT_SETTINGS,
          ...(changes.settings.newValue || {})
        };
        const currentSaveAs = currentBar.querySelector("#gpx-eo-save-as");
        const currentBadge = currentBar.querySelector("#gpx-eo-mode-badge");
        if (currentSaveAs) currentSaveAs.checked = Boolean(activeSettings.saveAs);
        if (currentBadge) {
          currentBadge.textContent = activeSettings.useNative
            ? "Natif"
            : "Downloads";
        }
        updatePreview();
      });
    }

    toggleBtn.addEventListener("click", async () => {
      const collapsed = bar.classList.toggle("gpx-eo-collapsed");
      toggleBtn.textContent = collapsed ? "+" : "−";
      await chrome.storage.local.set({ toolbarCollapsed: collapsed });
    });

    btn.addEventListener("click", async () => {
      btn.disabled = true;
      btn.textContent = "Export en cours...";
      statusEl.className = "gpx-eo-status";
      statusEl.textContent = "";

      try {
        if (dateInput.value && Number.isNaN(new Date(dateInput.value).getTime())) {
          throw new Error("Date ou heure de départ invalide.");
        }

        const naming = computeNaming();
        await chrome.storage.local.set({
          lastEvent: naming.eventRaw,
          lastLabel: naming.labelRaw
        });

        const url = `/activities/${activityId}/streams?stream_types[]=latlng&stream_types[]=altitude&stream_types[]=time`;
        const res = await fetch(url, {
          headers: { "X-Requested-With": "XMLHttpRequest" },
          credentials: "same-origin"
        });
        if (!res.ok) {
          throw new Error(`Erreur Strava HTTP ${res.status}`);
        }

        const streams = await res.json();
        const trackName = `${naming.eventRaw} - ${naming.labelRaw}`;
        const gpxXml = buildGpx(streams, trackName, naming.startDate);

        const resp = await chrome.runtime.sendMessage({
          type: "DOWNLOAD_GPX",
          folder: naming.folder,
          fileBaseName: naming.fileBaseName,
          rootFolder: activeSettings.rootFolder,
          saveAs: saveAsCheck.checked,
          startIso: naming.startDate.toISOString(),
          gpxXml
        });

        if (!resp?.ok) {
          throw new Error(resp?.error || "Échec de l'enregistrement du GPX.");
        }

        if (resp.fallback) {
          statusEl.className = "gpx-eo-status is-warn";
          statusEl.textContent = `Hôte natif indisponible — enregistré dans Téléchargements : ${resp.path}`;
        } else {
          statusEl.className = "gpx-eo-status is-ok";
          statusEl.textContent = `✓ Enregistré : ${resp.path}`;
        }
        btn.textContent = "Exporté ✓";
      } catch (err) {
        statusEl.className = "gpx-eo-status is-err";
        statusEl.textContent = err?.message || "Erreur inattendue.";
        btn.textContent = "Erreur";
      } finally {
        setTimeout(() => {
          btn.disabled = false;
          btn.textContent = "Exporter le GPX";
        }, 2200);
      }
    });

    updatePreview();
  }

  function syncWithLocation() {
    const nextActivityId = getActivityIdFromPath(window.location.pathname);
    if (!nextActivityId) {
      if (document.getElementById(TOOLBAR_ID)) {
        removeToolbar();
      }
      return;
    }

    if (
      nextActivityId !== currentActivityId ||
      !document.getElementById(TOOLBAR_ID)
    ) {
      mountToolbar(nextActivityId);
    }
  }

  window.addEventListener("popstate", syncWithLocation);
  setInterval(() => {
    if (window.location.pathname !== lastObservedPath) {
      lastObservedPath = window.location.pathname;
      syncWithLocation();
    }
  }, 750);

  syncWithLocation();
})();
