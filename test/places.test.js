import { test } from "node:test";
import assert from "node:assert/strict";
import { searchUrl, placeLabel, toPlace, reverseUrl, reverseLabel, esc, ipUrl, placeFromIp, shortPlace } from "../js/places.js";

test("search URL trims the query and asks for English JSON", () => {
  const u = new URL(searchUrl("  Springfield "));
  assert.equal(u.host, "geocoding-api.open-meteo.com");
  assert.equal(u.searchParams.get("name"), "Springfield");
  assert.equal(u.searchParams.get("language"), "en");
  assert.equal(u.searchParams.get("count"), "8");
});

test("place label tells two Springfields apart", () => {
  assert.equal(placeLabel({ name: "Springfield", admin1: "Illinois", country: "United States" }),
    "Springfield, Illinois, United States");
  assert.equal(placeLabel({ name: "Springfield", admin1: "Missouri", country: "United States" }),
    "Springfield, Missouri, United States");
});

test("place label keeps 'New York, New York' and skips missing parts", () => {
  assert.equal(placeLabel({ name: "New York", admin1: "New York", country: "United States" }),
    "New York, New York, United States");
  assert.equal(placeLabel({ name: "Monaco", country: "Monaco" }), "Monaco");
});

test("toPlace keeps coordinates and label", () => {
  assert.deepEqual(toPlace({ name: "Bilbao", admin1: "Basque Country", country: "Spain", latitude: 43.26, longitude: -2.93 }),
    { lat: 43.26, lon: -2.93, place: "Bilbao, Basque Country, Spain" });
});

test("reverse geocoding: URL and label", () => {
  const u = new URL(reverseUrl(40.71, -74.01));
  assert.equal(u.searchParams.get("latitude"), "40.71");
  assert.equal(reverseLabel({ city: "New York", principalSubdivision: "New York", countryName: "United States of America" }),
    "New York, United States of America");
  assert.equal(reverseLabel({ city: "", locality: "Brooklyn", principalSubdivision: "New York", countryName: "USA" }),
    "Brooklyn, New York, USA");
});

test("esc makes API text safe to put in HTML", () => {
  assert.equal(esc(`<img src=x onerror="alert(1)">`), "&lt;img src=x onerror=&quot;alert(1)&quot;&gt;");
});

test("first visit: the place guessed from the connection", () => {
  assert.ok(!new URL(ipUrl()).searchParams.has("latitude"));   // no coordinates = guess from the connection
  assert.deepEqual(placeFromIp({ latitude: 40.790000915, longitude: -73.919998169, city: "New York City",
    principalSubdivision: "New York", countryName: "United States of America" }),
    { lat: 40.79, lon: -73.92, place: "New York City, New York, United States of America" });
  assert.equal(placeFromIp({ city: "Nowhere" }), null);     // no coordinates
  assert.equal(placeFromIp(null), null);
});

test("short place name for the summary line", () => {
  assert.equal(shortPlace("New York City, New York, United States of America"), "New York City");
  assert.equal(shortPlace("Monaco"), "Monaco");
});
