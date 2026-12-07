// The standard helpers (runtime/ts/fmt.ts) keep their values: every build formats, parses, rounds,
// computes with dates and sorts through them, so a change here is a change to every app. Each row
// below is the helper over the table of inputs above it, compared as JSON.
import assert from "node:assert/strict";
import * as Fmt from "../runtime/ts/fmt.ts";

const floats = [0, 1.005, 2.675, -1.005, 1.875, 0.125, -0.001, 36.666666, 1e9 + 0.5, 14.38, 115, 0.1 + 0.2, -2.5, 2.5, 1234567.891];
const texts = ["", " ", "12", " 12,50 ", "12.5", "-3", "-", ".5", "5.", "1,2,3", "1.2.3", "abc", "0012", "-0", "1e5", "+4", "3,75", "  -12.25 "];
const dates = ["2026-09-24", "2024-02-28", "2024-02-29", "2023-02-28", "2000-02-29", "2100-02-28", "1970-01-01", "1969-12-31", "1900-03-01", "2026-12-31", "0001-01-01"];
const moments = ["2026-09-24T09:00", "2026-09-24T23:50", "2024-02-28T23:59", "1970-01-01T00:00", "1969-12-31T23:30"];
const dateTexts = ["2026-09-24", " 2026-09-24 ", "2026-02-30", "2024-02-29", "2023-02-29", "2026-13-01", "26-09-24", "2026-9-24", "", "2026-09-24T09:00", "2026-09-24 09:00", "2026-09-24 24:00", "2026-09-24T09:60", "2026-09-24T9:00"];
const sortRows: [number, string | null, string][] = [[1, "2026-09-25", "anna"], [2, null, "Zoë"], [3, "2026-09-24", "Émile"], [4, "2026-09-25", "Bob"], [5, null, "bob"], [6, "2026-09-24", "Ann"]];
const got = {
  fixed2: floats.map((x) => Fmt.fixed(2, x)),
  fixed0: floats.map((x) => Fmt.fixed(0, x)),
  fixed3: floats.map((x) => Fmt.fixed(3, x)),
  clock: [0, 59, 60, 1500, 3599, 3600, 3661, -5, 86399].map(Fmt.clock),
  parseDecimal: texts.map(Fmt.parseDecimal),
  parseInt: texts.map(Fmt.parseInt),
  roundTo: floats.map((x) => Fmt.roundTo(2, x)),
  roundUpTo: floats.map((x) => Fmt.roundUpTo(2, x)),
  roundDownTo: floats.map((x) => Fmt.roundDownTo(2, x)),
  cents: floats.map(Fmt.cents),
  decimal: [...floats, 1 / 3, -0.5, 100, 1e-9, -1e-9, 20].map((x) => Fmt.decimal(8, x)),
  int: [0, -3, 1200].map(Fmt.int),
  addDays: dates.flatMap((d) => [-366, -1, 0, 1, 30, 365].map((n) => Fmt.addDays(d, n))),
  daysBetween: dates.map((d) => Fmt.daysBetween("2026-09-24", d)),
  weekday: dates.map(Fmt.weekday),
  formatDate: dates.map(Fmt.formatDate),
  addMinutes: moments.flatMap((t) => [-1441, -1, 15, 60, 1440].map((n) => Fmt.addMinutes(t, n))),
  minutesBetween: moments.map((t) => Fmt.minutesBetween("2026-09-24T09:00", t)),
  hoursBetween: moments.flatMap((t) => [Fmt.hoursBetween("2026-09-24T09:00", t), Fmt.hoursBetween(t, "2026-09-24T09:00")]),
  formatDateTime: moments.map(Fmt.formatDateTime),
  dateOf: moments.map((t) => Fmt.dateOf(t) + " " + Fmt.timeOf(t)),
  parseDate: dateTexts.map(Fmt.parseDate),
  parseDateTime: dateTexts.map(Fmt.parseDateTime),
  sortBy: Fmt.sortBy(sortRows, [(r) => r[1], "asc"], [(r) => r[0], "desc"]).map((r) => String(r[0])),
  sortByText: Fmt.sortBy(sortRows, [(r) => r[2], "asc"]).map((r) => r[2]),
  sortByDesc: Fmt.sortBy(sortRows, [(r) => r[1], "desc"]).map((r) => String(r[0])),
};

const want: Record<keyof typeof got, unknown[]> = {
  fixed2: ["0.00","1.01","2.68","-1.01","1.88","0.13","0.00","36.67","1000000000.50","14.38","115.00","0.30","-2.50","2.50","1234567.89"],
  fixed0: ["0","1","3","-1","2","0","0","37","1000000001","14","115","0","-3","3","1234568"],
  fixed3: ["0.000","1.005","2.675","-1.005","1.875","0.125","-0.001","36.667","1000000000.500","14.380","115.000","0.300","-2.500","2.500","1234567.891"],
  clock: ["0:00","0:59","1:00","25:00","59:59","1:00:00","1:01:01","0:00","23:59:59"],
  parseDecimal: [null,null,12,12.5,12.5,-3,null,null,null,null,null,null,12,0,null,null,3.75,-12.25],
  parseInt: [null,null,12,null,null,-3,null,null,null,null,null,null,12,0,null,null,null,null],
  roundTo: [0,1.01,2.68,-1.01,1.88,0.13,0,36.67,1000000000.5,14.38,115,0.3,-2.5,2.5,1234567.89],
  roundUpTo: [0,1.01,2.68,-1,1.88,0.13,0,36.67,1000000000.5,14.38,115,0.3,-2.5,2.5,1234567.9],
  roundDownTo: [0,1,2.67,-1.01,1.87,0.12,-0.01,36.66,1000000000.5,14.38,115,0.3,-2.5,2.5,1234567.89],
  cents: [0,101,268,-101,188,13,0,3667,100000000050,1438,11500,30,-250,250,123456789],
  decimal: ["0","1.005","2.675","-1.005","1.875","0.125","-0.001","36.666666","1000000000.5","14.38","115","0.3","-2.5","2.5","1234567.891","0.33333333","-0.5","100","0","0","20"],
  int: ["0","-3","1200"],
  addDays: ["2025-09-23","2026-09-23","2026-09-24","2026-09-25","2026-10-24","2027-09-24","2023-02-27","2024-02-27","2024-02-28","2024-02-29","2024-03-29","2025-02-27","2023-02-28","2024-02-28","2024-02-29","2024-03-01","2024-03-30","2025-02-28","2022-02-27","2023-02-27","2023-02-28","2023-03-01","2023-03-30","2024-02-28","1999-02-28","2000-02-28","2000-02-29","2000-03-01","2000-03-30","2001-02-28","2099-02-27","2100-02-27","2100-02-28","2100-03-01","2100-03-30","2101-02-28","1968-12-31","1969-12-31","1970-01-01","1970-01-02","1970-01-31","1971-01-01","1968-12-30","1969-12-30","1969-12-31","1970-01-01","1970-01-30","1970-12-31","1899-02-28","1900-02-28","1900-03-01","1900-03-02","1900-03-31","1901-03-01","2025-12-30","2026-12-30","2026-12-31","2027-01-01","2027-01-30","2027-12-31","0000-01-01","0000-12-31","0001-01-01","0001-01-02","0001-01-31","0002-01-01"],
  daysBetween: [0,-939,-938,-1304,-9704,26820,-20720,-20721,-46228,98,-739882],
  weekday: ["Thursday","Wednesday","Thursday","Tuesday","Tuesday","Sunday","Thursday","Wednesday","Thursday","Thursday","Monday"],
  formatDate: ["24 Sep 2026","28 Feb 2024","29 Feb 2024","28 Feb 2023","29 Feb 2000","28 Feb 2100","1 Jan 1970","31 Dec 1969","1 Mar 1900","31 Dec 2026","1 Jan 0001"],
  addMinutes: ["2026-09-23T08:59","2026-09-24T08:59","2026-09-24T09:15","2026-09-24T10:00","2026-09-25T09:00","2026-09-23T23:49","2026-09-24T23:49","2026-09-25T00:05","2026-09-25T00:50","2026-09-25T23:50","2024-02-27T23:58","2024-02-28T23:58","2024-02-29T00:14","2024-02-29T00:59","2024-02-29T23:59","1969-12-30T23:59","1969-12-31T23:59","1970-01-01T00:15","1970-01-01T01:00","1970-01-02T00:00","1969-12-30T23:29","1969-12-31T23:29","1969-12-31T23:45","1970-01-01T00:30","1970-01-01T23:30"],
  minutesBetween: [0,890,-1351261,-29837340,-29837370],
  hoursBetween: [0,0,14,-14,-22521,22521,-497289,497289,-497289,497289],
  formatDateTime: ["24 Sep 2026 09:00","24 Sep 2026 23:50","28 Feb 2024 23:59","1 Jan 1970 00:00","31 Dec 1969 23:30"],
  dateOf: ["2026-09-24 09:00","2026-09-24 23:50","2024-02-28 23:59","1970-01-01 00:00","1969-12-31 23:30"],
  parseDate: ["2026-09-24","2026-09-24",null,"2024-02-29",null,null,null,null,null,null,null,null,null,null],
  parseDateTime: [null,null,null,null,null,null,null,null,null,"2026-09-24T09:00","2026-09-24T09:00",null,null,null],
  sortBy: ["6","3","4","1","5","2"],
  sortByText: ["Ann","Bob","Zoë","anna","bob","Émile"],
  sortByDesc: ["1","4","3","6","2","5"],
};
for (const k of Object.keys(got) as (keyof typeof got)[]) assert.equal(JSON.stringify(got[k]), JSON.stringify(want[k]), `Fmt, ${k}`);
console.log(`ok fmt: ${Object.keys(got).length} tables of values (rounding, parsing, dates, moments, sorting) are as pinned`);
