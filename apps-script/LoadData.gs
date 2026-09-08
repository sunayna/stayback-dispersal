/**
 * Stage 1 — Load data
 * Reads the Teachers tab (name comes from Settings -> "Teachers Tab Name",
 * in this same control Spreadsheet) and the external Term 1 Sheet (from
 * Settings -> "Tuesday Sheet", tab name from Settings -> "Grade") for one
 * date section.
 * Mirrors scripts/01_load_data.py, but the CTs source has moved from a
 * separate Google Sheet into a tab here — see loadCtData_() below.
 */

/**
 * Reads a cell as a trimmed string. If Sheets auto-converted the cell into a
 * real Date object (easy to do by accident, e.g. typing "4 August 2026" into
 * the Settings "Date" row), a plain String(v) produces JS's verbose native
 * format ("Tue Aug 04 2026 00:00:00 GMT+0530 (India Standard Time)") — that
 * leaked into filenames/titles/logs. Format Date cells as "D Month YYYY"
 * instead, which parseDateLabel_ (DateLabels.gs) already understands.
 */
function cellAt_(data, r, c) {
  if (r >= data.length || c >= data[r].length) return '';
  var v = data[r][c];
  if (v === null || v === undefined) return '';
  if (v instanceof Date) return formatCellDate_(v);
  return String(v).trim();
}

var MONTH_NAMES_FULL_ = ['January', 'February', 'March', 'April', 'May', 'June',
  'July', 'August', 'September', 'October', 'November', 'December'];

function formatCellDate_(d) {
  return d.getDate() + ' ' + MONTH_NAMES_FULL_[d.getMonth()] + ' ' + d.getFullYear();
}

/**
 * Reads the Teachers grid (Subject rows x Class columns, ending in
 * "Class Teacher 1" and "Class Teacher 2" rows). Layout is discovered by
 * label, not fixed row/column offsets or a hardcoded grade prefix, so this
 * works unchanged for any grade:
 *   - the header row is whichever row has "Subject" in column A
 *   - class columns are read directly from that header row's text (e.g. a
 *     header cell "7A", or "H (Sanskrit)" -> "7H" with the parenthetical
 *     stripped) — whatever is actually written there becomes the class code,
 *     in whatever order the columns are in
 *   - every row between the header and "Class Teacher 1" is treated as a
 *     subject row, feeding teacherTeaches (informational only)
 *   - "Class Teacher 1" and "Class Teacher 2" are each matched by their own
 *     label (not by position), so they don't need to be adjacent rows;
 *     "Class Teacher 2" is optional — some classes may only have one CT
 *
 * Returns:
 *   teacherCt      - teacher -> [CT classes], drives the CT-preference rule
 *                    and escort-assignment rule 3
 *   teacherTeaches - teacher -> [classes taught], informational only
 *   subjectTeachers - subject label -> [teachers who teach it, any class],
 *                    drives escort-assignment rule 2 (see AssignEscorts.gs)
 *   teacherOrder   - display order for the "Stayback Teachers" sheet: walk
 *                    the class columns left to right, CT1 row then CT2 row,
 *                    first occurrence wins; also the rule-4 escort fallback
 *                    order
 *   classOrder     - the class codes in column order, e.g. ["7A",...,"7I"];
 *                    replaces the old hardcoded CLASS_ORDER everywhere else
 */
function loadCtData_(teachersTabName) {
  var ss = SpreadsheetApp.getActiveSpreadsheet();
  var sheet = ss.getSheetByName(teachersTabName);
  if (!sheet) throw new Error('Tab "' + teachersTabName + '" not found in this spreadsheet.');
  var data = sheet.getDataRange().getValues();
  var SKIP = ['nan', 'none', ''];

  var headerRowIdx = -1;
  for (var i = 0; i < data.length; i++) {
    if (cellAt_(data, i, 0).toLowerCase() === 'subject') { headerRowIdx = i; break; }
  }
  if (headerRowIdx === -1) {
    throw new Error('Could not find the header row (a cell reading "Subject" in column A) in "' + teachersTabName + '".');
  }

  // Column -> class code, read directly from the header row text (parenthetical stripped)
  var colClass = {};
  var headerRow = data[headerRowIdx];
  for (var c = 1; c < headerRow.length; c++) {
    var label = String(headerRow[c] || '').replace(/\(.*\)/, '').trim();
    if (label) colClass[c] = label.toUpperCase();
  }
  var classCols = Object.keys(colClass).map(Number).sort(function (a, b) { return a - b; });
  var classOrder = classCols.map(function (c) { return colClass[c]; });

  var ct1RowIdx = -1, ct2RowIdx = -1;
  for (var j = headerRowIdx + 1; j < data.length; j++) {
    var rowLabel = cellAt_(data, j, 0).toLowerCase();
    if (rowLabel === 'class teacher 1') ct1RowIdx = j;
    else if (rowLabel === 'class teacher 2') ct2RowIdx = j;
  }
  if (ct1RowIdx === -1) {
    throw new Error('Could not find the "Class Teacher 1" row in "' + teachersTabName + '".');
  }

  // Subject rows (everything between the header and Class Teacher 1) -> teacherTeaches + subjectTeachers
  var teacherTeaches = {};
  var subjectTeachers = {}; // subject label -> [teachers who teach it, any class] — for escort rule 2
  for (var r = headerRowIdx + 1; r < ct1RowIdx; r++) {
    var subjLabel = cellAt_(data, r, 0);
    if (!subjLabel) continue;
    var teachersForSubject = subjectTeachers[subjLabel] = subjectTeachers[subjLabel] || [];
    classCols.forEach(function (c) {
      var cls = colClass[c];
      var t = cellAt_(data, r, c);
      if (t && SKIP.indexOf(t.toLowerCase()) === -1) {
        teacherTeaches[t] = teacherTeaches[t] || [];
        if (teacherTeaches[t].indexOf(cls) === -1) teacherTeaches[t].push(cls);
        if (teachersForSubject.indexOf(t) === -1) teachersForSubject.push(t);
      }
    });
  }

  // Class Teacher 1 / 2 rows -> teacherCt + teacherOrder
  var ctRows = [ct1RowIdx];
  if (ct2RowIdx !== -1) ctRows.push(ct2RowIdx);

  var teacherCt = {};
  var teacherOrder = [];
  classCols.forEach(function (c) {
    var cls = colClass[c];
    ctRows.forEach(function (r) {
      var t = cellAt_(data, r, c);
      if (t && SKIP.indexOf(t.toLowerCase()) === -1) {
        teacherCt[t] = teacherCt[t] || [];
        if (teacherCt[t].indexOf(cls) === -1) teacherCt[t].push(cls);
        if (teacherOrder.indexOf(t) === -1) teacherOrder.push(t);
      }
    });
  });

  return { teacherCt: teacherCt, teacherTeaches: teacherTeaches, subjectTeachers: subjectTeachers, teacherOrder: teacherOrder, classOrder: classOrder };
}

/**
 * Reads the "Name Aliases" tab (Term 1's short/inconsistent names -> the
 * canonical names used in the "Grade 7 Teachers" tab). Row 1 = header,
 * col A = Term 1 Name, col B = Canonical Name. Missing tab -> no aliases
 * (names are used as-is, same as an unmapped name would be anyway).
 */
function loadNameAliases_() {
  var ss = SpreadsheetApp.getActiveSpreadsheet();
  var sheet = ss.getSheetByName('Name Aliases');
  if (!sheet) return {};

  var data = sheet.getDataRange().getValues();
  var aliases = {};
  for (var i = 1; i < data.length; i++) { // skip header row
    var term1Name = cellAt_(data, i, 0);
    var canonical = cellAt_(data, i, 1);
    if (term1Name && canonical) aliases[term1Name] = canonical;
  }
  return aliases;
}

/**
 * cols: {date, name, cls, subject, sbc, assessment, teacher, sd, jd, comment},
 * each a 0-indexed column number — see buildColumnMap_ in Main.gs, which
 * reads these from Settings (e.g. "Name Column" -> "B") so a reordered or
 * inserted column in the Tuesday Sheet never has to mean a code change.
 */
function loadTuesdaySheetStudents_(dateLabel, aliases, classOrder, dlKeywords, dlLabel, sheetId, tabName, excludeKeywords, cols) {
  var ss = SpreadsheetApp.openById(sheetId);
  var sheet = ss.getSheetByName(tabName);
  if (!sheet) throw new Error('Tab "' + tabName + '" not found in the Tuesday Sheet spreadsheet.');
  var data = sheet.getDataRange().getValues();

  var si = null, ei = data.length;
  for (var i = 0; i < data.length; i++) {
    var c0 = cellAt_(data, i, cols.date);
    if (dateLabelsMatch_(c0, dateLabel)) {
      si = i + 1;
    } else if (si !== null && i > si && looksLikeDateLabel_(c0)) {
      ei = i;
      break;
    }
  }

  if (si === null) {
    var available = [];
    for (var j = 0; j < data.length; j++) {
      var cj = cellAt_(data, j, cols.date);
      if (looksLikeDateLabel_(cj)) available.push(cj);
    }
    throw new Error('Date "' + dateLabel + '" not found in Tuesday Sheet tab "' + tabName + '". Available dates: ' + available.join(', '));
  }

  var rawRows = [];
  for (var k = si; k < ei; k++) {
    var name = cellAt_(data, k, cols.name);
    if (!name || name === 'nan' || name === 'None') continue;
    var cls = cellAt_(data, k, cols.cls);
    var subj = cellAt_(data, k, cols.subject);
    var sbc = cellAt_(data, k, cols.sbc);
    var asmt = cellAt_(data, k, cols.assessment);
    var tchr = cellAt_(data, k, cols.teacher);
    var sd = cellAt_(data, k, cols.sd);
    var jd = cellAt_(data, k, cols.jd);
    var comment = cellAt_(data, k, cols.comment);
    if (hasKeyword_(comment, excludeKeywords)) continue; // e.g. "not staying back" / "no stayback"
    rawRows.push({
      name: name,
      cls: normCls_(cls, sbc, classOrder),
      subject: subj,
      sbClassOrig: normSbc_(sbc, classOrder, dlKeywords, dlLabel),
      assessment: /^y/i.test(asmt), // accepts "Y", "Yes", "YES", etc. — not an exact-match on the full word
      teacherOrig: normTeacher_(tchr, aliases),
      sd: sd, jd: jd,
    });
  }

  return rawRows;
}
