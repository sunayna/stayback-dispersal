/**
 * Shared constants and rule/logistics helper functions.
 * Mirrors scripts/common.py from the Python pipeline.
 */

function safeDate_(dateLabel) {
  return dateLabel.trim().replace(/[^\w]/g, '_').replace(/^_+|_+$/g, '');
}

/** Accepts either a bare ID or a full Google Sheets/Drive-folder URL and returns just the ID. */
function extractDriveId_(idOrUrl) {
  var s = String(idOrUrl || '').trim();
  var m = /\/(?:d|folders)\/([a-zA-Z0-9-_]+)/.exec(s);
  return m ? m[1] : s;
}

/** aliases: {Term1Name -> CanonicalName}, from the "Name Aliases" tab (see loadNameAliases_). */
function normTeacher_(t, aliases) {
  var s = (t || '').trim();
  return (aliases && aliases.hasOwnProperty(s)) ? aliases[s] : s;
}

/** keywords: array of substrings to match case-insensitively (e.g. from a semicolon-separated Setting). */
function hasKeyword_(text, keywords) {
  var u = String(text || '').toUpperCase();
  return (keywords || []).some(function (k) { return k && u.indexOf(k.toUpperCase()) !== -1; });
}

/** classOrder: array of class codes from the Teachers tab header row (see loadCtData_). */
function normSbc_(s, classOrder, dlKeywords, dlLabel) {
  s = (s || '').trim();
  var u = s.toUpperCase();
  if (classOrder.indexOf(u) !== -1) return u;
  if (hasKeyword_(u, dlKeywords)) return dlLabel;
  return s;
}

function normCls_(cls, sbcFallback, classOrder) {
  var c = String(cls == null ? '' : cls).trim();
  if (!c || c === 'nan' || c === 'None') c = String(sbcFallback == null ? '' : sbcFallback).trim();
  return classOrder.indexOf(c.toUpperCase()) !== -1 ? c.toUpperCase() : c;
}

function jdToBus_(sd, jd) {
  sd = String(sd == null ? '' : sd).trim();
  jd = String(jd == null ? '' : jd).trim();
  if (sd.toLowerCase() === 'personal') return 'Personal';
  var m = /[Ss]\s*[Cc]ab\s*(\d+)/.exec(sd);
  if (m && ['NAN', 'NONE', ''].indexOf(jd.toUpperCase()) !== -1) return 'S Cab ' + m[1];
  var m2 = /[Cc][Aa][Bb]\s*0*(\d+)/.exec(sd);
  if (m2 && ['NAN', 'NONE', ''].indexOf(jd.toUpperCase()) !== -1) return 'CAB ' + String(m2[1]).padStart(2, '0');
  if (sd.toUpperCase() === 'OWN' && ['OWN', 'NAN', 'NONE', ''].indexOf(jd.toUpperCase()) !== -1) return 'Own';
  if (jd.toUpperCase() === 'OWN') return 'Own';
  if (['NAN', 'NONE', ''].indexOf(jd.toUpperCase()) !== -1) return (['nan', 'None', ''].indexOf(sd) === -1) ? sd : 'TBD';
  var m3 = /\d+/.exec(jd);
  return m3 ? ('Bus ' + parseInt(m3[0], 10)) : 'TBD';
}

/** zoneMap: {CLASS_OR_ROOM_UPPER -> {zone, personalGroup, label}}, from the "Zone Mapping" tab (see loadZoneMap_). */
function getZone_(sb, zoneMap) {
  var s = String(sb == null ? '' : sb).trim().toUpperCase();
  if (zoneMap && zoneMap.hasOwnProperty(s)) return zoneMap[s].zone;
  return '?';
}

/** Which personal-pickup section a class belongs to — independent of Zone, see loadZoneMap_. */
function getPersonalGroup_(sb, zoneMap) {
  var s = String(sb == null ? '' : sb).trim().toUpperCase();
  if (zoneMap && zoneMap.hasOwnProperty(s)) return zoneMap[s].personalGroup;
  return '?';
}

/** busMap: {Bus -> [dropRoom, building/floor, escort]}, from the "Bus Mapping" tab (see loadBusMap_). */
function getInfo_(bus, personalGroup, busMap) {
  if (bus.indexOf('Cab') !== -1 || bus.indexOf('CAB') !== -1) return ['Admin / Cab', 'Admin', 'School Cab'];
  if (bus === 'Own' || bus === 'Personal') {
    // Generic: "<Personal Group> Personal" works for any grouping, no per-group lookup needed.
    var e = personalGroup && personalGroup !== '?' ? (personalGroup + ' Personal') : 'Personal';
    return ['Own pickup', '—', e];
  }
  if (bus === 'TBD') return ['TBD', 'TBD', 'TBD'];
  return (busMap && busMap[bus]) || ['TBD', 'TBD', 'TBD'];
}

/**
 * Section key for Sheet 1 grouping — generic, not tied to any specific
 * building/zone names:
 *   - Own/personal transport -> "Personal:<PersonalGroup>"
 *   - Cab transport          -> "Cabs"
 *   - Unconfirmed transport  -> "TBD"
 *   - Otherwise              -> the building/floor name itself (from Bus Mapping)
 * Matched against the "Section Key" column in the "Dispersal Sections" tab.
 */
function getSec_(row) {
  var t = row.transport, pg = row.personalGroup, bl = row.building;
  if (t === 'Own' || t === 'Personal' || t === '') return 'Personal:' + pg;
  if (t.indexOf('Cab') !== -1 || t.indexOf('CAB') !== -1) return 'Cabs';
  if (t === 'TBD') return 'TBD';
  return bl;
}

function uniqueSorted_(arr) {
  var seen = {};
  var out = [];
  arr.forEach(function (v) { if (!seen[v]) { seen[v] = true; out.push(v); } });
  out.sort();
  return out;
}

/** "A" -> 0, "B" -> 1, ..., "Z" -> 25, "AA" -> 26, etc. (0-indexed column number). */
function columnLetterToIndex_(letter) {
  var s = String(letter || '').trim().toUpperCase();
  var idx = 0;
  for (var i = 0; i < s.length; i++) {
    idx = idx * 26 + (s.charCodeAt(i) - 64);
  }
  return idx - 1;
}
