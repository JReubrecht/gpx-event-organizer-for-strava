(() => {
  const HOST_ID = "gpx-eo-host";
  const SUPPORT_URL = "https://buymeacoffee.com/Zach_myKairn";

  const DEFAULT_SETTINGS = {
    rootFolder: "GPX_Organizer",
    sortStrategy: "event",
    saveAs: false,
    useNative: false
  };

  const STRATEGY_META = {
    event: {
      label: "Événement",
      hint: "Un sous-dossier par événement : Événement / Date_Distance_Nom.gpx"
    },
    date: {
      label: "Date",
      hint: "Archivage chronologique : Année / Année-Mois / Date_Événement_Distance_Nom.gpx"
    },
    distance: {
      label: "Distance",
      hint: "Classement par tranche km : Tranche / Distance_Date_Événement_Nom.gpx"
    },
    name: {
      label: "Nom",
      hint: "À plat dans la racine, tri alphabétique : Nom_Événement_Distance_Date.gpx"
    }
  };

  let currentActivityId = null;
  let lastObservedPath = window.location.pathname;
  let storageListenerAttached = false;
  let activeRefreshCallback = null;

  function getActivityIdFromPath(pathname) {
    const match = String(pathname || "").match(/^\/activities\/(\d+)/);
    return match ? match[1] : null;
  }

  function cleanFilePart(str, fallback = "") {
    const cleaned = String(str || "")
      .normalize("NFD")
      .replace(/[\u0300-\u036f]/g, "")
      .replace(/[^a-zA-Z0-9._-]+/g, "_")
      .replace(/^[._]+|[._]+$/g, "")
      .slice(0, 60);
    return cleaned || fallback;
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

  function parseDistanceKm(rawText) {
    if (!rawText) return "";
    const normalized = String(rawText).replace(/\u00a0/g, " ").trim();
    const match = normalized.match(/(\d+(?:[.,]\d+)?)\s*(km|mi)?/i);
    if (!match) return "";

    let value = parseFloat(match[1].replace(",", "."));
    if (!Number.isFinite(value) || value <= 0) return "";

    const unit = (match[2] || "km").toLowerCase();
    if (unit === "mi") {
      value = value * 1.60934;
    }

    const rounded = Math.round(value * 10) / 10;
    return Number.isInteger(rounded) ? String(rounded) : rounded.toFixed(1);
  }

  function scrapeDistanceKm() {
    const statItems = document.querySelectorAll(
      "ul.inline-stats li, .activity-stats li, [data-testid='distance']"
    );

    for (const item of statItems) {
      const text = item.textContent || "";
      if (
        item.getAttribute("data-testid") === "distance" ||
        /distance/i.test(text)
      ) {
        const strong = item.querySelector("strong") || item;
        const km = parseDistanceKm(strong.textContent);
        if (km) return km;
      }
    }

    const firstInlineStrong = document.querySelector(
      "ul.inline-stats li strong"
    );
    if (firstInlineStrong && /(km|mi)/i.test(firstInlineStrong.textContent || "")) {
      return parseDistanceKm(firstInlineStrong.textContent);
    }

    return "";
  }

  function scrapePageMeta() {
    const titleEl =
      document.querySelector("h1.activity-name") ||
      document.querySelector('[data-testid="activity-name"]') ||
      document.querySelector("h1");
    const timeEl = document.querySelector(".details-container time, time");

    const title = titleEl?.textContent?.trim() || "Trace";
    const rawTime =
      timeEl?.getAttribute("datetime") || timeEl?.textContent?.trim() || "";
    const distanceKm = scrapeDistanceKm();

    return { title, rawTime, distanceKm };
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

  function formatDateYmd(date) {
    const pad = (n) => String(n).padStart(2, "0");
    return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(
      date.getDate()
    )}`;
  }

  function formatYearMonth(date) {
    const pad = (n) => String(n).padStart(2, "0");
    const year = String(date.getFullYear());
    return `${year}/${year}-${pad(date.getMonth() + 1)}`;
  }

  function formatDistanceTag(rawDist) {
    const km = parseDistanceKm(rawDist);
    return km ? `${km}km` : "";
  }

  function getDistanceBucket(rawDist) {
    const kmStr = parseDistanceKm(rawDist);
    if (!kmStr) return "Sans_distance";
    const km = parseFloat(kmStr);
    if (km < 15) return "00-15km";
    if (km < 30) return "15-30km";
    if (km < 50) return "30-50km";
    if (km < 100) return "50-100km";
    return "100km_plus";
  }

  function computeStrategyPath({
    strategy,
    eventRaw,
    nameRaw,
    distanceRaw,
    startDate,
    rootFolder,
    useNative
  }) {
    const safeEvent = cleanFilePart(eventRaw, "");
    const safeName = cleanFilePart(nameRaw, "Trace");
    const dateYmd = formatDateYmd(startDate);
    const distTag = formatDistanceTag(distanceRaw);

    const distinctEvent =
      safeEvent && safeEvent.toLowerCase() !== safeName.toLowerCase()
        ? safeEvent
        : "";

    let folder = "";
    let fileParts = [];

    switch (strategy) {
      case "date":
        folder = formatYearMonth(startDate);
        fileParts = [dateYmd, distinctEvent, distTag, safeName];
        break;
      case "distance":
        folder = getDistanceBucket(distanceRaw);
        fileParts = [distTag, dateYmd, distinctEvent, safeName];
        break;
      case "name":
        folder = "";
        fileParts = [safeName, distinctEvent, distTag, dateYmd];
        break;
      case "event":
      default:
        folder = safeEvent || "Sans_evenement";
        fileParts = [dateYmd, distTag, safeName];
        break;
    }

    const stem = fileParts.filter(Boolean).join("_") || "trace";
    const fileBaseName = `${stem}.gpx`;
    const root = cleanFolderPath(rootFolder);

    const dirParts = useNative
      ? [folder].filter(Boolean)
      : [root, folder].filter(Boolean);

    return {
      folder,
      stem,
      fileBaseName,
      dirPrefix: (useNative ? "<Dossier natif>" : "Téléchargements") +
        (dirParts.length ? `/${dirParts.join("/")}/` : "/")
    };
  }

  // Collecte strictement minimale : tracé GPS (latlng), altitude et horodatage uniquement.
  function buildGpx(streams, trackName, startDate) {
    const latlng = streams.latlng || [];
    if (!latlng.length) {
      throw new Error("Aucune donnée GPS disponible sur cette activité.");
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

  function makeCairnSvg(gradId) {
    return `
    <svg viewBox="0 0 100 100" fill="none" xmlns="http://www.w3.org/2000/svg" aria-hidden="true">
      <defs>
        <linearGradient id="${gradId}" x1="0%" y1="0%" x2="100%" y2="100%">
          <stop offset="0%" stop-color="#1E4D6B" />
          <stop offset="100%" stop-color="#0F2D42" />
        </linearGradient>
      </defs>
      <path d="M 38.49,21.84 C 35.15,17.64 37.76,8.40 48.65,4.78 C 58.87,1.36 67.85,5.24 68.20,12.35 C 68.44,18.20 59.81,22.21 49.46,24.38 C 43.60,25.54 40.63,24.32 38.49,21.84 Z" fill="#FF5A36" />
      <path d="M 22.97,50.53 C 18.76,45.02 25.09,35.05 50.03,29.77 C 73.92,24.69 87.58,28.75 86.59,38.43 C 85.69,45.50 71.35,49.76 52.94,52.36 C 34.02,55.06 26.07,54.31 22.97,50.53 Z" fill="url(#${gradId})" />
      <path d="M 15.45,84.52 C 10.86,76.98 15.86,64.08 31.83,59.91 C 47.11,55.87 68.27,52.86 85.56,53.76 C 96.62,54.44 100.77,65.07 97.36,73.18 C 94.58,79.43 79.42,82.70 57.60,86.07 C 34.39,89.67 19.28,90.42 15.45,84.52 Z" fill="url(#${gradId})" />
    </svg>
  `;
  }

  const SHADOW_CSS = `
    :host {
      all: initial;
      position: fixed;
      bottom: 18px;
      right: 18px;
      z-index: 99999;
      font-family: "Instrument Sans", ui-sans-serif, system-ui, -apple-system,
        BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif;
      color: #0f172a;
      -webkit-font-smoothing: antialiased;
    }

    * {
      box-sizing: border-box;
    }

    .launcher {
      display: inline-flex;
      align-items: center;
      gap: 7px;
      height: 36px;
      padding: 0 12px 0 9px;
      border-radius: 999px;
      border: 1px solid #e2e8f0;
      background: rgba(255, 255, 255, 0.95);
      color: #0f172a;
      font-family: inherit;
      font-size: 12px;
      font-weight: 600;
      letter-spacing: -0.01em;
      cursor: pointer;
      box-shadow: 0 2px 10px rgba(15, 23, 42, 0.08);
      backdrop-filter: blur(8px);
      transition: border-color 0.14s ease, box-shadow 0.14s ease,
        transform 0.14s ease, background-color 0.14s ease;
    }

    .launcher:hover {
      background: #ffffff;
      border-color: #cbd5e1;
      box-shadow: 0 6px 18px rgba(15, 23, 42, 0.12);
      transform: translateY(-1px);
    }

    .launcher svg {
      width: 18px;
      height: 18px;
      flex-shrink: 0;
    }

    .panel {
      width: 384px;
      max-width: calc(100vw - 24px);
      background: #f8fafc;
      color: #0f172a;
      border: 1px solid #e2e8f0;
      border-radius: 12px;
      box-shadow: 0 20px 44px -14px rgba(15, 23, 42, 0.22),
        0 2px 6px rgba(15, 23, 42, 0.06);
      overflow: hidden;
      font-size: 12.5px;
      line-height: 1.45;
    }

    .is-hidden {
      display: none !important;
    }

    .panel-header {
      display: flex;
      align-items: center;
      justify-content: space-between;
      gap: 10px;
      padding: 11px 14px;
      background: #ffffff;
      border-bottom: 1px solid #e2e8f0;
    }

    .brand {
      display: flex;
      align-items: center;
      gap: 8px;
      min-width: 0;
    }

    .brand svg {
      width: 22px;
      height: 22px;
      flex-shrink: 0;
    }

    .brand-title {
      font-size: 13px;
      font-weight: 700;
      letter-spacing: -0.02em;
      color: #0f172a;
      white-space: nowrap;
      overflow: hidden;
      text-overflow: ellipsis;
    }

    .mode-pill {
      font-family: "JetBrains Mono", ui-monospace, SFMono-Regular, Menlo,
        Consolas, monospace;
      font-size: 10px;
      font-weight: 500;
      padding: 2px 6px;
      border-radius: 5px;
      background: #f1f5f9;
      color: #475569;
      border: 1px solid #e2e8f0;
      flex-shrink: 0;
    }

    .close-btn {
      width: 26px;
      height: 26px;
      border-radius: 6px;
      border: 1px solid transparent;
      background: transparent;
      color: #64748b;
      cursor: pointer;
      display: inline-flex;
      align-items: center;
      justify-content: center;
      transition: background-color 0.14s ease, color 0.14s ease;
    }

    .close-btn:hover {
      background: #f1f5f9;
      color: #0f172a;
    }

    .panel-body {
      padding: 13px 14px 14px;
      display: flex;
      flex-direction: column;
      gap: 11px;
    }

    .block-label {
      font-size: 11px;
      font-weight: 600;
      color: #475569;
      margin-bottom: 5px;
      display: block;
    }

    .segmented {
      display: grid;
      grid-template-columns: repeat(4, 1fr);
      gap: 3px;
      padding: 3px;
      border-radius: 8px;
      background: #e2e8f0;
    }

    .seg-btn {
      border: none;
      border-radius: 6px;
      padding: 5px 4px;
      background: transparent;
      color: #475569;
      font-family: inherit;
      font-size: 11.5px;
      font-weight: 600;
      cursor: pointer;
      transition: background-color 0.14s ease, color 0.14s ease,
        box-shadow 0.14s ease;
    }

    .seg-btn:hover {
      color: #0f172a;
    }

    .seg-btn.is-active {
      background: #ffffff;
      color: #0f2d42;
      box-shadow: 0 1px 2px rgba(15, 23, 42, 0.08);
    }

    .strategy-hint {
      margin-top: 5px;
      font-size: 11px;
      color: #64748b;
    }

    .fields-card {
      background: #ffffff;
      border: 1px solid #e2e8f0;
      border-radius: 8px;
      padding: 10px;
      display: grid;
      grid-template-columns: 1fr 1fr;
      gap: 9px;
    }

    .field {
      display: flex;
      flex-direction: column;
      gap: 3px;
      min-width: 0;
    }

    .field.is-full {
      grid-column: 1 / -1;
    }

    .field label {
      font-size: 11px;
      font-weight: 600;
      color: #334155;
    }

    .field input {
      width: 100%;
      padding: 6px 8px;
      border-radius: 6px;
      border: 1px solid #cbd5e1;
      background: #ffffff;
      color: #0f172a;
      font-family: inherit;
      font-size: 12px;
      outline: none;
      transition: border-color 0.14s ease, box-shadow 0.14s ease;
    }

    .field input:focus {
      border-color: #0f2d42;
      box-shadow: 0 0 0 3px rgba(15, 45, 66, 0.08);
    }

    .field input::placeholder {
      color: #94a3b8;
    }

    .input-unit-wrap {
      position: relative;
      display: flex;
      align-items: center;
    }

    .input-unit-wrap input {
      padding-right: 30px;
    }

    .input-unit {
      position: absolute;
      right: 8px;
      font-size: 11px;
      font-weight: 600;
      color: #64748b;
      pointer-events: none;
    }

    .preview-box {
      background: #ffffff;
      border: 1px solid #e2e8f0;
      border-radius: 8px;
      padding: 8px 10px;
    }

    .preview-caption {
      font-size: 10px;
      font-weight: 600;
      text-transform: uppercase;
      letter-spacing: 0.04em;
      color: #64748b;
      margin-bottom: 3px;
    }

    .preview-path {
      font-family: "JetBrains Mono", ui-monospace, SFMono-Regular, Menlo,
        Consolas, monospace;
      font-size: 11px;
      line-height: 1.45;
      color: #64748b;
      word-break: break-all;
    }

    .preview-path .p-file {
      color: #0f172a;
      font-weight: 600;
    }

    .preview-path .p-ext {
      color: #ff5a36;
      font-weight: 600;
    }

    .check-row {
      display: flex;
      align-items: center;
      gap: 7px;
      font-size: 11.5px;
      color: #334155;
      cursor: pointer;
      user-select: none;
    }

    .check-row input[type="checkbox"] {
      accent-color: #0f2d42;
      width: 14px;
      height: 14px;
      margin: 0;
      cursor: pointer;
    }

    .btn-primary {
      width: 100%;
      padding: 9px 14px;
      border: none;
      border-radius: 7px;
      background: #ff5a36;
      color: #ffffff;
      font-family: inherit;
      font-weight: 600;
      font-size: 12.5px;
      cursor: pointer;
      transition: background-color 0.14s ease, opacity 0.14s ease;
    }

    .btn-primary:hover:not(:disabled) {
      background: #e34a28;
    }

    .btn-primary:disabled {
      opacity: 0.65;
      cursor: wait;
    }

    .status {
      font-size: 11.5px;
      min-height: 16px;
      color: #475569;
      word-break: break-word;
    }

    .status.is-ok {
      color: #047857;
      font-weight: 500;
    }

    .status.is-warn {
      color: #b45309;
      font-weight: 500;
    }

    .status.is-err {
      color: #b91c1c;
      font-weight: 500;
    }

    .panel-footer {
      display: flex;
      align-items: center;
      justify-content: space-between;
      gap: 8px;
      padding: 9px 14px;
      background: #ffffff;
      border-top: 1px solid #e2e8f0;
      font-size: 11px;
      color: #64748b;
    }

    .support-link {
      display: inline-flex;
      align-items: center;
      gap: 5px;
      padding: 3px 8px;
      border-radius: 999px;
      border: 1px solid #e2e8f0;
      background: #f8fafc;
      color: #0f2d42;
      font-size: 11px;
      font-weight: 600;
      text-decoration: none;
      transition: background-color 0.14s ease, border-color 0.14s ease,
        color 0.14s ease;
    }

    .support-link:hover {
      background: #f1f5f9;
      border-color: #cbd5e1;
      color: #0f172a;
    }

    .support-link svg {
      color: #ff5a36;
      flex-shrink: 0;
    }
  `;

  function removeWidget() {
    const existing = document.getElementById(HOST_ID);
    if (existing) existing.remove();
    currentActivityId = null;
    activeRefreshCallback = null;
  }

  async function mountWidget(activityId) {
    removeWidget();
    currentActivityId = activityId;

    const stored = await chrome.storage.local.get(["lastEvent", "settings"]);
    if (getActivityIdFromPath(window.location.pathname) !== activityId) {
      return;
    }

    let activeSettings = { ...DEFAULT_SETTINGS, ...(stored.settings || {}) };
    if (!STRATEGY_META[activeSettings.sortStrategy]) {
      activeSettings.sortStrategy = "event";
    }

    const host = document.createElement("div");
    host.id = HOST_ID;
    const shadow = host.attachShadow({ mode: "open" });

    const styleEl = document.createElement("style");
    styleEl.textContent = SHADOW_CSS;
    shadow.appendChild(styleEl);

    const container = document.createElement("div");
    container.innerHTML = `
      <button type="button" class="launcher" id="launcher" title="Ouvrir GPX Event Organizer" aria-expanded="false">
        ${makeCairnSvg("mkCairnGradLauncher")}
        <span>GPX</span>
      </button>

      <section class="panel is-hidden" id="panel" role="dialog" aria-label="GPX Event Organizer">
        <header class="panel-header">
          <div class="brand">
            ${makeCairnSvg("mkCairnGradHeader")}
            <span class="brand-title">GPX Event Organizer</span>
            <span class="mode-pill" id="mode-pill"></span>
          </div>
          <button type="button" class="close-btn" id="close-btn" title="Fermer (Échap)" aria-label="Fermer">
            <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
              <line x1="18" y1="6" x2="6" y2="18"></line>
              <line x1="6" y1="6" x2="18" y2="18"></line>
            </svg>
          </button>
        </header>

        <div class="panel-body">
          <div>
            <span class="block-label">Stratégie de rangement</span>
            <div class="segmented" id="strategy-bar" role="tablist" aria-label="Stratégie de rangement">
              <button type="button" class="seg-btn" data-strategy="event" role="tab">Événement</button>
              <button type="button" class="seg-btn" data-strategy="date" role="tab">Date</button>
              <button type="button" class="seg-btn" data-strategy="distance" role="tab">Distance</button>
              <button type="button" class="seg-btn" data-strategy="name" role="tab">Nom</button>
            </div>
            <div class="strategy-hint" id="strategy-hint"></div>
          </div>

          <div class="fields-card">
            <div class="field">
              <label for="f-event">Événement</label>
              <input id="f-event" type="text" placeholder="Ex : UTMB 2026" />
            </div>

            <div class="field">
              <label for="f-distance">Distance</label>
              <div class="input-unit-wrap">
                <input id="f-distance" type="text" inputmode="decimal" placeholder="Ex : 42.5" />
                <span class="input-unit">km</span>
              </div>
            </div>

            <div class="field is-full">
              <label for="f-name">Nom de la trace</label>
              <input id="f-name" type="text" placeholder="Ex : Reco Col du Bonhomme" />
            </div>

            <div class="field is-full">
              <label for="f-date">Date &amp; heure de départ</label>
              <input id="f-date" type="datetime-local" />
            </div>
          </div>

          <div class="preview-box">
            <div class="preview-caption">Aperçu du classement</div>
            <div class="preview-path" id="preview-path"></div>
          </div>

          <label class="check-row">
            <input id="f-save-as" type="checkbox" />
            <span>Choisir le dossier manuellement (Enregistrer sous)</span>
          </label>

          <button type="button" class="btn-primary" id="export-btn">Exporter le GPX</button>
          <div class="status" id="status" role="status"></div>
        </div>

        <footer class="panel-footer">
          <span>100 % local · Open-source</span>
          <a class="support-link" href="${SUPPORT_URL}" target="_blank" rel="noopener noreferrer">
            <svg width="13" height="13" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true">
              <path d="M20.216 6.415l-.132-.666c-.119-.598-.388-1.163-1.001-1.379-.197-.069-.42-.098-.57-.241-.152-.143-.196-.366-.231-.572-.065-.378-.125-.756-.192-1.133-.057-.325-.102-.69-.25-.987-.195-.4-.597-.634-.996-.788a5.723 5.723 0 00-.626-.194c-1-.263-2.05-.36-3.077-.416a25.834 25.834 0 00-3.7.062c-.915.083-1.88.184-2.75.5-.318.116-.646.256-.888.501-.297.302-.393.77-.177 1.146.154.267.415.456.692.58.36.162.737.284 1.123.366 1.075.238 2.189.331 3.287.37 1.218.05 2.437.01 3.65-.118.299-.033.598-.073.896-.119.352-.054.578-.513.474-.834-.124-.383-.457-.531-.834-.473-.466.074-.96.108-1.382.146-1.177.08-2.358.082-3.536.006a22.228 22.228 0 01-1.157-.107c-.086-.01-.18-.025-.258-.036-.243-.036-.484-.08-.724-.13-.111-.027-.111-.185 0-.212h.005c.277-.06.557-.108.838-.147h.002c.131-.009.263-.032.394-.048a25.076 25.076 0 013.426-.12c.674.019 1.347.067 2.017.144l.228.031c.267.04.533.088.798.145.392.085.895.113 1.07.542.055.137.08.288.111.431l.319 1.484a.237.237 0 01-.199.284h-.003c-.037.006-.075.01-.112.015a36.704 36.704 0 01-4.743.295 37.059 37.059 0 01-4.699-.304c-.14-.017-.293-.042-.417-.06-.326-.048-.649-.108-.973-.161-.393-.065-.768-.032-1.123.161-.29.16-.527.404-.675.701-.154.316-.199.66-.267 1-.069.34-.176.707-.135 1.056.087.753.613 1.365 1.37 1.502a39.69 39.69 0 0011.343.376.483.483 0 01.535.53l-.071.697-1.018 9.907c-.041.41-.047.832-.125 1.237-.122.637-.553 1.028-1.182 1.171-.577.131-1.165.2-1.756.205-.656.004-1.31-.025-1.966-.022-.699.004-1.556-.06-2.095-.58-.475-.458-.54-1.174-.605-1.793l-.731-7.013-.322-3.094c-.037-.351-.286-.695-.678-.678-.336.015-.718.3-.678.679l.228 2.185.949 9.112c.147 1.344 1.174 2.068 2.446 2.272.742.12 1.503.144 2.257.156.966.016 1.942.053 2.892-.122 1.408-.258 2.465-1.198 2.616-2.657.34-3.332.683-6.663 1.024-9.995l.215-2.087a.484.484 0 01.39-.426c.402-.078.787-.212 1.074-.518.455-.488.546-1.124.385-1.766zm-1.478.772c-.145.137-.363.201-.578.233-2.416.359-4.866.54-7.308.46-1.748-.06-3.477-.254-5.207-.498-.17-.024-.353-.055-.47-.18-.22-.236-.111-.71-.054-.995.052-.26.152-.609.463-.646.484-.057 1.046.148 1.526.22.577.088 1.156.159 1.737.212 2.48.226 5.002.19 7.472-.14.45-.06.899-.13 1.345-.21.399-.072.84-.206 1.08.206.166.281.188.657.162.974a.544.544 0 01-.169.364zm-6.159 3.9c-.862.37-1.84.788-3.109.788a5.884 5.884 0 01-1.569-.217l.877 9.004c.065.78.717 1.38 1.5 1.38 0 0 1.243.065 1.658.065.447 0 1.786-.065 1.786-.065.783 0 1.434-.6 1.499-1.38l.94-9.95a3.996 3.996 0 00-1.322-.238c-.826 0-1.491.284-2.26.613z" />
            </svg>
            <span>Offrir un café</span>
          </a>
        </footer>
      </section>
    `;
    shadow.appendChild(container);
    document.body.appendChild(host);

    const launcherBtn = shadow.getElementById("launcher");
    const panelEl = shadow.getElementById("panel");
    const closeBtn = shadow.getElementById("close-btn");
    const modePill = shadow.getElementById("mode-pill");
    const strategyBtns = Array.from(shadow.querySelectorAll(".seg-btn"));
    const strategyHint = shadow.getElementById("strategy-hint");
    const eventInput = shadow.getElementById("f-event");
    const distanceInput = shadow.getElementById("f-distance");
    const nameInput = shadow.getElementById("f-name");
    const dateInput = shadow.getElementById("f-date");
    const saveAsCheck = shadow.getElementById("f-save-as");
    const previewEl = shadow.getElementById("preview-path");
    const exportBtn = shadow.getElementById("export-btn");
    const statusEl = shadow.getElementById("status");

    let initDate = new Date();
    let initializedFromPage = false;

    function hydrateFromPage() {
      const meta = scrapePageMeta();
      initDate = parseInitialDate(meta.rawTime);
      eventInput.value = stored.lastEvent || "";
      nameInput.value = meta.title;
      distanceInput.value = meta.distanceKm;
      dateInput.value = toDatetimeLocalValue(initDate);
      initializedFromPage = true;
    }

    function syncSettingsUi() {
      const strat = STRATEGY_META[activeSettings.sortStrategy]
        ? activeSettings.sortStrategy
        : "event";
      strategyBtns.forEach((btn) => {
        const isActive = btn.dataset.strategy === strat;
        btn.classList.toggle("is-active", isActive);
        btn.setAttribute("aria-selected", String(isActive));
      });
      strategyHint.textContent = STRATEGY_META[strat].hint;
      saveAsCheck.checked = Boolean(activeSettings.saveAs);
      modePill.textContent = activeSettings.useNative ? "Natif" : "Local";
    }

    function getCurrentNaming() {
      const parsedDate = dateInput.value ? new Date(dateInput.value) : initDate;
      const startDate = Number.isNaN(parsedDate.getTime())
        ? initDate
        : parsedDate;

      const computed = computeStrategyPath({
        strategy: activeSettings.sortStrategy,
        eventRaw: eventInput.value.trim(),
        nameRaw: nameInput.value.trim() || "Trace",
        distanceRaw: distanceInput.value.trim(),
        startDate,
        rootFolder: activeSettings.rootFolder,
        useNative: activeSettings.useNative
      });

      return {
        ...computed,
        eventRaw: eventInput.value.trim(),
        nameRaw: nameInput.value.trim() || "Trace",
        startDate
      };
    }

    function renderPreview() {
      const { dirPrefix, stem } = getCurrentNaming();
      previewEl.textContent = "";
      previewEl.append(document.createTextNode(dirPrefix));

      const fileSpan = document.createElement("span");
      fileSpan.className = "p-file";
      fileSpan.textContent = stem;
      previewEl.append(fileSpan);

      const extSpan = document.createElement("span");
      extSpan.className = "p-ext";
      extSpan.textContent = ".gpx";
      previewEl.append(extSpan);
    }

    function openPanel() {
      if (!initializedFromPage) {
        hydrateFromPage();
      }
      syncSettingsUi();
      renderPreview();
      launcherBtn.classList.add("is-hidden");
      launcherBtn.setAttribute("aria-expanded", "true");
      panelEl.classList.remove("is-hidden");
    }

    function closePanel() {
      panelEl.classList.add("is-hidden");
      launcherBtn.classList.remove("is-hidden");
      launcherBtn.setAttribute("aria-expanded", "false");
    }

    async function persistSettingsPatch(patch) {
      const latest = await chrome.storage.local.get("settings");
      activeSettings = {
        ...DEFAULT_SETTINGS,
        ...(latest.settings || {}),
        ...patch
      };
      await chrome.storage.local.set({ settings: activeSettings });
    }

    launcherBtn.addEventListener("click", openPanel);
    closeBtn.addEventListener("click", closePanel);

    panelEl.addEventListener("keydown", (evt) => {
      if (evt.key === "Escape") {
        evt.stopPropagation();
        closePanel();
      }
    });

    strategyBtns.forEach((btn) => {
      btn.addEventListener("click", async () => {
        const nextStrategy = btn.dataset.strategy;
        if (!STRATEGY_META[nextStrategy]) return;
        activeSettings.sortStrategy = nextStrategy;
        syncSettingsUi();
        renderPreview();
        await persistSettingsPatch({ sortStrategy: nextStrategy });
      });
    });

    [eventInput, distanceInput, nameInput, dateInput].forEach((el) => {
      el.addEventListener("input", renderPreview);
    });

    saveAsCheck.addEventListener("change", async () => {
      await persistSettingsPatch({ saveAs: saveAsCheck.checked });
      renderPreview();
    });

    exportBtn.addEventListener("click", async () => {
      exportBtn.disabled = true;
      exportBtn.textContent = "Export en cours…";
      statusEl.className = "status";
      statusEl.textContent = "";

      try {
        if (
          dateInput.value &&
          Number.isNaN(new Date(dateInput.value).getTime())
        ) {
          throw new Error("Date ou heure de départ invalide.");
        }

        const naming = getCurrentNaming();
        await chrome.storage.local.set({
          lastEvent: naming.eventRaw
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
        const trackName = naming.eventRaw
          ? `${naming.eventRaw} — ${naming.nameRaw}`
          : naming.nameRaw;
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
          statusEl.className = "status is-warn";
          statusEl.textContent = `Hôte natif indisponible — enregistré dans Téléchargements : ${resp.path}`;
        } else {
          statusEl.className = "status is-ok";
          statusEl.textContent = `Enregistré : ${resp.path}`;
        }
        exportBtn.textContent = "GPX exporté";
      } catch (err) {
        statusEl.className = "status is-err";
        statusEl.textContent = err?.message || "Erreur inattendue.";
        exportBtn.textContent = "Erreur";
      } finally {
        setTimeout(() => {
          exportBtn.disabled = false;
          exportBtn.textContent = "Exporter le GPX";
        }, 2200);
      }
    });

    activeRefreshCallback = (nextSettings) => {
      activeSettings = { ...DEFAULT_SETTINGS, ...(nextSettings || {}) };
      if (!STRATEGY_META[activeSettings.sortStrategy]) {
        activeSettings.sortStrategy = "event";
      }
      syncSettingsUi();
      if (!panelEl.classList.contains("is-hidden")) {
        renderPreview();
      }
    };

    if (!storageListenerAttached) {
      storageListenerAttached = true;
      chrome.storage.onChanged.addListener((changes, area) => {
        if (area !== "local" || !changes.settings) return;
        if (typeof activeRefreshCallback === "function") {
          activeRefreshCallback(changes.settings.newValue);
        }
      });
    }

    syncSettingsUi();
  }

  function syncWithLocation() {
    const nextActivityId = getActivityIdFromPath(window.location.pathname);
    if (!nextActivityId) {
      if (document.getElementById(HOST_ID)) {
        removeWidget();
      }
      return;
    }

    if (
      nextActivityId !== currentActivityId ||
      !document.getElementById(HOST_ID)
    ) {
      mountWidget(nextActivityId);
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
