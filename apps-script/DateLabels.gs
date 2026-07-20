/**
 * Date-label parsing for Term 1 section headers. Different terms/grades may
 * write dates as "21st July 2026", "July 21, 2026", "21/07/2026",
 * "07/21/2026", "28th April" (no year), etc. Rather than requiring an exact
 * string match against what's typed into the "Generate Dispersal" prompt,
 * both sides get parsed into {day, month, year} and compared on that.
 *
 * Ambiguous numeric dates (both parts <=12, e.g. "07/06/2026") default to
 * day/month/year (international convention), not month/day/year. Unambiguous
 * cases (one part >12) are read correctly regardless of convention.
 */

var MONTH_NAMES_ = ['january', 'february', 'march', 'april', 'may', 'june',
  'july', 'august', 'september', 'october', 'november', 'december'];

function monthIndex_(name) {
  var idx = MONTH_NAMES_.indexOf(String(name || '').toLowerCase());
  return idx === -1 ? null : idx + 1;
}

function normalizeYear_(y) {
  if (y === null || y === undefined || y === '') return null;
  var n = parseInt(y, 10);
  if (isNaN(n)) return null;
  if (String(y).length === 2) return n < 70 ? 2000 + n : 1900 + n; // 2-digit year heuristic
  return n;
}

/** Returns {day, month, year} (year may be null) or null if this doesn't look like a date at all. */
function parseDateLabel_(label) {
  var s = String(label || '').trim();
  if (!s) return null;

  // "21st July 2026" / "28th April" / "5th May"
  var m1 = /^(\d{1,2})(st|nd|rd|th)?\s+([A-Za-z]+)\.?\s*,?\s*(\d{2,4})?$/.exec(s);
  if (m1) {
    var month1 = monthIndex_(m1[3]);
    if (month1) return { day: parseInt(m1[1], 10), month: month1, year: normalizeYear_(m1[4]) };
  }

  // "July 21st, 2026" / "July 21 2026" / "July 21"
  var m2 = /^([A-Za-z]+)\.?\s+(\d{1,2})(st|nd|rd|th)?,?\s*(\d{2,4})?$/.exec(s);
  if (m2) {
    var month2 = monthIndex_(m2[1]);
    if (month2) return { day: parseInt(m2[2], 10), month: month2, year: normalizeYear_(m2[4]) };
  }

  // Numeric with separators: could be D/M/Y, M/D/Y, or Y/M/D (ISO-ish)
  var m3 = /^(\d{1,4})[\/\-.](\d{1,2})[\/\-.](\d{1,4})$/.exec(s);
  if (m3) {
    var a = parseInt(m3[1], 10), b = parseInt(m3[2], 10), c = parseInt(m3[3], 10);
    if (m3[1].length === 4) return { year: a, month: b, day: c }; // YYYY-MM-DD
    var year3 = normalizeYear_(m3[3]);
    if (a > 12) return { day: a, month: b, year: year3 };  // only valid as D/M/Y
    if (b > 12) return { day: b, month: a, year: year3 };  // only valid as M/D/Y
    return { day: a, month: b, year: year3 };               // ambiguous -> default D/M/Y
  }

  return null;
}

function looksLikeDateLabel_(label) {
  return parseDateLabel_(label) !== null;
}

/** True if two labels refer to the same calendar date (year only checked when both sides have one). */
function dateLabelsMatch_(a, b) {
  var pa = parseDateLabel_(a), pb = parseDateLabel_(b);
  if (pa && pb) {
    if (pa.day !== pb.day || pa.month !== pb.month) return false;
    if (pa.year && pb.year && pa.year !== pb.year) return false;
    return true;
  }
  return String(a || '').trim() === String(b || '').trim();
}
