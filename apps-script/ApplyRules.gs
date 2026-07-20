/**
 * Stage 2 — Apply room-assignment rules
 * 1. Assessment override -> the room named in Settings ("Assessment Room"),
 *    no invigilator assigned
 * 2. DL-Lab-equivalent students stay as-is (keyword/label from Settings)
 * 3. CT class preference -> teacher's CT class wins if any students from it
 * 4. Most-students rule -> otherwise pick class with most students (tiebreak:
 *    earlier column in the Teachers tab wins)
 * Mirrors scripts/02_apply_rules.py.
 */

function classOrderIdx_(c, classOrder) {
  var idx = classOrder.indexOf(c);
  return idx === -1 ? classOrder.length : idx;
}

function applyRules_(rawRows, teacherCt, assessmentRoom, classOrder, dlKeywords, dlLabel) {
  // Group by teacher (excluding assessment + DL-Lab-equivalent) to determine room assignment
  var teacherGroups = {}; // teacher -> [classes]
  rawRows.forEach(function (r) {
    if (r.assessment) return;
    if (hasKeyword_(r.sbClassOrig, dlKeywords)) return;
    teacherGroups[r.teacherOrig] = teacherGroups[r.teacherOrig] || [];
    teacherGroups[r.teacherOrig].push(r.cls);
  });

  var teacherAssignedRoom = {};
  var teacherRuleUsed = {};

  Object.keys(teacherGroups).forEach(function (tchr) {
    var clsList = teacherGroups[tchr];
    var ctCls = teacherCt[tchr] || [];
    var ctOverlap = ctCls.filter(function (c) { return clsList.indexOf(c) !== -1; });
    var counts = {};
    clsList.forEach(function (c) { counts[c] = (counts[c] || 0) + 1; });

    if (ctOverlap.length) {
      var bestCt = ctOverlap.slice().sort(function (a, b) {
        if (counts[b] !== counts[a]) return counts[b] - counts[a];
        return classOrderIdx_(a, classOrder) - classOrderIdx_(b, classOrder);
      });
      teacherAssignedRoom[tchr] = bestCt[0];
      teacherRuleUsed[tchr] = 'CT preference: CT=' + JSON.stringify(ctCls) + ' → room ' + bestCt[0];
    } else {
      var keys = Object.keys(counts);
      var bestCls = keys.sort(function (a, b) {
        if (counts[b] !== counts[a]) return counts[b] - counts[a];
        return classOrderIdx_(a, classOrder) - classOrderIdx_(b, classOrder);
      });
      var room = bestCls.length ? bestCls[0] : '';
      teacherAssignedRoom[tchr] = room;
      teacherRuleUsed[tchr] = 'Most-students rule: ' + JSON.stringify(counts) + ' → room ' + room;
    }
  });

  // Resolve final teacher + room per student
  var assignedRows = rawRows.map(function (r) {
    var isAsmt = r.assessment;
    var isDl = hasKeyword_(r.sbClassOrig, dlKeywords) && !isAsmt;

    var sbc, tchr;
    if (isAsmt) {
      sbc = assessmentRoom; tchr = '';
    } else if (isDl) {
      sbc = r.sbClassOrig; tchr = r.teacherOrig;
    } else {
      tchr = r.teacherOrig;
      sbc = teacherAssignedRoom.hasOwnProperty(tchr) ? teacherAssignedRoom[tchr] : r.sbClassOrig;
    }

    sbc = normSbc_(sbc, classOrder, dlKeywords, dlLabel);

    return {
      name: r.name, cls: r.cls, subject: r.subject,
      teacher: tchr, masterListTeacher: r.teacherOrig, sbClass: sbc,
      notes: isAsmt ? '⭐ Assessment' : '',
      assessment: isAsmt,
      sd: r.sd, jd: r.jd,
    };
  });

  return { assignedRows: assignedRows, teacherRuleUsed: teacherRuleUsed };
}
