# ProTakeoff Authless, Handoff Document

## Update 2026-06-10: Web port + OfficeAdmin Books integration (Aiva)

The frontend now runs in two shells: the original Tauri desktop app, and a pure
browser build embedded in OfficeAdmin Books at books.officeadmin.io. All shell
differences live in `frontend/src/platform/`:

| File | Purpose |
|------|---------|
| `platform/env.ts` | IS_TAURI / web detection, `?project=` Books linkage, small-screen check |
| `platform/pdfEngine.ts` | pdf.js engine: page rendering (iOS canvas caps with desktop-identical coordinates), thumbnails, text search |
| `platform/backend.ts` | Shim for every Rust `invoke` call; routes to pdf.js + web storage in the browser |
| `platform/storage.ts` | Books API driver (presigned R2 uploads) and IndexedDB fallback |
| `platform/filePicker.ts` | Native dialog vs `<input type=file>` |
| `platform/booksExport.ts` | "Send to Books Quote" from the Estimates view |

Touch support is in `useEventHandlers.ts`: tap = tool action, one-finger drag =
pan, two-finger pinch = zoom, double-tap = finish drawing. Pixi stage handlers
ignore raw touch pointers; taps are re-dispatched as synthetic mouse events.

Build for Books: `VITE_BASE=/takeoff/ npm run build`, copy `dist/` to
`officeadmin-books/public/takeoff/`. Books mode boots straight into a workspace
(`?workspace=<id>`, `?new=1`, or most recent), no welcome modal; the Takeoff
tab in Books is the workspace picker.

Books side (repo `~/code/officeadmin-books`, branch `ship/takeoff-workspace`):
`takeoff_workspace` + `takeoff_file` tables, API under
`/api/v1/projects/[id]/takeoff` (state CRUD, presigned plan upload/download,
export-quote), project Takeoff tab with header-on-top iframe embed.
IMPORTANT: do not push that repo without Mike's go-ahead, pushes trigger
Vercel builds and everything runs on free tiers.

The desktop Tauri app is unchanged in behavior (`npm run tauri dev`).

---

**Date:** 2026-06-09
**Location:** `/Users/mikeshaffer/protakeoff-authless/`
**Copied from:** `/Users/mikeshaffer/.tmp/protakeoff-authless/`
**Running in:** tmux session `protakeoff` (start with `cd frontend && npm run tauri dev`)
**Original source:** `/Users/mikeshaffer/.tmp/protakeoff-public/` (untouched clone from GitHub)
**Original session:** Codex/GPT-5 session `019eaac7-4a00-70c0-9bce-044bce7b082d`

---

## Current Snapshot, 2026-06-09

The app is the isolated local ProTakeoff copy only. OfficeAdmin Books has not been touched. The durable repo is now `/Users/mikeshaffer/protakeoff-authless/`; the older `.tmp` copy should be treated as a source snapshot, not the primary working directory.

Active dev command:

```bash
cd /Users/mikeshaffer/protakeoff-authless/frontend
npm run tauri dev
```

Expected tmux session:

```bash
tmux attach -t protakeoff
```

Current job loaded in the app:

| Item | Value |
|------|-------|
| Project name | `BPM Santa Monica, 11100 SMB BPM 500` |
| Project data file | `/Users/mikeshaffer/Library/Application Support/com.protakeoff.protakeoff/projects/eeefb6fe-9193-4e49-adc9-69fe72407bde.json` |
| PDF plans | `/Users/mikeshaffer/mikeshaffer/entities/brite-construction/bpm-500/Final Pricing Request - 11100 SMB BPM 500_19e85bb4ad8280d4/260604_BPM Santa Monica_Issue for Plan Check.pdf` |
| PDF index | `/Users/mikeshaffer/Library/Application Support/com.protakeoff.protakeoff/indices/d1251286-b4fd-4a6d-b2e1-26534521a748.json` |
| Takeoff summary markdown | `/Users/mikeshaffer/mikeshaffer/entities/brite-construction/bpm-500/Final Pricing Request - 11100 SMB BPM 500_19e85bb4ad8280d4/BPM Santa Monica ProTakeoff Summary.md` |
| Takeoff summary CSV | `/Users/mikeshaffer/mikeshaffer/entities/brite-construction/bpm-500/Final Pricing Request - 11100 SMB BPM 500_19e85bb4ad8280d4/BPM Santa Monica ProTakeoff Summary.csv` |

Current status:

| Area | Status |
|------|--------|
| Project rename UI | Done. Click the project name in the toolbar to edit it inline. No pencil icon. |
| PDF ingestion | Fixed. Pdfium is linked into the Tauri executable directory so Kreuzberg can find `libpdfium.dylib`. |
| Count item state | Fixed. Switching count items no longer mutates the previous item's name and color through shared defaults. |
| Custom color picker | Patched again. The custom control now wraps the real `<input type="color">` in the visible label so the click goes directly to the native picker. Needs one quick manual click check in Tauri. |
| Electrical symbols | Partially implemented with native Pixi vector symbols. Direction is US architectural electrical plan symbols only. No schematic or Euro symbol style. |

Symbol direction: use US architectural electrical plan symbols for E sheet takeoff work. A clean ready made SVG pack has not been found yet. NECA 100 and common US electrical plan legends are the right references, but so far they are references, not a clean SVG pack.

---

## What This Is

ProTakeoff is an open source PDF takeoff tool (MIT license, no LICENSE file in public repo) built with a Tauri desktop shell (Rust) and a React/TypeScript/Pixi.js frontend. We stripped all cloud auth, licensing, and cloud dependencies to make it a fully offline local tool for electrical takeoff, intended to feed quantities into OfficeAdmin Books (the bidding system at `books.officeadmin.io`).

---

## Work Completed

### Phase 1: Evaluation (Codex/GPT-5 session)

- Evaluated protakeoff.org and the public GitHub repo (`ilirkl/protakeoff-public`)
- Confirmed the app has the core primitives for electrical takeoff: PDF plans, scale calibration, counts, linear measurements, area, templates, formulas, sub items, groups, and CSV export
- Identified cloud dependencies that prevent offline use: Clerk auth, Convex backend, license guard, subscription modal
- Confirmed 46 seed templates across 18 categories including electrical (EMT runs, data drops, underground feeder, LED high bay, duplex receptacle)
- Confirmed OfficeAdmin quote table maps cleanly to ProTakeoff output fields

### Phase 2: Auth Stripping (GLM agent via tmux)

A GLM agent working from a plan file at `.tmp/protakeoff-authless-plan.md` completed these steps in the isolated copy at `.tmp/protakeoff-authless/`:

1. Removed `ClerkProvider`, `ConvexProviderWithClerk`, `LicenseGuard`, `SubscriptionModal`, `installClerkFetchPatch` from `frontend/src/main.tsx`
2. Bundled 46 templates as local JSON in `frontend/public/example_templates.json`
3. Updated `templateService.ts` to load local only
4. Removed Tauri HTTP permissions for Clerk and Convex from `frontend/src-tauri/capabilities/default.json`
5. Cleaned CSP entries for Clerk and Convex domains from `frontend/src-tauri/tauri.conf.json`
6. Frontend build passed, bundle dropped from ~1,148 KB to ~979 KB
7. Report written at `OFFLINE_AUTHLESS_REPORT.md`

### Phase 3: Local Build and Launch (Codex/GPT-5 session)

- Installed Rust/Cargo via Homebrew on mike.local
- Installed MuPDF via Homebrew (required native dependency for Tauri build)
- Fixed a forced DevTools popup in `frontend/src-tauri/src/main.rs`
- Successfully compiled and launched the Tauri Mac desktop app
- Confirmed Pdfium PDF engine loads successfully

### Phase 4: Bug Fixes and UI Improvements (Codex/GPT-5, then Claude/Aiva)

All current work should happen in `/Users/mikeshaffer/protakeoff-authless/frontend/src/`.

#### Bug fix: Count item state leaking (Codex)

When switching between count items (F1 to F2), properties like name and color leaked from one to the next. Four fixes applied:

| File | Change |
|------|--------|
| `stores/slices/uiSlice.ts:166-173` | Clear selection when switching to a drawing tool so the properties panel edits defaults, not the old item |
| `components/CanvasMap/index.tsx:265` | Add `toolSessionId` to effect dependencies so re-clicking the same tool resets the canvas session |
| `components/CanvasMap/useEventHandlers.ts:595` | Spread operator on tool defaults when creating markups to prevent shared mutation |
| `components/CanvasMap/useEventHandlers.ts:606` | Count updates use `m.properties` instead of live `toolDefaults` so existing items keep their own name and color |

#### Restored: Auto color rotation (Aiva)

Codex had removed the random color rotation. Restored it with improvements:

| File | Change |
|------|--------|
| `stores/slices/markupSlice.ts:12-17` | `COLOR_PALETTE` with 18 colors (grey replaced with bright lime `#a3e635`) |
| `stores/slices/markupSlice.ts:89-127` | Smart color rotation: avoids colors already used globally in the project, and within the same group, only repeats after all 18 are used |

#### Feature: Trackpad panning (Aiva)

Two-finger trackpad scroll now pans the PDF view. Pinch-to-zoom still zooms. Mouse wheel still zooms.

| File | Change |
|------|--------|
| `components/CanvasMap/useEventHandlers.ts:143-178` | Replaced single zoom-only wheel handler with combined pan/zoom handler. Trackpad two-finger scroll (no ctrlKey) pans. Pinch (ctrlKey) or mouse wheel zooms. Pinch sensitivity at `0.007`. |

#### Feature: Properties panel connects to active count (Aiva)

When placing counts, the properties panel now auto-selects the markup so name/group/color edits apply to the real item.

| File | Change |
|------|--------|
| `components/CanvasMap/useEventHandlers.ts:616` | `store.setSelectedMarkupIds([newId])` called right after `addMarkup` |

#### Feature: `N` key for new item (Aiva)

Press `n` to end the current count item and start a fresh one. Blank name, group carries over from previous item, auto-rotated color.

| File | Change |
|------|--------|
| `components/CanvasMap/useKeyboardHandlers.ts:75-111` | `n` handler: finishes current drawing, grabs current item's group, resets tool default name to blank and carries group, deselects current item (so panel shows fresh defaults), clears active markup ref, increments toolSessionId |
| `components/CanvasMap/useKeyboardHandlers.ts:112` | Event listener switched from `window` to `document` with `capture: true` so it fires before Pixi canvas can consume it |

#### Feature: Expanded color picker (Aiva)

18 stock colors (no black, no white, no grey), plus a custom color picker that opens the native macOS color wheel via `<label>` wrapping `<input type="color">`.

| File | Change |
|------|--------|
| `components/properties/ColorPicker.tsx` | 18 color swatches in a 6-column grid, custom button with Palette icon, uses `<label>` to trigger native color input (Tauri compatible) |

#### Feature: Project rename UI (Codex/GPT-5)

Click the project name in the top toolbar to edit it inline. Press Enter or the check button to save. Press Escape or the X button to cancel. There is intentionally no pencil icon.

| File | Change |
|------|--------|
| `components/Toolbar.tsx` | Inline project name editor in the toolbar |
| `stores/slices/projectSlice.ts` | Added `renameProject` action and persistence |
| `types/store.ts` | Added `renameProject` action type |

#### Fix: Pdfium loader path for ingestion (Codex/GPT-5)

Rendering worked, but text ingestion failed until Pdfium was made visible from the Tauri executable directory. Startup now links or copies `libpdfium.dylib` into the executable directory when needed.

| File | Change |
|------|--------|
| `frontend/src-tauri/src/main.rs` | Links or copies bundled Pdfium into the executable directory before ingestion uses it |

#### In progress: US electrical count symbols (Codex/GPT-5)

Native Pixi vector count symbols were added for common US architectural plan items. The target style is US E sheet plan marks, not schematic symbols.

| File | Change |
|------|--------|
| `types/store.ts` | Added count shape values for `receptacle`, `quad`, `switch`, `light`, `panel`, `junction`, `data`, `fan`, and `floorbox` |
| `utils/canvas/drawing.ts` | Added Pixi drawing for the new symbol values |
| `components/properties/CountProperties.tsx` | Replaced the three shape buttons with a symbol list |
| `components/CanvasMap/useMarkupRenderer.ts` | Selection ring works with the custom symbol values |

---

## OfficeAdmin Books Connection

```
PDF Plans
    |
    v
ProTakeoff (offline, local Tauri app on mike.local)
    |-- Count items (outlets, fixtures, devices by type)
    |-- Linear measurements (conduit, feeders, trench)
    |-- Area measurements (room areas, zones)
    |-- Templates / assemblies
    |-- Estimate table with quantities
    |
    v
CSV Export
    |
    v
OfficeAdmin Books (bidding system)
    |-- Draft quote lines from takeoff quantities
    |-- Price book, labor/markup/tax
    |-- Customer portal, approvals
    |-- Quote-to-invoice conversion
```

ProTakeoff is the takeoff layer only. OfficeAdmin remains the bidding system of record. Future integration: add an OfficeAdmin export button in ProTakeoff that posts normalized rows into `/api/v1/quotes`.

### Intended Workflow

1. Open PDF plans in ProTakeoff.
2. Calibrate scale.
3. Count fixtures, receptacles, controls, data, and other electrical devices by item.
4. Measure conduit, feeder, trench, demo, and other linear work.
5. Use groups for drawing discipline or bid section when useful, for example Lighting, Power, Low Voltage, Demo, Alternates.
6. Export a normalized takeoff table from ProTakeoff.
7. Import or push those rows into OfficeAdmin Books as draft quote lines.
8. Use OfficeAdmin Books for assemblies, labor, material pricing, markup, tax treatment, quote presentation, approvals, and invoice flow.

### Data Mapping Plan

| ProTakeoff field | OfficeAdmin Books target |
|------------------|--------------------------|
| Project name | Job or quote project context |
| Group | Quote section, cost code, or bid alternate grouping |
| Item name | Quote line description or assembly match key |
| Quantity | Quote line quantity |
| Unit | Quote line unit |
| Unit cost | Manual unit price fallback |
| Formula variables | Future assembly inputs |
| CSV rows | Draft quote line import payload |
| Template or item type | Future price book assembly mapping |

### OfficeAdmin Integration Phases

1. Keep ProTakeoff standalone while validating the actual takeoff workflow on BPM Santa Monica.
2. Stabilize count item UX, especially new item flow, color picker, and US electrical symbols.
3. Export clean CSV rows from ProTakeoff and manually compare them to the quote line shape OfficeAdmin Books expects.
4. Add an OfficeAdmin import endpoint or reuse an existing quote line creation endpoint.
5. Add a ProTakeoff export action that writes normalized rows for a selected OfficeAdmin quote.
6. Add assembly matching so an item like `F1`, `Duplex Receptacle`, or `3/4 EMT` can map into OfficeAdmin price book assemblies.
7. Later, make this more direct, a quote in OfficeAdmin can own a takeoff package and receive updates from ProTakeoff.

### Where This Stands Right Now

The app can run offline, open the BPM Santa Monica PDF, render pages, ingest text, save projects locally, and export takeoff summaries. A first summary was produced for lighting, power, alternates, and a questionable demo area measurement. OfficeAdmin Books has not been integrated yet. The next practical step is to finish the takeoff UX enough to trust the quantities, then wire CSV or direct quote line import into OfficeAdmin.

---

## Current Toolchain on mike.local

| Dependency | Status |
|-----------|--------|
| Rust/Cargo | Installed via Homebrew |
| MuPDF | Installed via Homebrew |
| Tauri CLI | Via npm in project |
| Node/npm | Available |
| `npm run tauri dev` | Working, launches desktop app |

---

## What's Next

### Electrical Symbols for Counts

Current state: partially implemented with native Pixi vector symbols.

User requirement: use US architectural electrical plan symbols only.

Current symbol values:

| Symbol value | Meaning |
|--------------|---------|
| `receptacle` | Duplex receptacle |
| `quad` | Quad receptacle |
| `switch` | Switch |
| `light` | Light fixture |
| `panel` | Electrical panel |
| `junction` | Junction box |
| `data` | Data or comms drop |
| `fan` | Fan |
| `floorbox` | Floor box |

Next steps:

1. Manually verify the custom color picker opens in the Tauri desktop app.
2. Review the native symbols visually on an actual plan page.
3. If the built in marks are not good enough, find a real US architectural electrical plan SVG set.
4. Consider adding a dedicated "New item in group" button near the count controls so users do not need to remember the `n` shortcut.

### OfficeAdmin Books Work

- **CSV import:** Map ProTakeoff CSV output to OfficeAdmin draft quote lines, description, quantity, unit, unit price, project id, optional priceBookAssemblyId, labor, material, fixture, sub, rental costs.
- **Direct export button:** Post normalized rows to an OfficeAdmin quote endpoint from ProTakeoff.
- **Takeoff package model:** Later, OfficeAdmin can store a linked takeoff package for a quote, with source PDF reference, exported quantities, and revision history.
- **Template integration:** Map ProTakeoff templates to OfficeAdmin price book assemblies.
- **New item in group button:** Dedicated UI button beyond the `n` keyboard shortcut for starting another item within the same group.

---

## Key Files Reference

| File | Purpose |
|------|---------|
| `frontend/src/main.tsx` | App entry point, auth stripped |
| `frontend/src/stores/slices/markupSlice.ts` | Markup state, smart color rotation |
| `frontend/src/stores/slices/uiSlice.ts` | Tool state, tool defaults, selection management |
| `frontend/src/components/CanvasMap/useEventHandlers.ts` | Canvas pointer/wheel events, drawing logic, pan/zoom |
| `frontend/src/components/CanvasMap/useKeyboardHandlers.ts` | Keyboard shortcuts including `n` for new item |
| `frontend/src/components/CanvasMap/index.tsx` | Canvas component, tool session sync |
| `frontend/src/components/PropertiesPanel.tsx` | Properties sidebar, delegates to sub-components |
| `frontend/src/components/properties/ColorPicker.tsx` | Color swatches + custom picker |
| `frontend/src/components/properties/CountProperties.tsx` | Count item property editor |
| `frontend/src/types/store.ts` | Type definitions including `ShapeType` |
| `frontend/src-tauri/src/main.rs` | Tauri entry, DevTools popup removed |
| `frontend/src-tauri/src/menu.rs` | App menu (Cmd+N = New Project, etc.) |
| `OFFLINE_AUTHLESS_REPORT.md` | GLM agent's completion report |
