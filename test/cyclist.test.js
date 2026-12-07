import { test } from "node:test";
import assert from "node:assert/strict";
import { cyclistSVG } from "../js/cyclist.js";

const base = { layers: [], face: "smile", wind: 1, color: "green", rider: "woman", label: "Nice" };
const svg = o => cyclistSVG({ ...base, ...o });

test("layers switch their drawing on and off", () => {
  assert.ok(!svg({}).includes("cy-rain"));
  assert.ok(svg({ layers: ["rain"] }).includes("cy-rain"));
  assert.ok(svg({ layers: ["snow"] }).includes("cy-snow"));
  assert.ok(svg({ layers: ["wind"] }).includes("cy-wind"));
  assert.ok(svg({ layers: ["dark"] }).includes("cy-beam"));
  assert.ok(!svg({}).includes("cy-beam"));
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
