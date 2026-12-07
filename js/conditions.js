// From a scored ride window to what the picture shows: which layers are on, the face, how hard
// the wind blows, and a short text version of the same. Pure, tested in test/conditions.test.js.
//
// The score decides the colour and the face; these buckets only decide what is drawn. They look
// at the whole ride (coldest moment, windiest moment, wettest hour), not only the worst hour.
// Units: °F, mph, inches per hour. Tune freely.

export const BUCKETS = {
  // by the coldest riding feels-like (falls back to plain feels-like), checked top-down.
  // Lined up with the cold curve in profiles.js: freezing = red, cold = yellow, cool = green but chilly.
  temp: [
    { upTo: 24,  name: "freezing", layers: ["scarf", "gloves", "breath", "frost", "redNose"] },
    { upTo: 31,  name: "cold",     layers: ["scarf", "gloves", "breath"] },
    { upTo: 42,  name: "cool",     layers: ["gloves"] },
    { upTo: 79,  name: "nice",     layers: [] },
    { upTo: 87,  name: "warm",     layers: ["sun"] },
    { upTo: 999, name: "hot",      layers: ["sun", "sweat"] },
  ],
  // by the stronger of the steady wind and gusts / 1.5 (gusts run about 1.5x the steady wind)
  wind: [
    { upTo: 8,   name: "calm",   layers: [],               speed: 0.6 },
    { upTo: 15,  name: "breezy", layers: ["wind"],         speed: 0.9 },
    { upTo: 22,  name: "windy",  layers: ["wind", "lean"], speed: 1.4 },
    { upTo: 999, name: "gale",   layers: ["wind", "lean"], speed: 2.2 },
  ],
  // by the wettest hour
  rain: [
    { upTo: 0.003, name: "dry",   layers: [] },
    { upTo: 0.05,  name: "light", layers: ["rain"] },
    { upTo: 999,   name: "heavy", layers: ["rain", "puddle"] },
  ],
  snowFrom: 0.005,  // inches of snow in an hour
  maybeRainFrom: 50, // % chance of rain that is worth mentioning when none is forecast
  iceFrom: 40,      // ice factor penalty that counts as "ice on the road"
};

const FACE = { green: "smile", yellow: "neutral", red: "grimace" };

const pick = (list, v) => list.find(b => v <= b.upTo);
const most = (hours, f) => Math.max(...hours.map(f).filter(v => v !== null && Number.isFinite(v)));
const least = (hours, f) => Math.min(...hours.map(f).filter(v => v !== null && Number.isFinite(v)));

export function conditionsFor(w, buckets = BUCKETS) {
  const hrs = w.hours;
  const coldest = least(hrs, h => h.rideFeels ?? h.feels);
  const blowiest = most(hrs, h => Math.max(h.wind ?? 0, (h.gust ?? 0) / 1.5));
  const wettest = most(hrs, h => h.precip ?? 0);
  const snowiest = most(hrs, h => h.snow ?? 0);
  const icy = hrs.some(h => (h.f?.ice ?? 0) >= buckets.iceFrom);

  const temp = Number.isFinite(coldest) ? pick(buckets.temp, coldest) : null;
  const wind = pick(buckets.wind, Number.isFinite(blowiest) ? blowiest : 0);
  const rain = pick(buckets.rain, Number.isFinite(wettest) ? wettest : 0);
  const snow = snowiest >= buckets.snowFrom;

  const layers = new Set([...(temp?.layers || []), ...wind.layers, ...(snow ? ["snow"] : rain.layers)]);
  if (icy) layers.add("ice");
  if (w.dark) { layers.add("dark"); layers.delete("sun"); }
  if (rain.name !== "dry" || snow) layers.delete("sun");
  const sunny = hrs.some(h => h.sunny);
  if (!w.dark && !layers.has("sun") && rain.name === "dry" && !snow && (sunny || w.band.color === "green")) layers.add("sun");

  // Text version, so the picture is never the only way to read it: "Freezing, windy and dark".
  const words = [];
  if (temp && temp.name !== "nice") words.push(temp.name);
  if (wind.name !== "calm") words.push(wind.name);
  if (snow) words.push("snowy"); else if (rain.name !== "dry") words.push(rain.name === "heavy" ? "heavy rain" : "rainy");
  else if (most(hrs, h => h.pop ?? 0) >= buckets.maybeRainFrom) words.push("maybe rain");
  if (icy) words.push("icy");
  if (w.dark) words.push("dark");
  const summary = words.length === 0 ? "Nice"
    : words.length === 1 ? words[0]
    : words.slice(0, -1).join(", ") + " and " + words[words.length - 1];

  return {
    layers: [...layers],
    face: FACE[w.band.color],
    wind: wind.speed,
    color: w.band.color,
    summary: summary[0].toUpperCase() + summary.slice(1),
  };
}
