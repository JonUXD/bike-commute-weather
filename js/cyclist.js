// The cyclist picture: a pencil-style SVG built from layers. Pure string building (no DOM),
// so it is easy to test. Animations live in css/cyclist.css and only move transform and opacity.
//
// cyclistSVG({ layers, face, wind, color, rider, label })
//   layers: names from conditions.js (scarf, gloves, breath, frost, redNose, wind, lean, rain,
//           puddle, snow, ice, dark, sun, sweat, sweatHeavy, storm)
//   face:   "smile" | "neutral" | "grimace"     wind: animation speed (1 = normal)
//   color:  "green" | "yellow" | "red"          rider: "woman" | "man"
//   label:  text for screen readers
//   back:   true = the ride back (the picture is mirrored, so the cyclist rides the other way)
//   lean:   degrees the rider leans into the wind (default: 10 if the "lean" layer is on, else 0)
//   windLines: how many wind lines (default 6 if the "wind" layer is on)
//   gusty:  true = extra quick gust bursts
//   outfit: { top, legs, hands, neck, head, sunglasses } from conditions.js outfitFor; without
//           it the rider is drawn plain (only the scarf/gloves layers)
//   skin:   face colour (e.g. blue when cold); default paper white
//   lite:   true = no pencil flicker (one frame instead of three); the weather still moves.
//           For the small week pictures.
//
// Speed: the pencil look comes from SVG filters, which are slow to redraw. So everything that
// does not move (colour wash, bike, rider, night) is drawn ONCE into an image, in three slightly
// different wobbles that take turns (the "boil"). Only the moving bits (wind, rain, snow, scarf,
// hair, breath) are live SVG on top, and they never touch a filter.

const INK = "#2b2b2b", PAPER = "#fffdf8", BLUE = "#4a78c2", SCARF = "#c8553d", HAIR = "#5a3b2a";
// Clothes colours. Shorts and pants share one colour; the two shirts share one too.
const CLOTH = { tank: "#e8879f", tshirt: "#78a6cf", longsleeve: "#78a6cf", jacket: "#5f8a6a", puffer: "#e08a3c",
                raincoat: "#f2c94c", pants: "#4b5d80", farPants: "#7f8aa3" };
const WASH = { green: "#bfe0b0", yellow: "#f5dc8c", red: "#f2b6a8" };
const BOIL_SEEDS = [[3, 5], [11, 8], [21, 13]];   // one [wobble, grain] pair per pencil frame

// Lamp position, and the cone of light it throws onto the road ahead.
const LAMP = [208, 184];
const CONE = "M208 184 L326 196 L326 300 L246 300 Z";

// Outlined limb: thick ink stroke with a thinner paper stroke on top.
const limb = (d, outer, inner, ink = INK, fill = PAPER) =>
  `<path d="${d}" stroke="${ink}" stroke-width="${outer}"/><path d="${d}" stroke="${fill}" stroke-width="${inner}"/>`;
const along = ([x1, y1], [x2, y2], t) => `${+(x1 + (x2 - x1) * t).toFixed(1)} ${+(y1 + (y2 - y1) * t).toFixed(1)}`;
const asterisk = (x, y, s = 5) =>
  `<path d="M${x - s} ${y} h${2 * s} M${x - s * .6} ${y - s * .8} l${s * 1.2} ${s * 1.6} M${x + s * .6} ${y - s * .8} l${-s * 1.2} ${s * 1.6}"/>`;
const escAttr = s => String(s).replace(/[&<>"]/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" })[c]);

// Cartoon proportions: big head, small body. The upper body leans around the hip.
const HIP = [140, 168];
// Where things attached to the upper body end up at a 10° lean (rotation offsets); other
// angles scale these, which is close enough for the small angles used.
const LEAN_SHIFT_10 = { scarf: [8, 4], hair: [14, 3], breath: [14, 4] };
const leanOf = o => o.lean ?? (o.layers.includes("lean") ? 10 : 0);
const leanShift = (o, k) => LEAN_SHIFT_10[k].map(v => +(v * leanOf(o) / 10).toFixed(1));
// Where wind lines can go; the first n are used.
const WIND_SPOTS = [[236, 36], [262, 124], [226, 208], [280, 166], [58, 150], [96, 34], [150, 20], [30, 210], [270, 250]];

// ---------- static drawing (gets the pencil filter) ----------
function staticLayers(o) {
  const L = new Set(o.layers), lean = leanOf(o), woman = o.rider !== "man", out = [];
  const fit = o.outfit || { top: "none", legs: "none", neck: L.has("scarf") ? "scarf" : "none",
                            hands: L.has("gloves") ? "gloves" : "none", head: "none" };
  const top = CLOTH[fit.top], puffy = fit.top === "puffer";
  const skin = o.skin || PAPER;
  // Clothes are real shapes: wider than the limb under them, so the skin shows where they end
  // (wrist, ankle, below shorts and t-shirt sleeves). Pants stop above the shoe.
  const legWear = (hip, knee, foot, far) => {
    const line = far ? "#8a8a8a" : INK, fill = far ? CLOTH.farPants : CLOTH.pants;
    if (fit.legs === "pants") return limb(`M${hip.join(" ")} L${knee.join(" ")} L${along(knee, foot, .8)}`, far ? 14 : 16, far ? 10 : 12, line, fill);
    if (fit.legs === "shorts") return limb(`M${hip.join(" ")} L${along(hip, knee, .7)}`, far ? 16 : 18, far ? 12 : 14, line, fill);
    return "";
  };
  const boots = o.outfit && fit.hands !== "none", trainers = o.outfit && !boots;

  // sky
  if (L.has("sun")) {
    out.push(`<circle cx="270" cy="66" r="16" fill="#f6c86b"/>`);
    out.push(`<path d="${[...Array(10)].map((_, i) => {
      const a = i * Math.PI / 5, c = Math.cos(a), s = Math.sin(a);
      return `M${(270 + 22 * c).toFixed(1)} ${(66 + 22 * s).toFixed(1)} L${(270 + 31 * c).toFixed(1)} ${(66 + 31 * s).toFixed(1)}`;
    }).join(" ")}" stroke-width="1.8"/>`);
    if (!L.has("sweat")) out.push(`<path d="M42 70 q6 -6 12 0 q6 -6 12 0 M80 50 q4 -4 8 0 q4 -4 8 0" stroke-width="1.8"/>`);
  }

  // ground
  out.push(`<path d="M20 280 C80 279 120 281 160 279 S260 280 300 279"/>`);
  if (L.has("puddle")) {
    out.push(`<ellipse cx="222" cy="284" rx="48" ry="5" stroke="${BLUE}" fill="rgba(74,120,194,.25)"/>`);
    out.push(`<path d="M184 276 l-8 -8 M191 274 l-4 -10 M254 274 l6 -9 M260 276 l9 -6" stroke="${BLUE}" stroke-width="1.8"/>`);
  }
  if (L.has("ice")) {   // a slippery patch under the wheels
    out.push(`<path d="M30 282 C80 274 130 288 170 280 S250 274 296 282 C250 294 110 296 30 282 Z"
      fill="#9fd0f5" stroke="${BLUE}" stroke-width="2"/>`);
    out.push(`<path d="M70 284 l22 -3 M150 286 l26 -4 M236 284 l18 -2" stroke="#fff" stroke-width="2.4"/>`);   // shine
    out.push(`<path d="M44 266 l-16 0 M40 256 l-12 -4 M288 266 l14 0 M292 256 l10 -4" stroke="${BLUE}" stroke-width="2"/>`); // slip marks
  }

  // far leg (behind the bike)
  out.push(limb("M140 168 L176 197 L141 230", 9, 5, "#8a8a8a") + legWear([140, 168], [176, 197], [141, 230], true));
  out.push(`<path d="M132 232 l20 1 l-18 5 Z" fill="#8a8a8a" stroke="#8a8a8a"/>`);

  // bike: simple commuter (mudguards, upright bars), few lines so it reads small
  out.push(`<g stroke-width="3">
    <circle cx="92" cy="242" r="38"/><circle cx="92" cy="242" r="3" fill="${INK}"/>
    <circle cx="222" cy="242" r="38"/><circle cx="222" cy="242" r="3" fill="${INK}"/>
    <path d="M49 234 A44 44 0 0 1 126 214 M188 214 A44 44 0 0 1 265 234"/>
    <path d="M92 242 L150 244 L138 172 M92 242 L140 186 L200 180 M150 244 L203 196 M200 178 L204 198
             M204 198 Q210 222 222 242 M200 178 L198 164 M198 164 C210 160 214 166 206 170"/>
    <circle cx="150" cy="244" r="10"/>
    <path d="M150 244 L139 232 M150 244 L161 256"/>
  </g>`);
  out.push(`<path d="M122 172 C130 166 144 166 152 172" stroke-width="5"/>`);                                  // saddle
  out.push(`<rect x="46" y="226" width="8" height="6" rx="1.5" fill="${L.has("dark") ? "#e04b3a" : PAPER}"/>`);  // rear light
  out.push(`<circle cx="208" cy="184" r="4.5" fill="${L.has("dark") ? "#ffe680" : PAPER}"/>`);                  // front lamp


  // near leg
  out.push(limb("M144 166 L169 205 L161 252", 10, 5.5) + legWear([144, 166], [169, 205], [161, 252], false));
  out.push(boots ? `<path d="M152 234 L168 236 L169 249 Q179 250 180 258 L151 260 Z" fill="#6b4a32" stroke-width="2.2"/>`
    : trainers ? `<path d="M150 254 Q163 245 178 255 L151 260 Z" fill="${PAPER}" stroke-width="2.2"/><path d="M152 258 h25" stroke-width="2"/>`
    : `<path d="M152 254 Q164 247 176 256 L153 259 Z" fill="${INK}"/>`);

  // upper body: one group so it can lean into the wind around the hip
  const face = o.face || "neutral";
  const eyes = {
    smile:   `<circle cx="187" cy="88" r="3" fill="${INK}"/><circle cx="201" cy="87" r="3" fill="${INK}"/>`,
    neutral: `<circle cx="187" cy="89" r="3" fill="${INK}"/><circle cx="201" cy="88" r="3" fill="${INK}"/>
              <path d="M181 78 L191 81 M197 79 L207 77" stroke-width="2"/>`,
    grimace: `<path d="M182 84 l7 4 l-7 4 M206 83 l-7 4 l7 4" stroke-width="2.2"/>`,
  }[face];
  const mouth = {
    smile:   `<path d="M183 99 Q194 112 205 98" stroke-width="2.4"/><path d="M181 97 l3 3 M207 96 l-3 3" stroke-width="1.8"/>`,
    neutral: `<path d="M186 103 q4 -3 8 0 t8 0" stroke-width="2"/>`,
    grimace: `<path d="M184 98 h20 v8 h-20 Z" fill="${PAPER}" stroke-width="2"/><path d="M189 98 v8 M194 98 v8 M199 98 v8 M184 102 h20" stroke-width="1.2"/>`,
  }[face];
  const lashes = woman && face !== "grimace" && !fit.sunglasses
    ? `<path d="M185 84 l-2 -3 M188 83 l0 -3 M199 83 l-1 -3 M202 83 l1 -3" stroke-width="1.4"/>` : "";
  const nose = L.has("redNose")
    ? `<circle cx="210" cy="94" r="5" fill="#e07a6a"/>`
    : `<path d="M207 91 q6 3 0 7" stroke-width="2"/>`;
  const cheek = L.has("redNose") || L.has("sweat") ? `<circle cx="196" cy="99" r="4.5" fill="#e07a6a" opacity=".5" stroke="none"/>` : "";
  const sideHair = woman
    ? `<path d="M150 84 C150 96 154 104 160 108" stroke="${HAIR}" stroke-width="5"/><path d="M196 75 q8 4 14 0" stroke="${HAIR}" stroke-width="4"/>`
    : `<path d="M151 76 l3 18" stroke="${HAIR}" stroke-width="5"/>`;
  out.push(`<g transform="rotate(${lean} ${HIP[0]} ${HIP[1]})">
    ${puffy
      ? `<path d="M124 178 C114 146 132 116 158 108 L186 114 C192 142 182 164 170 178 Z" fill="${top}"/>
         <path d="M126 134 C146 131 168 131 188 129 M124 156 C144 153 166 153 184 151" stroke-width="1.6"/>
         <path d="M147 170 C152 160 151 150 150 140" stroke-width="1.4"/>`
      : top
      ? `<path d="M127 177 C121 146 137 120 158 112 L181 116 C185 142 176 163 166 177 Z" fill="${top}"/>
         <path d="M129 170 C142 174 154 174 166 171" stroke-width="1.6"/>`
      : `<path d="M130 174 C126 146 140 124 158 116 L178 120 C180 142 172 160 162 174 Z" fill="${PAPER}"/>
         <path d="M150 140 l12 -2" stroke-width="1.4"/>`}
    ${fit.top === "tank" ? `<path d="M156 113 Q166 130 180 117 Z" fill="${skin}" stroke-width="1.8"/>` : ""}
    ${fit.top === "jacket" || fit.top === "raincoat"
      ? `<path d="M168 120 C170 140 166 160 158 176" stroke-width="1.8"/>
         <path d="M155 112 L163 125 L168 116 Z M169 116 L173 127 L181 118 Z" fill="${top}" stroke-width="2"/>
         <path d="M140 150 l13 -1" stroke-width="1.6"/>` : ""}
    <circle cx="180" cy="84" r="30" fill="${skin}"/>
    ${sideHair}
    ${fit.head === "earwarmer" ? `<path d="M160 70 C152 80 152 92 160 100" stroke="${INK}" stroke-width="12"/>
                                  <path d="M160 70 C152 80 152 92 160 100" stroke="${SCARF}" stroke-width="8"/>` : ""}
    ${eyes}${lashes}${nose}${mouth}${cheek}
    ${fit.sunglasses ? `<rect x="180" y="82" width="14" height="10" rx="4" fill="${INK}"/>
                        <rect x="196" y="81" width="13" height="10" rx="4" fill="${INK}"/><path d="M194 86 h2 M180 86 l-12 -4" stroke-width="2"/>` : ""}
    <path d="M147 72 C144 40 200 30 213 64 C214 70 211 73 206 73 Z" fill="${PAPER}" stroke-width="2.8"/>
    <path d="M163 50 L168 60 M181 43 L182 54 M198 47 L196 57" stroke-width="1.8"/>
    ${fit.neck !== "none" ? `<path d="M152 110 C162 118 176 118 186 108 L188 117 C178 127 160 127 150 119 Z" fill="${SCARF}"/>` : ""}
  </g>`);

  // arm (outside the lean group so the hand stays on the bar)
  // shoulder and elbow move from upright (0°) towards their 10° lean positions
  const t = lean / 10, mix = (a, b) => +(a + (b - a) * t).toFixed(1);
  const [sx, sy, ex, ey] = [mix(166, 173), mix(128, 133), mix(176, 184), mix(152, 155)];
  const hand = [206, 169];
  out.push(limb(`M${sx} ${sy} L${ex} ${ey} L${hand.join(" ")}`, 9, 4.5, INK, skin));
  if (fit.top === "tshirt") out.push(limb(`M${sx} ${sy} L${along([sx, sy], [ex, ey], .55)}`, 17, 13, INK, top));
  else if (top && fit.top !== "tank") {   // long sleeves end at the wrist
    const w = puffy ? [20, 16] : [15, 11];
    out.push(limb(`M${sx} ${sy} L${ex} ${ey} L${along([ex, ey], hand, .72)}`, w[0], w[1], INK, top));
  }
  out.push({
    gloves:  `<circle cx="207" cy="169" r="6.5" fill="${INK}"/>`,
    mittens: `<circle cx="207" cy="169" r="8.5" fill="${SCARF}" stroke-width="2.2"/>`,
  }[fit.hands] || `<circle cx="207" cy="169" r="4.5" fill="${skin}"/>`);

  return out.join("\n");
}

// ---------- animated layers (no filter, only transform + opacity move) ----------
function animatedLayers(o) {
  const L = new Set(o.layers), out = [];
  const shift = k => leanShift(o, k).join(" ");
  // These sit on top of the night tint, so at night they get pre-darkened colours to match.
  const dark = L.has("dark"), hair = dark ? "#4e3530" : HAIR, scarf = dark ? "#a34c40" : SCARF;
  if (o.rider !== "man") {   // ponytail out the back of the helmet, flaps faster with wind
    out.push(`<g transform="translate(${shift("hair")})"><path class="cy-flap"
      d="M151 76 C136 72 124 80 112 92 C122 92 136 90 151 86 Z" fill="${hair}" stroke="${INK}" stroke-width="2"
      stroke-linejoin="round"/></g>`);
  }
  if (L.has("scarf")) {
    out.push(`<g transform="translate(${shift("scarf")})"><path class="cy-flap"
      d="M154 112 C140 108 128 114 110 108 L106 118 C124 124 140 120 154 120 Z M126 113 L124 120 M138 112 L137 120"
      fill="${scarf}" stroke="${INK}" stroke-width="2" stroke-linejoin="round"/></g>`);
  }
  if (L.has("wind")) {
    const lines = WIND_SPOTS.slice(0, o.windLines ?? 6);
    out.push(lines.map(([x, y], i) => `<g transform="translate(${x} ${y})"><path class="cy-wind"
      style="animation-delay:${(-i * .3).toFixed(1)}s" d="M0 0 c10 -6 20 6 30 0 s20 -6 30 0" stroke="${INK}"
      stroke-width="2.2" fill="none" stroke-linecap="round"/></g>`).join(""));
  }
  if (L.has("wind") && o.gusty) {   // gusts: a few thick, quick strokes that come and go
    out.push([[250, 80], [214, 150], [272, 196]].map(([x, y], i) => `<g transform="translate(${x} ${y})"><path
      class="cy-gustline" style="animation-delay:${(-i * .45).toFixed(2)}s" d="M0 0 c14 -8 28 8 42 0 s28 -8 42 0"
      stroke="${INK}" stroke-width="3.2" fill="none" stroke-linecap="round"/></g>`).join(""));
  }
  if (L.has("storm")) {   // a lightning bolt, and the whole picture flashes now and then
    out.push(`<rect class="cy-flash" width="320" height="320" fill="#fff"/>`);
    out.push(`<path class="cy-bolt" d="M276 16 L248 70 L270 70 L252 116 L302 56 L278 56 L296 16 Z"
      fill="#f7d44c" stroke="${INK}" stroke-width="2.6" stroke-linejoin="round"/>`);
  }
  if (L.has("sweat")) {   // big drops running down the face; more of them when it is hot
    const drops = [[152, 78], [214, 74], [146, 100], [220, 100]].slice(0, L.has("sweatHeavy") ? 4 : 2);
    out.push(`<g transform="translate(${shift("breath")})">` + drops.map(([x, y], i) => `<path class="cy-sweat"
      style="animation-delay:${(-i * .55).toFixed(2)}s" d="M${x} ${y} q-10 15 0 19 q10 -4 0 -19 Z"
      fill="#cfe3f7" stroke="${BLUE}" stroke-width="2"/>`).join("") + `</g>`);
  }
  if (L.has("frost")) {   // big ice crystals on and around the bike, sparkling
    const star = (x, y, s) => `M${x - s} ${y} h${2 * s} M${x} ${y - s} v${2 * s} M${x - s * .7} ${y - s * .7} l${s * 1.4} ${s * 1.4} M${x + s * .7} ${y - s * .7} l${-s * 1.4} ${s * 1.4}`;
    out.push([[120, 208, 10], [182, 186, 8], [58, 252, 11], [246, 224, 10], [106, 264, 8], [30, 200, 9], [292, 262, 11], [40, 120, 8], [270, 40, 9]]
      .map(([x, y, s], i) => `<path class="cy-twinkle" style="animation-delay:${(-i * .37).toFixed(2)}s" d="${star(x, y, s)}"
        stroke="${BLUE}" stroke-width="2.6" stroke-linecap="round" fill="none"/>`).join(""));
  }
  if (L.has("breath")) {
    out.push(`<g transform="translate(${shift("breath")})">` + ["", " cy-d2"].map(c => `<ellipse class="cy-breath${c}"
      cx="218" cy="102" rx="8" ry="5" fill="rgba(74,120,194,.15)" stroke="${BLUE}" stroke-width="1.6"/>`).join("") + `</g>`);
  }
  if (L.has("rain")) {
    let d = "";
    for (let i = 0; i < 46; i++) {
      const x = (i * 53) % 340 - 10, y = (i * 97) % 320;
      d += `M${x} ${y} l-4 12 M${x} ${y - 320} l-4 12 `;   // drawn twice, 320px apart, so the loop is seamless
    }
    out.push(`<path class="cy-rain" d="${d}" stroke="${BLUE}" stroke-width="1.8" stroke-linecap="round"/>`);
  }
  if (L.has("snow")) {
    let flakes = "";
    for (let i = 0; i < 30; i++) {
      const x = (i * 71) % 330, y = (i * 113) % 320, r = 3 + (i % 3) * 1.1;
      for (const dy of [0, -320]) flakes += `<circle cx="${x}" cy="${y + dy}" r="${r.toFixed(1)}"/>`;
    }
    out.push(`<g class="cy-snow" fill="#fff" stroke="#5b6b88" stroke-width="1.5">${flakes}</g>`);
  }
  return out.join("\n");
}

// Night: tint the whole scene dark blue, except a cone of lamp light on the road ahead.
// Moon and stars go on top of the tint so they stay bright.
function night() {
  return `
  <rect width="320" height="320" fill="#1d3466" opacity=".17" mask="url(#cy-night)"/>
  <path d="${CONE}" fill="url(#cy-cone)"/>
  <circle cx="${LAMP[0]}" cy="${LAMP[1]}" r="16" fill="url(#cy-glow)"/>
  <circle cx="50" cy="229" r="9" fill="#e04b3a" opacity=".35"/>
  <g filter="url(#cy-pencil)" fill="none" stroke="${INK}" stroke-width="1.6" stroke-linecap="round">
    <path d="M58 38 a24 24 0 1 0 18 40 a19 19 0 1 1 -18 -40 Z" fill="#f6e7a6" stroke-width="2.4"/>
    <g stroke="#c99a2e" stroke-width="2">${[[112,36],[250,30],[292,66],[36,128],[270,110]].map(([x, y]) => asterisk(x, y, 3)).join("")}</g>
  </g>`;
}

// One complete, self-contained still frame (its own filters), as an SVG document string.
export function frameSVG(o, seed = BOIL_SEEDS[0]) {
  const [w, g] = seed, dark = o.layers.includes("dark");
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 320 320" width="320" height="320"><defs>
    <filter id="cy-pencil" filterUnits="userSpaceOnUse" x="0" y="0" width="320" height="320">
      <feTurbulence type="fractalNoise" baseFrequency="0.035" numOctaves="2" seed="${w}" result="n"/>
      <feDisplacementMap in="SourceGraphic" in2="n" scale="3.2" xChannelSelector="R" yChannelSelector="G" result="d"/>
      <feTurbulence type="fractalNoise" baseFrequency="0.9" seed="${g}" result="g"/>
      <feColorMatrix in="g" type="matrix" values="0 0 0 0 0  0 0 0 0 0  0 0 0 0 0  0 0 0 2.4 0.3" result="ga"/>
      <feComposite in="d" in2="ga" operator="in"/>
    </filter>
    <filter id="cy-rough" filterUnits="userSpaceOnUse" x="0" y="0" width="320" height="320">
      <feTurbulence type="fractalNoise" baseFrequency="0.02" numOctaves="3" seed="2" result="n"/>
      <feDisplacementMap in="SourceGraphic" in2="n" scale="12" xChannelSelector="R" yChannelSelector="G"/>
    </filter>
    <clipPath id="cy-card"><rect x="14" y="14" width="292" height="292" rx="18"/></clipPath>
    ${dark ? `
    <linearGradient id="cy-cone-mask" x1="0" x2="1"><stop offset="0" stop-color="#000"/><stop offset="1" stop-color="#fff"/></linearGradient>
    <mask id="cy-night"><rect width="320" height="320" fill="#fff"/><path d="${CONE}" fill="url(#cy-cone-mask)"/></mask>
    <linearGradient id="cy-cone" x1="0" x2="1"><stop offset="0" stop-color="#ffe680" stop-opacity=".75"/><stop offset="1" stop-color="#ffe680" stop-opacity="0"/></linearGradient>
    <radialGradient id="cy-glow"><stop offset="0" stop-color="#fff6c4"/><stop offset="1" stop-color="#ffe680" stop-opacity="0"/></radialGradient>` : ""}
  </defs>
  <rect width="320" height="320" rx="14" fill="${PAPER}"/>
  <rect x="14" y="14" width="292" height="292" rx="18" fill="${WASH[o.color] || WASH.yellow}" opacity=".85" filter="url(#cy-rough)"/>
  <g clip-path="url(#cy-card)">
    <g filter="url(#cy-pencil)" fill="none" stroke="${INK}" stroke-width="2.6" stroke-linecap="round" stroke-linejoin="round">
      ${staticLayers(o)}
    </g>
    ${dark ? night() : ""}
  </g>
</svg>`;
}

const asImage = svg => "data:image/svg+xml;charset=utf-8," + encodeURIComponent(svg);

export function cyclistSVG(o) {
  const seeds = o.lite ? BOIL_SEEDS.slice(0, 1) : BOIL_SEEDS;
  const frames = seeds.map((seed, i) =>
    `<image class="cy-boil cy-f${i}" width="320" height="320" href="${asImage(frameSVG(o, seed))}"/>`).join("");
  // The nested <svg> clips the moving bits to the picture's square.
  const cls = ["cyclist", o.back ? "cy-back" : ""].filter(Boolean).join(" ");
  return `<svg class="${cls}" viewBox="0 0 320 320" role="img" aria-label="${escAttr(o.label || "")}"
      style="--wind:${o.wind || 1}">
    ${frames}
    <svg x="14" y="14" width="292" height="292" viewBox="14 14 292 292">${animatedLayers(o)}</svg>
  </svg>`;
}
