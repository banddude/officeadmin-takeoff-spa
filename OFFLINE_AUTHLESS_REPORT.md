# ProTakeoff Offline Authless Build Report

**Date:** 2026-06-08
**Working Directory:** /Users/mikeshaffer/.tmp/protakeoff-authless
**Source:** /Users/mikeshaffer/.tmp/protakeoff-public (untouched)

## Summary

ProTakeoff builds and serves successfully with all Clerk authentication, Convex cloud sync, license gates, and subscription checks removed from the runtime. The app opens directly into the project workspace with no sign-in, subscription, or license screens. All templates load from a bundled local JSON file. No runtime network calls are required for normal use.

## Files Changed

### frontend/src/main.tsx
Removed ClerkProvider, ConvexProviderWithClerk, LicenseGuard, and installClerkFetchPatch. App now renders inside ThemeProvider only.

### frontend/src/AppLayout.tsx
Removed LicenseStatusModal import and JSX usage. Removed showLicenseModal / setShowLicenseModal state reads. Disabled onLicenseStatus menu handler.

### frontend/src/utils/templateService.ts
Removed Convex imports (lib/convex, convex/_generated/api). Removed fetchRemoteTemplates() function. getAllTemplates() now returns only loadBundledTemplates() with no remote fetch.

### frontend/public/example_templates.json (new)
Bundled 46 active templates from templates_rows.json into the format expected by templateService. Includes Electrical, Electrical Lighting, Electrical Low Voltage, Electrical Site, and 22 other categories.

### frontend/src-tauri/capabilities/default.json
Removed http:allow-fetch permission block for clerk.protakeoff.org, api.clerk.com, and precise-hyena-598.convex.cloud. Removed http:allow-fetch-cancel, http:allow-fetch-read-body, http:allow-fetch-send.

### frontend/src-tauri/tauri.conf.json
Removed Clerk and Convex domains from Content Security Policy (connect-src, img-src, script-src).

## Files NOT Changed (Dead Code, Left In Place)

These files still reference Clerk/Convex but are no longer imported by the active render tree:
- frontend/src/components/license/LicenseGuard.tsx
- frontend/src/components/license/LicenseStatusModal.tsx
- frontend/src/components/license/SubscriptionModal.tsx
- frontend/src/components/license/TrialWarningBanner.tsx
- frontend/src/components/auth/AuthModal.tsx
- frontend/src/lib/clerkFetch.ts
- frontend/src/lib/convex.ts

These are safe to delete in a future cleanup pass but were left per the plan instruction to prefer disconnecting over deleting.

## Verification Results

### Frontend Build
- **Baseline (before edits):** tsc + vite build succeeded. 2720 modules, main bundle 1,148 KB.
- **After edits:** tsc + vite build succeeded. 2581 modules, main bundle 979 KB.
- **Bundle size reduction:** ~169 KB (14.7%) from removing Clerk/Convex client libraries.

### Tauri / Rust Build
- **cargo:** Not available on this machine. Tauri build could not be verified.
- **Recommendation:** Run `cargo build` on a machine with Rust tooling to confirm the Tauri native binary compiles with the updated capabilities and CSP.

### Vite Preview Server
- Serves correctly at localhost:4173.
- HTML loads with no errors, no Clerk/Convex script tags, no required env vars.

### Required Environment Variables
- **None.** The app no longer requires VITE_CLERK_PUBLISHABLE_KEY or VITE_CONVEX_URL.

### State Locality
- **Project index and files:** Local via app data (Tauri fs plugin, unchanged).
- **PDF source paths:** Local file system (unchanged).
- **Templates:** Bundled in frontend/public/example_templates.json (46 templates, 25 categories).
- **CSV export:** Local file save (unchanged).

### Remaining Cloud References (Non Runtime)

| File | Reference | Type |
|------|-----------|------|
| AboutModal.tsx | protakeoff.org website link | Static UI text |
| AboutModal.tsx | info@protakeoff.org email | Static UI text |
| lib/clerkFetch.ts | clerk.protakeoff.org, api.clerk.com | Dead code, not imported |
| lib/convex.ts | ConvexReactClient, VITE_CONVEX_URL | Dead code, not imported |
| license/*.tsx | Various Clerk/Convex imports | Dead code, not in render tree |
| auth/AuthModal.tsx | Clerk SignIn/SignUp | Dead code, not in render tree |

## Remaining Risks

1. **Dead code still in tree:** If any future change accidentally imports a license or auth component, it will pull in Clerk/Convex at build time. Recommend deleting these files in a cleanup pass.
2. **Package dependencies still installed:** @clerk/clerk-react, convex, @tauri-apps/plugin-http are still in package.json and node_modules. They add to bundle analysis noise but are tree-shaken out of the production bundle. They can be removed from package.json in a cleanup pass.
3. **Tauri build untested:** No Rust toolchain on this machine. The Tauri config changes (capabilities, CSP) need cargo build verification.
4. **Deep link handling:** The deep-link plugin is still configured. If deep links reference cloud auth flows, they would fail. Not a blocking issue for local use.

## Future OfficeAdmin Integration

This phase did not implement OfficeAdmin export. Future work should add a one way export from ProTakeoff takeoff rows into OfficeAdmin draft quote lines. OfficeAdmin remains the bidding system of record. The mapping should include:

- Description
- Quantity
- Unit
- Unit Price
- Total
- Project ID
- Optional Price Book Assembly ID
- Labor Hours
- Material Cost
- Fixture Cost
- Subcontract Cost
- Rental Cost

Do not start this future work until the offline authless build is validated with a Tauri binary on a machine with Rust tooling.

## Commands to Reproduce

```bash
# Copy source
cp -R /Users/mikeshaffer/.tmp/protakeoff-public /Users/mikeshaffer/.tmp/protakeoff-authless

# Build frontend
cd /Users/mikeshaffer/.tmp/protakeoff-authless/frontend
npm run build

# Preview locally
npx vite preview --port 4173

# (Requires cargo) Build Tauri binary
cd /Users/mikeshaffer/.tmp/protakeoff-authless
cargo build
```
