// The forecast cards and the week calendar, as HTML strings. Pure (no DOM, no fetch), so it
// runs in tests too: see test/cards.test.js. The page wiring lives in app.js.
import { scoreWindow } from "./scoring.js";
import { localNow, defaultSituations, daySituations, dayTabs, weekDays, pairTitle, calendarDays, nextRide } from "./view.js";
import { conditionsFor } from "./conditions.js";
import { cyclistSVG } from "./cyclist.js";
import { UNITS, tempNum, speedNum, rainNum, compass } from "./units.js";

export const hh = h => (h % 12 || 12) + (h < 12 ? "am" : "pm");
// "7-9am", "5-7pm", "11am-1pm": the am/pm only once when both ends share it.
export function timeRange(a, b) {
  const [x, y] = [hh(a), hh(b)];
  return x.slice(-2) === y.slice(-2) ? `${x.slice(0, -2)}-${y}` : `${x}-${y}`;
}
export const RIDE_NAME = { in: "→ Going", home: "← Coming back" };
export const windowOf = (sit, cfg) => (sit.ride === "in" ? [cfg.amStart, cfg.amEnd] : [cfg.pmStart, cfg.pmEnd]);

function winHTML(name, w, start, end) {
  if (!w) return `<div class="win none"><div class="lbl">${name}</div><div class="name">no data</div></div>`;
  const why = (w.reasons.length ? w.reasons.join(", ") : "nothing to complain about") +
    (w.missing.length ? ` (no data for: ${w.missing.join(", ")})` : "");
  return `<div class="win ${w.band.color}">
    <div class="lbl">${name} ${hh(start)}-${hh(end)} ${w.dark ? "dark" : ""}</div>
    <div class="num">${w.penalty}</div>
    <div class="name">${w.band.label}</div>
    <div class="why">${why}</div>
  </div>`;
}

// The back of a picture: the key numbers of the ride's worst hour, big.
const clock = t => (t ? hh(+t.slice(11, 13)).replace(/(am|pm)$/, `:${t.slice(14, 16)}$1`) : "–");
// Arrow pointing where the wind blows TO (it comes from windDir).
const windArrow = deg => (deg === null ? "" :
  `<span class="arrow" style="transform:rotate(${Math.round(deg + 180)}deg)" aria-hidden="true">↑</span>`);
const pct = v => (v === null || v === undefined ? "–" : Math.round(v));

export function statsHTML(w, date, units, raw) {
  const u = UNITS[units];
  const h = w.hours.find(x => x.hour === w.worstHour) || w.hours[0];
  const i = raw.daily?.time?.indexOf(date) ?? -1;
  const sun = i >= 0 ? ` · sunrise ${clock(raw.daily.sunrise[i])}, sunset ${clock(raw.daily.sunset[i])}` : "";
  const wet = h.snow ? `snow ${rainNum(h.snow, units)} ${u.rain}` : `${rainNum(h.precip, units)} ${u.rain}`;
  return `
    <span class="stat"><span class="k">Temp</span>
      <span class="v">${tempNum(h.temp, units)}<small>${u.temp}</small></span>
      <span class="s">feels ${tempNum(h.feels, units)}°</span></span>
    <span class="stat"><span class="k">Wind</span>
      <span class="v">${speedNum(h.wind, units)}<small> ${u.speed}</small></span>
      <span class="s">gusts ${speedNum(h.gust, units)} ${windArrow(h.windDir)} ${compass(h.windDir)}</span></span>
    <span class="stat"><span class="k">Rain</span>
      <span class="v">${pct(h.pop)}<small>%</small></span>
      <span class="s">${wet}</span></span>
    <span class="stat"><span class="k">Humidity</span>
      <span class="v">${pct(h.humidity)}<small>%</small></span>
      <span class="s">clouds ${pct(h.cloud)}%</span></span>
    <span class="foot">At ${hh(h.hour)}, the worst hour${sun}</span>`;
}

// The temperature at the worst hour, on the green/yellow/red highlighter, plus how it feels.
export function tempHTML(w, units) {
  const h = w.hours.find(x => x.hour === w.worstHour) || w.hours[0];
  return `<span class="n hl ${w.band.color}">${tempNum(h.temp, units)}°</span><span class="fl">feels ${tempNum(h.feels, units)}°</span>`;
}



function situationHTML(sit, tabsByDate, ctx) {
  const { scored, cfg, raw, profile } = ctx;
  const [start, end] = windowOf(sit, cfg);
  const w = scoreWindow(scored, sit.date, start, end, profile, cfg.units);
  const tab = tabsByDate[sit.date];
  const when = `${tab ? tab.name : sit.date} · ${timeRange(start, end)}${sit.done ? " (done)" : ""}`;
  if (!w) return `<div class="sit">${winHTML(when, w, start, end)}</div>`;
  const c = conditionsFor(w);
  const reasons = w.reasons.length ? w.reasons.join(", ") : "nothing to complain about";
  const missing = w.missing.length ? ` (no data for: ${w.missing.join(", ")})` : "";
  return `<figure class="sit ${sit.done ? "done" : ""}">
    <button type="button" class="flip" aria-pressed="false" aria-label="${RIDE_NAME[sit.ride]}: show the numbers">
      <span class="face front">${cyclistSVG({ ...c, rider: cfg.rider, back: sit.ride === "home",
                   label: `${RIDE_NAME[sit.ride]}: ${c.summary}. ${c.label}. Wear: ${c.wear}.` })}</span>
      <span class="face back">${statsHTML(w, sit.date, cfg.units, raw)}</span>
    </button>
    <figcaption>
      <div class="ride">${RIDE_NAME[sit.ride]}</div>
      <div class="when">${when}</div>
      <div class="score">${tempHTML(w, cfg.units)}</div>
      <div class="l">${c.label}</div>
      <div class="what"><b>${c.summary}</b>: ${reasons}${missing}</div>
    </figcaption>
  </figure>`;
}

// Small picture for the week list (no pencil flicker, but the weather moves).
function miniHTML(sit, ctx) {
  const { scored, cfg, profile } = ctx;
  const [start, end] = windowOf(sit, cfg);
  const w = scoreWindow(scored, sit.date, start, end, profile, cfg.units);
  if (!w) return `<div class="mini none"><div class="mini-cap">${RIDE_NAME[sit.ride]} –</div></div>`;
  const c = conditionsFor(w);
  // temperature and summary on top, then the picture (the clothes are in the picture)
  return `<div class="mini ${sit.done ? "done" : ""}">
    <div class="mini-top">${RIDE_NAME[sit.ride]}<br>${tempHTML(w, cfg.units)}
      <div class="mini-what">${c.summary}</div></div>
    ${cyclistSVG({ ...c, rider: cfg.rider, lite: true, back: sit.ride === "home",
                   label: `${RIDE_NAME[sit.ride]}: ${c.summary}. ${c.label}. Wear: ${c.wear}.` })}
  </div>`;
}

// Wide screens: the week is the whole page, as a calendar. One column per day (weekends
// shaded), going on the top row, coming back on the bottom row. Tap a cell to flip it to its
// numbers. Finished rides are faded; the next ride has a heavier shadow.

function cellHTML(sit, tab, isNext, ctx) {
  const { scored, cfg, raw, profile } = ctx;
  const [start, end] = windowOf(sit, cfg);
  const w = scoreWindow(scored, sit.date, start, end, profile, cfg.units);
  const cls = ["cell", sit.done ? "done" : "", isNext ? "next" : ""].filter(Boolean).join(" ");
  if (!w) return `<div class="${cls}">no data</div>`;
  const c = conditionsFor(w);
  const label = `${tab.name}, ${RIDE_NAME[sit.ride]} ${hh(start)}-${hh(end)}: ${c.label}. ${c.summary}. Wear: ${c.wear}`;
  return `<div class="${cls}">
    <div class="cell-top">${tempHTML(w, cfg.units)}<span class="cell-what">${c.summary}</span></div>
    <button type="button" class="flip" aria-pressed="false" aria-label="${label}. Tap to show the numbers">
      <span class="face front">${cyclistSVG({ ...c, rider: cfg.rider, lite: true, back: sit.ride === "home", label: "" })}</span>
      <span class="face back">${statsHTML(w, sit.date, cfg.units, raw)}</span>
    </button>
  </div>`;
}

function calendarHTML(days, now, ctx) {
  const { cfg } = ctx;
  const next = nextRide(days, now, cfg);
  const isNext = s => next && s.date === next.date && s.ride === next.ride;
  const cols = days.map((t, i) => {
    const [am, pm] = daySituations(t.date, now, cfg);
    // the month only on the first day and where it changes, like a paper calendar
    const month = i === 0 || t.day === 1 ? `<small class="mo">${t.month}</small> ` : "";
    return `<div class="daycol ${t.weekend ? "weekend" : ""} ${t.date === now.date ? "today" : ""}">
      <div class="dh"><span class="wd">${t.weekday}</span><span class="dn">${month}${t.day}</span>
        <small>${t.name === "Today" || t.name === "Tomorrow" ? t.name : "&nbsp;"}</small></div>
      ${cellHTML(am, t, isNext(am), ctx)}
      ${cellHTML(pm, t, isNext(pm), ctx)}
    </div>`;
  }).join("");
  return `<div class="cal" style="--days:${days.length}">
    <div class="labels"><div></div>
      <div class="rowlabel">→ Going<small>${timeRange(cfg.amStart, cfg.amEnd)}</small></div>
      <div class="rowlabel">← Coming back<small>${timeRange(cfg.pmStart, cfg.pmEnd)}</small></div></div>
    ${cols}
  </div>`;
}

// The whole forecast part of the page, as HTML.
//   ctx:  { raw, scored, cfg, profile }   raw = Open-Meteo answer, scored = scoreAll(raw, profile)
//   wide: true = desktop calendar, false = phone (next two rides big, then the rest of the week)
//   picked: a date tapped in the phone week list, or null
//   nowMs: the current time (for tests); defaults to now
export function pageHTML(ctx, { wide, picked = null, nowMs = Date.now() } = {}) {
  const { raw, scored, cfg } = ctx;
  const now = localNow(raw.utc_offset_seconds, nowMs);
  const tabs = dayTabs([...new Set(scored.map(h => h.date))], now.date);
  const tabsByDate = Object.fromEntries(tabs.map(t => [t.date, t]));
  if (wide) return `<h2 class="sr-only">This week</h2>${calendarHTML(calendarDays(tabs, now, cfg), now, ctx)}`;
  // phone: the next two rides big, then the rest of the week
  const sits = picked ? daySituations(picked, now, cfg) : defaultSituations(now, cfg);
  const week = weekDays(tabs, sits, now, cfg).map(t => {
    const [am, pm] = daySituations(t.date, now, cfg);
    return `<div class="day ${t.date === picked ? "picked" : ""}" data-date="${t.date}" role="button" tabindex="0"
        aria-label="Show ${t.name} big">
      <div class="day-name">${t.name}</div>
      <div class="minis">${miniHTML(am, ctx)}${miniHTML(pm, ctx)}</div>
    </div>`;
  }).join("");
  return `
    ${picked ? '<button type="button" class="back-to" data-date="">← Back to the next rides</button>' : ""}
    <h2 class="pair-title"><span>${picked ? "Picked day" : "Next rides"}</span> ${pairTitle(sits, now.date)}</h2>
    <div class="windows">${sits.map(s => situationHTML(s, tabsByDate, ctx)).join("")}</div>
    <h2 class="week-title">Rest of the week</h2>
    <div class="week">${week}</div>`;
}
