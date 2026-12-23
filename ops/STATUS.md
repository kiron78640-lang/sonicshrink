# Deployment checkpoint

- GitHub Pages latest successful build 4f88e709bd19c35c2bf0f76b5200deaff2d0a850 from main /, HTTPS enforced. Backend main 536ef50832fefd08628837cfd626f2afdfa61042. No inference about live Oracle version. Prior source archives checked locally. Production snapshots and recovery unverified.
- PR #12 adds manual Worker version + matched assets, old-version and SHA guards, public checks and automatic recovery. PR #6 0e66617 adds manual approval, host checks and actual MP3 validation before accepting a release. Neither workflow is registered on main yet. No production change.
- Local tests: Wrangler dry run ASSETS, release hashes, metadata 82 routes, 8 pull tests, local synthetic MP3 export, simulated Worker promotion and failed-check recovery passed. Earlier responsive and export results retained. No physical devices tested. Screenshots are the unchanged RC app.
- Cloud authenticated Groq and Gemini model listing HTTP 200. No generation or billing test. Leave disabled. No direct Cloudflare admin, Google property or Oracle agent connection. GitHub Actions secrets listing denied. Live domain and API proxy tunnel 403; no live timing, signed-in upload, sitemap, credit or resource verification. Do not infer a production 403.
- Outstanding gates and steps in ops/RELEASE-BN.md. No approved deployment until recovery validated and signed-in stage passes.
