// Profiles: everything that differs between transport modes, held as plain data.
// Units: °F, mph, inches (the app asks Open-Meteo for these).
//
// A factor reads one value from the hour (`input`) and turns it into a penalty with `curve`:
// [[value, penalty], ...], values ascending, penalty 0 = fine, 100 = no way, linear in between,
// flat beyond both ends.
//   preceding: true  -> Open-Meteo reports this for the hour before the timestamp (see scoreWindow)
//   onlyIf: "wet"    -> only counts when that derived flag is true
//   group: "rain"    -> factors in a group describe the same thing; only the bigger one counts
//   reason           -> shown when the factor is a real problem; {name:kind} is replaced by the
//                       value, written in the user's units (kinds: temp, speed, rain, pct)
//
// Inputs available: temp, feels, rideFeels, wind, gust, pop, precip, snow, thunder (see scoring.js).

export const BIKE = {
  id: "bike",
  name: "Bike",

  // Wind you make by riding, added to the wind for the wind chill. 0 = use plain feels-like.
  // The cold curve below is written for this riding feels-like (about 5-9°F colder than the app's).
  ridingSpeedMph: 12,

  // Sun on you feels warmer: when it is light out and the sky is mostly clear, add warmthF
  // to the riding feels-like.
  sun: { cloudBelow: 40, warmthF: 4 },

  // "Wet" = more than minInches of rain or snow in the last lookbackHours (drives ice risk).
  wet: { lookbackHours: 6, minInches: 0.005 },

  restWeight: 0.3, // how much the non-worst factors add on top of the worst one
  reasonMin: 20,   // factors at or above this penalty are listed as reasons

  factors: {
    // Tuned 2026-12-06: fine (green) from 3°C/37°F when calm and sunny, or from 5°C/41°F with
    // some wind and cloud; both come out at a riding feels-like of about 32°F.
    // Tuned 2026-12-07: 0°C with no wind is yellow, not red (riding feels-like about 22°F).
    // Red from about 14°F riding feels-like, or earlier when wind or rain add to it.
    // Added 2026-12-12: lightning is always "stay home", whatever else the weather does.
    storm:      { input: "thunder", curve: [[0, 0], [1, 100]], reason: "thunderstorm" },
    cold:       { input: "rideFeels", curve: [[6, 100], [14, 82], [20, 58], [24, 46], [31, 30], [36, 15], [42, 0]],
                  reason: "feels {rideFeels:temp}" },
    // Tuned 2026-12-07: heat counts from 80°F feels-like (88°F was still "pleasant").
    heat:       { input: "feels", curve: [[80, 0], [86, 30], [92, 50], [98, 75], [104, 100]],
                  reason: "feels {feels:temp}" },
    // Tuned 2026-12-06: steady wind annoying from 10 mph, 30 mph is crazy.
    wind:       { input: "wind", curve: [[8, 0], [10, 15], [15, 40], [20, 65], [25, 85], [30, 100]],
                  reason: "wind {wind:speed}" },
    // Gusts run about 1.5x the steady wind, so the same tolerance at about 1.5x the speed.
    gust:       { input: "gust", preceding: true, curve: [[15, 0], [20, 20], [25, 35], [30, 55], [38, 80], [45, 100]],
                  reason: "gusts {gust:speed}" },
    // Amount leads: heavy rain is red whatever the chance says.
    // Tuned 2026-12-07 ("no rain at all"): any real rain is red, from about 0.15 mm (0.006 in)
    // an hour. A trace below 0.08 mm (0.003 in) does not count.
    rain:       { input: "precip", preceding: true, group: "rain",
                  curve: [[0.003, 0], [0.006, 62], [0.02, 72], [0.05, 85], [0.1, 95], [0.2, 100]],
                  reason: "rain {precip:rain}" },
    // Chance alone can only make it yellow, never red.
    rainChance: { input: "pop", preceding: true, group: "rain", curve: [[10, 0], [30, 15], [60, 35], [90, 50], [100, 55]],
                  reason: "{pop:pct}% chance of rain" },
    snow:       { input: "snow", preceding: true, curve: [[0.005, 0], [0.02, 45], [0.1, 70], [0.4, 100]],
                  reason: "snow" },
    ice:        { input: "temp", onlyIf: "wet", curve: [[33, 85], [35, 0]],
                  reason: "ice risk ({temp:temp} after rain or snow)" },
  },

  // Sufferometer bands, checked in order: the first with penalty < below wins.
  // Colour lives next to the label so the two cannot drift apart.
  bands: [
    { below: 15,  color: "green",  label: "Butter smooth" },
    { below: 30,  color: "green",  label: "Pleasant, almost suspicious" },
    { below: 45,  color: "yellow", label: "Character building" },
    { below: 60,  color: "yellow", label: "Questionable life choices" },
    { below: 80,  color: "red",    label: "Absolutely not" },
    { below: 101, color: "red",    label: "Stay home, legend" },
  ],
};

export const PROFILES = { bike: BIKE };
