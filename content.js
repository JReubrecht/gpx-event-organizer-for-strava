(() => {
  const HOST_ID = "gpx-eo-host";
  const SUPPORT_URL = "https://buymeacoffee.com/Zach_myKairn";
  const MAX_RECENT_EVENTS = 5;
  const MAX_EXPORTED_HASHES = 200;
  const MAX_LOCKED_STARTS = 20;
  const QUICK_LABELS = ["Ref 1", "Top 10", "Reco", "Allure cible", "Course"];

  const DEFAULT_SETTINGS = {
    rootFolder: "GPX_Track_Pack",
    sortStrategy: "event",
    saveAs: false,
    useNative: false,
    destination: "download"
  };

  // Destination de l'export, au choix de l'utilisateur : fichier, pack Race Replay Studio, ou les deux.
  const DESTINATION_META = {
    download: {
      button: "Exporter le GPX",
      hint: "Fichier GPX rangé dans vos Téléchargements."
    },
    studio: {
      button: "Ajouter au pack Studio",
      hint: "Ajoutée au pack Race Replay Studio (myKairn, jusqu'à 8 traces). Aucun fichier téléchargé."
    },
    both: {
      button: "Exporter + ajouter au Studio",
      hint: "Fichier GPX téléchargé et trace ajoutée au pack Race Replay Studio."
    }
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
  let activeWindowKeydownHandler = null;

  function getActivityIdFromPath(pathname) {
    const match = String(pathname || "").match(/^\/activities\/(\d+)/);
    return match ? match[1] : null;
  }

  // Hash local djb2 uniquement en mémoire/storage local (jamais écrit dans le GPX).
  function hashActivityId(activityId) {
    const str = String(activityId || "");
    let hash = 5381;
    for (let i = 0; i < str.length; i += 1) {
      hash = ((hash << 5) + hash) ^ str.charCodeAt(i);
    }
    return (hash >>> 0).toString(16).padStart(8, "0");
  }

  function normalizeEventKey(eventName) {
    return String(eventName || "").trim().toLowerCase();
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
      dirPrefix:
        (useNative ? "<Dossier natif>" : "Téléchargements") +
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
<gpx version="1.1" creator="GPX Track Pack for Strava"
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

  function makeTrackPackSvg(gradId) {
    return `
    <svg viewBox="0 0 100 100" fill="none" xmlns="http://www.w3.org/2000/svg" aria-hidden="true">
      <defs>
        <linearGradient id="${gradId}" x1="0%" y1="0%" x2="100%" y2="100%">
          <stop offset="0%" stop-color="#1E4D6B" />
          <stop offset="100%" stop-color="#0F2D42" />
        </linearGradient>
      </defs>
      <path d="M 14,82 H 58 A 15,15 0 0 0 58,52 H 36 A 15,15 0 0 1 36,22 H 54" stroke="url(#${gradId})" stroke-width="9" stroke-linecap="round" stroke-linejoin="round" />
      <ellipse cx="81" cy="22" rx="13" ry="9.5" transform="rotate(-14 81 22)" fill="#FF5A36" />
    </svg>
  `;
  }

  function applyQuickLabelToName(currentName, label) {
    const trimmed = String(currentName || "").trim();
    if (!trimmed || trimmed.toLowerCase() === "trace") {
      return label;
    }

    for (const existing of QUICK_LABELS) {
      if (trimmed.toLowerCase() === existing.toLowerCase()) {
        return label;
      }
      const prefix = `${existing} - `;
      if (trimmed.toLowerCase().startsWith(prefix.toLowerCase())) {
        const rest = trimmed.slice(prefix.length).trim();
        return rest ? `${label} - ${rest}` : label;
      }
    }

    return `${label} - ${trimmed}`;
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

    .launcher-wrap {
      display: flex;
      flex-direction: column;
      align-items: flex-end;
      gap: 7px;
    }

    .pill-toast {
      max-width: 300px;
      padding: 6px 10px;
      border-radius: 8px;
      background: #0f172a;
      color: #ffffff;
      font-size: 11px;
      font-weight: 500;
      box-shadow: 0 8px 20px rgba(15, 23, 42, 0.22);
      border: 1px solid rgba(255, 255, 255, 0.12);
    }

    .pill-toast.is-ok {
      background: #047857;
    }

    .pill-toast.is-err {
      background: #b91c1c;
    }

    .launcher-group {
      display: inline-flex;
      align-items: center;
      height: 36px;
      border-radius: 999px;
      border: 1px solid #e2e8f0;
      background: rgba(255, 255, 255, 0.96);
      box-shadow: 0 2px 10px rgba(15, 23, 42, 0.08);
      backdrop-filter: blur(8px);
      overflow: hidden;
      transition: border-color 0.14s ease, box-shadow 0.14s ease,
        transform 0.14s ease;
    }

    .launcher-group:hover {
      border-color: #cbd5e1;
      box-shadow: 0 6px 18px rgba(15, 23, 42, 0.12);
      transform: translateY(-1px);
    }

    .launcher {
      display: inline-flex;
      align-items: center;
      gap: 7px;
      height: 100%;
      padding: 0 10px 0 9px;
      border: none;
      background: transparent;
      color: #0f172a;
      font-family: inherit;
      font-size: 12px;
      font-weight: 600;
      letter-spacing: -0.01em;
      cursor: pointer;
    }

    .launcher:hover {
      background: #f8fafc;
    }

    .launcher svg {
      width: 19px;
      height: 19px;
      flex-shrink: 0;
    }

    .exported-dot {
      width: 7px;
      height: 7px;
      border-radius: 999px;
      background: #14c38e;
      box-shadow: 0 0 0 2px rgba(20, 195, 142, 0.22);
      flex-shrink: 0;
    }

    .quick-divider {
      width: 1px;
      height: 18px;
      background: #e2e8f0;
    }

    .quick-export-btn {
      display: inline-flex;
      align-items: center;
      justify-content: center;
      width: 34px;
      height: 100%;
      border: none;
      background: transparent;
      color: #ff5a36;
      cursor: pointer;
      transition: background-color 0.14s ease, color 0.14s ease;
    }

    .quick-export-btn:hover:not(:disabled) {
      background: rgba(255, 90, 54, 0.1);
      color: #e34a28;
    }

    .quick-export-btn:disabled {
      opacity: 0.55;
      cursor: wait;
    }

    .quick-export-btn.is-ok {
      color: #047857;
      background: rgba(20, 195, 142, 0.12);
    }

    .panel {
      width: 396px;
      max-width: calc(100vw - 24px);
      max-height: calc(100vh - 36px);
      overflow-y: auto;
      background: #f8fafc;
      color: #0f172a;
      border: 1px solid #e2e8f0;
      border-radius: 12px;
      box-shadow: 0 20px 44px -14px rgba(15, 23, 42, 0.22),
        0 2px 6px rgba(15, 23, 42, 0.06);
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
      gap: 8px;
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

    .header-pills {
      display: flex;
      align-items: center;
      gap: 5px;
      flex-shrink: 0;
    }

    .exported-badge {
      font-size: 10px;
      font-weight: 600;
      padding: 2px 7px;
      border-radius: 999px;
      background: rgba(20, 195, 142, 0.14);
      color: #047857;
      border: 1px solid rgba(20, 195, 142, 0.35);
      white-space: nowrap;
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
      padding: 12px 14px 13px;
      display: flex;
      flex-direction: column;
      gap: 10px;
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

    .segmented.segmented-3 {
      grid-template-columns: repeat(3, 1fr);
    }

    .studio-pack {
      display: flex;
      flex-direction: column;
      gap: 6px;
      padding: 9px 10px;
      border: 1px solid #e2e8f0;
      border-radius: 8px;
      background: #f8fafc;
    }

    .studio-pack-head {
      display: flex;
      align-items: center;
      justify-content: space-between;
      gap: 8px;
    }

    .studio-pack-count {
      font-size: 11.5px;
      font-weight: 600;
      color: #0f2d42;
    }

    .studio-pack-note {
      font-size: 10.5px;
      color: #64748b;
    }

    .link-btn {
      border: none;
      background: transparent;
      color: #475569;
      font-family: inherit;
      font-size: 11px;
      font-weight: 600;
      cursor: pointer;
      text-decoration: underline;
      padding: 0;
    }

    .link-btn:hover {
      color: #0f172a;
    }

    .btn-secondary {
      width: 100%;
      padding: 8px 12px;
      border: 1px solid #0f2d42;
      border-radius: 7px;
      background: #ffffff;
      color: #0f2d42;
      font-family: inherit;
      font-weight: 600;
      font-size: 12px;
      cursor: pointer;
      transition: background-color 0.14s ease;
    }

    .btn-secondary:hover:not(:disabled) {
      background: #f1f5f9;
    }

    .btn-secondary:disabled {
      opacity: 0.65;
      cursor: wait;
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

    .field-head {
      display: flex;
      align-items: center;
      justify-content: space-between;
      gap: 6px;
    }

    .field label {
      font-size: 11px;
      font-weight: 600;
      color: #334155;
    }

    .redetect-btn {
      display: inline-flex;
      align-items: center;
      gap: 3px;
      border: none;
      background: none;
      padding: 0;
      font-family: inherit;
      font-size: 10.5px;
      font-weight: 600;
      color: #1e4d6b;
      cursor: pointer;
    }

    .redetect-btn:hover {
      color: #0f2d42;
      text-decoration: underline;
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

    .chips-row {
      display: flex;
      flex-wrap: wrap;
      gap: 4px;
      margin-top: 2px;
    }

    .chip-btn {
      display: inline-flex;
      align-items: center;
      gap: 4px;
      padding: 2px 7px;
      border-radius: 999px;
      border: 1px solid #e2e8f0;
      background: #f8fafc;
      color: #334155;
      font-family: inherit;
      font-size: 10.5px;
      font-weight: 500;
      cursor: pointer;
      max-width: 100%;
      transition: background-color 0.12s ease, border-color 0.12s ease,
        color 0.12s ease;
    }

    .chip-btn:hover {
      background: #f1f5f9;
      border-color: #cbd5e1;
      color: #0f172a;
    }

    .chip-btn.is-active {
      background: rgba(15, 45, 66, 0.08);
      border-color: #0f2d42;
      color: #0f2d42;
      font-weight: 600;
    }

    .chip-count {
      font-family: "JetBrains Mono", ui-monospace, SFMono-Regular, Menlo,
        Consolas, monospace;
      font-size: 9.5px;
      color: #047857;
      font-weight: 600;
    }

    .sub-check {
      display: flex;
      align-items: center;
      gap: 6px;
      margin-top: 3px;
      font-size: 11px;
      color: #475569;
      cursor: pointer;
      user-select: none;
    }

    .sub-check input[type="checkbox"] {
      accent-color: #0f2d42;
      width: 13px;
      height: 13px;
      margin: 0;
      cursor: pointer;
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
    if (activeWindowKeydownHandler) {
      window.removeEventListener("keydown", activeWindowKeydownHandler);
      activeWindowKeydownHandler = null;
    }
    const existing = document.getElementById(HOST_ID);
    if (existing) existing.remove();
    currentActivityId = null;
    activeRefreshCallback = null;
  }

  async function mountWidget(activityId) {
    removeWidget();
    currentActivityId = activityId;

    const stored = await chrome.storage.local.get([
      "lastEvent",
      "recentEvents",
      "eventCounts",
      "exportedActivityHashes",
      "lockedStartByEvent",
      "lockStartEnabled",
      "settings"
    ]);
    if (getActivityIdFromPath(window.location.pathname) !== activityId) {
      return;
    }

    let activeSettings = { ...DEFAULT_SETTINGS, ...(stored.settings || {}) };
    if (!STRATEGY_META[activeSettings.sortStrategy]) {
      activeSettings.sortStrategy = "event";
    }

    let recentEvents = Array.isArray(stored.recentEvents)
      ? stored.recentEvents.filter((v) => typeof v === "string" && v.trim())
      : [];
    if (!recentEvents.length && stored.lastEvent) {
      recentEvents = [String(stored.lastEvent)];
    }
    let eventCounts =
      stored.eventCounts && typeof stored.eventCounts === "object"
        ? { ...stored.eventCounts }
        : {};
    let exportedHashes = Array.isArray(stored.exportedActivityHashes)
      ? [...stored.exportedActivityHashes]
      : [];
    let lockedStartByEvent =
      stored.lockedStartByEvent && typeof stored.lockedStartByEvent === "object"
        ? { ...stored.lockedStartByEvent }
        : {};
    let lockStartEnabled = Boolean(stored.lockStartEnabled);

    const activityHash = hashActivityId(activityId);

    const host = document.createElement("div");
    host.id = HOST_ID;
    const shadow = host.attachShadow({ mode: "open" });

    const styleEl = document.createElement("style");
    styleEl.textContent = SHADOW_CSS;
    shadow.appendChild(styleEl);

    const container = document.createElement("div");
    container.innerHTML = `
      <div class="launcher-wrap" id="launcher-wrap">
        <div class="pill-toast is-hidden" id="pill-toast" role="status"></div>
        <div class="launcher-group">
          <button type="button" class="launcher" id="launcher" title="Ouvrir GPX Track Pack (Alt+G)" aria-expanded="false">
            ${makeTrackPackSvg("mkTrackPackGradLauncher")}
            <span>GPX</span>
            <span class="exported-dot is-hidden" id="launcher-exported-dot" title="Activité déjà exportée localement"></span>
          </button>
          <span class="quick-divider" aria-hidden="true"></span>
          <button type="button" class="quick-export-btn" id="quick-export-btn" title="Export rapide 1 clic (événement mémorisé)" aria-label="Export rapide 1 clic">
            <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
              <path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4"></path>
              <polyline points="7 10 12 15 17 10"></polyline>
              <line x1="12" y1="15" x2="12" y2="3"></line>
            </svg>
          </button>
        </div>
      </div>

      <section class="panel is-hidden" id="panel" role="dialog" aria-label="GPX Track Pack">
        <header class="panel-header">
          <div class="brand">
            ${makeTrackPackSvg("mkTrackPackGradHeader")}
            <span class="brand-title">GPX Track Pack</span>
          </div>
          <div class="header-pills">
            <span class="exported-badge is-hidden" id="exported-badge">Déjà exportée</span>
            <span class="mode-pill" id="mode-pill"></span>
            <button type="button" class="close-btn" id="close-btn" title="Fermer (Échap)" aria-label="Fermer">
              <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
                <line x1="18" y1="6" x2="6" y2="18"></line>
                <line x1="6" y1="6" x2="18" y2="18"></line>
              </svg>
            </button>
          </div>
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
            <div class="field is-full">
              <div class="field-head">
                <label for="f-event">Événement / Pack</label>
                <button type="button" class="redetect-btn" id="redetect-btn" title="Relire les infos de la page Strava">↺ Re-détecter</button>
              </div>
              <input id="f-event" type="text" placeholder="Ex : UTMB 2026" />
              <div class="chips-row is-hidden" id="recent-events-bar"></div>
            </div>

            <div class="field">
              <label for="f-name">Nom de la trace</label>
              <input id="f-name" type="text" placeholder="Ex : Ref 1 - Col Bonhomme" />
            </div>

            <div class="field">
              <label for="f-distance">Distance</label>
              <div class="input-unit-wrap">
                <input id="f-distance" type="text" inputmode="decimal" placeholder="Ex : 42.5" />
                <span class="input-unit">km</span>
              </div>
            </div>

            <div class="field is-full">
              <div class="chips-row" id="quick-labels-bar"></div>
            </div>

            <div class="field is-full">
              <label for="f-date">Date &amp; heure de départ</label>
              <input id="f-date" type="datetime-local" />
              <label class="sub-check">
                <input id="f-lock-start" type="checkbox" />
                <span>Aligner le départ sur l'événement (comparaison / replay)</span>
              </label>
            </div>
          </div>

          <div>
            <span class="block-label">Destination</span>
            <div class="segmented segmented-3" id="destination-bar" role="tablist" aria-label="Destination">
              <button type="button" class="seg-btn" data-destination="download" role="tab">Télécharger</button>
              <button type="button" class="seg-btn" data-destination="studio" role="tab">Studio</button>
              <button type="button" class="seg-btn" data-destination="both" role="tab">Les deux</button>
            </div>
            <div class="strategy-hint" id="destination-hint"></div>
          </div>

          <div class="preview-box" id="preview-box">
            <div class="preview-caption">Aperçu du classement</div>
            <div class="preview-path" id="preview-path"></div>
          </div>

          <label class="check-row" id="save-as-row">
            <input id="f-save-as" type="checkbox" />
            <span>Choisir le dossier manuellement (Enregistrer sous)</span>
          </label>

          <button type="button" class="btn-primary" id="export-btn">Exporter le GPX</button>
          <div class="status" id="status" role="status"></div>

          <div class="studio-pack is-hidden" id="studio-pack">
            <div class="studio-pack-head">
              <span class="studio-pack-count" id="studio-pack-count"></span>
              <button type="button" class="link-btn" id="studio-clear-btn">Vider</button>
            </div>
            <button type="button" class="btn-secondary" id="studio-open-btn">Ouvrir dans Race Replay Studio</button>
            <span class="studio-pack-note">Connexion à un compte myKairn (gratuit) demandée. Les traces sont lues dans votre navigateur.</span>
          </div>
        </div>

        <footer class="panel-footer">
          <span>100 % local · Alt+G</span>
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

    const launcherWrap = shadow.getElementById("launcher-wrap");
    const pillToast = shadow.getElementById("pill-toast");
    const launcherBtn = shadow.getElementById("launcher");
    const launcherExportedDot = shadow.getElementById("launcher-exported-dot");
    const quickExportBtn = shadow.getElementById("quick-export-btn");
    const panelEl = shadow.getElementById("panel");
    const closeBtn = shadow.getElementById("close-btn");
    const exportedBadge = shadow.getElementById("exported-badge");
    const modePill = shadow.getElementById("mode-pill");
    const strategyBtns = Array.from(shadow.querySelectorAll("[data-strategy]"));
    const strategyHint = shadow.getElementById("strategy-hint");
    const redetectBtn = shadow.getElementById("redetect-btn");
    const eventInput = shadow.getElementById("f-event");
    const recentEventsBar = shadow.getElementById("recent-events-bar");
    const nameInput = shadow.getElementById("f-name");
    const distanceInput = shadow.getElementById("f-distance");
    const quickLabelsBar = shadow.getElementById("quick-labels-bar");
    const dateInput = shadow.getElementById("f-date");
    const lockStartCheck = shadow.getElementById("f-lock-start");
    const saveAsCheck = shadow.getElementById("f-save-as");
    const previewEl = shadow.getElementById("preview-path");
    const exportBtn = shadow.getElementById("export-btn");
    const destinationBtns = Array.from(shadow.querySelectorAll("[data-destination]"));
    const destinationHint = shadow.getElementById("destination-hint");
    const previewBox = shadow.getElementById("preview-box");
    const saveAsRow = shadow.getElementById("save-as-row");
    const studioPackEl = shadow.getElementById("studio-pack");
    const studioPackCount = shadow.getElementById("studio-pack-count");
    const studioOpenBtn = shadow.getElementById("studio-open-btn");
    const studioClearBtn = shadow.getElementById("studio-clear-btn");
    const statusEl = shadow.getElementById("status");

    let initDate = new Date();
    let initializedFromPage = false;
    let pillToastTimer = null;

    function showPillToast(message, tone = "ok") {
      if (pillToastTimer) {
        clearTimeout(pillToastTimer);
        pillToastTimer = null;
      }
      pillToast.textContent = message;
      pillToast.className = `pill-toast ${tone === "err" ? "is-err" : "is-ok"}`;
      pillToastTimer = setTimeout(() => {
        pillToast.classList.add("is-hidden");
      }, 2800);
    }

    function syncExportedStateUi() {
      const isExported = exportedHashes.includes(activityHash);
      launcherExportedDot.classList.toggle("is-hidden", !isExported);
      exportedBadge.classList.toggle("is-hidden", !isExported);
    }

    function applyLockedDateIfNeeded(eventName) {
      if (!lockStartEnabled) return;
      const key = normalizeEventKey(eventName);
      if (key && lockedStartByEvent[key]) {
        dateInput.value = lockedStartByEvent[key];
      }
    }

    function hydrateFromPage({ force = false } = {}) {
      const meta = scrapePageMeta();
      initDate = parseInitialDate(meta.rawTime);

      if (force || !initializedFromPage) {
        if (!initializedFromPage) {
          eventInput.value = recentEvents[0] || stored.lastEvent || "";
        }
        nameInput.value = meta.title;
        distanceInput.value = meta.distanceKm;
        dateInput.value = toDatetimeLocalValue(initDate);
        lockStartCheck.checked = lockStartEnabled;
        applyLockedDateIfNeeded(eventInput.value);
        initializedFromPage = true;
      } else {
        if (!distanceInput.value.trim() && meta.distanceKm) {
          distanceInput.value = meta.distanceKm;
        }
        if (
          (!nameInput.value.trim() || nameInput.value.trim() === "Trace") &&
          meta.title &&
          meta.title !== "Trace"
        ) {
          nameInput.value = meta.title;
        }
      }
    }

    function renderRecentEventsBar() {
      recentEventsBar.textContent = "";
      if (!recentEvents.length) {
        recentEventsBar.classList.add("is-hidden");
        return;
      }

      const activeKey = normalizeEventKey(eventInput.value);
      recentEvents.slice(0, MAX_RECENT_EVENTS).forEach((evName) => {
        const key = normalizeEventKey(evName);
        const count = Number(eventCounts[key] || 0);
        const chip = document.createElement("button");
        chip.type = "button";
        chip.className = "chip-btn";
        if (activeKey && activeKey === key) {
          chip.classList.add("is-active");
        }

        const labelSpan = document.createElement("span");
        labelSpan.textContent = evName;
        chip.appendChild(labelSpan);

        if (count > 0) {
          const countSpan = document.createElement("span");
          countSpan.className = "chip-count";
          countSpan.textContent = `· ${count}`;
          chip.appendChild(countSpan);
        }

        chip.addEventListener("click", () => {
          eventInput.value = evName;
          applyLockedDateIfNeeded(evName);
          renderRecentEventsBar();
          renderPreview();
        });

        recentEventsBar.appendChild(chip);
      });

      recentEventsBar.classList.remove("is-hidden");
    }

    function renderQuickLabelsBar() {
      quickLabelsBar.textContent = "";
      QUICK_LABELS.forEach((label) => {
        const chip = document.createElement("button");
        chip.type = "button";
        chip.className = "chip-btn";
        chip.textContent = label;
        chip.addEventListener("click", () => {
          nameInput.value = applyQuickLabelToName(nameInput.value, label);
          renderPreview();
        });
        quickLabelsBar.appendChild(chip);
      });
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
      const destination = currentDestination();
      destinationBtns.forEach((btn) => {
        const isActive = btn.dataset.destination === destination;
        btn.classList.toggle("is-active", isActive);
        btn.setAttribute("aria-selected", String(isActive));
      });
      destinationHint.textContent = DESTINATION_META[destination].hint;
      // Pack Studio seul : le rangement en dossier ne s'applique pas.
      previewBox.classList.toggle("is-hidden", destination === "studio");
      saveAsRow.classList.toggle("is-hidden", destination === "studio");
      if (!exportBtn.disabled) {
        exportBtn.textContent = DESTINATION_META[destination].button;
      }
      lockStartCheck.checked = lockStartEnabled;
    }

    function currentDestination() {
      return DESTINATION_META[activeSettings.destination]
        ? activeSettings.destination
        : "download";
    }

    function renderStudioPack(count, max = 8) {
      const n = Number(count) || 0;
      studioPackEl.classList.toggle("is-hidden", n === 0);
      studioPackCount.textContent = `Pack Studio : ${n}/${max} trace${n > 1 ? "s" : ""}`;
    }

    async function refreshStudioPack() {
      try {
        const resp = await chrome.runtime.sendMessage({ type: "STUDIO_PACK_STATUS" });
        if (resp?.ok) renderStudioPack(resp.count, resp.max);
      } catch {
        renderStudioPack(0);
      }
    }

    function describeExport(resp) {
      const parts = [];
      if (resp.path) {
        parts.push(
          resp.fallback
            ? `Hôte natif indisponible — Téléchargements : ${resp.path}`
            : `Enregistré : ${resp.path}`
        );
      }
      if (resp.studioCount !== undefined) {
        parts.push(`Pack Studio : ${resp.studioCount}/${resp.studioMax}`);
      }
      return parts.join(" · ") || "Export terminé.";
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

    function isPanelOpen() {
      return !panelEl.classList.contains("is-hidden");
    }

    function openPanel() {
      refreshStudioPack();
      hydrateFromPage();
      syncSettingsUi();
      syncExportedStateUi();
      renderRecentEventsBar();
      renderPreview();
      launcherWrap.classList.add("is-hidden");
      launcherBtn.setAttribute("aria-expanded", "true");
      panelEl.classList.remove("is-hidden");
    }

    function closePanel() {
      panelEl.classList.add("is-hidden");
      launcherWrap.classList.remove("is-hidden");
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

    async function saveLockedStartForEvent(eventRaw, dateVal) {
      const key = normalizeEventKey(eventRaw);
      if (!key || !dateVal) return;

      const nextMap = { ...lockedStartByEvent, [key]: dateVal };
      const keys = Object.keys(nextMap);
      if (keys.length > MAX_LOCKED_STARTS) {
        delete nextMap[keys[0]];
      }
      lockedStartByEvent = nextMap;
      await chrome.storage.local.set({ lockedStartByEvent });
    }

    async function recordSuccessfulExport(eventRaw) {
      const nextHashes = exportedHashes.filter((h) => h !== activityHash);
      nextHashes.push(activityHash);
      while (nextHashes.length > MAX_EXPORTED_HASHES) {
        nextHashes.shift();
      }
      exportedHashes = nextHashes;

      const trimmedEvent = String(eventRaw || "").trim();
      const payload = {
        exportedActivityHashes: exportedHashes
      };

      if (trimmedEvent) {
        const key = normalizeEventKey(trimmedEvent);
        const filtered = recentEvents.filter(
          (ev) => normalizeEventKey(ev) !== key
        );
        recentEvents = [trimmedEvent, ...filtered].slice(0, MAX_RECENT_EVENTS);
        eventCounts = {
          ...eventCounts,
          [key]: Number(eventCounts[key] || 0) + 1
        };
        payload.lastEvent = trimmedEvent;
        payload.recentEvents = recentEvents;
        payload.eventCounts = eventCounts;
      }

      await chrome.storage.local.set(payload);
      syncExportedStateUi();
      renderRecentEventsBar();
    }

    async function performExport({ quickMode = false } = {}) {
      if (!initializedFromPage) {
        hydrateFromPage();
      }

      if (
        dateInput.value &&
        Number.isNaN(new Date(dateInput.value).getTime())
      ) {
        throw new Error("Date ou heure de départ invalide.");
      }

      const naming = getCurrentNaming();

      if (lockStartEnabled && naming.eventRaw && dateInput.value) {
        await saveLockedStartForEvent(naming.eventRaw, dateInput.value);
      }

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
      const destination = currentDestination();
      let resp = { ok: true };

      if (destination !== "studio") {
        resp = await chrome.runtime.sendMessage({
          type: "DOWNLOAD_GPX",
          folder: naming.folder,
          fileBaseName: naming.fileBaseName,
          rootFolder: activeSettings.rootFolder,
          saveAs: quickMode ? activeSettings.saveAs : saveAsCheck.checked,
          startIso: naming.startDate.toISOString(),
          gpxXml
        });

        if (!resp?.ok) {
          throw new Error(resp?.error || "Échec de l'enregistrement du GPX.");
        }
      }

      if (destination !== "download") {
        const studioResp = await chrome.runtime.sendMessage({
          type: "STUDIO_ADD_TRACE",
          fileBaseName: naming.fileBaseName,
          gpxXml
        });
        if (!studioResp?.ok) {
          throw new Error(studioResp?.error || "Ajout au pack Studio impossible.");
        }
        resp = { ...resp, studioCount: studioResp.count, studioMax: studioResp.max };
        renderStudioPack(studioResp.count, studioResp.max);
      }

      await recordSuccessfulExport(naming.eventRaw);
      return resp;
    }

    renderQuickLabelsBar();
    syncExportedStateUi();
    syncSettingsUi();
    refreshStudioPack();

    launcherBtn.addEventListener("click", openPanel);
    closeBtn.addEventListener("click", closePanel);

    activeWindowKeydownHandler = (evt) => {
      if (evt.key === "Escape" && isPanelOpen()) {
        evt.preventDefault();
        closePanel();
        return;
      }

      if (evt.altKey && !evt.ctrlKey && !evt.metaKey && evt.key.toLowerCase() === "g") {
        const target = evt.target;
        const tag = target && target.tagName ? target.tagName.toLowerCase() : "";
        if (
          tag === "input" ||
          tag === "textarea" ||
          tag === "select" ||
          (target && target.isContentEditable)
        ) {
          return;
        }
        evt.preventDefault();
        if (isPanelOpen()) {
          closePanel();
        } else {
          openPanel();
        }
      }
    };
    window.addEventListener("keydown", activeWindowKeydownHandler);

    quickExportBtn.addEventListener("click", async () => {
      quickExportBtn.disabled = true;
      quickExportBtn.classList.remove("is-ok");
      try {
        const resp = await performExport({ quickMode: true });
        quickExportBtn.classList.add("is-ok");
        showPillToast(describeExport(resp), "ok");
      } catch (err) {
        showPillToast(err?.message || "Erreur d'export GPX.", "err");
      } finally {
        setTimeout(() => {
          quickExportBtn.disabled = false;
          quickExportBtn.classList.remove("is-ok");
        }, 1800);
      }
    });

    redetectBtn.addEventListener("click", () => {
      hydrateFromPage({ force: true });
      renderRecentEventsBar();
      renderPreview();
      statusEl.className = "status";
      statusEl.textContent = "Métadonnées Strava relues.";
      setTimeout(() => {
        if (statusEl.textContent === "Métadonnées Strava relues.") {
          statusEl.textContent = "";
        }
      }, 1800);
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

    eventInput.addEventListener("input", () => {
      applyLockedDateIfNeeded(eventInput.value);
      renderRecentEventsBar();
      renderPreview();
    });

    [distanceInput, nameInput].forEach((el) => {
      el.addEventListener("input", renderPreview);
    });

    dateInput.addEventListener("input", async () => {
      renderPreview();
      if (lockStartEnabled && eventInput.value.trim() && dateInput.value) {
        await saveLockedStartForEvent(eventInput.value.trim(), dateInput.value);
      }
    });

    lockStartCheck.addEventListener("change", async () => {
      lockStartEnabled = lockStartCheck.checked;
      await chrome.storage.local.set({ lockStartEnabled });
      if (lockStartEnabled && eventInput.value.trim()) {
        const key = normalizeEventKey(eventInput.value);
        if (lockedStartByEvent[key]) {
          dateInput.value = lockedStartByEvent[key];
        } else if (dateInput.value) {
          await saveLockedStartForEvent(eventInput.value.trim(), dateInput.value);
        }
      }
      renderPreview();
    });

    destinationBtns.forEach((btn) => {
      btn.addEventListener("click", async () => {
        const next = btn.dataset.destination;
        if (!DESTINATION_META[next]) return;
        activeSettings.destination = next;
        syncSettingsUi();
        await persistSettingsPatch({ destination: next });
      });
    });

    studioOpenBtn.addEventListener("click", async () => {
      studioOpenBtn.disabled = true;
      try {
        const resp = await chrome.runtime.sendMessage({ type: "STUDIO_OPEN" });
        if (!resp?.ok) throw new Error(resp?.error || "Ouverture du studio impossible.");
        statusEl.className = "status is-ok";
        statusEl.textContent = "Race Replay Studio ouvert dans un nouvel onglet.";
      } catch (err) {
        statusEl.className = "status is-err";
        statusEl.textContent = err?.message || "Ouverture du studio impossible.";
      } finally {
        studioOpenBtn.disabled = false;
      }
    });

    studioClearBtn.addEventListener("click", async () => {
      await chrome.runtime.sendMessage({ type: "STUDIO_CLEAR" });
      renderStudioPack(0);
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
        const resp = await performExport({ quickMode: false });
        statusEl.className = resp.fallback ? "status is-warn" : "status is-ok";
        statusEl.textContent = describeExport(resp);
        exportBtn.textContent = currentDestination() === "studio" ? "Ajoutée au pack" : "GPX exporté";
      } catch (err) {
        statusEl.className = "status is-err";
        statusEl.textContent = err?.message || "Erreur inattendue.";
        exportBtn.textContent = "Erreur";
      } finally {
        setTimeout(() => {
          exportBtn.disabled = false;
          exportBtn.textContent = DESTINATION_META[currentDestination()].button;
        }, 2200);
      }
    });

    activeRefreshCallback = (changes) => {
      if (changes.settings) {
        activeSettings = {
          ...DEFAULT_SETTINGS,
          ...(changes.settings.newValue || {})
        };
        if (!STRATEGY_META[activeSettings.sortStrategy]) {
          activeSettings.sortStrategy = "event";
        }
      }
      if (changes.exportedActivityHashes) {
        exportedHashes = Array.isArray(changes.exportedActivityHashes.newValue)
          ? [...changes.exportedActivityHashes.newValue]
          : [];
      }
      if (changes.recentEvents) {
        recentEvents = Array.isArray(changes.recentEvents.newValue)
          ? [...changes.recentEvents.newValue]
          : [];
      }
      if (changes.eventCounts) {
        eventCounts =
          changes.eventCounts.newValue &&
          typeof changes.eventCounts.newValue === "object"
            ? { ...changes.eventCounts.newValue }
            : {};
      }
      if (changes.lockedStartByEvent) {
        lockedStartByEvent =
          changes.lockedStartByEvent.newValue &&
          typeof changes.lockedStartByEvent.newValue === "object"
            ? { ...changes.lockedStartByEvent.newValue }
            : {};
      }
      if (changes.lockStartEnabled) {
        lockStartEnabled = Boolean(changes.lockStartEnabled.newValue);
      }

      syncExportedStateUi();
      syncSettingsUi();
      if (isPanelOpen()) {
        renderRecentEventsBar();
        renderPreview();
      }
    };

    if (!storageListenerAttached) {
      storageListenerAttached = true;
      chrome.storage.onChanged.addListener((changes, area) => {
        if (area !== "local") return;
        if (typeof activeRefreshCallback === "function") {
          activeRefreshCallback(changes);
        }
      });
    }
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
