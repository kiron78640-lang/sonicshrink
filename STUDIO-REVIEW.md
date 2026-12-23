# Free Studio · release review

This branch is for review only. Build with Node 24, npm ci --omit=optional, npm run build and npm test. The browser suite also needs Python Playwright and Chromium. Serve only site-dist (python3 -m http.server 3000 --bind 127.0.0.1 --directory site-dist). The local API origin is loopback port 3100. With no API, batch and provider actions are unavailable. No secrets or backend code belong in this site.

## Deployment checkpoint

- GitHub Pages latest successful build 4f88e709bd19c35c2bf0f76b5200deaff2d0a850 from main /, HTTPS enforced. Backend main 536ef50832fefd08628837cfd626f2afdfa61042. No inference about live Oracle version. Prior source archives checked locally. Production snapshots and recovery unverified.
- PR #12 adds manual Worker version + matched assets, old-version and SHA guards, public checks and automatic recovery. PR #6 0e66617 adds manual approval, host checks and actual MP3 validation before accepting a release. Neither workflow is registered on main yet. No production change.
- Local tests: Wrangler dry run ASSETS, release hashes, metadata 82 routes, 8 pull tests, local synthetic MP3 export, simulated Worker promotion and failed-check recovery passed. Earlier responsive and export results retained. No physical devices tested. Screenshots are the unchanged RC app.
- Cloud authenticated Groq and Gemini model listing HTTP 200. No generation or billing test. Leave disabled. No direct Cloudflare admin, Google property or Oracle agent connection. GitHub Actions secrets listing denied. Live domain and API proxy tunnel 403; no live timing, signed-in upload, sitemap, credit or resource verification. Do not infer a production 403.
- Outstanding gates and steps in ops/RELEASE-BN.md. No approved deployment until recovery validated and signed-in stage passes.

## Previous checkpoint · release candidate, production HOLD

Continuation of #12 6b8d6f5 and #6 e4452b3. Pair with backend ed8f12a. GitHub Pages currently publishes main /, custom domain weartrendora.com. A frontend merge can publish raw sources before the matching site-dist and Worker. The two ops YAML templates are not active release workflows. No merge or production actions.

- 12 canonical sitemap entries, no query or alternate entries in XML. Keep 82 launch metadata records, 22 languages and x-default in HTML. Shared canonical mapping for client and Worker. No anchor to /api/ in tested generated pages. AI POST requests are legitimate and retained. robots disallow is crawl control only.
- Moved test HTML under tests, extracted a common hashed CSS file across page variants without purging dynamic rules. Responsive sweep across 86 launches and eight widths, Chromium desktop zoom 75/100/125. Earlier Prism 20 PDF and 35 batch results are historical. No physical phones or authenticated external upload verification. Local GIF produced 320x240. Backend provider/chat, wallet, queue/headroom and export suites passed (13 tests). Seven local pull/rollback tests passed. Disabled AI remains gated. Groq metadata without credentials returned 401 with application UA. No inference or billing verification.
- Source snapshot ZIPs locally verified for frontend main 4f88e70 and backend main 536ef50. These do not establish live versions. No authenticated Worker, Oracle, data or configuration snapshot or restore proof. No live benchmark. Live HEAD blocked by outbound proxy. No GA4 or Search Console administration.

### Required release sequence

1. Export current deployed Pages assets, Cloudflare Worker versions and bindings, Oracle release, Nginx and PM2 configuration and consistent data snapshot to encrypted owner storage. Verify restore on an isolated target and record old IDs.
2. Replace automatic root publication with a gated built-artifact workflow before merging. Bind the authenticated AI Worker and validate App Check, per-UID credit reservations and duplicate/cancel/timeout cases. Test signed-in chunked uploads and downloads through staging using the actual proxy and ARM host.
3. Verify pull agent and approved workflow on staging. Require green PR checks and reviewed commit IDs. Merge only after all gates pass. Deploy compatible backend with health check then Worker and site-dist as a pair. Refresh caches and verify hashes, HTTPS, CORS, upload and export. Restore previous releases on failure. Keep SONIC_FREE_AI=0.
4. Check successful export events in GA4 DebugView and test internal traffic filters. Only after live verification submit https://weartrendora.com/sitemap.xml in Search Console and inspect indexed examples before requesting validation.

Clean npm ci, npm test and tests/release.mjs passed. PDF history, search, zoom, extraction and return passed at 320, 390 and 1366.

## Previous checkpoint · Prism (draft #12 + backend draft #6 e4452b3)

Build gate: npm test passed (production build, metadata and browser suite). Private preview verification matched 33 assets, 86 links and embedded/standalone revisions.

- Integrated Prism against d01f50a and fa0a713, retaining the newer gateway, PDF history owner, timeline editing, home mesh and original processing implementations. Build compiles the studio artwork and shared responsive Prism layer. Studio editors have reloadable URLs such as /?studio=audio&editor=cutter. At 320px the PDF Home button and assistant now have separate hit areas.
- Same-origin transfer requests retain the preview session, without credentials on cross-origin requests. The gateway still isolates the API. No retry of 401, password jobs or unknown admission state. Retryable final admission checks for a live, complete transfer before reusing it. The API validates offsets and distinguishes pending writes. External authenticated proxy logs were unavailable, so the reported external 401 is not certified resolved.
- Chromium on the isolated preview processed 226,762,302 bytes of generated PCM WAV to a 13,713,283-byte MP3 (857.05s) and 182,840,624 bytes of video to a 17,928,129-byte H.264/AAC MP4 (94.02s). Final HTTP 200 at 25.54s and 31.11s respectively from clicking Process. Actual downloads probed with ffprobe. These are local fixture results, not Oracle speed or quality comparisons. Heavy parallel tests triggered admission 503s. Isolated retries passed. SONIC_TEST_BUSY=1 python3 tests/large-preview.py <large.wav> injects one admission failure then uses real processing (observed one upload, one status query, two admission requests). Long PCM/float WAV previews sample bounded windows; compressed formats still obey decode safety limits.
- tests/prism.py exercised Chromium 75/100/125% zoom, switching and reload. tests/route-layout.py checked 86 entries across 320/360/390/430/1366/1440/1920 widths with alternating themes. This is a layout check, not every workflow at each size. PDF history, real export and scroll restoration passed at 1366/390 and after correction at 320. Local generated-fixture runs produced downloads for 20 PDF and 35 batch actions including retries. Hybrid, hero FFT, workbench and ten backend studio tests passed.
- Provider metadata only: Gemini listed models; Groq returned 403 (1010). No paid inference or live credentials in this preview. Provider billing, remote auth, worker reconciliation, high-scale quality and production performance remain unverified. No public 6x/8x enablement, new credit limits or deployment. See review.html for all launches and revision.json for the exact built SHA.

## Previous checkpoint · SonicShrink-Studio.zip integration

Frontend draft #12 continues e65a6af on upgrade/free-media. Pair this commit with backend draft #6 fa0a713. No production change. Rebuild the ZIP sources rather than copying preview-dist. Git substitutes the commit into build.mjs for standalone source archives.

- Integrated the supplied workbench, media timelines, image controls, Shrinky routing, document pane and preview gateway. Only pdf-pane.js owns embedded PDF history. Retained mobile settings and thumbnail controls and view rotation. Hero mesh now pauses while the pane covers it.
- The development gateway can pin SONIC_PREVIEW_ORIGIN to the exact HTTPS preview origin. Set SONIC_PREVIEW_BIND=0.0.0.0 only inside the private environment. SONIC_PREVIEW_API_PORT defaults to 3100. This session uses loopback 3103 with working PDF isolation. Run npm run preview then python3 tests/verify-preview.py. Use /review.html for all links.
- Retained optional 768 KiB preview chunks alongside 4 MiB default, exact streamed lengths, active transfer diagnostics, stale session cleanup and bounded retry. A rewritten Host with the preview Origin previously reproduced HTTP 403. The original external failure was not traced end-to-end.
- npm test, tests/workbench.py, tests/hero-wave.py and tests/document-pane.py passed. PDF navigation, search, zoom, export, cleanup and scroll tested at 1366, 390 and 320. Backend studio.test.cjs passed 10/10 including local AI. The outer sandbox blocked bubblewrap PDF jobs so the final loopback API runs with native sandbox support. No PDF isolation bypass.
- Chromium via the private gateway processed a generated 226762302-byte 857-second WAV into a 13713283-byte MP3 (857.05 s) and 182840624-byte video into a 17928129-byte H.264/AAC MP4 (94.02 s). Verified browser downloads with ffprobe. These are local runs, not Oracle benchmarks.
- 6× and 8× remain small-input private preview experiments from the ZIP. The tiny sample export check does not certify quality. Keep public scales at 2× and 4×. External providers, live Worker settlement, authenticated external ingress and physical phones remain unverified.

## Previous checkpoint · upgrade/free-media

Continued frontend 08386ec through cc7b73d and the commit containing this note. Pair with backend e994863 (from d55b1ff). Use the draft branch tips. Older notes below are historical.

### Reopen the private preview

1. Run the development API on loopback port 3100 in a separate directory with isolated scratch space and provider keys disabled. Use the backend README for native dependencies. Whisper and cutout require their local models. PDF isolation requires working bubblewrap and binaries including qpdf. A private development process may use SONIC_DEV_QPDF with a trusted extracted executable. Keep sandboxing enabled.
2. In the frontend use npm run preview on port 3000. If the gateway is already running, rebuild via SONIC_PREVIEW=1 node build.mjs after committing. The preview reads preview-dist, separate from the production build. Source ZIPs include the archived revision. The gateway process and API must both be running after a runtime reset.
3. Open /review.html and run python3 tests/verify-preview.py against the local gateway. This checks all manifest digests, review inventory, gateway status, iframe and top-level media page. The previous session had no active preview listener. The private gateway now routes /v1/health to API health instead of home HTML. Authenticated external opening still needs owner confirmation. The outbound proxy denied a direct check with HTTP 403.

### Implementation and evidence

- Shared batch workspace now previews selected media and completed files, shows verified sizes and handles upload cancellation, retry and busy services. Audio mastering has EQ presets. Editing invalidates stale results. Photo controls stay outside the constrained canvas. The regression checks the four controls at 320, 360, 390, 430 and 1366 px. Home waveform untouched.
- npm test passed including build, metadata, browser, retry, offline and export tests. The backend passed 22 tests with local models. Chromium opened 86 unique links with one light phone and one dark desktop viewport each, rotating sizes, no document overflow or page errors. Five native 75% checks covered home, mastering, photo editor, MP4 batch and PDF. These checks do not exercise every state.
- Separate file tests in this session covered downloads across all 35 batch operations. Inspected media streams/duration, decoded images, real Whisper SRT and TXT, and RGBA cutout. Rechecked changed MP3 selection, inline playback and download. Six standalone media downloads, audio/photo edits, noise, merge, split, video join, resize, manual transparency export and nine utility actions also exercised. Recorder used virtual input.
- All 20 PDF tools produced files on test inputs across initial and targeted runs. Checked OCR text, protected and authorized unlocked PDFs, three-page repair with preserved text and three-file local group ZIP after correcting failed paths. Page navigation and selection support direct entry. Structural repair tries qpdf before Ghostscript. Arbitrary damaged files and all OCR languages are unverified.
- RDN reuses tile storage, copies only core pixels and frees intermediates. Single local Chromium sample at 2×/4×/6×/8× took 24.08/24.74/24.66/23.99 s for different inputs. Output sizes were 1536×1152, 1536×1152, 1152×864, 1536×1152. Aggregate Chromium RSS peaked at 946–977 MiB. PSNR trailed Lanczos at every scale. Keep 6×/8× disabled. No measured mobile RAM savings.
- Shrinky distinguishes speech from Groq chat, handles waiting, 429/503 and timeout with local guidance. Gemini metadata accessible, Groq discovery HTTP 403. Secrets were present but free account status, model allowlist and quota settings unconfirmed. No external generation. The server adapter charges only style operations (default 5 successful edits per UTC day, configurable up to 10). Original deployed Worker source, verified UID/App Check wiring and end-to-end settlement are outstanding.

### Remaining checks

Prioritize authenticated external preview, real Worker and free provider configuration, signed-in AI style, product and eraser outputs, real phones and Oracle ARM. Test constrained memory, larger clips, each cancellation and error path, physical microphone, and quality across a larger image set before enabling more scales. No production deployment or infrastructure changes.

## Changelog and coverage

|Phase|Change and validation|Boundary|
|---|---|---|
|01|Baseline 12 pages and 74 indexed route variants. Exercised routing, existing local audio/video exports, staged upload, retries, ZIP and PDF flows.|No access to production infrastructure.|
|02|Separate consent for Gemini and Groq, per-request privacy copy, local fallback for supported actions. Provider calls tested with fixtures.|No account or live model verification. Keep both disabled.|
|03|Photo, Audio, Video, Document and Creative AI sections. Batch enhancement, denoise, sharpening and existing cutout. Original-photo blur on browsers with canvas filter support.|Filters are conventional. Existing 2×/4× provider processing is separate. No verified local tiled super-resolution or 6×/8× model.|
|04|MP4 and H.265 exports with six bounding sizes and editable SRT muxing. Real 3-frame silent UHD, rotated sample, audio sync and selectable subtitle checks.|4K is a queued export. No sustained 4K benchmark. Interactive compressor, crop presets and GIF engine keep their existing bounds.|
|05|Precise start/end entry linked to the waveform. Ringtone, normalization and pitch exports. WAV and MP4 browser downloads and clipping/duration tests.|Pitch and ringtone are fixed presets.|
|06|Paged PDF ordering, source excerpts with page markers, Word text reflow and browser print. Existing PDF and OCR regression suite passed.|DOCX conversion omits layout. PDF help reads up to 40 pages and 24,000 characters of the first file. Scans need OCR. No guarantee of citation accuracy.|
|07|Small audio stays local on capable devices. Existing resumable transfers, private queues and retry safeguards extended with queue aging, load checks and honest progress states.|No field measurements of mobile data use, proxy ceilings or worst-case memory.|
|08|Used references 01–15 for studio hierarchy, glass surfaces, color cues, media editing, compare view, qualifiers and empty states. Kept brand, home grid, non-destructive routes and previous tools. Added launch shortcuts and larger preview allocation on wide screens.|Adapted to the working editors. No new multi-track timeline. Some new labels use English.|
|09|Private service handles usage, authenticated dashboard and shutdown. No admin credentials in the browser.|Single-process accounting, no provider balance claims.|
|10|Explicit sharing only for new providers. Restricted worker environments, raster checks, upload ceilings, retention and cancellation tests in service.|Live TLS, CORS proxy boundary and logging policy require host verification. Existing external services remain separate.|
|11|Cache revision v9 plus build fingerprint, public assets only, both sitemaps updated, verified metadata before JavaScript on 82 URLs. Existing packaged fonts, offline shell and lazy PDF libraries retained.|Online-only engines and heavy libraries may require an initial connection. No full CSS purge or field Core Web Vitals claim.|
|12|Automated route and browser checks, local media outputs, passive screenshots and interactive preview. Source and service are separate.|No merge, deployment, paid API, live login or real-device sign-off.|

## Test notes

A Chromium width sweep ran 16 screens in light and dark at 320, 360, 390, 430, 768, 1024, 1280, 1366, 1440, 1920 and 2560 CSS px. Also checked 3840px home and captured 390×844, 768×1024 and 1440×900 screens. Tested a local summary, page matching, disabled translation without credentials, mobile transcription with a real WAV, edited TXT download, subtitle muxing and image enhancement via local HTTP. Browser request forwarding was used in the test environment. Media checks included centisecond range sync, split-view zoom, audio seek and downloads.

Single local Chromium runs with external resources blocked measured home LCP 312 / 216 / 244 / 524 ms and cumulative layout shifts 0.005 / 0.017 / 0.008 / 0.003 at widths 390 / 768 / 1440 / 3840. Longest observed interaction events 80 / 96 / 112 / 280 ms. The last merits profiling on a physical 4K display. These are short lab observations, not field INP or a speed guarantee. No real iPhone, low-memory Android hardware, long-duration load, every language/format combination or paid provider was tested. Recheck those before release.

## Review checklist

- Open AI Studio, select Ask about pages, paste a passage prefixed with [p. 3] and a matching question. Run on device. Without a provider only extractive summary, matching passages, keywords and hashtag suggestions work. Other generative tasks explicitly show availability.
- Open an existing transcription, edit a cue and download edits. The original job download and ZIP remain unchanged. Timestamps in fallback transcription are approximate.
- Use Video Studio → Embed subtitles to add one SRT track to each input. Verify the result in a player that supports selectable subtitles.
- Install only after reviewing each change and testing the matching service separately. Roll back the frontend by restoring the previous complete site-dist artifact with its own fingerprint and service worker. Never overwrite only one script in a running version.

## Previous checkpoint on PR #12 and PR #6

Continue on upgrade/free-media from the latest branch tips. This pass follows daa3daf and 07d7fcc. Backend d55b1ff adds optional abort handling to the style wallet. Neither PR is a deployment.

- The uploaded canvas, presets, replacement controls, shared upscale picker, mask redo, quality presets, clip transport, chat history and review search are implemented. Hero mesh code is unchanged. Preserve the original route templates when changing shared element IDs.
- Local Chromium checks covered audio, cut, video, GIF, extraction and image downloads, mask history, PDF page ordering, image comparison, local RDN, and the existing npm test suite. The compact video output adjustment was then checked separately at 1366 × 768. Download ended at y=722. Sixteen views were sampled for document overflow across the four phone and three desktop widths in both themes. These are not exhaustive interaction or device tests.
- Run SONIC_PREVIEW=1 node build.mjs after committing. Use /review.html and /revision.json on the same preview server. Verify embedded and top-level SHA and asset digests. The authenticated external browser still needs an owner-side check.
- Next verify physical Android/iOS, native 75% zoom, constrained memory, full error and retry coverage, each remaining tool state and signed-in provider workflows. No paid tests. The external Cloudflare editor must authenticate the user, pass its abort signal to chargedStyle, select only generative styles and settle verified images. This repo cannot prove live quota handling. Keep 6×/8× unavailable pending validation.
