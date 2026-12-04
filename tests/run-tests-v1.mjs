/*
 * Verification of the Tax2027 v1 modes (B: daily and casual work,
 * C: irregular and online income, D: cash trader) against independent
 * hand calculations. The expected values were computed by hand, slice
 * by slice, from the band tables in rules/2026.json and rules/2025.json
 * before this script was written. See TEST_NOTES_V1.md for the workings.
 * Run: node tests/run-tests-v1.mjs
 */
import { readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { createRequire } from "node:module";

const root = join(dirname(fileURLToPath(import.meta.url)), "..");
const require = createRequire(import.meta.url);
const engine = require(join(root, "public", "engine.js"));
const tools = require(join(root, "public", "income.js"));
const newRules = JSON.parse(readFileSync(join(root, "rules", "2026.json"), "utf8"));
const oldRules = JSON.parse(readFileSync(join(root, "rules", "2025.json"), "utf8"));

let failures = 0;
function eq(label, actual, expected) {
  const ok = Math.abs(actual - expected) < 0.01;
  if (!ok) failures++;
  console.log(`  ${ok ? "PASS" : "FAIL"} ${label}: engine=${actual} hand=${expected}`);
}
const zero = { rent: 0, pension: 0, nhf: 0, nhis: 0, lifeInsurance: 0, mortgageInterest: 0 };

// ---- Mode B, case B1: good day 15,000, slow day 8,000, 6 days a week, 2 weeks off
console.log("Case B1: daily worker, good 15,000 / slow 8,000, 6 days, 2 weeks off");
const b1 = engine.annualiseDaily({ goodDay: 15000, slowDay: 8000, daysPerWeek: 6, weeksOff: 2 });
eq("weeks worked", b1.weeksWorked, 50);
eq("annual low estimate", b1.low, 2400000);
eq("annual midpoint estimate", b1.mid, 3450000);
eq("annual high estimate", b1.high, 4500000);
eq("new tax at low", engine.compare({ gross: b1.low, ...zero }, newRules, oldRules).newLaw.tax, 240000);
const b1mid = engine.compare({ gross: b1.mid, ...zero }, newRules, oldRules);
eq("new tax at midpoint", b1mid.newLaw.tax, 411000);
eq("old tax at midpoint", b1mid.oldLaw.tax, 425600);
eq("new tax at high", engine.compare({ gross: b1.high, ...zero }, newRules, oldRules).newLaw.tax, 600000);

// ---- Mode B, case B2: 5,000 a day, 5 days a week, no slow day, no weeks off
console.log("Case B2: daily worker, 5,000 a day, 5 days, full year");
const b2 = engine.annualiseDaily({ goodDay: 5000, daysPerWeek: 5 });
eq("annual estimate (range collapsed)", b2.mid, 1300000);
eq("low equals high", b2.low, b2.high);
const b2r = engine.compare({ gross: b2.mid, ...zero }, newRules, oldRules);
eq("new tax", b2r.newLaw.tax, 75000);
eq("old tax", b2r.oldLaw.tax, 90000);

// ---- Mode C, case C1: log mixing USD and NGN entries, with expenses
console.log("Case C1: log with USD and NGN entries, expenses 300,000");
const c1Entries = [
  { date: "2026-01-15", description: "Upwork contract payment", currency: "USD", amount: 1200, rate: 1500 },
  { date: "2026-03-02", description: "Giveaway prize", currency: "NGN", amount: 250000, rate: 0 },
  { date: "2026-05-20", description: "Freelance article", currency: "USD", amount: 300, rate: 1500 }
];
eq("USD entry converts at its recorded rate", tools.entryNaira(c1Entries[0]), 1800000);
eq("log total in naira", tools.totalEntries(c1Entries), 2500000);
const c1 = engine.compareSelfAssessed({ totalIncome: 2500000, expenses: 300000 }, newRules, oldRules);
eq("income after expenses", c1.income, 2200000);
eq("new law tax", c1.newLaw.tax, 210000);
eq("old law tax", c1.oldLaw.tax, 216400);

// ---- Mode C, case C2: 6,000,000 total, rent 1,000,000, WHT 150,000 already paid
console.log("Case C2: creator income 6,000,000, rent relief and WHT credit");
const c2 = engine.compareSelfAssessed({ totalIncome: 6000000, rent: 1000000, wht: 150000 }, newRules, oldRules);
eq("rent relief", c2.newLaw.rentRelief, 200000);
eq("new law tax", c2.newLaw.tax, 834000);
eq("new law still to pay after WHT", c2.stillToPayNew, 684000);
eq("old law tax", c2.oldLaw.tax, 896000);
eq("old law still to pay after WHT", c2.stillToPayOld, 746000);

// ---- Mode C, CSV import: bank style export with a credit and debit column
console.log("Case C3: CSV import, credit column recognised, debit row excluded");
const csvText = [
  "Date,Description,Credit,Debit,Balance",
  "15/01/2026,UPWORK PAYMENT,\"1,800,000\",,1800000",
  "01/02/2026,RENT PAYMENT,,600000,1200000",
  "02/03/2026,GIVEAWAY PRIZE,250000,,1450000",
  "20/05/2026,FREELANCE ARTICLE,450000,,1900000"
].join("\n");
const rows = tools.parseCSV(csvText);
const mapping = tools.detectColumns(rows[0]);
eq("credit column detected", mapping.credit, 2);
eq("date column detected", mapping.date, 0);
const txns = tools.buildTransactions(rows.slice(1), mapping);
eq("credit transactions found", txns.length, 3);
eq("credit only total", tools.totalTransactions(txns), 2500000);
txns[1].included = false;
eq("total after unticking one row", tools.totalTransactions(txns), 2250000);

// ---- Mode D, case D1: sales 40,000 a day, 6 days, 25% margin, 48 weeks
console.log("Case D1: trader, 40,000 daily sales, 25% margin, 48 weeks");
const d1 = engine.estimateTrader({ dailySales: 40000, daysPerWeek: 6, marginPercent: 25, weeksPerYear: 48 });
eq("annual sales", d1.annualSales, 11520000);
eq("annual profit", d1.annualProfit, 2880000);
const d1r = engine.compareSelfAssessed({ totalIncome: d1.annualProfit }, newRules, oldRules);
eq("new law tax on profit", d1r.newLaw.tax, 312000);
eq("old law tax on profit", d1r.oldLaw.tax, 329840);

// ---- Mode D, case D2: sales 15,000 a day, 4 days, 30% margin, 50 weeks
console.log("Case D2: trader, 15,000 daily sales, 30% margin, 50 weeks");
const d2 = engine.estimateTrader({ dailySales: 15000, daysPerWeek: 4, marginPercent: 30, weeksPerYear: 50 });
eq("annual sales", d2.annualSales, 3000000);
eq("annual profit", d2.annualProfit, 900000);
const d2r = engine.compareSelfAssessed({ totalIncome: d2.annualProfit }, newRules, oldRules);
eq("new law tax on profit", d2r.newLaw.tax, 15000);
eq("old law tax on profit", d2r.oldLaw.tax, 45200);

console.log(failures === 0 ? "\nALL V1 CHECKS PASSED" : `\n${failures} CHECK(S) FAILED`);
process.exit(failures === 0 ? 0 : 1);
