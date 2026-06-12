# OfficeAdmin Takeoff SPA — Build Pipeline & Fix Workflow

Written 2026-06-12 while unblocking the takeoff bug-fix backlog
(`docs/audits/takeoff-bug-audit-2026-06-10.md` in officeadmin-books,
branch `chore/preserve-session-work-product`).

## What this repo is

`banddude/officeadmin-takeoff-spa` is Mike Shaffer's home for the ProTakeoff
SPA that ships inside OfficeAdmin Books at
`https://books.officeadmin.io/takeoff/`. It was created as a fork of the
third-party `ilirkl/protakeoff-public` so that Mike's divergent work has a
remote and SPA fixes become normal PRs instead of artifacts copied from a
stray laptop clone.

## How the bundle ships today (pipeline map)

1. **Source**: `~/protakeoff-authless` on Mike's laptop. Origin =
   `ilirkl/protakeoff-public`, working branch `local-authless`. This branch
   strips Clerk auth, adds the Books integration (project scoping via
   `/takeoff/?project=<id>`, workspace save/load against
   `/api/v1/projects/[id]/takeoff`), the mobile UX redesign, templates, and
   the P0/P1 fix commits (`53d81db`, `6548713`). **As of 2026-06-12 this
   branch exists ONLY on the laptop. It has never been pushed anywhere.**
2. **Build**: `cd frontend && npm ci && vite build` with `base=/takeoff/`
   (the shipped `index.html` references `/takeoff/assets/...`; upstream's
   vite config uses `base: './'`, so the shipping branch overrides it or the
   build passes `--base=/takeoff/`).
3. **Ship**: `frontend/dist/` is copied wholesale into
   `officeadmin-books/public/takeoff/` and committed. Known shipping commits
   in officeadmin-books: `e241dcd9` (initial embed), `61e2830d`, `2b5d0834`,
   `d7dcbc30`, `c5df4f87` ("ship rebuilt SPA"), `42c21b42` (latest,
   templates + alternates). There is **no build script, CI, or submodule**
   in officeadmin-books — the bundle is a hand-copied artifact.
4. **Serve**: officeadmin-books `next.config.ts` rewrites `/takeoff` ->
   `/takeoff/index.html`; the SPA is static, all state goes through the
   Books API v1 takeoff routes.

Current shipped bundle fingerprint (officeadmin-books
`chore/preserve-session-work-product`, commit `42c21b42`), for verifying a
rebuild from the same source:

```
154e649db5375b48f84e4f3a2fa124ea0e8a3ea8b9d00154557f999aaebd6814  index.html
946b0b790ee7fd0827e5914c1fbf002f3933aa0bacb70f873cce805ffaff601b  assets/index-CMDvVibX.js
64d0eaccd5cd8296eb8f40753480349d1d120a985988c804fa0e5186401c201f  assets/pdf-CEWM7r6c.js
```

(Full bundle: 3.0 MB, 10 asset files, no sourcemaps — which is why the
shipped bundle cannot be hot-patched safely.)

## ONE-TIME STEP STILL PENDING (needs the laptop awake)

From the laptop:

```bash
cd ~/protakeoff-authless
git remote add fork git@github.com:banddude/officeadmin-takeoff-spa.git
git push fork local-authless
# then make it the default branch on GitHub (or merge it to main via PR)
```

Until that push happens, this repo's `main` is the **third-party upstream
with Clerk auth** — do not build or "fix" from it; you would regress the
shipped app. Verify the push is the real source by running
`scripts/build-into-books.sh` from `local-authless` and comparing asset
hashes against the fingerprint above (hashed Vite filenames should
reproduce if node_modules and vite version match the laptop's).

## Fix workflow (once local-authless is pushed)

1. Branch off `local-authless` in this repo: `git checkout -b fix/<bug-id>`.
2. Fix in `frontend/src/...` (the audit's file paths refer to this tree).
3. `scripts/build-into-books.sh ~/code/officeadmin-books` — builds with the
   right base path, writes `dist.SHA256SUMS`, stages into
   `public/takeoff/`.
4. In officeadmin-books: branch, `git add public/takeoff`, commit with a
   message that names this repo's commit SHA, open a PR. Never master,
   never a live deploy from an agent.
5. PR both sides: source PR here, bundle PR in officeadmin-books, linked.

## Open audit findings to fix first (from takeoff-bug-audit-2026-06-10.md)

Still open: P1-4, P1-6, P1-9, P1-10, P1-13, P1-14, P1-15, P1-16, P2-1
through P2-4, P2-6, P2-7, P2-8, store issues E and F.

Top targets for the first fix branch:

- **P1-16** — `continueRecording` (`src/stores/slices/markupSlice.ts:575-588`)
  does not validate the resumed markup is on the current page; count points
  land invisibly on another page's item. Fix: if the markup id is not in
  `markups[currentPageId]`, either navigate to its page or clear
  `recordingMarkupId` and toast.
- **P2-8** — `deleteSelection` (`markupSlice.ts:288-378`) only searches
  `currentPageId`; cross-page selections silently fail to delete. Fix:
  mirror the cross-page search already used by `updateMarkup` /
  `deleteMarkup`.
