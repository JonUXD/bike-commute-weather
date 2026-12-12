import { test } from "node:test";
import assert from "node:assert/strict";
import { conditionsFor, windDrawing, outfitFor, SKIN, wearText } from "../js/conditions.js";

// A minimal scored window: only what conditionsFor reads.
const NICE = { feels: 65, rideFeels: 65, wind: 4, gust: 6, precip: 0, snow: 0, f: { ice: 0 } };
const win = (overrides = [{}], { color = "green", dark = false, label = "" } = {}) =>
  ({ hours: overrides.map(o => ({ ...NICE, ...o })), dark, band: { color, label } });
const has = (c, ...names) => names.every(n => c.layers.includes(n));

test("a nice sunny green day: sun, smile, no weather layers; no sun when cloudy", () => {
  const c = conditionsFor(win([{ sunny: true }]));
  assert.deepEqual(c.layers, ["sun"]);
  assert.deepEqual(conditionsFor(win([{ sunny: false }])).layers, []);
  assert.equal(c.face, "smile");
  assert.equal(c.summary, "Nice");
});

test("freezing: scarf, gloves, breath, frost, red nose", () => {
  const c = conditionsFor(win([{ rideFeels: 23, feels: 30 }], { color: "red" }));
  assert.ok(has(c, "scarf", "gloves", "breath", "frost", "redNose"));
  assert.equal(c.face, "grimace");
  assert.equal(c.summary, "Freezing");
});

test("the coldest moment of the ride counts, not the first hour", () => {
  const c = conditionsFor(win([{ rideFeels: 45 }, { rideFeels: 28 }]));
  assert.ok(has(c, "scarf"));
});

test("wind: breezy shows lines, windy also leans and blows harder", () => {
  const breezy = conditionsFor(win([{ wind: 10 }]));
  const windy = conditionsFor(win([{ wind: 12, gust: 30 }]));   // gusts 30 count as about 20 steady
  assert.ok(has(breezy, "wind") && !has(breezy, "lean"));
  assert.ok(has(windy, "wind", "lean"));
  assert.ok(windy.wind > breezy.wind);
});

test("rain: light is drops, heavy adds a puddle; rain hides the sun", () => {
  const light = conditionsFor(win([{ precip: 0.02 }]));
  const heavy = conditionsFor(win([{ precip: 0.2 }], { color: "red" }));
  assert.ok(has(light, "rain") && !has(light, "puddle") && !has(light, "sun"));
  assert.ok(has(heavy, "rain", "puddle"));
  assert.equal(heavy.summary, "Heavy rain");
});

test("snow replaces rain drops with flakes", () => {
  const c = conditionsFor(win([{ rideFeels: 30, precip: 0.03, snow: 0.2 }], { color: "red" }));
  assert.ok(has(c, "snow") && !has(c, "rain"));
});

test("ice and dark", () => {
  const c = conditionsFor(win([{ rideFeels: 30, f: { ice: 85 } }], { color: "red", dark: true }));
  assert.ok(has(c, "ice", "dark") && !has(c, "sun"));
  assert.equal(c.summary, "Cold, icy and dark");
});

test("hot: sun and sweat", () => {
  const c = conditionsFor(win([{ rideFeels: 92, feels: 92 }], { color: "yellow" }));
  assert.ok(has(c, "sun", "sweat"));
  assert.equal(c.face, "neutral");
});

test("missing values do not crash or invent weather", () => {
  const c = conditionsFor(win([{ rideFeels: null, feels: null, wind: null, gust: null, precip: null }]));
  assert.deepEqual(c.layers, []);
});

test("a high chance of rain with none forecast says 'maybe rain'", () => {
  const c = conditionsFor(win([{ pop: 80 }], { color: "yellow" }));
  assert.equal(c.summary, "Maybe rain");
});

test("wind drawing follows the numbers", () => {
  const calm = windDrawing(3, 6), breezy = windDrawing(12, 18), gale = windDrawing(28, 45);
  assert.equal(calm.lines, 0);
  assert.equal(calm.lean, 0);
  assert.ok(breezy.speed > calm.speed && gale.speed > breezy.speed);
  assert.ok(gale.lean > breezy.lean && gale.lean <= 14);
  assert.ok(gale.lines > breezy.lines && gale.lines <= 9);
  assert.equal(windDrawing(10, 30).gusty, true);    // gusts far above the steady wind
  assert.equal(windDrawing(20, 26).gusty, false);   // strong but steady
});

test("dressed for the temperature, one item per slot", () => {
  const wear = f => { const o = outfitFor(f); return `${o.top} ${o.legs} ${o.hands} ${o.neck} ${o.head}`; };
  assert.equal(wear(90), "tank shorts none none none");
  assert.equal(wear(80), "tshirt shorts none none none");
  assert.equal(wear(70), "tshirt pants none none none");
  assert.equal(wear(58), "longsleeve pants none none none");
  assert.equal(wear(45), "jacket pants none none none");
  assert.equal(wear(35), "jacket pants gloves scarf none");
  assert.equal(wear(28), "puffer pants gloves scarf earwarmer");
  assert.equal(wear(15), "puffer pants mittens scarf earwarmer");
});

test("rain swaps the top for a rain jacket (not in puffer weather); sun adds sunglasses", () => {
  assert.equal(outfitFor(50, { rain: true }).top, "raincoat");
  assert.equal(outfitFor(20, { rain: true }).top, "puffer");
  assert.equal(outfitFor(80, { sun: true }).sunglasses, true);
  const c = conditionsFor(win([{ rideFeels: 50, precip: 0.05 }]));
  assert.equal(c.outfit.top, "raincoat");
});

test("face colour: blue when cold, red when hot, plain in between", () => {
  assert.equal(conditionsFor(win([{ rideFeels: 20 }])).skin, SKIN.freezing);
  assert.equal(conditionsFor(win([{ rideFeels: 35 }])).skin, SKIN.cool);
  assert.equal(conditionsFor(win([{ rideFeels: 65 }])).skin, null);
  assert.equal(conditionsFor(win([{ rideFeels: 95, feels: 95 }])).skin, SKIN.hot);
});

test("the label also follows the temperature", () => {
  assert.equal(conditionsFor(win([{ rideFeels: 33 }], { color: "green", label: "Pleasant, almost suspicious" })).label, "Crisp but fine");
  assert.equal(conditionsFor(win([{ rideFeels: 60 }], { color: "green", label: "Butter smooth" })).label, "Butter smooth");
  assert.equal(conditionsFor(win([{ rideFeels: 92, feels: 92 }], { color: "yellow", label: "x" })).label, "Sweaty business");
});

test("what to wear, in words", () => {
  assert.equal(wearText(outfitFor(20)), "Winter jacket, long pants, warm mittens, scarf, ear warmer, boots");
  assert.equal(wearText(outfitFor(90, { sun: true })), "Tank top, shorts, sunglasses");
  assert.equal(wearText(outfitFor(55, { rain: true })), "Rain jacket, long pants");
});

test("thunderstorm: lightning in the picture, said first, no sun", () => {
  const c = conditionsFor(win([{ thunder: 1, sunny: true }], { color: "red" }));
  assert.ok(has(c, "storm") && !has(c, "sun"));
  assert.equal(c.summary, "Thunderstorms");
  assert.equal(c.label, "Lightning, stay home");
});

test("rain in the hour before you leave is not drawn (the scoring skips it too)", () => {
  const before = conditionsFor(win([{ precip: 0.05, pop: 80 }, { precip: 0, pop: 10 }]));
  assert.ok(!has(before, "rain"));
  const during = conditionsFor(win([{ precip: 0 }, { precip: 0.05 }], { color: "red" }));
  assert.ok(has(during, "rain"));
});
