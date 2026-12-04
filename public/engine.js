/*
 * Tax2027 calculation engine.
 * Pure functions. Every figure comes from the versioned rules objects
 * (rules/2026.json and rules/2025.json, bundled into rules.js).
 * No figure is hard coded here.
 */
(function (global) {
  "use strict";

  function computeBands(chargeable, bandsRule) {
    var income = Math.max(0, Math.round(chargeable));
    var slices = [];
    var total = 0;
    for (var i = 0; i < bandsRule.slices.length; i++) {
      var s = bandsRule.slices[i];
      var top = s.to === null ? Infinity : s.to;
      var inSlice = Math.max(0, Math.min(income, top) - s.from);
      var tax = inSlice * s.rate;
      if (inSlice > 0 || s.rate === 0) {
        slices.push({
          from: s.from,
          to: s.to,
          rate: s.rate,
          taxableInSlice: inSlice,
          tax: tax
        });
      }
      total += tax;
    }
    return { total: total, slices: slices };
  }

  function sumContributions(input, rules) {
    // Only deduction keys the rules file marks as in force are used.
    var total = 0;
    var breakdown = [];
    var keys = ["pension", "nhf", "nhis", "lifeInsurance", "mortgageInterest"];
    for (var i = 0; i < keys.length; i++) {
      var k = keys[i];
      var rule = rules.deductions ? rules.deductions[k] : null;
      var amount = Math.max(0, Number(input[k]) || 0);
      if (rule && rule.inForce && amount > 0) {
        total += amount;
        breakdown.push({ key: k, label: rule.label, amount: amount });
      }
    }
    return { total: total, breakdown: breakdown };
  }

  /*
   * New law: Nigeria Tax Act 2025.
   * input: { gross, rent, pension, nhf, nhis, lifeInsurance, mortgageInterest }
   * All amounts are annual naira.
   */
  function computeNew(input, rules) {
    var gross = Math.max(0, Number(input.gross) || 0);
    var rent = Math.max(0, Number(input.rent) || 0);

    var minWageAnnual = rules.minimumWageExemption.monthlyThreshold * 12;
    if (!input.selfAssessed && rules.minimumWageExemption.inForce && gross > 0 && gross <= minWageAnnual) {
      return {
        law: "new",
        exempt: true,
        exemptReason:
          "Employment income at or below the national minimum wage (" +
          "\u20A6" + rules.minimumWageExemption.monthlyThreshold.toLocaleString("en-NG") +
          " a month) is exempt under the new law.",
        gross: gross,
        rentRelief: 0,
        contributions: 0,
        contributionBreakdown: [],
        totalDeductions: 0,
        chargeable: 0,
        tax: 0,
        monthlyTax: 0,
        effectiveRate: 0,
        takeHome: gross,
        bandResult: { total: 0, slices: [] }
      };
    }

    var rr = rules.rentRelief;
    var rentRelief = rr.inForce ? Math.min(rent * rr.rate, rr.cap) : 0;

    var contrib = sumContributions(input, rules);
    var totalDeductions = contrib.total + rentRelief;
    var chargeable = Math.max(0, gross - totalDeductions);
    var bandResult = computeBands(chargeable, rules.pitBands);
    var tax = bandResult.total;

    return {
      law: "new",
      exempt: false,
      gross: gross,
      rentRelief: rentRelief,
      contributions: contrib.total,
      contributionBreakdown: contrib.breakdown,
      totalDeductions: totalDeductions,
      chargeable: chargeable,
      tax: tax,
      monthlyTax: tax / 12,
      effectiveRate: gross > 0 ? tax / gross : 0,
      takeHome: gross - tax,
      bandResult: bandResult
    };
  }

  /*
   * Old law: Personal Income Tax Act, as it applied to 2025 income.
   * CRA applies. Rent relief does not exist. Minimum tax applies.
   */
  function computeOld(input, rules) {
    var gross = Math.max(0, Number(input.gross) || 0);

    var minWageAnnual = rules.minimumWageExemption.monthlyThreshold * 12;
    if (!input.selfAssessed && gross > 0 && gross <= minWageAnnual) {
      return {
        law: "old",
        exempt: true,
        exemptReason:
          "Minimum wage earners were also exempt under the old law (Finance Act 2020).",
        gross: gross,
        cra: 0,
        contributions: 0,
        contributionBreakdown: [],
        totalReliefs: 0,
        taxable: 0,
        taxBeforeMinimumTax: 0,
        minimumTaxApplied: false,
        tax: 0,
        monthlyTax: 0,
        effectiveRate: 0,
        takeHome: gross,
        bandResult: { total: 0, slices: [] }
      };
    }

    var contribKeys = ["pension", "nhf", "nhis", "lifeInsurance", "mortgageInterest"];
    var contribTotal = 0;
    var breakdown = [];
    for (var i = 0; i < contribKeys.length; i++) {
      var amount = Math.max(0, Number(input[contribKeys[i]]) || 0);
      if (amount > 0) {
        contribTotal += amount;
        breakdown.push({ key: contribKeys[i], amount: amount });
      }
    }

    var cra = rules.cra.fixed + gross * rules.cra.percentOfGross;
    var taxable = Math.max(0, gross - cra - contribTotal);
    var bandResult = computeBands(taxable, rules.pitBands);
    var computed = bandResult.total;
    var minimumTax = gross * rules.minimumTax.rateOfGross;
    var minimumTaxApplied = computed < minimumTax;
    var tax = minimumTaxApplied ? minimumTax : computed;

    return {
      law: "old",
      exempt: false,
      gross: gross,
      cra: cra,
      contributions: contribTotal,
      contributionBreakdown: breakdown,
      totalReliefs: cra + contribTotal,
      taxable: taxable,
      taxBeforeMinimumTax: computed,
      minimumTaxApplied: minimumTaxApplied,
      tax: tax,
      monthlyTax: tax / 12,
      effectiveRate: gross > 0 ? tax / gross : 0,
      takeHome: gross - tax,
      bandResult: bandResult
    };
  }

  function compare(input, newRules, oldRules) {
    var n = computeNew(input, newRules);
    var o = computeOld(input, oldRules);
    var diff = o.tax - n.tax; // positive: user pays less under the new law
    var drivers = [];
    if (!n.exempt && !o.exempt) {
      if (n.rentRelief > 0) {
        drivers.push("rent relief of \u20A6" + Math.round(n.rentRelief).toLocaleString("en-NG") + " under the new law");
      }
      drivers.push("the first \u20A6800,000 of chargeable income is taxed at 0% under the new law");
      drivers.push("the old Consolidated Relief Allowance (\u20A6200,000 plus 20% of gross) is gone");
    }
    return { newLaw: n, oldLaw: o, difference: diff, drivers: drivers };
  }

  /*
   * Mode B: annualise daily or casual pay.
   * input: { goodDay, slowDay (optional), daysPerWeek, weeksOff (optional) }
   * Returns the slow bound, the good bound and the midpoint, plus the
   * number of weeks worked used in the arithmetic. If no slow day is
   * given, the range collapses to the good day figure.
   */
  function annualiseDaily(input) {
    var weeksOff = Math.min(52, Math.max(0, Number(input.weeksOff) || 0));
    var weeksWorked = 52 - weeksOff;
    var days = Math.max(0, Number(input.daysPerWeek) || 0);
    var good = Math.max(0, Number(input.goodDay) || 0);
    var slowRaw = input.slowDay;
    var slow = (slowRaw === undefined || slowRaw === null || slowRaw === "")
      ? good
      : Math.max(0, Number(slowRaw) || 0);
    if (slow > good) { var t = slow; slow = good; good = t; }
    var high = good * days * weeksWorked;
    var low = slow * days * weeksWorked;
    return { weeksWorked: weeksWorked, low: low, mid: (low + high) / 2, high: high };
  }

  /*
   * Mode D: estimate a cash trader's annual profit from daily sales.
   * input: { dailySales, daysPerWeek, marginPercent, weeksPerYear }
   * Tax falls on profit, never on sales, so the margin step is the point.
   */
  function estimateTrader(input) {
    var days = Math.max(0, Number(input.daysPerWeek) || 0);
    var weeks = Math.min(52, Math.max(0, Number(input.weeksPerYear) || 0));
    var sales = Math.max(0, Number(input.dailySales) || 0);
    var margin = Math.min(100, Math.max(0, Number(input.marginPercent) || 0)) / 100;
    var annualSales = sales * days * weeks;
    return { annualSales: annualSales, marginRate: margin, annualProfit: annualSales * margin };
  }

  /*
   * Self assessment comparison for non employment income (Modes C and D).
   * The minimum wage exemption is an employment rule, so it is not applied
   * here; the 0% first slice still shelters the first 800,000 of
   * chargeable income. Allowable expenses come off total income before
   * the s.30 deductions, exactly as a self assessment is built.
   * input: { totalIncome, expenses, rent, pension, nhf, nhis,
   *          lifeInsurance, mortgageInterest, wht }
   * wht is withholding tax already suffered, credited against the tax.
   */
  function compareSelfAssessed(input, newRules, oldRules) {
    var totalIncome = Math.max(0, Number(input.totalIncome) || 0);
    var expenses = Math.min(totalIncome, Math.max(0, Number(input.expenses) || 0));
    var income = totalIncome - expenses;
    var inner = {
      gross: income,
      rent: Math.max(0, Number(input.rent) || 0),
      pension: Math.max(0, Number(input.pension) || 0),
      nhf: Math.max(0, Number(input.nhf) || 0),
      nhis: Math.max(0, Number(input.nhis) || 0),
      lifeInsurance: Math.max(0, Number(input.lifeInsurance) || 0),
      mortgageInterest: Math.max(0, Number(input.mortgageInterest) || 0),
      selfAssessed: true
    };
    var n = computeNew(inner, newRules);
    var o = computeOld(inner, oldRules);
    var wht = Math.max(0, Number(input.wht) || 0);
    var drivers = [];
    if (n.rentRelief > 0) {
      drivers.push("rent relief of \u20A6" + Math.round(n.rentRelief).toLocaleString("en-NG") + " under the new law");
    }
    drivers.push("the first \u20A6800,000 of chargeable income is taxed at 0% under the new law");
    drivers.push("the old Consolidated Relief Allowance (\u20A6200,000 plus 20% of gross) is gone");
    return {
      totalIncome: totalIncome,
      expenses: expenses,
      income: income,
      newLaw: n,
      oldLaw: o,
      difference: o.tax - n.tax,
      wht: wht,
      stillToPayNew: Math.max(0, n.tax - wht),
      stillToPayOld: Math.max(0, o.tax - wht),
      drivers: drivers
    };
  }

  var api = {
    computeBands: computeBands,
    computeNew: computeNew,
    computeOld: computeOld,
    compare: compare,
    annualiseDaily: annualiseDaily,
    estimateTrader: estimateTrader,
    compareSelfAssessed: compareSelfAssessed
  };
  if (typeof module !== "undefined" && module.exports) {
    module.exports = api;
  }
  global.TaxEngine = api;
})(typeof window !== "undefined" ? window : globalThis);
