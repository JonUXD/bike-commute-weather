// Getting the forecast from Open-Meteo, and keeping the last one in the browser so the page
// still shows something when offline or when the fetch fails.

export function forecastUrl(cfg) {
  return "https://api.open-meteo.com/v1/forecast?" + new URLSearchParams({
    latitude: cfg.lat, longitude: cfg.lon,
    hourly: "temperature_2m,apparent_temperature,precipitation_probability,precipitation,snowfall," +
            "wind_speed_10m,wind_gusts_10m,wind_direction_10m,relative_humidity_2m,cloud_cover,is_day,weather_code",
    daily: "sunrise,sunset",
    temperature_unit: "fahrenheit", wind_speed_unit: "mph", precipitation_unit: "inch",
    timezone: "auto", past_days: 1, forecast_days: 8,   // 8 so the calendar always has 7 days
  });
}

export async function fetchForecast(cfg) {
  const res = await fetch(forecastUrl(cfg));
  if (!res.ok) throw new Error("Open-Meteo said " + res.status);
  return res.json();
}

// The last good forecast: { lat, lon, at (ms), raw }. Only used for the same place.
const KEY = "sufferLastForecast";
export const sameplace = (saved, cfg) => !!saved && saved.lat === cfg.lat && saved.lon === cfg.lon;

export function saveLast(cfg, raw, store = globalThis.localStorage, now = Date.now()) {
  try { store.setItem(KEY, JSON.stringify({ lat: cfg.lat, lon: cfg.lon, at: now, raw })); } catch (e) { /* full or private mode */ }
}

export function loadLast(cfg, store = globalThis.localStorage) {
  try {
    const saved = JSON.parse(store.getItem(KEY) || "null");
    return sameplace(saved, cfg) ? saved : null;
  } catch (e) { return null; }
}
