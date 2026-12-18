(function (root) {
  'use strict';

  var MAX_ROWS = 100;
  var MAX_DESC = 80;
  var MAX_AMOUNT_TEXT = 16;
  var MIN_YEAR = 1990;
  var MAX_YEAR = 2100;

  var MONTHS = ['Januar', 'Februar', 'März', 'April', 'Mai', 'Juni', 'Juli',
    'August', 'September', 'Oktober', 'November', 'Dezember'];
  var MONTHS_SHORT = ['Jan', 'Feb', 'Mär', 'Apr', 'Mai', 'Jun', 'Jul', 'Aug', 'Sep', 'Okt', 'Nov', 'Dez'];

  function isLeap(y) {
    return (y % 4 === 0 && y % 100 !== 0) || y % 400 === 0;
  }
  function daysInMonth(y, m) {
    return [31, isLeap(y) ? 29 : 28, 31, 30, 31, 30, 31, 31, 30, 31, 30, 31][m - 1];
  }
  function isValidDate(y, m, d) {
    return Number.isInteger(y) && Number.isInteger(m) && Number.isInteger(d) &&
      y >= 1000 && y <= 9999 && m >= 1 && m <= 12 && d >= 1 && d <= daysInMonth(y, m);
  }
  function pad2(n) { return (n < 10 ? '0' : '') + n; }

  // ---------- Beträge (immer in Cent rechnen, keine Rundungsfehler) ----------

  // Text -> {ok:true, cents:null} (leer) | {ok:true, cents:123} | {ok:false}
  function parseAmount(text) {
    var s = String(text == null ? '' : text).replace(/[\s\u00a0€]/g, '');
    if (s === '') return { ok: true, cents: null };
    var neg = false;
    if (s.charAt(0) === '-' || s.charAt(0) === '+') {
      neg = s.charAt(0) === '-';
      s = s.slice(1);
    }
    if (s.indexOf(',') >= 0) {
      s = s.replace(/\./g, '').replace(',', '.');
    } else if (/^\d{1,3}(\.\d{3})+$/.test(s)) {
      s = s.replace(/\./g, ''); // 1.250 = tausendzweihundertfünfzig
    }
    if (!/^\d{1,9}(\.\d{1,2})?$/.test(s)) return { ok: false };
    var parts = s.split('.');
    var euros = parseInt(parts[0], 10);
    var frac = parts.length > 1 ? parseInt((parts[1] + '0').slice(0, 2), 10) : 0;
    var cents = euros * 100 + frac;
    return { ok: true, cents: neg ? -cents : cents };
  }

  // 123456 -> "1.234,56"  (thousands:false -> "1234,56")
  function formatCents(c, thousands) {
    var neg = c < 0;
    var a = Math.abs(c);
    var euros = Math.floor(a / 100);
    var frac = a % 100;
    var es = String(euros);
    if (thousands !== false) es = es.replace(/\B(?=(\d{3})+(?!\d))/g, '.');
    return (neg ? '-' : '') + es + ',' + pad2(frac);
  }
  function formatEuro(c) { return formatCents(c) + ' €'; }

  // ---------- Datum ----------

  function fourDigitYear(p) {
    if (/^\d{2}$/.test(p)) return 2000 + parseInt(p, 10);
    if (/^\d{4}$/.test(p)) return parseInt(p, 10);
    return NaN;
  }

  // Erlaubt: 15 | 15.03 | 15.03. | 15.03.26 | 15.03.2026 | 1503 | 150326 | 15032026
  // Fehlende Teile (Monat, Jahr) kommen aus dem gerade geöffneten Monat.
  function normalizeDate(text, year, month) {
    var t = String(text == null ? '' : text).trim();
    var bad = { ok: false, error: 'Bitte so eingeben: 15 oder 15.03.2026' };
    if (t === '') return { ok: true, empty: true, text: '', inMonth: true };
    if (!/^[\d.]+$/.test(t)) return bad;
    var d, m, y;
    if (t.indexOf('.') >= 0) {
      var parts = t.replace(/\.$/, '').split('.');
      if (parts.length < 1 || parts.length > 3) return bad;
      for (var i = 0; i < parts.length; i++) {
        if (!/^\d{1,4}$/.test(parts[i])) return bad;
      }
      d = parseInt(parts[0], 10);
      m = parts.length >= 2 ? parseInt(parts[1], 10) : month;
      y = parts.length === 3 ? fourDigitYear(parts[2]) : year;
    } else {
      var n = t.length;
      if (n <= 2) { d = parseInt(t, 10); m = month; y = year; }
      else if (n === 4) { d = parseInt(t.slice(0, 2), 10); m = parseInt(t.slice(2), 10); y = year; }
      else if (n === 6) { d = parseInt(t.slice(0, 2), 10); m = parseInt(t.slice(2, 4), 10); y = fourDigitYear(t.slice(4)); }
      else if (n === 8) { d = parseInt(t.slice(0, 2), 10); m = parseInt(t.slice(2, 4), 10); y = parseInt(t.slice(4), 10); }
      else return bad;
    }
    if (!isValidDate(y, m, d)) return { ok: false, error: 'Dieses Datum gibt es nicht.' };
    return { ok: true, text: pad2(d) + '.' + pad2(m) + '.' + y, inMonth: (m === month && y === year) };
  }

  // Für jede Zeile das gültige Datum: eigenes, sonst das der Zeile darüber
  function effectiveDates(rows, year, month) {
    var out = [];
    var last = '';
    for (var i = 0; i < rows.length; i++) {
      var n = normalizeDate(rows[i].date, year, month);
      if (n.ok && !n.empty) last = n.text;
      out.push(last);
    }
    return out;
  }

  // ---------- Zeilen und Summen ----------

  function newId() {
    return 'r' + Date.now().toString(36) + Math.random().toString(36).slice(2, 8);
  }
  function emptyRow() { return { id: newId(), date: '', desc: '', food: '', other: '' }; }
  function isEmptyRow(r) {
    return !String(r.date).trim() && !String(r.desc).trim() && !String(r.food).trim() && !String(r.other).trim();
  }

  function monthTotals(rows) {
    var food = 0, other = 0;
    for (var i = 0; i < rows.length; i++) {
      var f = parseAmount(rows[i].food);
      var o = parseAmount(rows[i].other);
      if (f.ok && f.cents !== null) food += f.cents;
      if (o.ok && o.cents !== null) other += o.cents;
    }
    return { food: food, other: other, total: food + other };
  }

  // ---------- Speicher-Daten ----------

  function str(v, max) { return (typeof v === 'string' ? v : '').slice(0, max); }

  function sanitizeRows(list) {
    var rows = [];
    var seen = {};
    if (!Array.isArray(list)) return rows;
    for (var i = 0; i < list.length && rows.length < MAX_ROWS; i++) {
      var r = list[i];
      if (!r || typeof r !== 'object') continue;
      var id = (typeof r.id === 'string' && r.id && !seen[r.id]) ? r.id : newId();
      while (seen[id]) id = newId();
      seen[id] = true;
      rows.push({
        id: id,
        date: str(r.date, 10),
        desc: str(r.desc, MAX_DESC),
        food: str(r.food, MAX_AMOUNT_TEXT),
        other: str(r.other, MAX_AMOUNT_TEXT)
      });
    }
    while (rows.length && isEmptyRow(rows[rows.length - 1])) rows.pop();
    return rows;
  }

  function sanitizeMonths(rawMonths) {
    var months = {};
    if (!rawMonths || typeof rawMonths !== 'object') return months;
    for (var m = 1; m <= 12; m++) {
      var rows = sanitizeRows(rawMonths[String(m)]);
      if (rows.length) months[String(m)] = rows;
    }
    return months;
  }

  // {years:{ "2026": {"1":[rows], ...} }}
  function sanitizeData(raw) {
    var out = { years: {} };
    if (!raw || typeof raw !== 'object' || !raw.years || typeof raw.years !== 'object') return out;
    Object.keys(raw.years).forEach(function (k) {
      var y = parseInt(k, 10);
      if (!/^\d{4}$/.test(k) || y < MIN_YEAR || y > MAX_YEAR) return;
      var months = sanitizeMonths(raw.years[k]);
      if (Object.keys(months).length) out.years[String(y)] = months;
    });
    return out;
  }

  // ---------- Sicherung (Datei) ----------

  function makeBackup(year, data) {
    return {
      app: 'ausgaben',
      v: 1,
      year: year,
      months: (data.years[String(year)] || {})
    };
  }

  // Datei-Inhalt -> {year, months} oder null
  function readBackup(obj) {
    if (!obj || typeof obj !== 'object' || obj.app !== 'ausgaben') return null;
    var y = parseInt(obj.year, 10);
    if (!(y >= MIN_YEAR && y <= MAX_YEAR)) return null;
    return { year: y, months: sanitizeMonths(obj.months) };
  }

  // ---------- Tabelle für Excel (CSV) ----------

  function csvField(s) {
    s = String(s == null ? '' : s);
    if (/^[=+\-@]/.test(s)) s = "'" + s; // verhindert Formeln aus Beschreibungen
    if (/[;"\r\n]/.test(s)) s = '"' + s.replace(/"/g, '""') + '"';
    return s;
  }

  function toCsv(year, monthsObj) {
    var lines = [['Monat', 'Datum', 'Beschreibung', 'Lebensmittel (EUR)', 'Sonstiges (EUR)'].join(';')];
    var yFood = 0, yOther = 0;
    for (var m = 1; m <= 12; m++) {
      var rows = (monthsObj && monthsObj[String(m)]) || [];
      var used = rows.filter(function (r) { return !isEmptyRow(r); });
      if (!used.length) continue;
      var dates = effectiveDates(rows, year, m);
      for (var i = 0; i < rows.length; i++) {
        if (isEmptyRow(rows[i])) continue;
        var f = parseAmount(rows[i].food);
        var o = parseAmount(rows[i].other);
        lines.push([
          csvField(MONTHS[m - 1]),
          csvField(dates[i]),
          csvField(rows[i].desc),
          f.ok && f.cents !== null ? formatCents(f.cents, false) : '',
          o.ok && o.cents !== null ? formatCents(o.cents, false) : ''
        ].join(';'));
      }
      var t = monthTotals(rows);
      yFood += t.food; yOther += t.other;
      lines.push([csvField('Summe ' + MONTHS[m - 1]), '', '', formatCents(t.food, false), formatCents(t.other, false)].join(';'));
      lines.push([csvField('Gesamt ' + MONTHS[m - 1]), '', '', formatCents(t.total, false), ''].join(';'));
    }
    lines.push([csvField('Summe ' + year), '', '', formatCents(yFood, false), formatCents(yOther, false)].join(';'));
    lines.push([csvField('Gesamt ' + year), '', '', formatCents(yFood + yOther, false), ''].join(';'));
    return lines.join('\r\n') + '\r\n';
  }

  var api = {
    MAX_ROWS: MAX_ROWS, MAX_DESC: MAX_DESC, MAX_AMOUNT_TEXT: MAX_AMOUNT_TEXT,
    MIN_YEAR: MIN_YEAR, MAX_YEAR: MAX_YEAR,
    MONTHS: MONTHS, MONTHS_SHORT: MONTHS_SHORT,
    daysInMonth: daysInMonth, isValidDate: isValidDate,
    parseAmount: parseAmount, formatCents: formatCents, formatEuro: formatEuro,
    normalizeDate: normalizeDate, effectiveDates: effectiveDates,
    newId: newId, emptyRow: emptyRow, isEmptyRow: isEmptyRow,
    monthTotals: monthTotals,
    sanitizeRows: sanitizeRows, sanitizeData: sanitizeData,
    makeBackup: makeBackup, readBackup: readBackup,
    toCsv: toCsv
  };

  if (typeof module !== 'undefined' && module.exports) {
    module.exports = api;
  } else {
    root.Ausgaben = api;
  }
})(typeof window !== 'undefined' ? window : this);
