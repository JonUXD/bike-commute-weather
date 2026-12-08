// What to show, and when. Pure functions (no DOM), tested in test/view.test.js.
// Times are always the forecast location's local time, not the device's, so the page
// gives the right answer even if you look at New York from another time zone.

// Local date and hour (with fraction) at a place, from Open-Meteo's utc_offset_seconds.
export function localNow(utcOffsetSeconds, nowMs = Date.now()) {
  const iso = new Date(nowMs + utcOffsetSeconds * 1000).toISOString(); // shifted, so read as local
  return { date: iso.slice(0, 10), hour: +iso.slice(11, 13) + +iso.slice(14, 16) / 60 };
}

export function addDays(date, n) {
  const d = new Date(date + "T00:00:00Z");
  d.setUTCDate(d.getUTCDate() + n);
  return d.toISOString().slice(0, 10);
}

// The two situations (pictures) the page opens on. A window counts as over at its end hour.
//   before the evening ride starts: today's ride in + ride home (ride in marked done once past)
//   during the evening ride:        tonight's ride home + tomorrow's ride in
//   after the evening ride:         tomorrow's ride in + ride home
export function defaultSituations(now, cfg) {
  const today = now.date, tomorrow = addDays(today, 1);
  if (now.hour < cfg.pmStart) {
    return [
      { date: today, ride: "in", done: now.hour >= cfg.amEnd },
      { date: today, ride: "home", done: false },
    ];
  }
  if (now.hour < cfg.pmEnd) {
    return [
      { date: today, ride: "home", done: false },
      { date: tomorrow, ride: "in", done: false },
    ];
  }
  return [
    { date: tomorrow, ride: "in", done: false },
    { date: tomorrow, ride: "home", done: false },
  ];
}

// A day picked from the tabs: always its ride in + ride home.
export function daySituations(date, now, cfg) {
  return [
    { date, ride: "in", done: date < now.date || (date === now.date && now.hour >= cfg.amEnd) },
    { date, ride: "home", done: date < now.date || (date === now.date && now.hour >= cfg.pmEnd) },
  ];
}

// Days from today on: name (Today, Tomorrow, then weekday), short weekday ("Sat"), day of the
// month, short month ("Dec") and weekend flag.
export function dayTabs(dates, today) {
  return dates.filter(d => d >= today).map(date => {
    const ahead = Math.round((Date.parse(date) - Date.parse(today)) / 86400000);
    const noon = new Date(date + "T12:00:00Z");
    const name = ahead === 0 ? "Today" : ahead === 1 ? "Tomorrow"
      : noon.toLocaleDateString("en-US", { weekday: "long", timeZone: "UTC" });
    const weekday = noon.toLocaleDateString("en-US", { weekday: "short", timeZone: "UTC" });
    return { date, name, weekday, day: noon.getUTCDate(), weekend: [0, 6].includes(noon.getUTCDay()),
             month: noon.toLocaleDateString("en-US", { month: "short", timeZone: "UTC" }) };
  });
}

// The week list under the main pair: only days that still have a ride you have not seen yet,
// i.e. a ride that is not over and is not already shown big at the top.
export function weekDays(tabs, shownOnTop, now, cfg) {
  const onTop = s => shownOnTop.some(x => x.date === s.date && x.ride === s.ride);
  return tabs.filter(t => daySituations(t.date, now, cfg).some(s => !s.done && !onTop(s)));
}

// "Mon, Dec 7"
export const prettyDate = date =>
  new Date(date + "T12:00:00Z").toLocaleDateString("en-US", { weekday: "short", month: "short", day: "numeric", timeZone: "UTC" });

// Heading for the big pair at the top, so it is clear which day it is about.
export function pairTitle(situations, today) {
  const dates = [...new Set(situations.map(s => s.date))];
  if (dates.length > 1) return "Tonight and tomorrow morning";
  const d = dates[0];
  const name = d === today ? "Today" : d === addDays(today, 1) ? "Tomorrow"
    : new Date(d + "T12:00:00Z").toLocaleDateString("en-US", { weekday: "long", timeZone: "UTC" });
  return `${name}, ${prettyDate(d).replace(/^\w+, /, "")}`;
}

// The calendar (wide screens): n days, starting at the first day that still has a ride to come
// (after tonight's ride is over, today drops off and the week starts tomorrow).
export function calendarDays(tabs, now, cfg, n = 7) {
  return tabs.filter(t => daySituations(t.date, now, cfg).some(s => !s.done)).slice(0, n);
}

// The very next ride that is not over yet: { date, ride } or null.
export function nextRide(days, now, cfg) {
  for (const t of days) {
    const s = daySituations(t.date, now, cfg).find(x => !x.done);
    if (s) return s;
  }
  return null;
}
