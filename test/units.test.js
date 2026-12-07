import { test } from "node:test";
import assert from "node:assert/strict";
import { tempNum, speedNum, rainNum, fmt, compass } from "../js/units.js";

test("temperature: °F as is, °C converted, no '-0'", () => {
  assert.equal(tempNum(62, "imperial"), "62");
  assert.equal(tempNum(32, "metric"), "0");
  assert.equal(tempNum(31.5, "metric"), "0");
  assert.equal(tempNum(23, "metric"), "-5");
  assert.equal(tempNum(null, "metric"), "–");
});

test("wind and rain", () => {
  assert.equal(speedNum(31, "imperial"), "31");
  assert.equal(speedNum(31, "metric"), "50");
  assert.equal(rainNum(0.05, "imperial"), "0.05");
  assert.equal(rainNum(0.05, "metric"), "1.3");
});

test("with units", () => {
  assert.equal(fmt.temp(23, "imperial"), "23°F");
  assert.equal(fmt.temp(23, "metric"), "-5°C");
  assert.equal(fmt.speed(31, "metric"), "50 km/h");
  assert.equal(fmt.rain(0.3, "imperial"), "0.30 in/h");
});

test("compass points", () => {
  assert.equal(compass(0), "N");
  assert.equal(compass(225), "SW");
  assert.equal(compass(350), "N");
  assert.equal(compass(null), "");
});
