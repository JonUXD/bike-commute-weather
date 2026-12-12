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
    { upTo: 24,  name: "freezing", layers: ["breath", "frost", "redNose"] },
    { upTo: 31,  name: "cold",     layers: ["breath"] },
    { upTo: 42,  name: "cool",     layers: [] },
    { upTo: 79,  name: "nice",     layers: [] },
    { upTo: 87,  name: "warm",     layers: ["sun", "sweat"] },
    { upTo: 999, name: "hot",      layers: ["sun", "sweat", "sweatHeavy"] },
  ],
  // by the stronger of the steady wind and gusts / 1.5 (gusts run about 1.5x the steady wind).
  // These only name the wind and switch the layers on; how hard it blows in the picture
  // follows the actual numbers (see windDrawing below).
  wind: [
    { upTo: 8,   name: "calm",   layers: [] },
    { upTo: 15,  name: "breezy", layers: ["wind"] },
    { upTo: 22,  name: "windy",  layers: ["wind", "lean"] },
    { upTo: 999, name: "gale",   layers: ["wind", "lean"] },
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

// What the rider wears, by the coldest riding feels-like (°F, includes the wind of riding at
// 12 mph, so it runs colder than the forecast's feels-like). One item per slot, so the
// drawing only needs each item once and every mix comes for free.
//   top: tank | tshirt | longsleeve | jacket | puffer      legs: shorts | pants
//   hands: none | gloves | mittens                  neck: none | scarf
//   head: none | earwarmer
// Rain swaps the top for a rain jacket (unless it is puffer weather), sun adds sunglasses.
export const OUTFIT = [
  { upTo: 24,  top: "puffer",     legs: "pants",  hands: "mittens", neck: "scarf",   head: "earwarmer" },
  { upTo: 31,  top: "puffer",     legs: "pants",  hands: "gloves",  neck: "scarf",   head: "earwarmer" },
  { upTo: 39,  top: "jacket",     legs: "pants",  hands: "gloves",  neck: "scarf",   head: "none" },
  { upTo: 52,  top: "jacket",     legs: "pants",  hands: "none",    neck: "none",    head: "none" },
  { upTo: 64,  top: "longsleeve", legs: "pants",  hands: "none",    neck: "none",    head: "none" },
  { upTo: 76,  top: "tshirt",     legs: "pants",  hands: "none",    neck: "none",    head: "none" },
  { upTo: 84,  top: "tshirt",     legs: "shorts", hands: "none",    neck: "none",    head: "none" },
  { upTo: 999, top: "tank",       legs: "shorts", hands: "none",    neck: "none",    head: "none" },
];

export function outfitFor(feels, { rain = false, sun = false } = {}) {
  const o = { ...(OUTFIT.find(b => (feels ?? 60) <= b.upTo)) };
  delete o.upTo;
  if (rain && o.top !== "puffer") o.top = "raincoat";
  o.sunglasses = sun;
  return o;
}

// The outfit in words: "Winter jacket, long pants, mittens, scarf, ear warmer, boots".
const WORDS = { tank: "tank top", tshirt: "t-shirt", longsleeve: "long sleeve top", jacket: "light jacket",
  puffer: "winter jacket", raincoat: "rain jacket", shorts: "shorts", pants: "long pants", gloves: "gloves",
  mittens: "warm mittens", scarf: "scarf", earwarmer: "ear warmer" };
export function wearText(o) {
  const items = [o.top, o.legs, o.hands, o.neck, o.head].map(k => WORDS[k]).filter(Boolean);
  if (o.sunglasses) items.push("sunglasses");
  if (o.hands !== "none") items.push("boots");
  const s = items.join(", ");
  return s[0].toUpperCase() + s.slice(1);
}

const FACE = { green: "smile", yellow: "neutral", red: "grimace" };

// The funny label: the verdict colour plus whether the ride is cold, nice or hot. On a nice
// day the profile's band labels are used (they have more steps); cold and hot get their own.
export const LABELS = {
  cold: { green: "Crisp but fine", yellow: "Character building", red: "Stay home, legend" },
  hot:  { green: "Warm but fine",  yellow: "Sweaty business",    red: "Oven mode, stay home" },
};
const FEEL = { freezing: "cold", cold: "cold", cool: "cold", nice: "nice", warm: "hot", hot: "hot" };
// Face colour by temperature: blue when cold, red when hot. The expression still follows the verdict.
export const SKIN = { freezing: "#a9c6ee", cold: "#c6daf4", cool: "#e0eaf8", warm: "#fbd9c8", hot: "#f3ad97" };

// How the wind looks, straight from the numbers (mph):
//   speed: animation speed (1 = normal), from about 0.5 when calm to 3 in a gale
//   lean:  degrees the rider leans into it, from 0 below 10 mph to 14 in a gale
//   lines: how many wind lines, 0 when nearly calm, up to 9
//   gusty: gusts well above the steady wind, drawn as extra quick bursts
export function windDrawing(steady, gust) {
  const blow = Math.max(steady || 0, (gust || 0) / 1.5);
  return {
    speed: +Math.min(3, 0.5 + blow / 12).toFixed(2),
    lean: +Math.min(14, Math.max(0, (blow - 10) * 0.9)).toFixed(1),
    lines: blow < 6 ? 0 : Math.min(9, Math.round(blow / 3)),
    gusty: (gust || 0) >= 15 && (gust || 0) >= 1.4 * (steady || 0),
  };
}

const pick = (list, v) => list.find(b => v <= b.upTo);
const most = (hours, f) => Math.max(...hours.map(f).filter(v => v !== null && Number.isFinite(v)));
const least = (hours, f) => Math.min(...hours.map(f).filter(v => v !== null && Number.isFinite(v)));

export function conditionsFor(w, buckets = BUCKETS) {
  const hrs = w.hours;
  // Rain, rain chance, snow and gusts describe the hour BEFORE each timestamp, so in the first
  // hour of the ride they are about the time before you leave. The scoring skips them there
  // (see scoreWindow), and so does the picture: otherwise it rains on a green ride.
  const during = hrs.length > 1 ? hrs.slice(1) : hrs;
  const coldest = least(hrs, h => h.rideFeels ?? h.feels);
  const blowiest = most(hrs, h => Math.max(h.wind ?? 0, (during.includes(h) ? h.gust ?? 0 : 0) / 1.5));
  const steadiest = most(hrs, h => h.wind ?? 0), gustiest = most(during, h => h.gust ?? 0);
  const wd = windDrawing(Number.isFinite(steadiest) ? steadiest : 0, Number.isFinite(gustiest) ? gustiest : 0);
  const wettest = most(during, h => h.precip ?? 0);
  const snowiest = most(during, h => h.snow ?? 0);
  const icy = hrs.some(h => (h.f?.ice ?? 0) >= buckets.iceFrom);
  const storm = hrs.some(h => h.thunder === 1);

  const temp = Number.isFinite(coldest) ? pick(buckets.temp, coldest) : null;
  const wind = pick(buckets.wind, Number.isFinite(blowiest) ? blowiest : 0);
  const rain = pick(buckets.rain, Number.isFinite(wettest) ? wettest : 0);
  const snow = snowiest >= buckets.snowFrom;

  const layers = new Set([...(temp?.layers || []), ...wind.layers, ...(snow ? ["snow"] : rain.layers)]);
  if (icy) layers.add("ice");
  if (storm) { layers.add("storm"); layers.delete("sun"); }
  if (w.dark) { layers.add("dark"); layers.delete("sun"); }
  if (rain.name !== "dry" || snow) layers.delete("sun");
  const sunny = hrs.some(h => h.sunny);
  if (!w.dark && !storm && !layers.has("sun") && rain.name === "dry" && !snow && sunny) layers.add("sun");   // only real sunshine

  // Text version, so the picture is never the only way to read it: "Freezing, windy and dark".
  const words = storm ? ["thunderstorms"] : [];
  if (temp && temp.name !== "nice") words.push(temp.name);
  if (wind.name !== "calm") words.push(wind.name);
  if (snow) words.push("snowy"); else if (rain.name !== "dry") words.push(rain.name === "heavy" ? "heavy rain" : "rainy");
  else if (most(during, h => h.pop ?? 0) >= buckets.maybeRainFrom) words.push("maybe rain");
  if (icy) words.push("icy");
  if (w.dark) words.push("dark");
  const wet = snow || rain.name !== "dry";
  const outfit = outfitFor(Number.isFinite(coldest) ? coldest : null, { rain: wet, sun: sunny && !w.dark && !wet });
  if (outfit.neck !== "none") layers.add("scarf");   // the flapping scarf end
  if (outfit.hands !== "none") layers.add("gloves");

  const summary = words.length === 0 ? "Nice"
    : words.length === 1 ? words[0]
    : words.slice(0, -1).join(", ") + " and " + words[words.length - 1];

  return {
    layers: [...layers],
    face: FACE[w.band.color],
    wind: wd.speed,        // animation speed
    lean: wd.lean,         // degrees
    windLines: wd.lines,
    gusty: wd.gusty,
    color: w.band.color,
    outfit,
    wear: wearText(outfit),
    skin: SKIN[temp?.name] || null,
    label: storm ? "Lightning, stay home" : LABELS[FEEL[temp?.name]]?.[w.band.color] || w.band.label,
    summary: summary[0].toUpperCase() + summary.slice(1),
  };
}
