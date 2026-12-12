import { test } from "node:test";
import assert from "node:assert/strict";
import { cyclistSVG, frameSVG } from "../js/cyclist.js";

const base = { layers: [], face: "smile", wind: 1, color: "green", rider: "woman", label: "Nice" };
const svg = o => cyclistSVG({ ...base, ...o });

test("layers switch their drawing on and off", () => {
  assert.ok(!svg({}).includes("cy-rain"));
  assert.ok(svg({ layers: ["rain"] }).includes("cy-rain"));
  assert.ok(svg({ layers: ["snow"] }).includes("cy-snow"));
  assert.ok(svg({ layers: ["wind"] }).includes("cy-wind"));
  assert.ok(svg({ layers: ["dark"] }).includes("cy-night"));
  assert.ok(!svg({}).includes("cy-night"));
});

test("lite pictures have one frame but the weather still moves; the ride back is mirrored", () => {
  const lite = svg({ lite: true, layers: ["wind"] });
  assert.equal((lite.match(/<image /g) || []).length, 1);
  assert.ok(lite.includes("cy-wind"));
  assert.match(svg({ back: true }), /class="cyclist cy-back"/);
});

test("wind is drawn from the numbers: lines and gust bursts", () => {
  const count = o => (svg({ layers: ["wind"], ...o }).match(/class="cy-wind"/g) || []).length;
  assert.equal(count({ windLines: 2 }), 2);
  assert.equal(count({ windLines: 9 }), 9);
  assert.ok(svg({ layers: ["wind"], gusty: true }).includes("cy-gustline"));
  assert.ok(!svg({ layers: ["wind"], gusty: false }).includes("cy-gustline"));
});

test("wind speed reaches the animation through a CSS variable", () => {
  assert.match(svg({ wind: 2.2 }), /--wind:2\.2/);
});

test("rider: the ponytail is only on the woman", () => {
  assert.ok(svg({ rider: "woman" }).includes("cy-flap"));
  assert.ok(!svg({ rider: "man" }).includes("cy-flap"));
});

test("the label is escaped and used for screen readers", () => {
  assert.match(svg({ label: 'Cold & "windy"' }), /aria-label="Cold &amp; &quot;windy&quot;"/);
});

test("every face and colour renders without undefined bits", () => {
  for (const face of ["smile", "neutral", "grimace"])
    for (const color of ["green", "yellow", "red"])
      assert.ok(!svg({ face, color, layers: ["scarf", "lean", "breath", "sweat", "ice", "sun"] }).includes("undefined"));
});

test("the still drawing is three pre-rendered images; filters never sit in the live SVG", () => {
  const out = svg({ layers: ["rain", "wind"] });
  assert.equal((out.match(/<image /g) || []).length, 3);
  const live = out.replace(/href="[^"]*"/g, "");      // drop the image contents
  assert.ok(!live.includes("filter"));
  assert.ok(live.includes("cy-rain") && live.includes("cy-wind"));
});

test("clothes: each slot draws its own item", () => {
  const fit = { top: "tshirt", legs: "pants", hands: "none", neck: "none", head: "none", sunglasses: false };
  const frame = f => frameSVG({ ...base, outfit: { ...fit, ...f } });
  assert.ok(frame({}).includes("#78a6cf"));                     // shirt colour
  assert.ok(frame({ top: "puffer" }).includes("#e08a3c"));
  assert.ok(frame({ top: "raincoat" }).includes("#f2c94c"));
  assert.ok(frame({ legs: "shorts" }).includes("#4b5d80"));
  assert.ok(!frame({}).includes('rx="4" fill'));                 // no sunglasses
  assert.ok(frame({ sunglasses: true }).includes('rx="4" fill'));
  assert.ok(frame({ hands: "mittens" }).includes('r="8.5"'));
});

test("sweat drops when warm (more when hot) and sparkling ice crystals when freezing", () => {
  const drops = l => (svg({ layers: l }).match(/class="cy-sweat"/g) || []).length;
  assert.equal(drops([]), 0);
  assert.equal(drops(["sweat"]), 2);
  assert.equal(drops(["sweat", "sweatHeavy"]), 4);
  assert.ok(svg({ layers: ["frost"] }).includes("cy-twinkle"));
});

test("storm: a lightning bolt and a flash", () => {
  assert.ok(svg({ layers: ["storm"] }).includes("cy-bolt"));
  assert.ok(!svg({}).includes("cy-bolt"));
});
