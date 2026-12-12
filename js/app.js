// The page: settings, fetching, drawing the cards, the place search and the buttons.
// Everything that can be tested without a browser lives in the other modules:
// scoring.js + profiles.js (how bad is a ride), conditions.js + cyclist.js (the picture),
// view.js (which rides to show), cards.js (the HTML), forecast.js (Open-Meteo), places.js (search).
import { scoreAll } from "./scoring.js";
import { BIKE } from "./profiles.js";
import { pageHTML } from "./cards.js";
import { fetchForecast, saveLast, loadLast } from "./forecast.js";
import { MIN_SEARCH_CHARS, searchPlaces, toPlace, placeLabel, nameForCoords, esc } from "./places.js";

window.appStarted = true;   // see the safety net in index.html
const PROFILE = BIKE;
const DEFAULTS = { lat: 40.7128, lon: -74.0060, place: "New York, New York, United States",
                   amStart: 7, amEnd: 8, pmStart: 17, pmEnd: 20, rider: "woman", units: "imperial" };
const FORM_KEYS = ["amStart", "amEnd", "pmStart", "pmEnd", "lat", "lon"];
const $ = id => document.getElementById(id);

// ================= settings (saved in this browser) =================
function loadCfg() {
  try { return { ...DEFAULTS, ...JSON.parse(localStorage.getItem("sufferCfg") || "{}") }; }
  catch (e) { return { ...DEFAULTS }; }
}
function saveCfg(cfg) {
  try { localStorage.setItem("sufferCfg", JSON.stringify(cfg)); } catch (e) { /* private mode etc. */ }
}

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

async function run() {
  const cfg = loadCfg();
  $("placeName").textContent = cfg.place;
  showUnits(cfg.units);
  for (const k of FORM_KEYS) $("form").elements[k].value = cfg[k];
  $("form").elements.rider.value = cfg.rider;
  $("status").textContent = "Loading forecast...";
  const show = raw => { state = { raw, scored: scoreAll(raw, PROFILE), cfg, picked: null }; render(); };
  try {
    const raw = await fetchForecast(cfg);
    show(raw);
    saveLast(cfg, raw);
    $("status").textContent = "Updated " + new Date().toLocaleTimeString([], { hour: "numeric", minute: "2-digit" });
  } catch (e) {
    // Offline or Open-Meteo is down: show the last forecast for this place, if there is one.
    const last = loadLast(cfg);
    if (last) {
      show(last.raw);
      $("status").textContent = `Offline: forecast from ${time(last.at)}`;
    } else {
      $("status").textContent = "Could not load the forecast: " + e.message;
    }
  }
}

// ================= location: search (main way), "use my location", coordinates (extra) =================
// The place box is folded away; "change" opens it, picking a place closes it again.
function openPlaceBox(open) {
  $("placeBox").hidden = !open;
  $("placeBtn").setAttribute("aria-expanded", open);
  if (open) $("q").focus();
}
$("placeBtn").addEventListener("click", () => openPlaceBox($("placeBox").hidden));

function setPlace(p) {
  openPlaceBox(false);
  saveCfg({ ...loadCfg(), ...p });
  $("q").value = "";
  closeResults();
  showMsg("");
  run();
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

// °F / °C: only changes what you see, so no new forecast is needed.
function showUnits(units) {
  document.querySelectorAll("[data-units]").forEach(b => b.setAttribute("aria-pressed", b.dataset.units === units));
}
document.querySelectorAll("[data-units]").forEach(b => b.addEventListener("click", () => {
  saveCfg({ ...loadCfg(), units: b.dataset.units });
  showUnits(b.dataset.units);
  if (state) { state.cfg.units = b.dataset.units; render(); }
}));

// Ride times, plus typing coordinates by hand as an extra.
$("form").addEventListener("submit", e => {
  e.preventDefault();
  const old = loadCfg(), f = e.target.elements, cfg = { ...old };
  for (const k of FORM_KEYS) cfg[k] = Number(f[k].value);
  cfg.rider = f.rider.value;
  if (cfg.lat !== old.lat || cfg.lon !== old.lon) cfg.place = `${cfg.lat}, ${cfg.lon}`;
  saveCfg(cfg);
  run();
});

run();

// Works offline and never mixes old and new files after an update (see sw.js).
if ("serviceWorker" in navigator) navigator.serviceWorker.register("./sw.js").catch(() => {});
