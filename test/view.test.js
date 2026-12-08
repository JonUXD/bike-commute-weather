import { test } from "node:test";
import assert from "node:assert/strict";
import { localNow, addDays, defaultSituations, daySituations, dayTabs, weekDays, pairTitle, calendarDays, nextRide } from "../js/view.js";

const CFG = { amStart: 7, amEnd: 8, pmStart: 17, pmEnd: 20 };
const at = hour => ({ date: "2026-12-07", hour });
const show = s => s.map(x => `${x.date.slice(8)} ${x.ride}${x.done ? " done" : ""}`);

test("local time comes from the place's UTC offset, not the device", () => {
  const nowMs = Date.parse("2026-12-07T03:30:00Z");               // 10:30pm Dec 6 in New York
  assert.deepEqual(localNow(-5 * 3600, nowMs), { date: "2026-12-06", hour: 22.5 });
  assert.deepEqual(localNow(3600, nowMs), { date: "2026-12-07", hour: 4.5 }); // Madrid
});

test("addDays crosses months and years", () => {
  assert.equal(addDays("2026-12-31", 1), "2027-01-01");
  assert.equal(addDays("2026-03-01", -1), "2026-02-28");
});

test("early morning: today's pair, nothing done", () => {
  assert.deepEqual(show(defaultSituations(at(6), CFG)), ["07 in", "07 home"]);
});

test("during the morning ride it is not done yet", () => {
  assert.deepEqual(show(defaultSituations(at(7.5), CFG)), ["07 in", "07 home"]);
});

test("midday: ride in is done, ride home still ahead", () => {
  assert.deepEqual(show(defaultSituations(at(12), CFG)), ["07 in done", "07 home"]);
});

test("during the evening window: tonight's ride home next to tomorrow's ride in", () => {
  assert.deepEqual(show(defaultSituations(at(17), CFG)), ["07 home", "08 in"]);
  assert.deepEqual(show(defaultSituations(at(19.9), CFG)), ["07 home", "08 in"]);
});

test("after the evening window: tomorrow's pair", () => {
  assert.deepEqual(show(defaultSituations(at(20), CFG)), ["08 in", "08 home"]);
  assert.deepEqual(show(defaultSituations(at(23.5), CFG)), ["08 in", "08 home"]);
});

test("a picked day always shows its own pair, with past rides marked done", () => {
  assert.deepEqual(show(daySituations("2026-12-07", at(21), CFG)), ["07 in done", "07 home done"]);
  assert.deepEqual(show(daySituations("2026-12-09", at(21), CFG)), ["09 in", "09 home"]);
});

test("day tabs: Today, Tomorrow, weekdays, later days are rough guesses", () => {
  const dates = ["2026-12-06", "2026-12-07", "2026-12-08", "2026-12-09", "2026-12-10"];
  const tabs = dayTabs(dates, "2026-12-07");
  assert.deepEqual(tabs.map(t => t.name), ["Today", "Tomorrow", "Wednesday", "Thursday"]);
  assert.deepEqual(tabs.map(t => t.rough), [false, false, false, true]);
});

test("week list: no repeats of the top, no days that are over", () => {
  const dates = ["2026-12-06", "2026-12-07", "2026-12-08", "2026-12-09"];
  const week = hour => {
    const now = { date: "2026-12-07", hour };
    const tabs = dayTabs(dates, now.date);
    return weekDays(tabs, defaultSituations(now, CFG), now, CFG).map(t => t.name);
  };
  assert.deepEqual(week(6), ["Tomorrow", "Wednesday"]);              // today is on top
  assert.deepEqual(week(18), ["Tomorrow", "Wednesday"]);             // top: tonight + tomorrow morning; tomorrow evening still to see
  assert.deepEqual(week(21), ["Wednesday"]);                         // top: tomorrow's pair; today is over
});

test("the top pair says which day it is about", () => {
  const title = hour => pairTitle(defaultSituations({ date: "2026-12-07", hour }, CFG), "2026-12-07");
  assert.equal(title(16), "Today, Dec 7");                       // 4pm: morning done, evening ahead
  assert.equal(title(18), "Tonight and tomorrow morning");
  assert.equal(title(22.6), "Tomorrow, Dec 8");
  assert.equal(pairTitle(daySituations("2026-12-10", { date: "2026-12-07", hour: 9 }, CFG), "2026-12-07"), "Thursday, Dec 10");
});

test("days know their short name, date and whether it is the weekend", () => {
  const tabs = dayTabs(["2026-12-11", "2026-12-12", "2026-12-13", "2026-12-14"], "2026-12-11");
  assert.deepEqual(tabs.map(t => `${t.weekday} ${t.day}${t.weekend ? " weekend" : ""}`),
    ["Fri 11", "Sat 12 weekend", "Sun 13 weekend", "Mon 14"]);
});

test("calendar: starts at the first day with a ride still to come; marks the next ride", () => {
  const dates = ["2026-12-07", "2026-12-08", "2026-12-09", "2026-12-10", "2026-12-11", "2026-12-12", "2026-12-13", "2026-12-14"];
  const at = hour => {
    const now = { date: "2026-12-07", hour };
    const days = calendarDays(dayTabs(dates, now.date), now, CFG);
    const next = nextRide(days, now, CFG);
    return [days[0].weekday, days.length, `${next.date.slice(8)} ${next.ride}`];
  };
  assert.deepEqual(at(6), ["Mon", 7, "07 in"]);       // morning ride still ahead
  assert.deepEqual(at(12), ["Mon", 7, "07 home"]);    // ride home still ahead
  assert.deepEqual(at(21), ["Tue", 7, "08 in"]);      // today is over: the week starts tomorrow
});
