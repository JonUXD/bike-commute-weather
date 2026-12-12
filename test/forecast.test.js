import { test } from "node:test";
import assert from "node:assert/strict";
import { forecastUrl, saveLast, loadLast } from "../js/forecast.js";

const cfg = { lat: 40.7128, lon: -74.006 };

test("the forecast asks for everything the scoring needs, thunderstorms included", () => {
  const u = new URL(forecastUrl(cfg));
  const hourly = u.searchParams.get("hourly").split(",");
  for (const v of ["temperature_2m", "precipitation", "wind_gusts_10m", "weather_code", "cloud_cover"]) {
    assert.ok(hourly.includes(v), v);
  }
  assert.equal(u.searchParams.get("temperature_unit"), "fahrenheit");
  assert.equal(u.searchParams.get("forecast_days"), "8");
});

test("the last forecast is kept, and only used for the same place", () => {
  const mem = {}, store = { getItem: k => mem[k] ?? null, setItem: (k, v) => { mem[k] = v; } };
  saveLast(cfg, { hello: 1 }, store, 1000);
  assert.deepEqual(loadLast(cfg, store), { lat: cfg.lat, lon: cfg.lon, at: 1000, raw: { hello: 1 } });
  assert.equal(loadLast({ lat: 51.5, lon: -0.1 }, store), null);
  assert.equal(loadLast(cfg, { getItem: () => "not json" }), null);
});
