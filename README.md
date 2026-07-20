# Stayback Dispersal

Generates the weekly stayback dispersal plan (who's staying back, which room,
which bus/escort gets them home) as a formatted 4-tab Google Sheet. Runs as
Google Apps Script bound to a "Stayback Control" Google Sheet — no local
install, no Python, nothing to run from a terminal.

Originally built for Grade 7 at Sunayna's school, but nothing grade-specific
is hardcoded — every rule, room name, bus route, and column position is
configured via the Settings tab and a handful of reference tabs, so it can be
repointed at a different grade or term without touching the code.

## Setup

1. Create a new Google Sheet — this is your **control sheet**. Any name works.
2. **Extensions → Apps Script**, delete the default `Code.gs`, and create one
   file per file in [`apps-script/`](apps-script) (same filenames), pasting
   each file's contents in. Save.
3. Back in the Sheet, add these tabs and import the matching CSV from
   [`sheet-data/`](sheet-data) into each (File → Import → Upload → "Insert
   new sheet(s)"): **`Bus Mapping`**, **`Zone Mapping`**, **`Dispersal
   Sections`**, **`Settings`**.
4. Add a **Teachers** tab (name it whatever `Teachers Tab Name` in Settings
   says, default `Grade 7 Teachers`) with your Subject × Class grid — see
   [`SKILL.md`](SKILL.md#other-tabs-in-the-control-sheet) for the exact
   format. This one has real per-teacher data, so there's no CSV to import.
5. Fill in the remaining Settings values (`Grade`, `Tuesday Sheet`,
   `Assessment Room`, etc. — full reference in
   [`SKILL.md`](SKILL.md#settings-tab-reference)).
6. Reload the Sheet tab. A **Stayback** menu should appear.
7. Set the `Date` row in Settings, then **Stayback → Generate Dispersal**.

The first run will prompt for authorization (it needs to read the Tuesday
Sheet and write to the output Drive folder) — that's expected for a script
you've pasted in yourself; approve it via "Advanced → Go to [project] (unsafe)".

## How it works

Four stages, chained by `Main.gs`:

1. **Load** (`LoadData.gs`) — reads the Teachers tab and the matching date
   section of the external Tuesday Sheet
2. **Apply rules** (`ApplyRules.gs`) — assessment override → DL-Lab-equivalent
   → CT preference → most-students, in that order
3. **Derive logistics** (`DeriveLogistics.gs`) — transport, zone, personal
   pickup grouping, dispersal section, sort order
4. **Build** (`BuildSheet.gs`) — writes the 4-tab output Sheet, updating a
   previous run in place if one exists for that date (same shareable link)
   rather than creating a duplicate

Full settings/tab/troubleshooting reference: [`SKILL.md`](SKILL.md).

## Repo layout

```
apps-script/    the actual pipeline (paste into script.google.com)
sheet-data/     CSVs for bootstrapping the reference tabs
SKILL.md        full settings/tab/troubleshooting reference
```

No student data lives in this repo — Term 1/Tuesday Sheet data and generated
output stay in Google Sheets/Drive, referenced only by ID.
