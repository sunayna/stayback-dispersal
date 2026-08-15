/**
 * Stage 4 — Build the output Google Sheet
 * If a Sheet named "Stayback_dispersal_<date>" already exists in the
 * configured output folder (Settings -> "Output Folder"), its 4 tabs are
 * cleared and rebuilt in place (keeping the same shareable link/file).
 * Otherwise a new Sheet is created there.
 * Mirrors scripts/04_build_workbook.py.
 *
 * Sheet-1 grouping is entirely driven by the "Dispersal Sections" tab (see
 * loadDispersalSections_) — no building names, colors, or labels are
 * hardcoded here. Any row whose section key isn't covered by that tab still
 * gets rendered, under an "Unmapped section" warning block, rather than
 * silently disappearing.
 *
 * Each sheet is written via a SheetBuilder (see Styles.gs) — content is
 * accumulated in memory and applied in ~10 bulk calls per sheet at the end,
 * instead of ~10 separate Apps Script calls per cell (the difference between
 * a few hundred calls and tens of thousands at 100 students).
 *
 * Note: unlike the original generate_dispersal.py, the header rows in the
 * "Rules Reference" sheet (sections B/C/D) are written on a single row each —
 * the original script had a bug where the row counter advanced once per
 * header *column*, scattering each table's header across several rows.
 */

/** Looks for an existing output Sheet with this name in the given Drive folder. */
function findExistingOutputSheet_(fileName, outputFolderId) {
  var folder = DriveApp.getFolderById(outputFolderId);
  var files = folder.getFilesByName(fileName);
  if (files.hasNext()) {
    return SpreadsheetApp.openById(files.next().getId());
  }
  return null;
}

function buildDispersalSheet_(rows, teacherRuleUsed, teacherCt, teacherTeaches, dateLabel, teacherOrder, zoneMap, busMap, assessmentRoom, gradeLabel, sectionDefs, dlLabel, outputFolderId) {
  var titleDate = dateLabel;
  var fileName = 'Stayback_dispersal_' + safeDate_(dateLabel);

  var existing = findExistingOutputSheet_(fileName, outputFolderId);
  var ss;
  if (existing) {
    ss = existing;
    var sheets = ss.getSheets();
    // Keep the first sheet (can't delete the last remaining one), wipe the rest
    for (var i = 1; i < sheets.length; i++) ss.deleteSheet(sheets[i]);
    var s0 = sheets[0];
    s0.getRange(1, 1, s0.getMaxRows(), s0.getMaxColumns()).breakApart(); // clear() alone won't undo merges
    s0.clear();
    s0.setFrozenRows(0);
    s0.setFrozenColumns(0);
  } else {
    ss = SpreadsheetApp.create(fileName);
  }

  var ws1 = ss.getSheets()[0];
  ws1.setName('Dispersal Escorts');
  buildEscortsSheet_(ws1, rows, titleDate, gradeLabel, sectionDefs);

  var ws2 = ss.insertSheet('Stayback Teachers');
  buildTeachersSheet_(ws2, rows, teacherRuleUsed, titleDate, teacherOrder, gradeLabel);

  var ws3 = ss.insertSheet('Master List');
  buildMasterSheet_(ws3, rows, titleDate, gradeLabel);

  var ws4 = ss.insertSheet('Rules Reference');
  buildRulesSheet_(ws4, rows, teacherRuleUsed, teacherCt, teacherTeaches, zoneMap, busMap, assessmentRoom, gradeLabel, dlLabel);

  if (!existing) {
    var file = DriveApp.getFileById(ss.getId());
    var folder = DriveApp.getFolderById(outputFolderId);
    file.moveTo(folder);
  }

  return ss.getUrl();
}

// ── Sheet 1: Dispersal Escorts ────────────────────────────────────────────
function buildEscortsSheet_(ws, rows, titleDate, gradeLabel, sectionDefs) {
  var NC = 10;
  [5, 24, 7, 18, 22, 14, 12, 16, 11, 22].forEach(function (w, i) { ws.setColumnWidth(i + 1, excelColToPx_(w)); });
  var sb = new SheetBuilder(ws, NC);

  var cur = 1;
  sb.mergeRow(cur, 1, NC, gradeLabel.toUpperCase() + ' — STAYBACK DISPERSAL PLAN  |  ' + titleDate,
    { bold: true, fontSize: 11, fontColor: 'FFFFFF', fill: '1F3864', height: 20 }); cur++;
  sb.mergeRow(cur, 1, NC, 'Escort collects students from stayback classroom → walks to bus rooms.',
    { fontSize: 8.5, align: 'left', fill: 'EAF3FB', height: 22 }); cur++;

  ['#', 'Student Name', 'Class', 'Subject', 'Stayback Teacher', 'Transport', 'Drop Room', 'Building / Floor', 'S/B Class', 'Notes']
    .forEach(function (h, idx) { sb.cell(cur, idx + 1, h, { bold: true, fontColor: 'FFFFFF', fill: '2F5496', height: 26 }); });
  cur++;
  var headerRowEnd = cur; // first data row

  // Any section key present in the data but missing from the Dispersal
  // Sections tab still gets rendered, flagged, rather than silently dropped.
  var effectiveSections = sectionDefs.slice();
  var coveredKeys = {};
  sectionDefs.forEach(function (sec) { coveredKeys[sec.key] = true; });
  var uncoveredKeys = uniqueSorted_(rows.map(function (r) { return r.section; }).filter(function (k) { return !coveredKeys[k]; }));
  uncoveredKeys.forEach(function (key) {
    effectiveSections.push({
      key: key, label: '⚠️  Unmapped section: ' + key, color: '999999', order: Infinity,
      detail: 'Add a row for "' + key + '" to the Dispersal Sections tab.',
    });
  });
  effectiveSections.sort(function (a, b) { return a.order - b.order; });

  var gnum = 1;
  effectiveSections.forEach(function (sec) {
    var secRows = rows.filter(function (r) { return r.section === sec.key; });
    if (!secRows.length) return;
    var n = secRows.length;
    // Normally one escort per section, but shown as a joined list if a
    // section's rows ever span more than one resolved escort name.
    var escortNames = uniqueSorted_(secRows.map(function (r) { return r.escort; })).join(' / ');
    if (cur > headerRowEnd) { sb.setRowHeight(cur, 8); cur++; }
    sb.mergeRow(cur, 1, NC, sec.label + '  ·  ' + n + ' student' + (n !== 1 ? 's' : '') + '  ·  Escort: ' + escortNames,
      { bold: true, fontSize: 10, fontColor: 'FFFFFF', fill: sec.color, align: 'left', height: 22 }); cur++;
    if (sec.detail) {
      sb.mergeRow(cur, 1, NC, '   ' + sec.detail, { fontSize: 8.5, fontColor: '555555', align: 'left', fill: 'F8F8F8', height: 14 }); cur++;
    }

    // Sub-group by whatever zones actually appear in this section — no fixed
    // subzone list, so nothing needs configuring beyond Zone Mapping itself.
    var subColor = lighten_(sec.color, 0.85);
    var zonesInSection = uniqueSorted_(secRows.map(function (r) { return r.zone; }));
    zonesInSection.forEach(function (zoneName) {
      var sub = secRows.filter(function (r) { return r.zone === zoneName; })
        .sort(function (a, b) { return a.sbOrd - b.sbOrd || a.transport.localeCompare(b.transport) || a.name.localeCompare(b.name); });
      var nz = sub.length;
      sb.mergeRow(cur, 1, NC, '      Zone ' + zoneName + '  ·  ' + nz + ' student' + (nz !== 1 ? 's' : ''),
        { bold: true, fontSize: 9, fontColor: '1F3864', align: 'left', fill: subColor, height: 16 }); cur++;
      sub.forEach(function (s) {
        var bg = (gnum % 2 === 0) ? 'F2F8FF' : 'FFFFFF';
        sb.writeRow(cur, [gnum, s.name, s.cls, s.subject, s.teacher, s.transport, s.dropRoom, s.building, s.sbClass, s.notes], bg, [1, 3, 6, 7, 8, 9]);
        cur++; gnum++;
      });
    });
  });

  sb.flush(headerRowEnd - 1);
}

// ── Sheet 2: Stayback Teachers ────────────────────────────────────────────
function buildTeachersSheet_(ws, rows, teacherRuleUsed, titleDate, teacherOrder, gradeLabel) {
  var NC2 = 9;
  [5, 24, 7, 9, 11, 18, 14, 12, 18].forEach(function (w, i) { ws.setColumnWidth(i + 1, excelColToPx_(w)); });
  var sb = new SheetBuilder(ws, NC2);

  var cur = 1;
  sb.mergeRow(cur, 1, NC2, gradeLabel.toUpperCase() + ' — STAYBACK TEACHERS VIEW  |  ' + titleDate,
    { bold: true, fontSize: 11, fontColor: 'FFFFFF', fill: '1F3864', height: 20 }); cur++;
  sb.mergeRow(cur, 1, NC2, 'Stayback teacher runs the session. The escort collects bus students from the stayback classroom.',
    { fontSize: 8.5, align: 'left', fill: 'EAF3FB', height: 22 }); cur++;

  ['#', 'Student Name', 'Class', 'Zone', 'S/B Class', 'Subject', 'Transport', 'Drop Room', 'Dispersal Escort']
    .forEach(function (h, idx) { sb.cell(cur, idx + 1, h, { bold: true, fontColor: 'FFFFFF', fill: '2F5496', height: 26 }); });
  cur++;
  var headerRowEnd = cur;

  var allTeachers = uniqueSorted_(rows.map(function (r) { return r.teacher; }));
  var extra = allTeachers.filter(function (t) { return t && teacherOrder.indexOf(t) === -1; });
  var order = teacherOrder.concat(extra);

  var gnum2 = 1;

  function writeGroup_(label, tRows) {
    if (!tRows.length) return;
    var sbs = uniqueSorted_(tRows.map(function (r) { return r.sbClass; })).join(' / ');
    var zones = uniqueSorted_(tRows.map(function (r) { return r.zone; })).join(' / ');
    var subjs = uniqueSorted_(tRows.map(function (r) { return r.subject; })).join(', ');
    var n = tRows.length;
    var rule = teacherRuleUsed[label] || '';
    if (cur > headerRowEnd) { sb.setRowHeight(cur, 6); cur++; }
    sb.mergeRow(cur, 1, NC2, label + '  ·  Class ' + sbs + '  ·  ' + subjs + '  ·  Zone ' + zones + '  ·  ' + n + ' student' + (n !== 1 ? 's' : ''),
      { bold: true, fontSize: 9.5, fontColor: '1F3864', align: 'left', fill: 'D6E4FF', height: 17 }); cur++;
    if (rule) {
      sb.mergeRow(cur, 1, NC2, '   Room rule: ' + rule, { fontSize: 8, fontColor: '444444', align: 'left', fill: 'ECF0FB', height: 13 }); cur++;
    }
    tRows.forEach(function (s) {
      var bg = (gnum2 % 2 === 0) ? 'F2F8FF' : 'FFFFFF';
      sb.writeRow(cur, [gnum2, s.name, s.cls, s.zone, s.sbClass, s.subject, s.transport, s.dropRoom, s.escort], bg, [1, 3, 4, 5, 7, 8, 9]);
      cur++; gnum2++;
    });
  }

  order.forEach(function (tchr) {
    writeGroup_(tchr, rows.filter(function (r) { return r.teacher === tchr; }));
  });
  // Assessment students have no stayback teacher (invigilator left blank) — group separately.
  writeGroup_('Assessment (no stayback teacher)', rows.filter(function (r) { return !r.teacher; }));

  sb.flush(headerRowEnd - 1);
}

// ── Sheet 3: Master List ──────────────────────────────────────────────────
function buildMasterSheet_(ws, rows, titleDate, gradeLabel) {
  var NC3 = 12;
  [5, 24, 7, 9, 11, 18, 22, 14, 12, 16, 16, 26].forEach(function (w, i) { ws.setColumnWidth(i + 1, excelColToPx_(w)); });
  var sb = new SheetBuilder(ws, NC3);

  var cur = 1;
  sb.mergeRow(cur, 1, NC3, gradeLabel.toUpperCase() + ' STAYBACK — MASTER LIST  |  ' + titleDate,
    { bold: true, fontSize: 11, fontColor: 'FFFFFF', fill: '1F3864', height: 20 }); cur++;

  ['#', 'Student Name', 'Class', 'Zone', 'S/B Class', 'Subject', 'Stayback Teacher', 'Transport', 'Drop Room', 'Building / Floor', 'Dispersal Escort', 'Notes']
    .forEach(function (h, idx) { sb.cell(cur, idx + 1, h, { bold: true, fontColor: 'FFFFFF', fill: '2F5496', height: 26 }); });
  var headerRow = cur;
  cur++;

  rows.forEach(function (s, idx) {
    var bg = (idx % 2 === 1) ? 'F2F8FF' : 'FFFFFF';
    sb.writeRow(cur, [idx + 1, s.name, s.cls, s.zone, s.sbClass, s.subject, s.masterListTeacher, s.transport, s.dropRoom, s.building, s.escort, s.notes], bg, [1, 3, 4, 5, 8, 9, 10, 11]);
    cur++;
  });

  sb.flush(headerRow);
}

// ── Sheet 4: Rules Reference ──────────────────────────────────────────────
function buildRulesSheet_(ws, rows, teacherRuleUsed, teacherCt, teacherTeaches, zoneMap, busMap, assessmentRoom, gradeLabel, dlLabel) {
  [22, 22, 22, 22, 22, 30].forEach(function (w, i) { ws.setColumnWidth(i + 1, excelColToPx_(w)); });
  var sb = new SheetBuilder(ws, 6);
  var r4 = 1;

  // escortGroup (raw Bus Mapping label) -> resolved teacher name this run.
  // Falls back to the raw label for any group with zero students today.
  var escortNames = {};
  rows.forEach(function (r) { escortNames[r.escortGroup] = r.escort; });
  function escortNameFor_(rawLabel) { return escortNames[rawLabel] || rawLabel; }

  sb.mergeRow(r4, 1, 6, gradeLabel.toUpperCase() + ' STAYBACK — RULES REFERENCE', { bold: true, fontSize: 12, fontColor: 'FFFFFF', fill: '1F3864', height: 22 }); r4++;
  sb.mergeRow(r4, 1, 6, 'Rules applied automatically each week. Update the Teachers tab / Tuesday Sheet to reflect any school changes.',
    { fontSize: 9, align: 'left', fill: 'EAF3FB', height: 16 }); r4++;

  r4++;
  sb.mergeRow(r4, 1, 6, 'A.  ROOM ASSIGNMENT RULES', { bold: true, fontSize: 10, align: 'left', fontColor: 'FFFFFF', fill: '1F3864', height: 18 }); r4++;
  [
    ['Rule 1 — Assessment Override', 'Any student with Assessment = Yes → ' + assessmentRoom + ', no invigilator assigned.'],
    ['Rule 2 — ' + dlLabel, dlLabel + ' stayback students → ' + dlLabel + '. Teacher and room unchanged.'],
    ['Rule 3 — CT Class Preference', "For all others: teacher's CT class is used as stayback room if any of their students this session are from that class."],
    ['Rule 4 — Most-Students', 'If no CT overlap: the class from which the most students are staying back becomes the room.'],
    ['Rule 5 — Tiebreak', 'Equal counts → earlier class (by Teachers-tab column order) wins.'],
  ].forEach(function (pair) {
    sb.cell(r4, 1, pair[0], { bold: true, align: 'left', fill: 'D6E4FF', height: 15 });
    sb.mergeRow(r4, 2, 6, pair[1], { align: 'left', fill: 'F2F8FF', height: 15 });
    r4++;
  });

  r4++;
  sb.mergeRow(r4, 1, 6, 'B.  TEACHER → CT CLASS → ASSIGNED ROOM THIS WEEK', { bold: true, fontSize: 10, align: 'left', fontColor: 'FFFFFF', fill: '2F5496', height: 18 }); r4++;
  ['Teacher', 'CT Class(es)', 'Classes Teaching', 'Students This Week', 'Assigned Room', 'Rule Applied']
    .forEach(function (h, idx) { sb.cell(r4, idx + 1, h, { bold: true, fontColor: 'FFFFFF', fill: '2F5496', height: 20 }); });
  r4++;
  var allTeachers = uniqueSorted_(rows.map(function (r) { return r.teacher; }).filter(function (t) { return t; }));
  allTeachers.forEach(function (tchr) {
    var tRows2 = rows.filter(function (r) { return r.teacher === tchr; });
    var ctCls = (teacherCt[tchr] || ['—']).join(', ') || '—';
    var teaches = uniqueSorted_(teacherTeaches[tchr] || []).join(', ') || '—';
    var clsStr = uniqueSorted_(tRows2.map(function (r) { return r.cls; })).join(', ');
    var room = uniqueSorted_(tRows2.map(function (r) { return r.sbClass; })).join(', ');
    var rule = teacherRuleUsed[tchr] || ('Assessment override / ' + dlLabel);
    var bg = (r4 % 2 === 0) ? 'F2F8FF' : 'FFFFFF';
    [tchr, ctCls, teaches, clsStr, room, rule].forEach(function (v, ci) {
      sb.cell(r4, ci + 1, v, { bold: ci === 0, align: 'left', fill: bg, height: 15 });
    });
    r4++;
  });

  r4++;
  sb.mergeRow(r4, 1, 6, 'C.  ZONE ASSIGNMENT', { bold: true, fontSize: 10, align: 'left', fontColor: 'FFFFFF', fill: '1F3864', height: 18 }); r4++;
  ['Class', 'Zone', 'Personal Group'].forEach(function (h, idx) { sb.cell(r4, idx + 1, h, { bold: true, fontColor: 'FFFFFF', fill: '2F5496', height: 20 }); });
  r4++;
  Object.keys(zoneMap).forEach(function (key, i) {
    var entry = zoneMap[key];
    var bg = (i % 2 === 0) ? 'F2F8FF' : 'FFFFFF';
    [entry.label, entry.zone, entry.personalGroup].forEach(function (v, ci) {
      sb.cell(r4, ci + 1, v, { align: ci === 0 ? 'center' : 'left', fill: bg, height: 15 });
    });
    r4++;
  });

  r4++;
  sb.mergeRow(r4, 1, 6, 'D.  BUS → DROP ROOM → ESCORT', { bold: true, fontSize: 10, align: 'left', fontColor: 'FFFFFF', fill: '2F5496', height: 18 }); r4++;
  ['Bus', 'Drop Room', 'Building / Floor', 'Escort'].forEach(function (h, idx) { sb.cell(r4, idx + 1, h, { bold: true, fontColor: 'FFFFFF', fill: '2F5496', height: 20 }); });
  r4++;
  var busEntries = Object.keys(busMap).map(function (bus) { return [bus, busMap[bus]]; });
  busEntries.sort(function (a, b) {
    var ea = a[1], eb = b[1];
    if (ea[2] !== eb[2]) return ea[2] < eb[2] ? -1 : 1;
    if (ea[1] !== eb[1]) return ea[1] < eb[1] ? -1 : 1;
    return a[0] < b[0] ? -1 : (a[0] > b[0] ? 1 : 0);
  });
  busEntries.forEach(function (entry) {
    var bus = entry[0], info = entry[1];
    var bg = (r4 % 2 === 0) ? 'F2F8FF' : 'FFFFFF';
    [bus, info[0], info[1], escortNameFor_(info[2])].forEach(function (v, ci) {
      sb.cell(r4, ci + 1, v, { align: (ci === 0 || ci === 2 || ci === 3) ? 'center' : 'left', fill: bg, height: 15 });
    });
    r4++;
  });
  var personalGroups = uniqueSorted_(Object.keys(zoneMap).map(function (k) { return zoneMap[k].personalGroup; }));
  [
    ['Personal / Own', 'Own pickup', '—', personalGroups.map(function (g) { return escortNameFor_(g + ' Personal'); }).join(' or ')],
    ['School Cab', 'Admin / Cab', 'Admin', escortNameFor_('School Cab')],
    ['TBD', 'TBD', 'TBD', escortNameFor_('TBD')],
  ].forEach(function (vals) {
    var bg = (r4 % 2 === 0) ? 'F2F8FF' : 'FFFFFF';
    vals.forEach(function (v, ci) {
      sb.cell(r4, ci + 1, v, { align: (ci === 0 || ci === 2 || ci === 3) ? 'center' : 'left', fill: bg, height: 15 });
    });
    r4++;
  });

  sb.flush(1);
}
