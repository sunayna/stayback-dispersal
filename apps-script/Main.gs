/**
 * Entry point — custom menu + orchestration of the 4 pipeline stages.
 * Bind this Apps Script project to a dedicated "Stayback Control" Google
 * Sheet (any blank Sheet works); opening it will show the "Stayback" menu.
 */

function onOpen() {
  SpreadsheetApp.getUi()
    .createMenu('Stayback')
    .addItem('Generate Dispersal', 'runGenerateDispersal')
    .addToUi();
}

/** Reads the date straight from Settings -> "Date" — no prompt. */
function runGenerateDispersal() {
  var ui = SpreadsheetApp.getUi();
  var dateLabel = getSetting_(loadSettings_(), 'Date', null);
  if (!dateLabel) {
    ui.alert('Error', 'Add a "Date" row to the Settings tab before running this (any format works, e.g. "21st July 2026" or "21/07/2026").', ui.ButtonSet.OK);
    return;
  }

  try {
    var url = generateDispersal(dateLabel);
    showOpenLinkDialog_(url, dateLabel);
  } catch (e) {
    ui.alert('Error', e.message, ui.ButtonSet.OK);
  }
}

/**
 * Tries to auto-open the generated Sheet in a new tab; browsers often block
 * a popup that isn't a direct result of a click, so this also shows a real
 * clickable link as a fallback rather than failing silently. Self-closes if
 * the auto-open succeeds.
 */
function showOpenLinkDialog_(url, dateLabel) {
  var html = HtmlService.createHtmlOutput(
    '<div style="font-family:Arial,sans-serif;text-align:center;padding:20px;">' +
    '<p style="margin:0 0 14px;">Dispersal plan generated for <b>' + dateLabel + '</b>.</p>' +
    '<p style="margin:0 0 10px;"><a href="' + url + '" target="_blank" ' +
    'style="display:inline-block;padding:10px 22px;background:#2F5496;color:#fff;' +
    'text-decoration:none;border-radius:4px;font-weight:bold;">Open Dispersal Sheet</a></p>' +
    '<p style="margin:0;color:#666;font-size:12px;">Opens automatically — click above if it didn\'t.</p>' +
    '</div>' +
    '<script>' +
    'var w = window.open(' + JSON.stringify(url) + ', "_blank");' +
    'if (w) { setTimeout(function () { google.script.host.close(); }, 300); }' +
    '</script>'
  ).setWidth(360).setHeight(170);
  SpreadsheetApp.getUi().showModalDialog(html, 'Dispersal Plan Ready');
}

/** Callable directly from the script editor too, e.g. for testing without the menu. */
function generateDispersal(dateLabel) {
  var settings = loadSettings_();
  var teachersTabName = getSetting_(settings, 'Teachers Tab Name', null);
  var assessmentRoom = getSetting_(settings, 'Assessment Room', null);
  var dlLabel = getSetting_(settings, 'DL Lab Label', null);
  var dlKeywordsRaw = getSetting_(settings, 'DL Lab Keywords', null);
  var grade = getSetting_(settings, 'Grade', null); // both the display label and the Tuesday Sheet tab name
  var tuesdaySheetId = extractDriveId_(getSetting_(settings, 'Tuesday Sheet', null));
  var outputFolderId = extractDriveId_(getSetting_(settings, 'Output Folder', null));
  var excludeKeywordsRaw = getSetting_(settings, 'Exclude Comment Keywords', ''); // optional

  var missing = [];
  if (!teachersTabName) missing.push('Teachers Tab Name');
  if (!assessmentRoom) missing.push('Assessment Room');
  if (!dlLabel) missing.push('DL Lab Label');
  if (!dlKeywordsRaw) missing.push('DL Lab Keywords');
  if (!grade) missing.push('Grade');
  if (!tuesdaySheetId) missing.push('Tuesday Sheet');
  if (!outputFolderId) missing.push('Output Folder');
  if (missing.length) {
    throw new Error('Add these rows to the Settings tab before running this: ' + missing.join(', '));
  }
  var dlKeywords = dlKeywordsRaw.split(';').map(function (k) { return k.trim(); }).filter(function (k) { return k; });
  var excludeKeywords = excludeKeywordsRaw.split(';').map(function (k) { return k.trim(); }).filter(function (k) { return k; });
  var cols = buildColumnMap_(settings);

  var ctData = loadCtData_(teachersTabName);
  var aliases = loadNameAliases_();
  var zoneMap = loadZoneMap_();
  var busMap = loadBusMap_();
  var sectionDefs = loadDispersalSections_();

  var rawRows = loadTuesdaySheetStudents_(dateLabel, aliases, ctData.classOrder, dlKeywords, dlLabel, tuesdaySheetId, grade, excludeKeywords, cols);
  Logger.log('Found %s students in the "%s" section', rawRows.length, dateLabel);

  var applied = applyRules_(rawRows, ctData.teacherCt, assessmentRoom, ctData.classOrder, dlKeywords, dlLabel);
  var finalRows = deriveLogistics_(applied.assignedRows, zoneMap, busMap, ctData.classOrder, dlLabel);
  finalRows = assignEscorts_(finalRows, sectionDefs, ctData.subjectTeachers, ctData.teacherCt, ctData.teacherOrder);

  var tbdCount = finalRows.filter(function (r) { return r.transport === 'TBD'; }).length;
  Logger.log('Transport confirmed: %s | TBD: %s', finalRows.length - tbdCount, tbdCount);

  var url = buildDispersalSheet_(finalRows, applied.teacherRuleUsed, ctData.teacherCt, ctData.teacherTeaches, dateLabel, ctData.teacherOrder, zoneMap, busMap, assessmentRoom, grade, sectionDefs, dlLabel, outputFolderId);
  Logger.log('Saved to: %s', url);
  return url;
}
