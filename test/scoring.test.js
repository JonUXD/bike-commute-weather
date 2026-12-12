// Run with: node --test   (Node 20+, nothing to install)
import { test } from "node:test";
import assert from "node:assert/strict";
import { ramp, windChill, buildHours, scoreAll, scoreWindow, bandOf } from "../js/scoring.js";
import { BIKE, PROFILES } from "../js/profiles.js";

// A pleasant hour; tests override only what they care about.
const NICE = { temp: 60, feels: 60, wind: 5, gust: 8, pop: 0, precip: 0, snow: 0, cloud: 80, day: 1 };

// Build an Open-Meteo-shaped response for one day from { hour: overrides }.
function raw(byHour, date = "2026-12-07") {
  const cols = { time: [], temperature_2m: [], apparent_temperature: [], wind_speed_10m: [],
    wind_gusts_10m: [], precipitation_probability: [], precipitation: [], snowfall: [], cloud_cover: [], is_day: [] };
  for (let hr = 0; hr < 24; hr++) {
    const x = { ...NICE, ...(byHour[hr] || {}) };
    cols.time.push(`${date}T${String(hr).padStart(2, "0")}:00`);
    cols.temperature_2m.push(x.temp);
    cols.apparent_temperature.push(x.feels);
    cols.wind_speed_10m.push(x.wind);
    cols.wind_gusts_10m.push(x.gust);
    cols.precipitation_probability.push(x.pop);
    cols.precipitation.push(x.precip);
    cols.snowfall.push(x.snow);
    cols.cloud_cover.push(x.cloud);
    cols.is_day.push(x.day);
  }
  return { hourly: cols };
}

// Score the 7-8am window of a made-up day.
const morning = (byHour, profile = BIKE) =>
  scoreWindow(scoreAll(raw(byHour), profile), "2026-12-07", 7, 8, profile);

test("ramp interpolates and clamps at both ends", () => {
  const pts = [[0, 0], [10, 100]];
  assert.equal(ramp(-5, pts), 0);
  assert.equal(ramp(5, pts), 50);
  assert.equal(ramp(99, pts), 100);
});

test("a nice morning is green", () => {
  const w = morning({});
  assert.equal(w.penalty, 0);
  assert.equal(w.band.color, "green");
  assert.deepEqual(w.reasons, []);
});

test("missing feels-like is reported, not scored as 100 heat", () => {
  const w = morning({ 8: { feels: null } });
  assert.equal(w.band.color, "green");
  assert.ok(w.missing.includes("heat"));
  assert.ok(w.missing.includes("cold"));
});

test("buildHours keeps gaps as null instead of 0", () => {
  const r = raw({});
  r.hourly.wind_gusts_10m[3] = null;
  delete r.hourly.snowfall;
  const h = buildHours(r.hourly);
  assert.equal(h[3].gust, null);
  assert.equal(h[3].snow, null);
  assert.equal(h[4].gust, NICE.gust);
});

test("a sure chance of a trace of rain is not red", () => {
  const w = morning({ 8: { pop: 100, precip: 0.004 } });
  assert.notEqual(w.band.color, "red");
});

test("heavy rain is red whatever the temperature", () => {
  const w = morning({ 8: { pop: 40, precip: 0.3 } });
  assert.equal(w.band.color, "red");
  assert.match(w.reasons[0], /rain 0\.30 in\/h/);
});

test("rain before you leave (the 7:00 value covers 6-7am) does not count", () => {
  assert.equal(morning({ 7: { pop: 100, precip: 0.3 } }).penalty, 0);
  assert.ok(morning({ 8: { pop: 100, precip: 0.3 } }).penalty >= 60);
});

// 36F so the ice factor (which any snow at freezing would trigger) stays out of it.
test("snow is graded: flurries are milder than a dumping", () => {
  const flurries = morning({ 8: { temp: 36, feels: 36, snow: 0.01 } });
  const dumping = morning({ 8: { temp: 36, feels: 36, snow: 0.5 } });
  assert.ok(flurries.penalty < dumping.penalty);
  assert.equal(dumping.penalty, 100);
});

test("near freezing after overnight rain is an ice risk; dry is not", () => {
  const icy = morning({ 3: { precip: 0.1 }, 7: { temp: 32, feels: 32 }, 8: { temp: 32, feels: 32 } });
  const dry = morning({ 7: { temp: 32, feels: 32 }, 8: { temp: 32, feels: 32 } });
  assert.equal(icy.band.color, "red");
  assert.ok(icy.reasons.some(r => r.startsWith("ice risk")));
  assert.ok(!dry.reasons.some(r => r.startsWith("ice risk")));
});

test("the worst hour decides the window", () => {
  const w = morning({ 8: { gust: 40 } });
  assert.equal(w.worstHour, 8);
  assert.equal(w.reasons[0], "gusts 40 mph");
  assert.equal(w.band.color, "red");
});

test("one big problem dominates, the rest only add a little", () => {
  const windOnly = morning({ 8: { gust: 30 } }).penalty;
  const windAndChance = morning({ 8: { gust: 30, pop: 50 } }).penalty;
  assert.ok(windAndChance > windOnly && windAndChance < windOnly + 15);
});

test("riding speed makes it feel colder, but only when set and only below 50F", () => {
  const standing = { ...BIKE, ridingSpeedMph: 0 }, riding = { ...BIKE, ridingSpeedMph: 12 };
  const cold = { 8: { temp: 40, feels: 37, wind: 5 } };
  assert.ok(morning(cold, riding).penalty > morning(cold, standing).penalty);
  assert.equal(windChill(60, 20), 60);
  assert.ok(windChill(30, 15) < 30);
});

test("dark is flagged when any hour of the window is night", () => {
  assert.equal(morning({ 7: { day: 0 } }).dark, true);
  assert.equal(morning({}).dark, false);
});

// Checks every profile, so a new transport mode gets these for free.
for (const [id, p] of Object.entries(PROFILES)) {
  test(`profile "${id}" is well formed`, () => {
    const inputs = ["temp", "feels", "rideFeels", "wind", "gust", "pop", "precip", "snow", "thunder"];
    for (const [name, fac] of Object.entries(p.factors)) {
      assert.ok(inputs.includes(fac.input), `${name}: unknown input ${fac.input}`);
      assert.ok(typeof fac.reason === "string", `${name}: needs a reason`);
      for (const [, k, kind] of fac.reason.matchAll(/\{(\w*):?(\w*)\}/g)) {
        assert.ok(inputs.includes(k) && ["temp", "speed", "rain", "pct"].includes(kind),
          `${name}: reason placeholder {${k}:${kind}} needs a known value and kind`);
      }
      for (let i = 1; i < fac.curve.length; i++) {
        assert.ok(fac.curve[i][0] > fac.curve[i - 1][0], `${name}: curve x must ascend`);
      }
      for (const [, y] of fac.curve) assert.ok(y >= 0 && y <= 100, `${name}: penalty out of 0-100`);
    }
    for (let s = 0; s <= 100; s++) assert.ok(bandOf(s, p), `no band for score ${s}`);
  });
}

test("dark comes from sunrise/sunset with twilight, not from is_day", () => {
  // New York in December: sunrise 7:08, sunset 16:31. is_day says 7:00 is night,
  // but it is already light out, so a 7-8am ride is not dark; a 5-8pm ride is.
  const r = raw({ 7: { day: 0 } });
  r.daily = { time: ["2026-12-07"], sunrise: ["2026-12-07T07:08"], sunset: ["2026-12-07T16:31"] };
  const scored = scoreAll(r, BIKE);
  assert.equal(scoreWindow(scored, "2026-12-07", 7, 8, BIKE).dark, false);
  assert.equal(scoreWindow(scored, "2026-12-07", 17, 20, BIKE).dark, true);
  // 6:00 is more than 30 minutes before sunrise: dark.
  assert.equal(scoreWindow(scored, "2026-12-07", 6, 6, BIKE).dark, true);
});

// Your limits, in your words (2026-12-06): "above 3°C it's fine if it's calm and sunny,
// otherwise 5°C". Temperatures are air temperatures; feels-like is roughly what an app shows.
const both = x => ({ 7: x, 8: x });
test("3°C (37°F), calm and sunny: fine", () => {
  assert.equal(morning(both({ temp: 37, feels: 34, wind: 4, gust: 7, cloud: 10 })).band.color, "green");
});
test("5°C (41°F), a bit of wind, cloudy: fine", () => {
  assert.equal(morning(both({ temp: 41, feels: 36, wind: 8, gust: 12, cloud: 90 })).band.color, "green");
});
test("3°C, windy and cloudy: not fine, but not a no-go", () => {
  assert.equal(morning(both({ temp: 37, feels: 31, wind: 10, gust: 15, cloud: 90 })).band.color, "yellow");
});
test("1°C (34°F) and windy: red", () => {
  assert.equal(morning(both({ temp: 34, feels: 27, wind: 12, gust: 18, cloud: 90 })).band.color, "red");
});
test("the sun only helps when it is light out", () => {
  const sunnyDay = morning(both({ temp: 37, feels: 34, wind: 4, cloud: 10 })).penalty;
  const sunnyNight = morning(both({ temp: 37, feels: 34, wind: 4, cloud: 10, day: 0 })).penalty;
  assert.ok(sunnyNight > sunnyDay);
});

test("rain amount and rain chance are one problem, not two", () => {
  const amountOnly = morning({ 8: { pop: 0, precip: 0.05 } }).penalty;
  const amountAndChance = morning({ 8: { pop: 90, precip: 0.05 } }).penalty;
  assert.equal(amountAndChance, amountOnly);
});

test("reasons follow the chosen units", () => {
  const r = raw({ 8: { gust: 40 } });
  const scored = scoreAll(r, BIKE);
  assert.equal(scoreWindow(scored, "2026-12-07", 7, 8, BIKE).reasons[0], "gusts 40 mph");
  assert.equal(scoreWindow(scored, "2026-12-07", 7, 8, BIKE, "metric").reasons[0], "gusts 64 km/h");
});

test("a thunderstorm is always red, whatever else the weather does", () => {
  const raw = {
    hourly: { time: ["2026-07-01T07:00", "2026-07-01T08:00"], temperature_2m: [70, 70], apparent_temperature: [70, 70],
      wind_speed_10m: [3, 3], wind_gusts_10m: [5, 5], precipitation_probability: [10, 10], precipitation: [0, 0],
      snowfall: [0, 0], cloud_cover: [50, 50], is_day: [1, 1], weather_code: [3, 95] },
    daily: {},
  };
  const w = scoreWindow(scoreAll(raw, BIKE), "2026-07-01", 7, 8, BIKE);
  assert.equal(w.penalty, 100);
  assert.equal(w.band.color, "red");
  assert.ok(w.reasons.includes("thunderstorm"));
});
