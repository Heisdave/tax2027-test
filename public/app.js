(function () {
  "use strict";

  var rules = window.TAX_RULES;
  var engine = window.TaxEngine;
  var period = "year"; // or "month" for the gross input

  function fmt(n) {
    return "\u20A6" + Math.round(n).toLocaleString("en-NG");
  }
  function fmtPlain(n) {
    return Math.round(n).toLocaleString("en-NG");
  }
  function pct(x) {
    return (x * 100).toFixed(1) + "%";
  }
  function num(id) {
    var v = parseFloat(document.getElementById(id).value);
    return isNaN(v) || v < 0 ? 0 : v;
  }
  function esc(s) {
    return String(s).replace(/&/g, "&amp;").replace(/</g, "&lt;");
  }

  // Theme toggle
  var themeBtn = document.getElementById("themeToggle");
  themeBtn.addEventListener("click", function () {
    var html = document.documentElement;
    var dark = html.getAttribute("data-theme") !== "dark";
    html.setAttribute("data-theme", dark ? "dark" : "light");
    themeBtn.textContent = dark ? "Light theme" : "Dark theme";
  });

  // Period toggle for the gross input
  var perYearBtn = document.getElementById("perYearBtn");
  var perMonthBtn = document.getElementById("perMonthBtn");
  function setPeriod(p) {
    if (p === period) return;
    var input = document.getElementById("grossInput");
    var v = parseFloat(input.value) || 0;
    input.value = p === "month" ? Math.round(v / 12) : Math.round(v * 12);
    period = p;
    perYearBtn.classList.toggle("active", p === "year");
    perMonthBtn.classList.toggle("active", p === "month");
  }
  perYearBtn.addEventListener("click", function () { setPeriod("year"); });
  perMonthBtn.addEventListener("click", function () { setPeriod("month"); });

  function bandLabel(s) {
    if (s.to === null) return "Above " + fmt(s.from);
    if (s.from === 0) return "First " + fmt(s.to);
    return fmt(s.from) + " to " + fmt(s.to);
  }

  function renderNewLaw(n) {
    var body = document.getElementById("newLawBody");
    if (n.exempt) {
      body.innerHTML =
        '<div class="big-figure">' + fmt(0) + " <small>tax per year</small></div>" +
        '<p class="exempt-note">' + esc(n.exemptReason) + "</p>" +
        '<div class="kv"><span>Gross pay</span><span>' + fmt(n.gross) + "</span></div>" +
        '<div class="kv"><span>Take home pay</span><span>' + fmt(n.takeHome) + "</span></div>";
    } else {
      var rows =
        '<div class="big-figure">' + fmt(n.tax) + " <small>tax per year</small></div>" +
        '<div class="kv"><span>Tax per month</span><span>' + fmt(n.monthlyTax) + "</span></div>" +
        '<div class="kv"><span>Gross pay</span><span>' + fmt(n.gross) + "</span></div>";
      if (n.rentRelief > 0) {
        rows += '<div class="kv"><span>Rent relief (20% of rent, capped)</span><span>' + fmt(n.rentRelief) + "</span></div>";
      }
      n.contributionBreakdown.forEach(function (c) {
        rows += '<div class="kv"><span>' + esc(c.label) + '</span><span>' + fmt(c.amount) + "</span></div>";
      });
      rows +=
        '<div class="kv"><span>Chargeable income</span><span>' + fmt(n.chargeable) + "</span></div>" +
        '<div class="kv"><span>Effective tax rate on gross pay</span><span>' + pct(n.effectiveRate) + "</span></div>" +
        '<div class="kv"><span>Take home pay per year</span><span>' + fmt(n.takeHome) + "</span></div>";
      body.innerHTML = rows;
    }

    // Slice bar and band table for the new law
    var bar = document.getElementById("sliceBar");
    var tableWrap = document.getElementById("sliceTable");
    bar.innerHTML = "";
    if (n.exempt || n.chargeable === 0) {
      tableWrap.innerHTML = '<p class="source-line">No band table: there is no chargeable income to slice.</p>';
      return;
    }
    n.bandResult.slices.forEach(function (s, i) {
      if (s.taxableInSlice <= 0) return;
      var seg = document.createElement("div");
      seg.className = "slice-seg seg-" + i;
      seg.style.width = (s.taxableInSlice / n.chargeable) * 100 + "%";
      seg.title = bandLabel(s) + " at " + pct(s.rate);
      bar.appendChild(seg);
    });
    var html = '<table class="bands"><tr><th>Slice of income</th><th>Rate</th><th>Amount in slice</th><th>Tax</th></tr>';
    n.bandResult.slices.forEach(function (s) {
      if (s.taxableInSlice <= 0) return;
      html +=
        "<tr><td>" + bandLabel(s) + "</td><td>" + pct(s.rate) + "</td><td>" +
        fmt(s.taxableInSlice) + "</td><td>" + fmt(s.tax) + "</td></tr>";
    });
    html += "<tr><td>Total</td><td></td><td>" + fmt(n.chargeable) + "</td><td>" + fmt(n.tax) + "</td></tr></table>";
    tableWrap.innerHTML = html;
  }

  function renderOldLaw(o) {
    var body = document.getElementById("oldLawBody");
    if (o.exempt) {
      body.innerHTML =
        '<div class="big-figure">' + fmt(0) + " <small>tax per year</small></div>" +
        '<p class="exempt-note">' + esc(o.exemptReason) + "</p>" +
        '<div class="kv"><span>Take home pay</span><span>' + fmt(o.takeHome) + "</span></div>";
      return;
    }
    var rows =
      '<div class="big-figure">' + fmt(o.tax) + " <small>tax per year</small></div>" +
      '<div class="kv"><span>Tax per month</span><span>' + fmt(o.monthlyTax) + "</span></div>" +
      '<div class="kv"><span>Gross pay</span><span>' + fmt(o.gross) + "</span></div>" +
      '<div class="kv"><span>Consolidated Relief Allowance (CRA)</span><span>' + fmt(o.cra) + "</span></div>";
    if (o.contributions > 0) {
      rows += '<div class="kv"><span>Contributions deducted</span><span>' + fmt(o.contributions) + "</span></div>";
    }
    rows += '<div class="kv"><span>Taxable income</span><span>' + fmt(o.taxable) + "</span></div>";
    if (o.minimumTaxApplied) {
      rows += '<div class="kv"><span>Minimum tax applied (1% of gross)</span><span>Yes</span></div>';
    }
    rows +=
      '<div class="kv"><span>Effective tax rate on gross pay</span><span>' + pct(o.effectiveRate) + "</span></div>" +
      '<div class="kv"><span>Take home pay per year</span><span>' + fmt(o.takeHome) + "</span></div>";
    body.innerHTML = rows;
  }

  function renderSummary(result) {
    var strip = document.getElementById("summaryStrip");
    var d = result.difference;
    var headline;
    if (result.newLaw.exempt && result.oldLaw.exempt) {
      headline = "You pay no personal income tax under either law, because your pay is at or below the national minimum wage.";
    } else if (Math.abs(d) < 1) {
      headline = "Your tax comes out the same under the new law and the old law: " + fmt(result.newLaw.tax) + " a year.";
    } else if (d > 0) {
      headline = "Under the new law you pay " + fmt(d) + " less tax a year than you would have paid in 2025.";
    } else {
      headline = "Under the new law you pay " + fmt(-d) + " more tax a year than you would have paid in 2025.";
    }
    var drivers = result.drivers.length
      ? '<span class="drivers">Why: ' + result.drivers.map(esc).join("; ") + ".</span>"
      : "";
    strip.innerHTML = headline + drivers;
  }

  function calculate(evt) {
    if (evt) evt.preventDefault();
    var gross = num("grossInput");
    if (period === "month") gross = gross * 12;
    var input = {
      gross: gross,
      rent: num("rentInput"),
      pension: num("pensionInput"),
      nhf: num("nhfInput"),
      nhis: num("nhisInput"),
      lifeInsurance: num("lifeInput"),
      mortgageInterest: num("mortgageInput")
    };
    var result = engine.compare(input, rules.newLaw, rules.oldLaw);
    renderSummary(result);
    renderNewLaw(result.newLaw);
    renderOldLaw(result.oldLaw);
    document.getElementById("results").hidden = false;
    document.getElementById("results").scrollIntoView({ behavior: "smooth", block: "start" });
  }

  document.getElementById("calcForm").addEventListener("submit", calculate);

  // Source lines under each law card, taken from the rules file itself
  document.getElementById("newLawSource").textContent =
    "Source: " + rules.newLaw.pitBands.act + ", " + rules.newLaw.pitBands.section +
    "; deductions under s.30; rent relief capped at " + fmt(rules.newLaw.rentRelief.cap) +
    ". Rules last checked " + rules.newLaw.meta.lastChecked + ".";
  document.getElementById("oldLawSource").textContent =
    "Source: " + rules.oldLaw.pitBands.act + ", " + rules.oldLaw.pitBands.section +
    ", with the Consolidated Relief Allowance. This law ended on 31 December 2025 and is shown only for comparison." +
    " Rules last checked " + rules.oldLaw.meta.lastChecked + ".";

  // Fill every "last checked" stamp from the rules file
  document.querySelectorAll("[data-last-checked]").forEach(function (el) {
    el.textContent = rules.newLaw.meta.lastChecked;
  });

  // Rules and sources list, rendered from the rules file so it cannot drift
  function ruleItem(title, rule, valueText) {
    var flag = rule.inForce
      ? '<span class="rule-flag flag-live">IN FORCE</span>'
      : '<span class="rule-flag flag-off">NOT IN FORCE</span>';
    var meta = [rule.act, rule.section, rule.source].filter(Boolean).join(", ");
    return (
      '<div class="rule-item"><div class="rule-head">' + esc(title) + flag + "</div>" +
      '<div>' + esc(valueText) + "</div>" +
      '<div class="rule-meta">' + esc(meta) + ". Last checked " + rule.lastChecked + ".</div></div>"
    );
  }
  var rl = document.getElementById("rulesList");
  var items = "";
  items += ruleItem("Personal income tax bands (new law)", rules.newLaw.pitBands,
    "0% on the first \u20A6800,000 of chargeable income, then 15%, 18%, 21%, 23%, and 25% only on the slice above \u20A650 million.");
  items += ruleItem("Rent relief (new law)", rules.newLaw.rentRelief,
    "20% of annual rent actually paid, capped at \u20A6500,000. Replaces the old Consolidated Relief Allowance.");
  items += ruleItem("Consolidated Relief Allowance", rules.newLaw.cra,
    "Abolished from 1 January 2026. Never applied under the new law.");
  items += ruleItem("Minimum wage exemption (new law)", rules.newLaw.minimumWageExemption,
    "Employment income at or below \u20A670,000 a month is exempt.");
  items += ruleItem("Company tax rate of 25%", rules.newLaw.citRateReduced,
    "In the Act but dormant. It needs a Presidential order, and none had been issued as at November 2026. Company tax stays 30%. This site never uses 25% as a live rate.");
  items += ruleItem("Fossil fuel surcharge of 5%", rules.newLaw.fossilFuelSurcharge,
    "In the Act but not commenced. It needs a commencement order, and none has been issued. This site never adds it to any figure.");
  items += ruleItem("Individual return deadline", rules.newLaw.individualReturnDeadline,
    "31 March following the income year, filed with your state tax authority. First deadline under the new law: 31 March 2027.");
  rl.innerHTML = items;
})();
