/*
 * Tax2027 v1 modes: B (daily and casual work), C (irregular and online
 * income, with the on-device log and CSV import) and D (cash trader).
 * Mode A stays in app.js. Everything here runs on the device: the log
 * lives in this browser's local storage and imported files are read
 * locally. Nothing is sent anywhere.
 */
(function () {
  "use strict";

  var rules = window.TAX_RULES;
  var engine = window.TaxEngine;
  var tools = window.IncomeTools;

  function fmt(n) {
    return "\u20A6" + Math.round(n).toLocaleString("en-NG");
  }
  function pct(x) {
    return (x * 100).toFixed(1) + "%";
  }
  function num(id) {
    var v = parseFloat(document.getElementById(id).value);
    return isNaN(v) || v < 0 ? 0 : v;
  }
  function esc(s) {
    return String(s).replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/"/g, "&quot;");
  }
  function kv(label, value) {
    return '<div class="kv"><span>' + esc(label) + "</span><span>" + esc(value) + "</span></div>";
  }

  /* ---------------- Mode tabs ---------------- */
  var aResultsShown = false;
  document.getElementById("calcForm").addEventListener("submit", function () {
    aResultsShown = true;
  });

  var panels = {
    A: [document.getElementById("calculator"), document.getElementById("results")],
    B: [document.getElementById("panelB")],
    C: [document.getElementById("panelC")],
    D: [document.getElementById("panelD")]
  };
  var aResults = document.getElementById("results");

  function showMode(mode) {
    Object.keys(panels).forEach(function (key) {
      panels[key].forEach(function (el) { if (el) el.hidden = key !== mode; });
    });
    if (mode === "A") aResults.hidden = !aResultsShown;
    document.querySelectorAll(".mode-tab").forEach(function (btn) {
      btn.classList.toggle("active", btn.getAttribute("data-mode") === mode);
    });
    window.scrollTo({ top: 0, behavior: "smooth" });
  }
  document.querySelectorAll(".mode-tab").forEach(function (btn) {
    btn.addEventListener("click", function () { showMode(btn.getAttribute("data-mode")); });
  });

  /* ---------------- Mode B: daily and casual work ---------------- */
  function dailyInput(gross) {
    return { gross: gross, rent: 0, pension: 0, nhf: 0, nhis: 0, lifeInsurance: 0, mortgageInterest: 0 };
  }

  document.getElementById("dailyForm").addEventListener("submit", function (evt) {
    evt.preventDefault();
    var est = engine.annualiseDaily({
      goodDay: num("goodDayInput"),
      slowDay: document.getElementById("slowDayInput").value,
      daysPerWeek: num("daysWeekInput"),
      weeksOff: document.getElementById("weeksOffInput").value
    });
    var atLow = engine.compare(dailyInput(est.low), rules.newLaw, rules.oldLaw);
    var atMid = engine.compare(dailyInput(est.mid), rules.newLaw, rules.oldLaw);
    var atHigh = engine.compare(dailyInput(est.high), rules.newLaw, rules.oldLaw);

    var summary = document.getElementById("dailySummary");
    var ranged = est.high - est.low > 1;
    if (ranged) {
      summary.innerHTML =
        "On a middle estimate of " + fmt(est.mid) + " a year, your tax is about " + fmt(atMid.newLaw.tax) +
        " a year. Across the range, from slow days to good days, it runs from " + fmt(atLow.newLaw.tax) +
        " to " + fmt(atHigh.newLaw.tax) + "." +
        '<span class="drivers">Under the 2025 rules the middle estimate would have paid ' + fmt(atMid.oldLaw.tax) + ".</span>";
    } else {
      summary.innerHTML =
        "On an estimate of " + fmt(est.mid) + " a year, your tax is about " + fmt(atMid.newLaw.tax) + " a year." +
        '<span class="drivers">Under the 2025 rules the same estimate would have paid ' + fmt(atMid.oldLaw.tax) + ".</span>";
    }

    var rows = "";
    rows += kv("Weeks worked in the year", String(est.weeksWorked));
    if (ranged) {
      rows += kv("Estimated pay in a slow year", fmt(est.low));
      rows += kv("Estimated pay in a good year", fmt(est.high));
    }
    rows += kv("Middle estimate used for the headline", fmt(est.mid));
    rows += kv("Tax under the new law, middle estimate", fmt(atMid.newLaw.tax));
    if (ranged) {
      rows += kv("Tax if the year runs slow", fmt(atLow.newLaw.tax));
      rows += kv("Tax if the year runs good", fmt(atHigh.newLaw.tax));
    }
    rows += kv("Tax under the old 2025 rules, middle estimate", fmt(atMid.oldLaw.tax));
    rows += kv("Effective rate on the middle estimate", pct(atMid.newLaw.effectiveRate));
    rows += '<p class="source-line">Bands: Nigeria Tax Act 2025, Fourth Schedule. The estimate band is the honest figure here: your real tax follows your real year, and this range shows what that means in naira.</p>';
    document.getElementById("dailyBody").innerHTML = rows;
    var box = document.getElementById("dailyResults");
    box.hidden = false;
    box.scrollIntoView({ behavior: "smooth", block: "start" });
  });

  /* ---------------- Mode C: the log ---------------- */
  var LOG_KEY = "tax2027.incomeLog.v1";
  var RATE_KEY = "tax2027.usdRate.v1";
  var entries = [];
  var editingId = null;

  function store(key, value) {
    try { window.localStorage.setItem(key, JSON.stringify(value)); } catch (e) { /* storage unavailable: the log still works for this visit */ }
  }
  function read(key, fallback) {
    try {
      var raw = window.localStorage.getItem(key);
      return raw === null ? fallback : JSON.parse(raw);
    } catch (e) { return fallback; }
  }

  entries = read(LOG_KEY, []);
  if (!Array.isArray(entries)) entries = [];

  var rateInput = document.getElementById("defaultRateInput");
  var savedRate = read(RATE_KEY, null);
  if (savedRate) rateInput.value = savedRate;
  rateInput.addEventListener("change", function () {
    store(RATE_KEY, rateInput.value);
    syncRateField();
  });

  var currencySelect = document.getElementById("entryCurrency");
  var rateField = document.getElementById("entryRateField");
  var entryRate = document.getElementById("entryRate");
  function syncRateField() {
    var isUsd = currencySelect.value === "USD";
    rateField.hidden = !isUsd;
    if (isUsd && !entryRate.value) entryRate.value = rateInput.value;
  }
  currencySelect.addEventListener("change", syncRateField);

  var dateInput = document.getElementById("entryDate");
  dateInput.value = new Date().toISOString().slice(0, 10);

  function renderLog() {
    var list = document.getElementById("logList");
    var empty = document.getElementById("logEmpty");
    list.innerHTML = "";
    entries.forEach(function (entry) {
      var li = document.createElement("li");
      li.className = "log-entry";
      var main = document.createElement("div");
      main.className = "log-main";
      var amountText = entry.currency === "USD"
        ? "$" + Number(entry.amount).toLocaleString("en-NG") + " at \u20A6" + Number(entry.rate).toLocaleString("en-NG") + " = " + fmt(tools.entryNaira(entry))
        : fmt(entry.amount);
      main.innerHTML =
        '<div class="log-desc">' + esc(entry.description || "Income") + "</div>" +
        '<div class="log-meta">' + esc(entry.date || "") + " &middot; " + amountText + "</div>";
      var actions = document.createElement("div");
      actions.className = "log-actions";
      var editBtn = document.createElement("button");
      editBtn.type = "button";
      editBtn.className = "mini-btn";
      editBtn.textContent = "Edit";
      editBtn.addEventListener("click", function () { startEdit(entry.id); });
      var delBtn = document.createElement("button");
      delBtn.type = "button";
      delBtn.className = "mini-btn danger";
      delBtn.textContent = "Delete";
      delBtn.addEventListener("click", function () { removeEntry(entry.id); });
      actions.appendChild(editBtn);
      actions.appendChild(delBtn);
      li.appendChild(main);
      li.appendChild(actions);
      list.appendChild(li);
    });
    empty.hidden = entries.length > 0;
    document.getElementById("logClear").hidden = entries.length === 0;
    var total = tools.totalEntries(entries);
    document.getElementById("logTotal").textContent = fmt(total);
    document.getElementById("calcLogTotal").textContent = fmt(total);
    updateGrandTotal();
  }

  function startEdit(id) {
    var entry = entries.filter(function (e) { return e.id === id; })[0];
    if (!entry) return;
    editingId = id;
    dateInput.value = entry.date || "";
    document.getElementById("entryDesc").value = entry.description || "";
    currencySelect.value = entry.currency;
    document.getElementById("entryAmount").value = entry.amount;
    if (entry.currency === "USD") entryRate.value = entry.rate || rateInput.value;
    syncRateField();
    document.getElementById("logSubmitBtn").textContent = "Save the change";
    document.getElementById("logCancelEdit").hidden = false;
    document.getElementById("logForm").scrollIntoView({ behavior: "smooth", block: "center" });
  }

  function stopEdit() {
    editingId = null;
    document.getElementById("logSubmitBtn").textContent = "Add to my log";
    document.getElementById("logCancelEdit").hidden = true;
  }
  document.getElementById("logCancelEdit").addEventListener("click", stopEdit);

  function removeEntry(id) {
    entries = entries.filter(function (e) { return e.id !== id; });
    if (editingId === id) stopEdit();
    store(LOG_KEY, entries);
    renderLog();
  }

  document.getElementById("logClear").addEventListener("click", function () {
    entries = [];
    stopEdit();
    store(LOG_KEY, entries);
    renderLog();
  });

  document.getElementById("logForm").addEventListener("submit", function (evt) {
    evt.preventDefault();
    var amount = num("entryAmount");
    if (amount <= 0) { document.getElementById("entryAmount").focus(); return; }
    var currency = currencySelect.value;
    var entry = {
      id: editingId || "e" + Date.now() + Math.floor(Math.random() * 100000),
      date: dateInput.value,
      description: document.getElementById("entryDesc").value.trim(),
      currency: currency,
      amount: amount,
      rate: currency === "USD" ? (parseFloat(entryRate.value) || parseFloat(rateInput.value) || 0) : 0
    };
    if (editingId) {
      entries = entries.map(function (e) { return e.id === editingId ? entry : e; });
      stopEdit();
    } else {
      entries.push(entry);
    }
    entries.sort(function (a, b) { return String(a.date).localeCompare(String(b.date)); });
    store(LOG_KEY, entries);
    document.getElementById("entryDesc").value = "";
    document.getElementById("entryAmount").value = "";
    renderLog();
  });

  /* ---------------- Mode C: CSV import ---------------- */
  var csvRows = null;      // all parsed rows, header first
  var csvTxns = [];        // transactions built from the current mapping
  var importTotal = 0;

  function updateGrandTotal() {
    var grand = tools.totalEntries(entries) + importTotal;
    document.getElementById("calcImportTotal").textContent = fmt(importTotal);
    document.getElementById("calcGrandTotal").textContent = fmt(grand);
  }

  function renderTxns() {
    var wrap = document.getElementById("csvTxns");
    if (!csvTxns.length) {
      wrap.innerHTML = '<p class="hint">No money-in rows were found with these columns. Try mapping a different amount column.</p>';
    } else {
      var html = '<table class="bands txn-table"><tr><th>Use</th><th>Date</th><th>Details</th><th>Amount</th></tr>';
      csvTxns.forEach(function (t, i) {
        html +=
          '<tr><td><input type="checkbox" data-txn="' + i + '"' + (t.included ? " checked" : "") + ' aria-label="Include this row"></td>' +
          "<td>" + esc(t.date) + "</td><td>" + esc(t.description) + "</td><td>" + fmt(t.amount) + "</td></tr>";
      });
      html += "</table>";
      wrap.innerHTML = html;
      wrap.querySelectorAll("input[data-txn]").forEach(function (box) {
        box.addEventListener("change", function () {
          csvTxns[Number(box.getAttribute("data-txn"))].included = box.checked;
          refreshCsvTotal();
        });
      });
    }
    document.getElementById("csvResult").hidden = false;
    refreshCsvTotal();
  }

  function refreshCsvTotal() {
    importTotal = tools.totalTransactions(csvTxns);
    document.getElementById("csvTotal").textContent = fmt(importTotal);
    updateGrandTotal();
  }

  function applyMapping(mapping) {
    csvTxns = tools.buildTransactions(csvRows.slice(1), mapping);
    renderTxns();
  }

  function fillMappingSelects(headers) {
    ["mapDate", "mapAmount"].forEach(function (id) {
      var sel = document.getElementById(id);
      sel.innerHTML = "";
      var none = document.createElement("option");
      none.value = "-1";
      none.textContent = "Not present";
      sel.appendChild(none);
      headers.forEach(function (h, i) {
        var opt = document.createElement("option");
        opt.value = String(i);
        opt.textContent = h || ("Column " + (i + 1));
        sel.appendChild(opt);
      });
    });
  }

  document.getElementById("csvFile").addEventListener("change", function (evt) {
    var file = evt.target.files && evt.target.files[0];
    if (!file) return;
    var reader = new FileReader();
    reader.onload = function () {
      csvRows = tools.parseCSV(String(reader.result || ""));
      document.getElementById("csvMapping").hidden = true;
      document.getElementById("csvResult").hidden = true;
      csvTxns = [];
      importTotal = 0;
      updateGrandTotal();
      if (!csvRows || csvRows.length < 2) return;
      var mapping = tools.detectColumns(csvRows[0]);
      var hasMoney = mapping.credit >= 0 || mapping.amount >= 0;
      if (hasMoney) {
        applyMapping(mapping);
      } else {
        fillMappingSelects(csvRows[0]);
        document.getElementById("csvMapping").hidden = false;
      }
    };
    reader.readAsText(file);
  });

  document.getElementById("mapApply").addEventListener("click", function () {
    if (!csvRows) return;
    var dateIdx = Number(document.getElementById("mapDate").value);
    var amountIdx = Number(document.getElementById("mapAmount").value);
    var descIdx = -1;
    csvRows[0].forEach(function (h, i) {
      if (descIdx < 0 && /(desc|narrat|detail|remark|name)/i.test(String(h || ""))) descIdx = i;
    });
    applyMapping({ date: dateIdx, description: descIdx, credit: -1, debit: -1, amount: amountIdx });
    document.getElementById("csvMapping").hidden = true;
  });

  /* ---------------- Mode C: self assessment calculation ---------------- */
  document.getElementById("selfForm").addEventListener("submit", function (evt) {
    evt.preventDefault();
    var totalIncome = tools.totalEntries(entries) + importTotal;
    var r = engine.compareSelfAssessed({
      totalIncome: totalIncome,
      expenses: num("expensesInput"),
      rent: num("selfRentInput"),
      pension: num("selfPensionInput"),
      nhis: num("selfNhisInput"),
      wht: num("whtInput")
    }, rules.newLaw, rules.oldLaw);

    var summary = document.getElementById("selfSummary");
    var head;
    if (r.newLaw.tax <= 0) {
      head = "On this total, your tax under the new law comes to " + fmt(0) + ". Your income sits inside the free first slice.";
    } else {
      head = "Your tax under the new law is " + fmt(r.newLaw.tax) + " on " + fmt(r.income) + " of income.";
      if (r.wht > 0) head += " Withholding tax already took " + fmt(r.wht) + ", so the amount still to pay is " + fmt(r.stillToPayNew) + ".";
    }
    var diffLine = r.difference > 0
      ? " Under the 2025 rules the same income would have paid " + fmt(r.oldLaw.tax) + ", which is " + fmt(r.difference) + " more."
      : (r.difference < 0
        ? " Under the 2025 rules the same income would have paid " + fmt(r.oldLaw.tax) + ", which is " + fmt(-r.difference) + " less."
        : " The 2025 rules give the same figure on this income.");
    summary.innerHTML = head + diffLine +
      '<span class="drivers">Why: ' + r.drivers.map(esc).join("; ") + ".</span>";

    var rows = "";
    rows += kv("Total income recorded", fmt(r.totalIncome));
    if (r.expenses > 0) rows += kv("Business expenses taken off", fmt(r.expenses));
    rows += kv("Income the tax is worked on", fmt(r.income));
    if (r.newLaw.rentRelief > 0) rows += kv("Rent relief (20% of rent, capped)", fmt(r.newLaw.rentRelief));
    rows += kv("Chargeable income", fmt(r.newLaw.chargeable));
    rows += kv("Tax under the new law", fmt(r.newLaw.tax));
    if (r.wht > 0) {
      rows += kv("Withholding tax already paid", fmt(r.wht));
      rows += kv("Still to pay under the new law", fmt(r.stillToPayNew));
    }
    rows += kv("Effective rate on income", pct(r.newLaw.effectiveRate));
    rows += kv("Tax under the old 2025 rules", fmt(r.oldLaw.tax));
    if (r.wht > 0) rows += kv("Still to pay under the old rules", fmt(r.stillToPayOld));
    rows += '<p class="source-line">Source: Nigeria Tax Act 2025, Fourth Schedule and s.30; comparison under the Personal Income Tax Act as it applied in 2025. Rules last checked ' + rules.newLaw.meta.lastChecked + ".</p>";
    document.getElementById("selfBody").innerHTML = rows;
    var box = document.getElementById("selfResults");
    box.hidden = false;
    box.scrollIntoView({ behavior: "smooth", block: "start" });
  });

  /* ---------------- Mode D: cash trader ---------------- */
  document.getElementById("traderForm").addEventListener("submit", function (evt) {
    evt.preventDefault();
    var est = engine.estimateTrader({
      dailySales: num("salesInput"),
      daysPerWeek: num("traderDaysInput"),
      marginPercent: num("marginInput"),
      weeksPerYear: num("traderWeeksInput")
    });
    var r = engine.compareSelfAssessed({ totalIncome: est.annualProfit }, rules.newLaw, rules.oldLaw);

    var summary = document.getElementById("traderSummary");
    var head = "Estimated profit of " + fmt(est.annualProfit) + " a year gives tax of about " + fmt(r.newLaw.tax) +
      " under the standard bands of the new law.";
    var diffLine = r.difference > 0
      ? " On the 2025 rules the same profit would have paid " + fmt(r.oldLaw.tax) + "."
      : (r.difference < 0 ? " On the 2025 rules the same profit would have paid " + fmt(r.oldLaw.tax) + "." : "");
    summary.innerHTML = head + diffLine +
      '<span class="drivers">Remember the panel above: your state presumptive table may be the figure that actually applies to you.</span>';

    var rows = "";
    rows += kv("Estimated sales for the year", fmt(est.annualSales));
    rows += kv("Your margin", pct(est.marginRate));
    rows += kv("Estimated profit for the year", fmt(est.annualProfit));
    rows += kv("Tax on that profit, new law bands", fmt(r.newLaw.tax));
    rows += kv("Tax on that profit, old 2025 rules", fmt(r.oldLaw.tax));
    rows += kv("Effective rate on profit", pct(r.newLaw.effectiveRate));
    rows += '<p class="source-line">Source: Nigeria Tax Act 2025, Fourth Schedule. Presumptive tax tables are set by states and are not printed here, because none has been verified for this site.</p>';
    document.getElementById("traderBody").innerHTML = rows;
    var box = document.getElementById("traderResults");
    box.hidden = false;
    box.scrollIntoView({ behavior: "smooth", block: "start" });
  });

  renderLog();
  syncRateField();
})();
