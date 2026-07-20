/**
 * Loaders for the remaining reference-data tabs in the control spreadsheet:
 * "Bus Mapping", "Zone Mapping", and "Settings". All three degrade to an
 * empty map if their tab doesn't exist yet, same fallback style as
 * loadNameAliases_() in LoadData.gs.
 */

/**
 * "Bus Mapping" tab. Row 1 = header, columns: Bus | Drop Room | Building / Floor | Escort.
 * Returns {Bus -> [dropRoom, building, escort]}, replacing the old hardcoded BUS_INFO.
 */
function loadBusMap_() {
  var ss = SpreadsheetApp.getActiveSpreadsheet();
  var sheet = ss.getSheetByName('Bus Mapping');
  if (!sheet) return {};

  var data = sheet.getDataRange().getValues();
  var busMap = {};
  for (var i = 1; i < data.length; i++) { // skip header row
    var bus = cellAt_(data, i, 0);
    if (!bus) continue;
    busMap[bus] = [cellAt_(data, i, 1), cellAt_(data, i, 2), cellAt_(data, i, 3)];
  }
  return busMap;
}

/**
 * "Zone Mapping" tab. Row 1 = header, columns: Class | Zone | Personal Group.
 * Covers 7A-7I, "DL Lab", and whatever room the "Assessment Room" setting
 * names (e.g. "Third Lang Room") — one generic lookup replaces the old
 * hardcoded ABCDEF/GHI/Lab groupings.
 *
 * "Zone" and "Personal Group" are deliberately separate concepts: Zone drives
 * the sub-grouping shown *within* every Sheet-1 section (including bus
 * sections), while Personal Group decides how own/personal-transport
 * students get split into their own top-level sections. They happen to be
 * the same 3-way split for Grade 7 (ABCDEF/GHI/Lab), but that's a Grade-7
 * choice, not a rule — another grade could leave Personal Group blank for
 * every row to get a single combined "Personal" section regardless of zone,
 * or split it some other way entirely. If "Personal Group" is left blank for
 * a row, it falls back to that row's Zone value.
 *
 * Returns {CLASS_OR_ROOM_UPPER -> {zone, personalGroup, label}} — label keeps
 * the sheet's original casing (e.g. "DL Lab") for display; the uppercase key
 * is just for case-insensitive lookup in getZone_() / getPersonalGroup_().
 */
function loadZoneMap_() {
  var ss = SpreadsheetApp.getActiveSpreadsheet();
  var sheet = ss.getSheetByName('Zone Mapping');
  if (!sheet) return {};

  var data = sheet.getDataRange().getValues();
  var zoneMap = {};
  for (var i = 1; i < data.length; i++) { // skip header row
    var cls = cellAt_(data, i, 0);
    var zone = cellAt_(data, i, 1);
    var personalGroup = cellAt_(data, i, 2) || zone;
    if (cls && zone) zoneMap[cls.toUpperCase()] = { zone: zone, personalGroup: personalGroup, label: cls };
  }
  return zoneMap;
}

/**
 * "Settings" tab. Row 1 = header, columns: Setting | Value.
 * Returns {SettingName -> Value}; use getSetting_() to read one with a fallback.
 */
function loadSettings_() {
  var ss = SpreadsheetApp.getActiveSpreadsheet();
  var sheet = ss.getSheetByName('Settings');
  if (!sheet) return {};

  var data = sheet.getDataRange().getValues();
  var settings = {};
  for (var i = 1; i < data.length; i++) { // skip header row
    var key = cellAt_(data, i, 0);
    var value = cellAt_(data, i, 1);
    if (key) settings[key] = value;
  }
  return settings;
}

function getSetting_(settings, key, fallback) {
  return (settings && settings.hasOwnProperty(key) && settings[key]) ? settings[key] : fallback;
}

/**
 * "Dispersal Sections" tab. Row 1 = header, columns: Section Key | Label | Color | Order | Detail.
 * Section Key must match what getSec_() produces: a building/floor name (from
 * Bus Mapping), "Personal:<PersonalGroup>" (must match a "Personal Group"
 * value in Zone Mapping exactly), "Cabs", or "TBD". Replaces the old
 * hardcoded SECTIONS array in BuildSheet.gs.
 * Returns [{key, label, color, order, detail}], sorted by Order ascending.
 */
function loadDispersalSections_() {
  var ss = SpreadsheetApp.getActiveSpreadsheet();
  var sheet = ss.getSheetByName('Dispersal Sections');
  if (!sheet) return [];

  var data = sheet.getDataRange().getValues();
  var sections = [];
  for (var i = 1; i < data.length; i++) { // skip header row
    var key = cellAt_(data, i, 0);
    if (!key) continue;
    sections.push({
      key: key,
      label: cellAt_(data, i, 1) || key,
      color: cellAt_(data, i, 2) || '7B7B7B',
      order: Number(cellAt_(data, i, 3)) || (i + 1),
      detail: cellAt_(data, i, 4),
    });
  }
  sections.sort(function (a, b) { return a.order - b.order; });
  return sections;
}

/**
 * Builds the Tuesday Sheet column map from Settings rows like "Name Column"
 * -> "B". Defaults match the original layout, so existing Settings tabs
 * without these rows keep working unchanged; add a row to override any of
 * them if the Tuesday Sheet's columns ever move.
 */
function buildColumnMap_(settings) {
  var DEFAULTS = {
    'Date Column': 'A', 'Name Column': 'B', 'Class Column': 'D', 'Subject Column': 'E',
    'S/B Class Column': 'F', 'Assessment Column': 'G', 'Teacher Column': 'H',
    'SD Column': 'I', 'JD Column': 'J', 'Comment Column': 'K',
  };
  return {
    date: columnLetterToIndex_(getSetting_(settings, 'Date Column', DEFAULTS['Date Column'])),
    name: columnLetterToIndex_(getSetting_(settings, 'Name Column', DEFAULTS['Name Column'])),
    cls: columnLetterToIndex_(getSetting_(settings, 'Class Column', DEFAULTS['Class Column'])),
    subject: columnLetterToIndex_(getSetting_(settings, 'Subject Column', DEFAULTS['Subject Column'])),
    sbc: columnLetterToIndex_(getSetting_(settings, 'S/B Class Column', DEFAULTS['S/B Class Column'])),
    assessment: columnLetterToIndex_(getSetting_(settings, 'Assessment Column', DEFAULTS['Assessment Column'])),
    teacher: columnLetterToIndex_(getSetting_(settings, 'Teacher Column', DEFAULTS['Teacher Column'])),
    sd: columnLetterToIndex_(getSetting_(settings, 'SD Column', DEFAULTS['SD Column'])),
    jd: columnLetterToIndex_(getSetting_(settings, 'JD Column', DEFAULTS['JD Column'])),
    comment: columnLetterToIndex_(getSetting_(settings, 'Comment Column', DEFAULTS['Comment Column'])),
  };
}
