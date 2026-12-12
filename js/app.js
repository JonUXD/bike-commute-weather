// The page: settings, fetching, drawing the cards, the place search and the buttons.
// Everything that can be tested without a browser lives in the other modules:
// scoring.js + profiles.js (how bad is a ride), conditions.js + cyclist.js (the picture),
// view.js (which rides to show), cards.js (the HTML), forecast.js (Open-Meteo), places.js (search).
import { scoreAll } from "./scoring.js";
import { BIKE } from "./profiles.js";
import { pageHTML } from "./cards.js";
import { fetchForecast, saveLast, loadLast } from "./forecast.js";
import { MIN_SEARCH_CHARS, searchPlaces, toPlace, placeLabel, nameForCoords, esc, guessPlace, shortPlace } from "./places.js";
import { hh, timeRange } from "./cards.js";

window.appStarted = true;   // see the safety net in index.html
const PROFILE = BIKE;
const DEFAULTS = { lat: 40.7128, lon: -74.0060, place: "New York, New York, United States",
                   amStart: 7, amEnd: 9, pmStart: 17, pmEnd: 19, rider: "woman", units: "imperial" };
const TIME_KEYS = ["amStart", "amEnd", "pmStart", "pmEnd"];
const $ = id => document.getElementById(id);

// ================= settings (saved in this browser) =================
const saved = () => { try { return JSON.parse(localStorage.getItem("sufferCfg") || "null"); } catch (e) { return null; } };
const loadCfg = () => ({ ...DEFAULTS, ...(saved() || {}) });
function saveCfg(cfg) {
  try { localStorage.setItem("sufferCfg", JSON.stringify(cfg)); } catch (e) { /* private mode etc. */ }
}

// Change settings: save, update the summary and the panel, and redraw. Only a new place needs
// a new forecast; times, rider and units just redraw.
function change(patch) {
  const cfg = { ...loadCfg(), ...patch };
  saveCfg(cfg);
  showSettings(cfg);
  if ("lat" in patch || "lon" in patch) return run();
  if (state) { state.cfg = cfg; render(); }
}

// The summary line ("New York · 7-9am & 5-7pm · °F") and the panel's controls.
function showSettings(cfg) {
  $("summary").textContent = `${shortPlace(cfg.place)} · ${timeRange(cfg.amStart, cfg.amEnd)} & ` +
    `${timeRange(cfg.pmStart, cfg.pmEnd)} · ${cfg.units === "metric" ? "°C" : "°F"}`;
  $("placeName").textContent = cfg.place;
  for (const k of TIME_KEYS) $(k).value = cfg[k];
  document.querySelectorAll("[data-rider]").forEach(b => b.setAttribute("aria-pressed", b.dataset.rider === cfg.rider));
  document.querySelectorAll("[data-units]").forEach(b => b.setAttribute("aria-pressed", b.dataset.units === cfg.units));
  $("coords").elements.lat.value = cfg.lat;
  $("coords").elements.lon.value = cfg.lon;
}

// ================= the settings panel =================
function openSettings(open) {
  $("settings").hidden = !open;
  $("settingsBtn").setAttribute("aria-expanded", open);
}
$("settingsBtn").addEventListener("click", () => openSettings($("settings").hidden));
$("done").addEventListener("click", () => { openSettings(false); $("settingsBtn").focus(); });
document.addEventListener("keydown", e => { if (e.key === "Escape" && !$("settings").hidden) openSettings(false); });

// Ride times: hour dropdowns. A ride always ends after it starts: moving one end pushes the other.
for (const k of TIME_KEYS) {
  $(k).innerHTML = [...Array(24).keys()].map(h => `<option value="${h}">${hh(h)}</option>`).join("");
  $(k).addEventListener("change", () => {
    const cfg = loadCfg(), v = +$(k).value, [ride, end] = [k.slice(0, 2), k.endsWith("End")];
    const patch = { [k]: v };
    if (end && v <= cfg[ride + "Start"]) patch[ride + "Start"] = Math.max(0, v - 1);
    if (!end && v >= cfg[ride + "End"]) patch[ride + "End"] = Math.min(23, v + 1);
    change(patch);
  });
}
document.querySelectorAll("[data-rider]").forEach(b => b.addEventListener("click", () => change({ rider: b.dataset.rider })));
// °F / °C: only changes what you see, so no new forecast is needed.
document.querySelectorAll("[data-units]").forEach(b => b.addEventListener("click", () => change({ units: b.dataset.units })));
$("coords").addEventListener("submit", e => {
  e.preventDefault();
  const lat = Number(e.target.elements.lat.value), lon = Number(e.target.elements.lon.value);
  change({ lat, lon, place: `${lat}, ${lon}` });
});

// ================= drawing =================
// state: { raw, scored, cfg, picked } (picked: a date tapped in the phone week list, or null)
let state = null;
const WIDE = matchMedia("(min-width: 1000px)");   // desktop calendar from this width

function render() {
  const { raw, scored, cfg, picked } = state;
  $("days").innerHTML = pageHTML({ raw, scored, cfg, profile: PROFILE }, { wide: WIDE.matches, picked });
}
WIDE.addEventListener("change", () => state && render());   // e.g. resizing the window

$("days").addEventListener("click", e => {
  const flip = e.target.closest(".flip");
  if (flip) {   // tap a picture: flip between drawing and numbers
    const on = flip.getAttribute("aria-pressed") !== "true";
    flip.setAttribute("aria-pressed", on);
    flip.setAttribute("aria-label", flip.getAttribute("aria-label").replace(/show the (numbers|picture)$/, on ? "show the picture" : "show the numbers"));
    return;
  }
  const b = e.target.closest("[data-date]");
  if (!b || !state) return;
  state.picked = b.dataset.date || null;
  render();
  if (state.picked) window.scrollTo({ top: $("days").offsetTop - 8, behavior: "smooth" });
});
$("days").addEventListener("keydown", e => {
  if ((e.key === "Enter" || e.key === " ") && e.target.matches('[data-date][role="button"]')) { e.preventDefault(); e.target.click(); }
});

const time = ms => new Date(ms).toLocaleString([], { weekday: "short", hour: "numeric", minute: "2-digit" });

function status(text) {
  $("status").textContent = text;
  $("status").hidden = !text;
}

async function run() {
  // Very first visit: guess the place from the connection (no permission popup). If that fails,
  // the default place is used, and the guess is tried again next time.
  if (!saved()) {
    status("Finding your city...");
    const guess = await guessPlace();
    if (guess) saveCfg({ ...DEFAULTS, ...guess });
  }
  const cfg = loadCfg();
  showSettings(cfg);
  status("Loading forecast...");
  const show = raw => { state = { raw, scored: scoreAll(raw, PROFILE), cfg, picked: null }; render(); };
  try {
    const raw = await fetchForecast(cfg);
    show(raw);
    saveLast(cfg, raw);
    status("");
  } catch (e) {
    // Offline or Open-Meteo is down: show the last forecast for this place, if there is one.
    const last = loadLast(cfg);
    if (last) { show(last.raw); status(`Offline: forecast from ${time(last.at)}`); }
    else status("Could not load the forecast: " + e.message);
  }
}

// ================= place: search (main way), "use my location" =================
function setPlace(p) {
  $("q").value = "";
  closeResults();
  showMsg("");
  change(p);   // new place: new forecast
}

function showMsg(text) {
  $("placeMsg").textContent = text;
  $("placeMsg").hidden = !text;
}

let found = [], searchTimer = null, searchAbort = null;

function closeResults() {
  found = [];
  $("results").hidden = true;
  $("results").innerHTML = "";
  $("q").setAttribute("aria-expanded", "false");
}

function showResults(list) {
  found = list;
  if (!list.length) { closeResults(); showMsg("No town or city found with that name."); return; }
  showMsg("");
  $("results").innerHTML = list.map((r, i) =>
    `<li role="option"><button type="button" data-i="${i}">${esc(placeLabel(r))}</button></li>`).join("");
  $("results").hidden = false;
  $("q").setAttribute("aria-expanded", "true");
}

// Search after typing stops for a moment, and cancel a search that is still running.
$("q").addEventListener("input", () => {
  clearTimeout(searchTimer);
  searchAbort?.abort();
  const q = $("q").value;
  if (q.trim().length < MIN_SEARCH_CHARS) { closeResults(); showMsg(""); return; }
  searchTimer = setTimeout(async () => {
    searchAbort = new AbortController();
    try { showResults(await searchPlaces(q, searchAbort.signal)); }
    catch (e) { if (e.name !== "AbortError") showMsg("Place search failed: " + e.message); }
  }, 300);
});
$("q").addEventListener("keydown", e => {
  if (e.key === "Enter" && found.length) { e.preventDefault(); setPlace(toPlace(found[0])); }
  if (e.key === "Escape") closeResults();
});
$("results").addEventListener("click", e => {
  const b = e.target.closest("button[data-i]");
  if (b) setPlace(toPlace(found[+b.dataset.i]));
});

// Only on a tap (browsers want a user gesture). If it fails, point to the search box.
$("geo").addEventListener("click", () => {
  const fail = why => { showMsg(`Could not get your location (${why}). Search for your city instead.`); $("q").focus(); };
  if (!navigator.geolocation) return fail("not supported here");
  showMsg("Finding you...");
  navigator.geolocation.getCurrentPosition(async pos => {
    const lat = +pos.coords.latitude.toFixed(4), lon = +pos.coords.longitude.toFixed(4);
    let place;
    try { place = await nameForCoords(lat, lon); }
    catch (e) { place = `${lat}, ${lon}`; }
    setPlace({ lat, lon, place });
  }, err => fail(err.code === err.PERMISSION_DENIED ? "permission denied" : "it timed out or failed"),
  { timeout: 10000, maximumAge: 10 * 60 * 1000 });
});

run();

// Works offline and never mixes old and new files after an update (see sw.js).
if ("serviceWorker" in navigator) navigator.serviceWorker.register("./sw.js").catch(() => {});
