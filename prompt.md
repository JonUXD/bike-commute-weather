# Initial prompt for Claude

Paste this into Claude Code from inside the project folder.

---

I'm building a small personal web app that tells me whether the weather is good for my bike
commute in New York. Read `README.md` for the full idea (default view, the cyclist picture, how to
build it, location search, data sources and other transport modes) and `index.html` for the
working draft.

How it works today: a single `index.html` (vanilla JS, no build step) fetches an hourly
forecast from Open-Meteo, scores my morning and evening commute windows by their worst hour
(a "Sufferometer" from 0 to 100), and shows green / yellow / red cards for today, tomorrow and
the next few days. The scoring logic sits at the top of the script in a "pure logic" block, with
the penalty curves and the label list as constants. The card layout is only a prototype and
will be replaced.

What I want from you:
1. Read `README.md` and `index.html` and tell me briefly what you would change before we build more.
2. Check the API details listed under "Data sources" in `README.md` against the current docs before
   relying on them (limits, parameters, terms), and tell me anything that has changed.

Do steps 1 and 2 only, then stop and tell me what you found. Wait for my go-ahead before step 3.

3. Move the scoring logic into its own file with tests. Keep it a static site with no build
   tooling beyond what is needed. Make the scoring a "profile" (factors, curves, labels) held as
   data, so other transport modes can be added later by adding a profile.
4. Help me tune the thresholds to my real limits by asking me a few questions (coldest feels-like
   temperature I'll ride in, gust speed I tolerate, how much rain is acceptable).
5. Then plan the new UI described in `README.md`: the default view (today vs tomorrow rule), place
   search plus "use my location", the layered SVG cyclist picture, and tap-for-details. Suggest an
   order to build them in and a first small step. Do not build until I agree to the plan.
6. Leave the "later, maybe" items (including other transport modes) alone for now, except for
   keeping the profile structure ready for them.

Constraints: static site (no backend), no API keys, keep the Open-Meteo attribution, keep the code
simple enough that I can read all of it, animate only transform and opacity, and support
reduced motion.
