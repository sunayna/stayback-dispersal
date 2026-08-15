/**
 * Stage 3.5 — Assign escort teachers
 * Fills in `escort` (a real teacher name) on every row, replacing the raw
 * `escortGroup` label from DeriveLogistics.gs. One teacher is assigned per
 * escort group (everyone currently sharing one Bus Mapping escort label, or
 * one Personal/Cab/TBD group) — a teacher can't escort two groups at once,
 * so this runs across all students at once rather than per-row.
 *
 * Groups are processed in Dispersal Sections order (Personal sections, then
 * buildings, then Cabs/TBD) — not by group size — so earlier-listed groups
 * get first claim on their preferred teacher. Within each group, a 4-tier
 * priority chain, each tier skipping any teacher already claimed by an
 * earlier group:
 *   1. The teacher responsible for the most of this group's students in
 *      their own stayback session (masterListTeacher — the student's real
 *      subject teacher even if they were pulled for assessment)
 *   2. A teacher of this group's majority subject, from anywhere in the
 *      Teachers grid (not just teachers with stayback students today)
 *   3. A Class Teacher of one of this group's represented home classes
 *   4. Any remaining unclaimed teacher, in Teachers-grid column order
 * If every tier is exhausted (more groups than teachers), the group keeps
 * its raw escortGroup label instead of a name, so it's visibly unresolved
 * rather than silently blank.
 */

function mostFrequent_(items) {
  var counts = {};
  items.forEach(function (v) { if (v) counts[v] = (counts[v] || 0) + 1; });
  return Object.keys(counts).sort(function (a, b) { return counts[b] - counts[a]; });
}

function firstUnclaimed_(candidates, claimed) {
  for (var i = 0; i < candidates.length; i++) {
    if (!claimed[candidates[i]]) return candidates[i];
  }
  return null;
}

function assignEscorts_(rows, sectionDefs, subjectTeachers, teacherCt, teacherOrder) {
  var groups = {}; // escortGroup label -> rows[]
  rows.forEach(function (r) {
    groups[r.escortGroup] = groups[r.escortGroup] || [];
    groups[r.escortGroup].push(r);
  });

  var sectionOrder = {};
  sectionDefs.forEach(function (s) { sectionOrder[s.key] = s.order; });

  function groupOrder(label) {
    var min = Infinity;
    groups[label].forEach(function (r) {
      var o = sectionOrder.hasOwnProperty(r.section) ? sectionOrder[r.section] : Infinity;
      if (o < min) min = o;
    });
    return min;
  }

  var labels = Object.keys(groups).sort(function (a, b) { return groupOrder(a) - groupOrder(b); });
  var claimed = {};    // teacher name -> true
  var resolved = {};   // escortGroup label -> assigned teacher name (or null)

  labels.forEach(function (label) {
    var members = groups[label];
    var chosen = null;

    // Tier 1: teacher responsible for the most of this group's students
    chosen = firstUnclaimed_(mostFrequent_(members.map(function (r) { return r.masterListTeacher; })), claimed);

    // Tier 2: teacher of the group's majority subject, anywhere in the Teachers grid
    if (!chosen) {
      var subjectsByFrequency = mostFrequent_(members.map(function (r) { return r.subject; }));
      for (var i = 0; i < subjectsByFrequency.length && !chosen; i++) {
        chosen = firstUnclaimed_(subjectTeachers[subjectsByFrequency[i]] || [], claimed);
      }
    }

    // Tier 3: a Class Teacher of one of the represented home classes
    if (!chosen) {
      var classesRepresented = uniqueSorted_(members.map(function (r) { return r.cls; }));
      var ctCandidates = Object.keys(teacherCt).filter(function (t) {
        return teacherCt[t].some(function (c) { return classesRepresented.indexOf(c) !== -1; });
      });
      chosen = firstUnclaimed_(ctCandidates, claimed);
    }

    // Tier 4: any remaining unclaimed teacher
    if (!chosen) {
      chosen = firstUnclaimed_(teacherOrder, claimed);
    }

    if (chosen) claimed[chosen] = true;
    resolved[label] = chosen;
  });

  rows.forEach(function (r) {
    r.escort = resolved[r.escortGroup] || r.escortGroup;
  });
  return rows;
}
