import { test } from "node:test";
import assert from "node:assert/strict";
import { pageHTML, tempHTML, hh, timeRange } from "../js/cards.js";
import { scoreAll } from "../js/scoring.js";
import { BIKE } from "../js/profiles.js";

// Three days of made-up weather (UTC, so "now" is easy): mild and dry, except a thunderstorm
// on the second evening.
const DAYS = ["2026-12-14", "2026-12-15", "2026-12-16"];
function raw() {
  const h = { time: [], temperature_2m: [], apparent_temperature: [], wind_speed_10m: [], wind_gusts_10m: [],
    precipitation_probability: [], precipitation: [], snowfall: [], cloud_cover: [], is_day: [],
    relative_humidity_2m: [], wind_direction_10m: [], weather_code: [] };
  for (const d of DAYS) for (let hr = 0; hr < 24; hr++) {
    const storm = d === DAYS[1] && hr >= 17 && hr <= 20;
    h.time.push(`${d}T${String(hr).padStart(2, "0")}:00`);
    h.temperature_2m.push(60); h.apparent_temperature.push(60); h.wind_speed_10m.push(4); h.wind_gusts_10m.push(7);
    h.precipitation_probability.push(0); h.precipitation.push(0); h.snowfall.push(0); h.cloud_cover.push(50);
    h.is_day.push(hr >= 7 && hr < 17 ? 1 : 0); h.relative_humidity_2m.push(60); h.wind_direction_10m.push(270);
    h.weather_code.push(storm ? 95 : 3);
  }
  return { utc_offset_seconds: 0, hourly: h,
    daily: { time: DAYS, sunrise: DAYS.map(d => `${d}T07:00`), sunset: DAYS.map(d => `${d}T16:30`) } };
}
const cfg = { amStart: 7, amEnd: 8, pmStart: 17, pmEnd: 20, rider: "woman", units: "imperial" };
const ctx = () => { const r = raw(); return { raw: r, scored: scoreAll(r, BIKE), cfg, profile: BIKE }; };
const MORNING = Date.parse("2026-12-14T06:00:00Z");

test("desktop: a calendar with one column per day, going and coming back", () => {
  const html = pageHTML(ctx(), { wide: true, nowMs: MORNING });
  assert.equal((html.match(/class="daycol/g) || []).length, 3);
  assert.equal((html.match(/class="cell[ "]/g) || []).length, 6);
  assert.match(html, /Dec<\/small> 14/);          // month on the first day only
  assert.ok(!/Dec<\/small> 15/.test(html));
});

test("phone: the next two rides big, then the rest of the week", () => {
  const html = pageHTML(ctx(), { wide: false, nowMs: MORNING });
  assert.match(html, /Next rides/);
  assert.equal((html.match(/<figure class="sit/g) || []).length, 2);
  assert.match(html, /Rest of the week/);
});

test("the thunderstorm evening shows as red, with lightning", () => {
  const html = pageHTML(ctx(), { wide: true, nowMs: MORNING });
  assert.match(html, /Thunderstorms/);
  assert.match(html, /cy-bolt/);
  assert.match(html, /hl red/);
});

test("temperature in °F or °C, and hours as am/pm", () => {
  const w = { hours: [{ hour: 7, temp: 50, feels: 46 }], worstHour: 7, band: { color: "green" } };
  assert.match(tempHTML(w, "imperial"), /50°.*feels 46°/);
  assert.match(tempHTML(w, "metric"), /10°.*feels 8°/);
  assert.deepEqual([0, 7, 12, 17].map(hh), ["12am", "7am", "12pm", "5pm"]);
});

test("ride times read short: am/pm only once when shared", () => {
  assert.equal(timeRange(7, 9), "7-9am");
  assert.equal(timeRange(17, 19), "5-7pm");
  assert.equal(timeRange(11, 13), "11am-1pm");
});
