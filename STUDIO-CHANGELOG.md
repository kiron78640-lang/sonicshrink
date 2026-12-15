# SonicShrink Pro · Unified Studio review

Base `453c74a` (main after PR #9). Branch `refine/unified-studios`. Frontend review only. No production deployment.

## Changes and causes

- **glass.css, glass.js** — A late two-column rule overrode the wide home grid. Desktop-only Quick Tool tints left phones with plain surfaces. The shared picker rule also forced desktop upload zones down to 96px. Shared category colours and picker sizing now work across breakpoints. Four studios per row from 1200px, two below. Retained hero, microphone, logos, fonts, dark mode and mobile tabs. Desktop editors use flexible source/settings panels. Footer follows short pages. Cropping handles stay inside the frame. Added real media drop handling, preset details, document filters and offscreen hero animation pausing.
- **sonicshrink-app-v2.js** — The decorative meter was capped at 200px with 26 fixed bars. It now fits the track. Only Cutter previously decoded peaks. Eligible audio compressor files now get a separate decoded waveform, playback position and click-to-seek. ResizeObserver and device pixel ratio keep the canvas sharp. Existing mobile/size/engine guardrails still suppress decoding when unsuitable. Metadata comes from the selected file. Unknown durations and mixed batch estimates no longer rely on a guessed duration.
- **studio-catalog.js, languages.js, shrinky-assistant.js, studio.js** — AI Studio groups image and speech actions. Existing photo route IDs remain stable. Added local playback of the first speech file, object URL cleanup and an on-demand transcript reader. Retained export, copy and batch actions.
- **build.mjs** — Updated visible studio names in published pages. The old preview script bundled all thumbnails together. Builds now emit the 38 original presets as 37 distinct lazy-loaded WebPs, sharing duplicate content. Original source assets retained. Added style search and responsive thumbnail grids in the editor. Existing hashed CSS and service worker build versioning include the new files.
- **pdf-studio.js** — Opening a preview used to reset the last result. First-page previews and results can now coexist. PDF.js still loads on demand.
- **tests/browser.py** — Added waveform seeking, speech playback UI, gallery search and responsive grid checks.

## Verification and scope

- Clean optional-omitting npm install, build and npm test passed. Route metadata checked for 74 URLs. Browser suite covered 12 public pages, navigation, offline cache, local fonts, batch resume/retry, ZIP, Shrinky, languages, PDF and OCR export.
- Chromium layout checks on 16 views, light and dark, at 320, 360, 390, 430, 768, 1024, 1280, 1366, 1440, 1920 and 2560 CSS pixels. No document overflow or uncaught page errors observed in the final run. Checked waveform width at 1.25 DPR, playback, seeking, local WAV/MP4 drag-to-download, PDF filters and real first-page rendering. Speech reader, batch and OCR API responses were simulated.
- Comparisons are local builds. The live origin could not be fetched from this environment (proxy 403). Live sign-in, App Check, AI generation, quota charging, cloud jobs, native Share, physical devices and Safari were not verified. No compression speed benchmark. No backend, processing algorithm, model, auth provider, consent or endpoint changes.

## Review, deployment and rollback

1. Use a separate folder. Run `npm ci --omit=optional`, `npm run build`, then `npm test` with Python Playwright and Chromium installed. The ZIP also contains the tested site-dist output.
2. Preview the build with existing Worker routing on a non-production environment. Verify real authentication, billing-free credit state, consent, previews, cloud cancellations and exports using test files. Confirm mobile Safari and Android layouts.
3. Wait for the owner's visual approval. Release the reviewed frontend Worker and assets together using the existing deployment process. Keep the last good Worker and assets together for rollback.
4. If a regression appears, restore the previous deployment or rebuild base 453c74a and publish its Worker and matching assets together. Check service worker activation, a normal reload and offline navigation.
