/*
 * Verification of the Tax2027 engine against independent hand calculations.
 * The expected values below were computed by hand, slice by slice, from the
 * band tables and relief rules, before this script was run. See TEST_NOTES.md
 * for the full workings. Run: node tests/run-tests.mjs
 */
import { readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { createRequire } from "node:module";

const root = join(dirname(fileURLToPath(import.meta.url)), "..");
const require = createRequire(import.meta.url);
const engine = require(join(root, "public", "engine.js"));
const newRules = JSON.parse(readFileSync(join(root, "rules", "2026.json"), "utf8"));
const oldRules = JSON.parse(readFileSync(join(root, "rules", "2025.json"), "utf8"));

const cases = [
  {
    id: "a",
    name: "Minimum wage earner",
    input: { gross: 840000, rent: 0, pension: 0, nhf: 0, nhis: 0, lifeInsurance: 0, mortgageInterest: 0 },
    expect: { newTax: 0, oldTax: 0, newExempt: true, oldExempt: true }
  },
  {
    id: "b",
    name: "Salary NGN 3,000,000, rent NGN 600,000, pension 180,000, NHF 30,000",
    input: { gross: 3000000, rent: 600000, pension: 180000, nhf: 30000, nhis: 0, lifeInsurance: 0, mortgageInterest: 0 },
    expect: { newTax: 280500, oldTax: 305900, newChargeable: 2670000, oldTaxable: 1990000, newRentRelief: 120000, oldCra: 800000 }
  },
  {
    id: "c",
    name: "Salary NGN 12,000,000, rent NGN 1,200,000, pension 720,000, NHF 120,000",
    input: { gross: 12000000, rent: 1200000, pension: 720000, nhf: 120000, nhis: 0, lifeInsurance: 0, mortgageInterest: 0 },
    expect: { newTax: 1755600, oldTax: 1846400, newChargeable: 10920000, oldTaxable: 8560000, newRentRelief: 240000, oldCra: 2600000 }
  },
  {
    id: "d",
    name: "Salary NGN 55,000,000 (chargeable income just above NGN 50m), rent NGN 3,000,000, pension 3,300,000, NHF 550,000",
    input: { gross: 55000000, rent: 3000000, pension: 3300000, nhf: 550000, nhis: 0, lifeInsurance: 0, mortgageInterest: 0 },
    expect: { newTax: 10592500, oldTax: 9380000, newChargeable: 50650000, oldTaxable: 39950000, newRentRelief: 500000, oldCra: 11200000 }
  }
];

let failures = 0;
for (const c of cases) {
  const r = engine.compare(c.input, newRules, oldRules);
  const checks = [];
  const eq = (label, actual, expected) => {
    const ok = Math.abs(actual - expected) < 0.01;
    if (!ok) failures++;
    checks.push(`  ${ok ? "PASS" : "FAIL"} ${label}: engine=${actual} hand=${expected}`);
  };
  eq("new law tax", r.newLaw.tax, c.expect.newTax);
  eq("old law tax", r.oldLaw.tax, c.expect.oldTax);
  if (c.expect.newChargeable !== undefined) eq("new chargeable", r.newLaw.chargeable, c.expect.newChargeable);
  if (c.expect.oldTaxable !== undefined) eq("old taxable", r.oldLaw.taxable, c.expect.oldTaxable);
  if (c.expect.newRentRelief !== undefined) eq("rent relief", r.newLaw.rentRelief, c.expect.newRentRelief);
  if (c.expect.oldCra !== undefined) eq("old CRA", r.oldLaw.cra, c.expect.oldCra);
  if (c.expect.newExempt !== undefined) {
    const ok = r.newLaw.exempt === c.expect.newExempt && r.oldLaw.exempt === c.expect.oldExempt;
    if (!ok) failures++;
    checks.push(`  ${ok ? "PASS" : "FAIL"} exemption flags: new=${r.newLaw.exempt} old=${r.oldLaw.exempt}`);
  }
  console.log(`Case (${c.id}) ${c.name}`);
  console.log(`  new tax NGN ${r.newLaw.tax.toLocaleString("en-NG")} | old tax NGN ${r.oldLaw.tax.toLocaleString("en-NG")} | difference NGN ${r.difference.toLocaleString("en-NG")}`);
  checks.forEach((line) => console.log(line));
}

// Guard rails: dormant and repealed rules must never leak into the new-law path.
const probe = engine.computeNew(
  { gross: 5000000, rent: 0, pension: 0, nhf: 0, nhis: 0, lifeInsurance: 0, mortgageInterest: 0 },
  newRules
);
const craFree = probe.chargeable === 5000000; // no CRA, no reliefs: chargeable equals gross
console.log(`Guard: new-law path applies no CRA (chargeable equals gross when no deductions): ${craFree ? "PASS" : "FAIL"}`);
if (!craFree) failures++;
console.log(`Guard: dormant rules flagged in force = false: CIT25=${newRules.citRateReduced.inForce}, fuel surcharge=${newRules.fossilFuelSurcharge.inForce}, CRA(new file)=${newRules.cra.inForce}`);

console.log(failures === 0 ? "\nALL CHECKS PASSED" : `\n${failures} CHECK(S) FAILED`);
process.exit(failures === 0 ? 0 : 1);
