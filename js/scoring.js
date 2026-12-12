import { fmt } from "./units.js";

// Sufferometer engine. Pure functions: no DOM, no fetch, so it runs in the browser and in tests.
// The engine is the same for every transport mode. What a mode cares about (factors, curves,
// labels) lives in a profile, see profiles.js.

// Piecewise-linear lookup: pts = [[x, penalty], ...] with x ascending, clamped at both ends.
export function ramp(x, pts) {
  if (x <= pts[0][0]) return pts[0][1];
  for (let i = 1; i < pts.length; i++) {
    const [x0, y0] = pts[i - 1], [x1, y1] = pts[i];
    if (x <= x1) return y0 + (y1 - y0) * (x - x0) / (x1 - x0);
  }
  return pts[pts.length - 1][1];
}

// NWS wind chill (F, mph). Only defined at 50 F or below with at least 3 mph of wind.
export function windChill(tempF, windMph) {
  if (tempF > 50 || windMph < 3) return tempF;
  const v = windMph ** 0.16;
  return 35.74 + 0.6215 * tempF - 35.75 * v + 0.4275 * tempF * v;
}

// Dawn and dusk are light enough to ride without it feeling like night: count an hour as
// dark only if it is more than this many minutes before sunrise or after sunset.
export const TWILIGHT_MINUTES = 30;

// date -> [first light, last light] in minutes after midnight, from Open-Meteo's daily sunrise/sunset.
function lightByDate(daily) {
  const out = {};
  if (!daily?.time || !daily.sunrise || !daily.sunset) return out;
  const mins = t => +t.slice(11, 13) * 60 + +t.slice(14, 16);
  daily.time.forEach((date, i) => {
    if (daily.sunrise[i] && daily.sunset[i]) {
      out[date] = [mins(daily.sunrise[i]) - TWILIGHT_MINUTES, mins(daily.sunset[i]) + TWILIGHT_MINUTES];
    }
  });
  return out;
}

// Turn Open-Meteo's column arrays into one object per hour. Missing values become null
// (never 0, so a gap in the data is not mistaken for "no wind" or "no rain").
// `day` (is it light out) comes from sunrise/sunset when given, else from Open-Meteo's is_day.
export function buildHours(h, daily) {
  const light = lightByDate(daily);
  const val = (col, i) => {
    const v = h[col]?.[i];
    return typeof v === "number" && Number.isFinite(v) ? v : null;
  };
  return h.time.map((t, i) => {
    const date = t.slice(0, 10), hour = +t.slice(11, 13), sun = light[date];
    return {
    date,                             // local time at the place, because we ask for timezone=auto
    hour,
    temp: val("temperature_2m", i),
    feels: val("apparent_temperature", i),
    wind: val("wind_speed_10m", i),
    gust: val("wind_gusts_10m", i),
    pop: val("precipitation_probability", i),
    precip: val("precipitation", i),
    snow: val("snowfall", i),
    cloud: val("cloud_cover", i),     // % of sky covered
    humidity: val("relative_humidity_2m", i),
    windDir: val("wind_direction_10m", i),   // degrees the wind comes FROM (0 = north)
    code: val("weather_code", i),     // WMO weather code (95-99 = thunderstorm)
    day: sun ? hour * 60 >= sun[0] && hour * 60 <= sun[1] : h.is_day?.[i] === 1,
    };
  });
}

// Values the profile can use besides the raw ones:
//   sunny: light out and a mostly clear sky (profile.sun.cloudBelow)
//   rideFeels: feels-like including the wind you make by riding (profile.ridingSpeedMph),
//              plus a few degrees when the sun is on you (profile.sun.warmthF)
//   wet: was there rain or snow in the last few hours (this is what makes ice detectable)
//   thunder: 1 = thunderstorm (WMO codes 95-99), 0 = none, null = no weather code
function derive(hours, i, profile) {
  const x = hours[i];
  const sunny = x.day && x.cloud !== null && x.cloud < (profile.sun?.cloudBelow ?? 0);
  let rideFeels = x.feels;
  if (x.feels !== null && x.temp !== null && x.wind !== null && profile.ridingSpeedMph > 0) {
    rideFeels = Math.min(x.feels, windChill(x.temp, x.wind + profile.ridingSpeedMph));
  }
  if (rideFeels !== null && sunny) rideFeels += profile.sun.warmthF;
  let wet = false;
  for (let k = Math.max(0, i - profile.wet.lookbackHours); k <= i; k++) {
    if (hours[k].precip > profile.wet.minInches || hours[k].snow > profile.wet.minInches) wet = true;
  }
  const thunder = x.code === null ? null : x.code >= 95 ? 1 : 0;
  return { ...x, sunny, rideFeels, wet, thunder };
}

// Biggest single problem dominates; the others add a little on top.
// Factors in the same `group` describe the same thing (rain amount and rain chance), so only
// the bigger one of a group counts.
// `skip` lists factor names to leave out (used for the first hour of a window, see scoreWindow).
export function combine(f, profile, skip = []) {
  const byGroup = {};
  for (const [k, v] of Object.entries(f)) {
    if (skip.includes(k)) continue;
    const g = profile.factors[k]?.group || k;
    byGroup[g] = Math.max(byGroup[g] ?? 0, v);
  }
  const vals = Object.values(byGroup);
  if (!vals.length) return 0;
  const max = Math.max(...vals);
  const rest = vals.reduce((a, b) => a + b, 0) - max;
  return Math.min(100, Math.round(max + profile.restWeight * rest));
}

// Score one hour: one penalty (0 = no problem, 100 = no way) per factor in the profile.
export function scoreHour(hours, i, profile) {
  const x = derive(hours, i, profile);
  const f = {}, missing = [];
  for (const [name, fac] of Object.entries(profile.factors)) {
    const v = x[fac.input];
    if (fac.onlyIf && !x[fac.onlyIf]) f[name] = 0;
    else if (v === null || v === undefined) { f[name] = 0; missing.push(name); }
    else f[name] = ramp(v, fac.curve);
  }
  return { ...x, f, missing, penalty: combine(f, profile) };
}

export function scoreAll(raw, profile) {
  const hours = buildHours(raw.hourly, raw.daily);
  return hours.map((_, i) => scoreHour(hours, i, profile));
}

// "feels {rideFeels:temp}" -> "feels 18°F" (or "-8°C"). Kinds: temp, speed, rain, pct.
const fill = (tpl, h, units) =>
  tpl.replace(/\{(\w+):(\w+)\}/g, (_, k, kind) => fmt[kind](h[k], units));

export const bandOf = (penalty, profile) => profile.bands.find(b => penalty < b.below);

// A commute window is judged by its worst hour, start and end hours both included.
// Some Open-Meteo values (rain, rain chance, snow, gusts) describe the hour BEFORE the timestamp,
// so in the first hour of a window they describe the time before you leave. Those factors are
// marked `preceding: true` in the profile and skipped for the first hour.
// `units` ("imperial" or "metric") only changes how the reasons are written.
export function scoreWindow(scored, date, start, end, profile, units = "imperial") {
  const rows = scored.filter(h => h.date === date && h.hour >= start && h.hour <= end);
  if (!rows.length) return null;
  const preceding = Object.keys(profile.factors).filter(k => profile.factors[k].preceding);
  const hours = rows.map((h, n) => {
    const skip = n === 0 && rows.length > 1 ? preceding : [];
    const f = Object.fromEntries(Object.entries(h.f).filter(([k]) => !skip.includes(k)));
    return { ...h, f, penalty: combine(f, profile) };
  });
  const worst = hours.reduce((a, b) => (b.penalty > a.penalty ? b : a));
  const reasons = Object.entries(worst.f)
    .filter(([, p]) => p >= profile.reasonMin)
    .sort((a, b) => b[1] - a[1])
    .map(([k]) => fill(profile.factors[k].reason, worst, units));
  const missing = [...new Set(hours.flatMap(h => h.missing))];
  return {
    penalty: worst.penalty,
    band: bandOf(worst.penalty, profile),
    reasons,
    missing,
    dark: hours.some(h => !h.day),
    worstHour: worst.hour,
    hours,
  };
}
