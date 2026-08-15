/**
 * Stage 3 — Derive logistics
 * Derives transport, zone, drop room, building, and dispersal-sheet section
 * for each student from the Bus Mapping / Zone Mapping tabs. `escortGroup`
 * here is just the raw Bus Mapping label (e.g. "Escort A2") used to cluster
 * students who share one escort — the actual teacher assigned to each
 * cluster is filled in as `escort` by the next stage, AssignEscorts.gs,
 * since that needs cross-student visibility this per-row stage doesn't have.
 * Mirrors scripts/03_derive_logistics.py.
 */

/**
 * Sort priority for a stayback class: position in classOrder (so it follows
 * whatever column order the Teachers tab uses), then dlLabel right after the
 * last real class, then everything else (e.g. the assessment room) last.
 */
function sbOrder_(sbClass, classOrder, dlLabel) {
  var idx = classOrder.indexOf(String(sbClass).toUpperCase());
  if (idx !== -1) return idx;
  if (sbClass === dlLabel) return classOrder.length;
  return classOrder.length + 1;
}

function deriveLogistics_(assignedRows, zoneMap, busMap, classOrder, dlLabel) {
  return assignedRows.map(function (r) {
    var bus = jdToBus_(r.sd, r.jd);
    var zone = getZone_(r.sbClass, zoneMap);
    var personalGroup = getPersonalGroup_(r.sbClass, zoneMap);
    var info = getInfo_(bus, personalGroup, busMap);
    var row = {
      name: r.name, cls: r.cls, zone: zone, personalGroup: personalGroup, sbClass: r.sbClass,
      subject: r.subject, teacher: r.teacher, masterListTeacher: r.masterListTeacher, transport: bus,
      dropRoom: info[0], building: info[1], escortGroup: info[2],
      notes: r.notes, assessment: r.assessment,
    };
    row.section = getSec_(row);
    row.sbOrd = sbOrder_(row.sbClass, classOrder, dlLabel);
    return row;
  });
}
