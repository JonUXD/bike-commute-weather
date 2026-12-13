# Commutement: bike commute weather

(First called "Sufferometer", after the 0-100 score it showed; renamed 2026-12-13.)

## The problem
I bike to work in New York and check the weather the night before. I have to look at hourly
conditions, wind, rain and temperature and make a guess. It is a pain.

## The idea
A web page that knows my commute windows (to work about 7-8am, back about 5-8pm) and shows
each ride as a hand-drawn cyclist dressed for the weather: green / yellow / red backdrop, the
temperature, a face that smiles or grimaces, and the weather (wind, rain, snow, ice, sun,
lightning, night) drawn in. On a laptop the whole week is a calendar (days across, going on
top, coming back below); on a phone the next two rides are big and the rest of the week follows.
Tap a picture to flip it to the numbers.

## How it decides
- Each ride is judged by its worst hour, not the average. One bad hour ruins a ride.
- The biggest problem dominates; the others add a little on top (the "Sufferometer", 0 = butter
  smooth, 100 = stay home; only the colour and the face show it).
- My limits (tuned December 2026): no rain at all (any real rain is red), thunderstorms always
  red, wind annoying from 10 mph, fine from 3°C when calm and sunny or 5°C otherwise, 0°C with
  no wind is yellow, heat counts from 80°F feels-like. The cold is judged by a "riding feels-
  like" that includes the wind of riding at 12 mph.
- The clothes come from the coldest riding feels-like (tank top up to a winter jacket, ear
  warmer and mittens); rain swaps in a rain jacket.
- Tuning: `scenarios.html` runs about 40 made-up rides through the real scoring and drawing.

## Decisions
- Web page, frontend only, no backend, no accounts, no API keys, no tracking.
- Weather and place search: Open-Meteo (free for non-commercial use, CC BY 4.0 attribution).
- Settings are set once: the header shows them as one summary line ("New York City · 7-9am &
  5-7pm · °F"); clicking it opens one panel with place, ride times, rider and units. On the very
  first visit the city is guessed from the internet connection (BigDataCloud, no permission
  popup; New York if that fails), with rides at 7-9am and 5-7pm.
- Settings and the last forecast live in the browser (localStorage). A service worker makes the
  page work offline and makes sure an update never mixes new and old files.

## Credits and small print
- Weather: [Open-Meteo.com](https://open-meteo.com/), [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/).
- Place search: [GeoNames](https://www.geonames.org/) via Open-Meteo (CC BY 4.0).
- Place names and the first-visit location guess (from the internet connection):
  [BigDataCloud](https://www.bigdatacloud.com/).
- The page shows a one-line credit for these at the bottom (the licences ask for it where the data
  is shown); everything else lives here.
- Forecasts are guesses, and this is a vibe check, not a safety guarantee.

## Run it
- Page: `npm start` (or `python3 -m http.server 8000`) in this folder, then open
  http://localhost:8000. ES modules do not load from `file://`; localhost also lets "Use my
  location" and the service worker work.
- Tests: `npm test` / `node --test` (Node 20+, nothing to install).
- Code map (all in `js/`):
  - `scoring.js` the engine, `profiles.js` the bike profile (factors, curves, labels) as data
  - `conditions.js` from a scored ride to the picture: layers, face, clothes, labels
  - `cyclist.js` the drawing (SVG), animations in `css/cyclist.css`
  - `view.js` which rides and days to show, `cards.js` the cards and calendar as HTML
  - `forecast.js` Open-Meteo request + last forecast, `places.js` place search, `units.js` °F/°C
  - `app.js` the page wiring (buttons, search, settings); `sw.js` the service worker
- Icons: `node icons/make-icons.mjs` draws `icons/icon.svg` from the app's own rider; the PNGs
  (512, 192, 180 for iPhone) are Chrome screenshots of it at 512 px, scaled down with `sips -z`.

## Live site
https://commutement.vercel.app (Vercel, updates on every push to main; moved from GitHub Pages
2026-12-13). Scenarios page: https://commutement.vercel.app/scenarios.html

## Roadmap (agreed 2026-12-09, after the audit)
Each phase is one or two sessions. Test locally, push after a look.

**1. Reliable** (safety and things that can break) - done 2026-12-12
- Thunderstorms (Open-Meteo `weather_code` 95-99) are always red, with lightning in the picture.
- Updates never break the live page: versioned file names, so a new page never runs old cached code.
- Keep the last forecast in the browser; show it with "as of ..." when offline or the fetch fails.
- Move the page code out of `index.html` into a tested `js/app.js`.
- Grey text on the weekend shading up to the contrast standard (4.5:1); README brought up to date.

**2. Install it like an app** (phone home screen) - done 2026-12-13
- No app store or developer account: iPhone Safari > Share > Add to Home Screen; Android Chrome >
  Install app. Opens full screen with its own icon; offline already works (service worker).
- Renamed to Commutement. Icon: the app's own rider on the bike, neutral (no ponytail).

**3. Small polish**
- Link to the scenarios page. (Man / woman switch: done, in the settings panel.)
- Drop "· weekend" (the shading says it); sunglasses only in warm weather.

**4. Better forecast, nothing new on screen**
- Use the 15-minute forecast (North America, next ~3 days) to judge ride windows more precisely.
- Air quality (US AQI) as a number on the back of the card.

**5. Wind direction (optional setting)**
- "Going is roughly: N / NE / ... / W" (8 choices), coming back is the opposite. Headwind counts
  more, tailwind less; the wind lines and lean follow it. Empty = works as now. No routes.

**6. More commuters**
- Walking, then scooter, then maybe motorbike (see "Other transport modes" below).

**Parked** (maybe later)
- Evening reminder: personal only (GitHub scheduled job + ntfy push to the phone); cannot serve
  every location without a server.
- Wet roads after rain, snow still on the ground (`snow_depth`).
- "How was it?" ride log: only possible in the browser (one device, no database).

**Dropped**
- "Leave 20 minutes earlier" message (15-minute data is used quietly instead, phase 4).
- "Best day this week" star.

## Factors
Riding feels-like (cold), feels-like (heat), steady wind, gusts, rain amount and chance, snow,
ice risk (near freezing after rain or snow), thunderstorms. Darkness is shown (moon, bike
lights) but does not change the verdict.

The sections below are the original plan from December 2026, kept for the reasoning behind it.

## Default view: show only what matters right now
The page opens on one or two "situations" (a commute window), not a week of cards.
- Before the evening ride is over: show today. Morning window while it is still ahead or
  happening, then only the evening window once the morning is past.
- After the evening window ends: show tomorrow (morning + evening).
- One tap to switch to another day (tomorrow is always one tap away, plus the next few days,
  with later days marked as rough guesses).

## The cyclist picture (the main thing you see)
Each situation is a hand-drawn style picture of a cyclist wearing and feeling the conditions,
with the Sufferometer number and funny label as the caption, and the green / yellow / red as the
backdrop. Examples:
- Cold: scarf, hat, gloves, cold blue palette. Freezing: frost on the bike, breath puffs.
- Windy: animated wind lines, scarf and hair flying, cyclist leaning into it.
- Rain / snow: animated drops or flakes, jacket on. Ice: a slippery patch under the wheel.
- Too hot: sun, sweat drops, flushed, warm orange palette.
- Dark (the ride home in winter): moon and a bike light glow.
- Face and posture follow the verdict: smiling when green, grimacing when red.

How to avoid drawing every combination: build the cyclist as stacked SVG layers (base cyclist
plus separate layers for scarf, hat, rain, wind, sweat, snow, ice, dark). The conditions pick
which layers are on, so a cold + windy + rainy ride is just three layers switched on. Animate
with CSS, respect reduced-motion, and give everything a slight wobble so it looks hand-drawn.

Rough condition buckets to start with (tune later): feels-like temp = freezing / cold / cool /
nice / warm / hot, wind (gusts) = calm / breezy / windy / gale, rain = none / light / heavy,
plus snow, ice and dark flags.

## Details on tap
Tap the picture to flip to the real numbers for that window (worst hour highlighted, other
hours below): temperature and feels-like, wind speed + gusts + direction, humidity, rain chance
and amount, snow, sunrise / sunset. Needs humidity added to the data fetched (the v0 draft
does not fetch it yet).

## How to build the picture (decision)
- Inline SVG (not an `<img>`, or page CSS cannot reach the layers), one group per layer, CSS animations.
- Animate only transform and opacity (smooth, GPU). Set `transform-box: fill-box` so scarves and
  hair pivot from their own centre instead of the SVG corner.
- Drive it with CSS variables: JS sets e.g. `--wind: 0.7` and the flap speed scales with it; the
  temperature picks a colour palette. Buckets (cold / windy / rainy) toggle layers on and off.
- Hand-drawn look: a static wobble filter (feTurbulence + feDisplacementMap) on the outlines.
  Do not animate filters on phones, they are heavy. At most swap between 2 or 3 versions a few
  times a second.
- Add `prefers-reduced-motion` support and a text caption ("Cold and windy") so the picture is
  never the only information.
- Skip: SMIL (not off the main thread, can stutter), Lottie (a fixed timeline, bad fit for
  combinable layers), canvas / WebGL (overkill).
- Maybe later: GSAP (free now, MorphSVG can morph a smile into a grimace) or Rive (a rigged
  character with a state machine, but needs its own editor and runtime, and Claude cannot
  author the files).

## Location: search or detect
- Default to New York so it works with zero setup.
- Search box: type a place, pick from a dropdown, saved in the browser. Show "City, State,
  Country" in each row so two Springfields are not confused.
- "Use my location" button: only after a tap (browsers want a user gesture), then turn the
  coordinates into a city name. If it is denied or fails, fall back to the search box.
- Later: save a few places (home, work, gym) and switch between them.

## Data sources (APIs)
All free and without an API key, which suits a static page with no backend.
- Weather forecast: Open-Meteo forecast API. Hourly, several days ahead. Free for
  non-commercial use under 10,000 calls a day, with CC BY 4.0 attribution. Already used in the draft.
  Extra variables to add: relative humidity, dew point, visibility, weather code (thunderstorms),
  sunrise / sunset, UV index.
- Place search (dropdown): Open-Meteo Geocoding API, `geocoding-api.open-meteo.com/v1/search`
  with `name`, `count` and `language`. Returns latitude, longitude, timezone, region, country,
  population, elevation and postcodes. One character returns nothing, 2 characters match exact
  names only, 3 or more do fuzzy matching, so start searching at 3 characters and wait a moment
  after typing stops. It finds towns and cities, not street addresses (fine for weather).
  Same provider as the forecast, and the timezone comes back with the place.
- Coordinates to city name (after "Use my location"): BigDataCloud free client-side reverse
  geocoding, `api.bigdatacloud.net/data/reverse-geocode-client?latitude=..&longitude=..`.
  No key, but it must be called from the user's browser (not a server), and abuse can get an IP banned.
- Location from the device: the browser Geolocation API. Needs HTTPS (or localhost) and the
  user's permission, so it will not work from a plain http page.
- Air quality and UV (running especially): Open-Meteo Air Quality API
  (`air-quality-api.open-meteo.com`), hourly for about 5 days: PM2.5, PM10, ozone, US AQI,
  UV index, pollen variables.
- Backup for place search if Open-Meteo is not enough: Photon (photon.komoot.io), built for
  search-as-you-type, free but throttled if used heavily, OpenStreetMap data (credit OSM).
- Do not use: the public Nominatim server for the dropdown. Its policy bans client-side
  autocomplete and allows 1 request per second for the whole app.
- Paid options if it ever grows: Stadia Maps, LocationIQ, Geoapify, Mapbox.
- Later, US only: NWS alerts (`api.weather.gov`). Its forecast API wants a User-Agent header,
  which browsers cannot set, so calls from the page run into CORS errors. Needs a tiny proxy.

## Other transport modes (later, but design for it now)
The engine stays the same for every mode: score each hour, take the worst hour in my window,
let one big problem dominate, then show the picture, label and colour. What changes is a
"profile" per mode: which factors count, the penalty curves, and which cyclist / runner /
rider artwork is used. If the code keeps profiles as data (not hard-coded if-statements), adding
a mode is mostly adding a new profile and drawing a new base character that uses the same layer
names (scarf, rain, wind, sweat, snow, ice, dark).

| Mode | What matters most | Notes |
|---|---|---|
| Bike | gusts, rain, ice, cold feels-like | Current draft. Feels-like should include my own riding speed. |
| Run | dew point, heat, air quality, ice underfoot | Dew point beats humidity %: at or below 55 F is ideal, above 70 F go by effort, above 75 F skip hard sessions. Rain and wind matter less. Wider cold tolerance, I generate heat. |
| Scooter | wet roads, ice, cold, gusts | Small wheels: I would punish wet and ice harder than on a bike (my assumption, to test). |
| Motorbike | crosswind gusts, rain / grip, fog and visibility, cold, thunderstorms, bridge ice | Wind chill grows with speed. Cold tyres grip less. Lightning = do not ride. |
| Walk | rain, feels-like, ice | Simple, probably the easiest second mode. |

Each mode keeps its own windows (a run at 6am, a commute at 7-8) and its own thresholds, stored in the browser.
The mode switcher is a row of small icons, and the whole look (picture, labels) follows the mode.

## Links (check these again when building, details can change)
- Open-Meteo terms: https://open-meteo.com/en/terms
- Open-Meteo geocoding: https://open-meteo.com/en/docs/geocoding-api
- Open-Meteo air quality: https://open-meteo.com/en/docs/air-quality-api
- BigDataCloud reverse geocode: https://www.bigdatacloud.com/free-api/free-reverse-geocode-to-city-api
- Geolocation needs HTTPS: https://developer.chrome.com/blog/geolocation-on-secure-contexts-only
- Nominatim policy: https://operations.osmfoundation.org/policies/nominatim/
- Photon: https://photon.komoot.io
- Dew point and running: https://runnersconnect.net/dew-point-effect-running/
- Motorcycle wind chill with speed: https://www.harley-davidson.com/us/en/content/expert-advice/motorcycle-wind-chill-chart.html

## Later, maybe
- Wind direction vs my route (headwind or tailwind), entered once as a bearing
- Other modes: run, scooter, motorbike, walk (see "Other transport modes")
- A "what to wear" hint
- Log how each ride actually felt (1-5) to tune the thresholds
- Notification the evening before
- Different thresholds per person, then share it

## Open questions
- What are my real limits? (lowest feels-like temp, gust speed, how much rain I accept)
- Is "dark" a score factor or only a flag?
- How far ahead is the forecast still worth showing?
- Planning the night before: if I open the page at 7pm and the evening window runs until 8pm,
  the default shows tonight. Is that right, or should "tomorrow" win after a certain hour?
- Is the app for bikes first, with modes added later, or should the first build already have a
  mode switcher (even with only one mode in it)? Profiles-as-data costs little either way.
- Place search: is Open-Meteo's town / city search enough, or do I want addresses / neighbourhoods?
- Art style: how hand-drawn (wobbly marker lines, flat colors, or sketchier)? Cyclist design
  (gender-neutral, helmet, what bike) to settle before drawing the layers.
