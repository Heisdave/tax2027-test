/*
 * Income tools for the irregular income mode: the on-device income log
 * and the client side CSV import. Pure functions, shared by the browser
 * page and the Node tests. Nothing here talks to a network or a server.
 */
(function (global) {
  "use strict";

  /* Naira value of one log entry. USD entries convert at the rate that
   * was recorded with the entry, never at a fetched rate. */
  function entryNaira(entry) {
    var amount = Math.max(0, Number(entry.amount) || 0);
    if (entry.currency === "USD") {
      var rate = Math.max(0, Number(entry.rate) || 0);
      return amount * rate;
    }
    return amount;
  }

  function totalEntries(entries) {
    var total = 0;
    for (var i = 0; i < entries.length; i++) total += entryNaira(entries[i]);
    return total;
  }

  /* Parse a money cell from a bank or exchange export. Handles thousands
   * separators, currency symbols and codes, and (1,234) negatives.
   * Returns null when the cell holds no readable number. */
  function parseAmount(text) {
    if (text === null || text === undefined) return null;
    var s = String(text).trim();
    if (!s) return null;
    var negative = false;
    if (/^\(.*\)$/.test(s)) { negative = true; s = s.slice(1, -1); }
    s = s.replace(/[\u20A6$,\s]/g, "").replace(/NGN/gi, "").replace(/USD/gi, "");
    if (/^-/.test(s)) { negative = true; s = s.slice(1); }
    if (!/^\d*(\.\d+)?$/.test(s) || s === "" || s === ".") return null;
    var v = parseFloat(s);
    return negative ? -v : v;
  }

  /* Small CSV reader: quoted fields, embedded commas and newlines,
   * CRLF line endings. Returns an array of rows, each an array of cells. */
  function parseCSV(text) {
    var rows = [];
    var row = [];
    var cell = "";
    var inQuotes = false;
    var s = String(text === null || text === undefined ? "" : text);
    for (var i = 0; i < s.length; i++) {
      var ch = s[i];
      if (inQuotes) {
        if (ch === '"') {
          if (s[i + 1] === '"') { cell += '"'; i++; }
          else inQuotes = false;
        } else {
          cell += ch;
        }
      } else if (ch === '"') {
        inQuotes = true;
      } else if (ch === ",") {
        row.push(cell); cell = "";
      } else if (ch === "\n" || ch === "\r") {
        if (ch === "\r" && s[i + 1] === "\n") i++;
        row.push(cell); cell = "";
        rows.push(row); row = [];
      } else {
        cell += ch;
      }
    }
    if (cell !== "" || row.length > 0) { row.push(cell); rows.push(row); }
    return rows.filter(function (r) {
      return r.length > 1 || (r.length === 1 && String(r[0]).trim() !== "");
    });
  }

  /* Guess which columns are which from a header row. Any index can stay
   * at -1 (not found); the page then asks the user to map by hand. */
  function detectColumns(headerRow) {
    var found = { date: -1, description: -1, credit: -1, debit: -1, amount: -1 };
    headerRow.forEach(function (h, i) {
      var name = String(h || "").toLowerCase();
      if (found.date < 0 && /(date|time)/.test(name)) found.date = i;
      else if (found.credit < 0 && /(credit|deposit|inflow|received)/.test(name)) found.credit = i;
      else if (found.debit < 0 && /(debit|withdrawal|outflow|paid out)/.test(name)) found.debit = i;
      else if (found.amount < 0 && /(amount|value|sum|total)/.test(name)) found.amount = i;
      else if (found.description < 0 && /(desc|narrat|detail|remark|particular|memo|beneficiary|sender|name)/.test(name)) found.description = i;
    });
    return found;
  }

  /* Turn data rows into transactions using a column mapping.
   * Credit only: with a credit column, only positive credits count.
   * With a single amount column, only positive values count (money in);
   * negative rows are treated as money out and left out of the list. */
  function buildTransactions(rows, mapping) {
    var txns = [];
    rows.forEach(function (row, idx) {
      var amount = null;
      if (mapping.credit >= 0) {
        amount = parseAmount(row[mapping.credit]);
        if (amount === null || amount <= 0) return;
      } else if (mapping.amount >= 0) {
        amount = parseAmount(row[mapping.amount]);
        if (amount === null || amount <= 0) return;
      } else {
        return;
      }
      txns.push({
        index: idx,
        date: mapping.date >= 0 ? String(row[mapping.date] || "") : "",
        description: mapping.description >= 0 ? String(row[mapping.description] || "") : "",
        amount: amount,
        included: true
      });
    });
    return txns;
  }

  function totalTransactions(txns) {
    var total = 0;
    txns.forEach(function (t) { if (t.included) total += t.amount; });
    return total;
  }

  var api = {
    entryNaira: entryNaira,
    totalEntries: totalEntries,
    parseAmount: parseAmount,
    parseCSV: parseCSV,
    detectColumns: detectColumns,
    buildTransactions: buildTransactions,
    totalTransactions: totalTransactions
  };
  if (typeof module !== "undefined" && module.exports) {
    module.exports = api;
  }
  global.IncomeTools = api;
})(typeof window !== "undefined" ? window : globalThis);
