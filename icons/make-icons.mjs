// Makes icons/icon.svg from the app's own drawing (a neutral rider, no ponytail, on green).
// Run: node icons/make-icons.mjs, then make the PNGs with Chrome (see the README, "Icons").
import { frameSVG } from "../js/cyclist.js";
import { writeFileSync } from "node:fs";

const outfit = { top: "tshirt", legs: "pants", hands: "none", neck: "none", head: "none", sunglasses: false };
const svg = frameSVG({ layers: [], face: "smile", wind: 1, color: "green", rider: "man", outfit })
  .replace('viewBox="0 0 320 320" width="320" height="320"', 'viewBox="22 22 276 276"');   // crop to the green
writeFileSync(new URL("./icon.svg", import.meta.url), svg);
