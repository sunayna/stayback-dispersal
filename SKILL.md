---
name: stayback-dispersal
description: >
  Generates the weekly stayback dispersal plan for Sunayna's school (currently
  configured for Grade 7, but grade-agnostic — everything grade-specific lives
  in Settings, not code). Use this skill any time the user asks to run the
  dispersal plan, generate the stayback sheet, make the dispersal for a date,
  or says things like "run the rules for 12th May", "generate dispersal for
  next Tuesday", or "make the stayback plan". Always use this skill for any
  stayback dispersal task — do not attempt to build the file manually.
---

# Stayback Dispersal Skill

This generates a fully formatted 4-tab Google Sheet dispersal plan for any
weekly stayback session. It runs as **Google Apps Script bound to a "Stayback
Control" Google Sheet** — not a script Claude executes directly. There is no
Python/Bash entry point anymore; the pipeline lives entirely inside Apps
Script and is triggered from the Sheets UI (or by Claude driving the browser,
if the Chrome extension is connected).

## Rules (all configurable via the Settings tab, none hardcoded in code)

- **Assessment override** → any student with Assessment = Yes goes to
  whatever room `Assessment Room` names, with **no invigilator assigned**
- **DL-Lab-equivalent** → detected by `DL Lab Keywords` (substring match
  against the stayback-class column), kept as-is, labelled `DL Lab Label`
- **CT class preference** → teacher's own CT class is the stayback room if
  any of their students are from it
- **Most-students rule** → otherwise pick the class with the most students
  (tiebreak: earlier column in the Teachers tab wins)
- **Exclusion** → students whose Tuesday Sheet comment matches
  `Exclude Comment Keywords` (e.g. "not staying back") are dropped entirely
- Zone, personal-pickup grouping, drop room, and escort are all derived from
  the `Zone Mapping` / `Bus Mapping` / `Dispersal Sections` tabs

## How to run

1. Open the **Stayback Control** Google Sheet.
2. Go to the **Settings** tab, update the **`Date`** row to the date you want
   (any format works: "21st July 2026", "21/07/2026", "07/21/2026", "28th
   April" with no year, etc. — see `apps-script/DateLabels.gs`).
3. **Stayback** menu (top of the Sheet) → **Generate Dispersal**.
4. It reads the matching date section from the Tuesday Sheet, applies the
   rules, and creates (or updates in place, keeping the same link) a
   `Stayback_dispersal_<date>` Google Sheet in the configured output Drive
   folder.

If Claude is asked to run this and has live browser access (Chrome extension
connected), it can click through steps 2–3 directly. Otherwise, tell the user
exactly what to do (which Settings row to edit, which menu item to click).

### Report back

- How many students were found for that date (`Logger.log` output, or ask the
  user to check the "Executions" panel)
- How many have TBD transport
- The output Sheet's URL (shown in the "Done" dialog after generation)

## Settings tab reference

All required unless noted "(optional)". No defaults exist in code for the
required ones — a clear error tells you which are missing.

| Setting | Example | Purpose |
|---|---|---|
| `Date` | `21st July 2026` | Which date section to generate; read directly, no prompt |
| `Grade` | `Grade 7` | Both the output title text and the tab name to read within the Tuesday Sheet |
| `Tuesday Sheet` | full URL or bare ID | The external weekly-schedule spreadsheet; full URLs are auto-extracted to just the ID |
| `Output Folder` | full URL or bare ID | Drive folder generated dispersal Sheets are saved into; same auto-extraction |
| `Teachers Tab Name` | `Grade 7 Teachers` | Tab (in this control Sheet) with the Subject×Class grid + Class Teacher rows |
| `Assessment Room` | `Third Lang Room` | Room assessment students go to |
| `DL Lab Label` | `DL Lab` | Canonical display name for DL-Lab-equivalent stayback |
| `DL Lab Keywords` | `DL;Lab` | Semicolon-separated substrings used to detect it in the Tuesday Sheet |
| `Exclude Comment Keywords` (optional) | `not staying back;no stayback` | Semicolon-separated; matching comment → student dropped entirely |
| `Date Column` .. `Comment Column` (optional) | `A`, `B`, `D`, ... | Column letters for the Tuesday Sheet's fields; defaults match the original layout — only add these if the sheet's columns move |

## Other tabs in the control Sheet

- **`<Teachers Tab Name>`** (e.g. "Grade 7 Teachers") — Subject rows × Class
  columns, ending in `Class Teacher 1` / `Class Teacher 2` rows. Header row is
  found by a cell reading "Subject"; class columns are read directly from
  that row's text (e.g. "H (Sanskrit)" → "7H"). `Class Teacher 2` is optional.
- **`Zone Mapping`** — `Class | Zone | Personal Group`. Zone drives the
  sub-grouping shown *within* every Sheet-1 section; Personal Group decides
  how personal-transport students split into top-level sections. These are
  independent — Grade 7 happens to use the same 3-way split (ABCDEF/GHI/Lab)
  for both, but another grade could set every row's Personal Group to the
  same value for one combined "Personal" section.
- **`Bus Mapping`** — `Bus | Drop Room | Building / Floor | Escort`.
- **`Dispersal Sections`** — `Section Key | Label | Color | Order | Detail`.
  Controls Sheet-1's visual grouping. Section Key must match what
  `getSec_()` produces: a building/floor name from Bus Mapping,
  `Personal:<PersonalGroup>`, `Cabs`, or `TBD`. Any row whose section key
  isn't covered here still renders, under a visible "⚠️ Unmapped section"
  warning, rather than silently disappearing.
- **`Name Aliases`** (optional) — `Term 1 Name | Canonical Name`. Maps the
  Tuesday Sheet's short/inconsistent teacher names to the canonical names
  used in the Teachers tab.

## If it fails

- **"Script function not found"** → the Sheet's menu is stale. Reload the
  actual Google Sheet tab (not the script editor) so `onOpen()` rebuilds it,
  and make sure the relevant `.gs` file was actually saved.
- **Date not found** → the error lists every date-like label it found in the
  Tuesday Sheet; compare against what's in `Date`.
- **"⚠️ Unmapped section"** in the output → add a row for that exact key to
  `Dispersal Sections`.
- **Wrong data in wrong columns** → check the `*Column` settings match the
  Tuesday Sheet's actual layout.

## Code layout (`apps-script/`)

| File | Role |
|---|---|
| `Common.gs` | Shared constants-free helpers: name/date/keyword normalization, zone/section derivation |
| `ConfigTabs.gs` | Loaders for Settings / Bus Mapping / Zone Mapping / Dispersal Sections + the column-map builder |
| `LoadData.gs` | Reads the Teachers tab and the Tuesday Sheet's date section |
| `DateLabels.gs` | Parses/matches date labels across multiple formats |
| `ApplyRules.gs` | The 4 room-assignment rules |
| `DeriveLogistics.gs` | Transport/zone/section/sort-order derivation per student |
| `BuildSheet.gs` | Builds the 4 output tabs (Dispersal Escorts, Stayback Teachers, Master List, Rules Reference) |
| `Styles.gs` | Cell formatting helpers |
| `Main.gs` | Menu + entry point, reads Settings and wires everything together |

`sheet-data/*.csv` are import-ready copies of the reference tabs (Bus
Mapping, Zone Mapping, Dispersal Sections, Settings) for bootstrapping a new
control Sheet from scratch.
