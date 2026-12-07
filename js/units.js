// Showing numbers in °F/mph/inches or °C/km/h/mm. The forecast and the scoring always work in
// °F, mph and inches; only what you see is converted. Pure, tested in test/units.test.js.

export const UNITS = {
  imperial: { temp: "°F", speed: "mph", rain: "in" },
  metric:   { temp: "°C", speed: "km/h", rain: "mm" },
};

const round = v => String(Math.round(v)).replace(/^-0$/, "0");

// Number only (no unit), converted.
export const tempNum = (f, u) => (f === null || f === undefined ? "–" : round(u === "metric" ? (f - 32) * 5 / 9 : f));
export const speedNum = (mph, u) => (mph === null || mph === undefined ? "–" : round(u === "metric" ? mph * 1.609 : mph));
export function rainNum(inches, u) {
  if (inches === null || inches === undefined) return "–";
  return u === "metric" ? (inches * 25.4).toFixed(1) : inches.toFixed(2);
}

// With the unit: "23°F", "31 mph", "0.05 in/h".
export const fmt = {
  temp: (v, u) => `${tempNum(v, u)}${UNITS[u].temp}`,
  speed: (v, u) => `${speedNum(v, u)} ${UNITS[u].speed}`,
  rain: (v, u) => `${rainNum(v, u)} ${UNITS[u].rain}/h`,
  pct: v => (v === null || v === undefined ? "–" : round(v)),
};

// Where the wind comes from, as a compass point: 225 -> "SW".
export function compass(deg) {
  if (deg === null || deg === undefined) return "";
  return ["N", "NE", "E", "SE", "S", "SW", "W", "NW"][Math.round(((deg % 360) + 360) % 360 / 45) % 8];
}
