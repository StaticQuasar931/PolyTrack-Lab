# PolyTrack Lab release review

Version 1.10.0. Reviewed December 4, 2026 (America/Los_Angeles). Lab only. Ranked and Frostline were not edited. No subagents or physics/records rewrite.

## Ghost Party: verified in the real browser

- Ordinary limit remains 10. Selecting #11 opens an explicit Ghost Party opt-in with a CPU/GPU/memory performance note. Cancel retains ten. Advertised cap is 12, enforced at selection, pending selection and launch validation. Switching back to normal trims selection to ten. Opt-in is per track and session; new sessions default to ten.
- Actual UI selection and Race selected passed for 10, 11 and 12 distinct verified playable Summer 1 recordings. All races included actual keyboard driving and restart with a non-default player setup. Selecting #13 was rejected.
- Evidence comes from the actual native race ghost list, distinct rendered-car object identities, distinct recording IDs, replay-frame advancement and XYZ movement. Minimum measured movement per ghost was 24.953 m (10), 20.544 m (11), and 20.573 m (12); minimum replay-frame advancement was 801, 672, and 651 respectively. Every ghost retained stock/Original physics while the custom player settings were unchanged.
- A real cached playback-state bug discovered by the sequential race test was fixed: decoded immutable templates are reused, but every launch gets fresh native playback instances. Selected replay download/validation and decoding are limited to two concurrent tasks. Capture cache holds four tracks and decoded cache holds 32 templates. Unselected recordings are not decoded for a race.
- Missing/unavailable replays have readable labels and cannot be selected. An actual browser 404 fixture left the board responsive, showed No replay, and disabled launch. Capture requests have a timeout and failed cache entries can retry.
- Reproducible browser callback: tests/ghost-party.browser.js. Local evidence, outside the repository: output/playwright/ghost-party-proof.json and ghost-party-10.png, ghost-party-11.png, ghost-party-12.png under the Codex workspace. No physical wheel or touch testing was performed.

## Full public board inventory and partial refresh

**351 of 354 boards refreshed successfully: 344 populated and 7 legitimately empty. Three remain stale. This data refresh is partial, not complete.**

Exact-ID inventory: official 17, community 70, extra 263, weekly 1, custom 3. IDs are deduplicated from the full current public Lab catalog, including native built-in tracks. User imports/private player data are not collected.

Audit started 2026-12-05T04:08:13.049Z; last attempt finished 2026-12-05T05:00:36.159Z. Every ID has an outcome in snapshots/refresh-audit.json. Manifests and index were validated against all 354 IDs. Validated fresh replay coverage: 26270 playable, 71 unsupported/unavailable, 0 missing. Replay availability is separate from whether current board times were refreshed.

Weekly identity: Pickle Virus, b001c197c264cec633dc4a88705ab0f6c1eaaba718da43e7adfe12177c7d35b5. The live selection endpoint returned HTTP 403 and was not bypassed. An unexpired, dated official Ranked GitHub mirror confirmed this exact ID: https://raw.githubusercontent.com/StaticQuasar931/PolyTrack-0.6.3-Ranked/main/events/kodub/current.json, captured 2026-12-02T15:58:09.785Z, checked 2026-12-05T04:47:07.600Z. This is saved selection metadata, not a live claim; the board has its own fresh capture date.

The existing resumable workflow rechecked every board's actual times and replay availability, reusing only valid recordings with matching recording IDs and times. Two workers, global 1200 ms request spacing, ten-record batches. HTTP denial/rate limits are respected, with no probe-around for denied aggregate requests. Successful responses with unsupported car styles retain current times and explicitly mark those individual replays unavailable. Lab runs remain local.

### Exact stale exceptions

All three requests returned Invalid public leaderboard total. Validation rejected the inconsistent response and retained the last good capture and its original date. These are not counted as refreshed.

| Track | Exact track ID | Last good capture (UTC) |
| --- | --- | --- |
| Kackiest Kacky #27 | 26c993731d150bd266ddc5d889f450ba5154ae273b7a8211870b75f5c536ca27 | 2026-11-06T05:49:29.131Z |
| Kackiest Kacky #33 | 552e97c216d810de6e69dc7c848043ffbd764963966aa5eda477c20a9c0a4cae | 2026-11-06T05:49:50.263Z |
| Kackiest Kacky #43 | a0ac2be902274e96679c4c6e6c39330f196bead27cc022e07c6e3cab9be15861 | 2026-11-06T05:50:27.555Z |

Resume checkpoint: snapshots/refresh-audit.json. npm run refresh-all-public -- --continue reattempts only nonfresh IDs; node scripts/validate-public-refresh.mjs --finalize checks inventory, dates and manifest alignment. It must remain refreshComplete:false until every ID has a valid fresh outcome.

## Preserved and previously browser-verified fixes

- Summer 1 and Summer 2: preview, normal Play, actual acceleration, native restart retained acceleration 3, braking 2, speed cap 2, car size 0.5. No settings-write call occurred during either launch. The reported reset was not reproduced, so no speculative engine fix was made.
- Summer 1 Watch and Race with the real bundled Original JerrtHu recording retained that custom setup. Actual driving and restart passed. Native mixed-engine regression preserved 3000 Original control steps byte-for-byte alongside the custom player.
- Actual Lab and Ranked runtimes loaded in one browser context and the same origin under /lab/ and /ranked/. Ranked was running Summer 1 while Lab drove Rolling Hills Racer. Non-GET external requests were blocked during this test. A second Lab tab still displayed the native duplicate-instance warning.
- Lab uses polytrack-lab-single-instance, preserving the native guard protocol. No save keys were renamed.
- Removed the injected Lab privacy footer link. privacy.html, analytics consent/privacy controls, Terms & Privacy and network restrictions remain intact. Analytics/network regressions passed.
- Native logo now loads one SVG containing the PolyTrack art and LAB vector lettering, rather than appending a separately painted wordmark.
- In-track secondary controls are grouped under semantic Lab Tools details/summary, with keyboard focus and Escape/outside close. The wheel tools shortcut routes into this menu; bindings/storage formats are retained. Keyboard open/Escape were browser-tested. Physical wheel/touch were not retested this pass.
- Run status uses Original Physics, Custom Physics or TAS Practice. Original Physics shows no save number; custom status retains its setup name. Existing local/TAS versus snapshot presentation/storage is retained.
- Exact Rolling Hills Racer code and image came from official Ranked GitHub, not an approximation. Canonical native ID: fb769ac2ea77e8f19a21a9dd3071742f2342bd49c41e4748d7e8c7903d4f0778. Native load and driving passed. Returning to Custom Tracks showed exactly one imported/native card; the built-in card is suppressed when that identity is imported. No Ranked event rules, leaderboard runtime or backend were imported.

## Release checks

- Full npm test passed, including native physics/mixed physics, setups/migration, PB/TAS/replay compatibility, wheel inputs/bindings, network/analytics restrictions, capture validation, server and package-size checks. 354 replay boards matched their displayed times; 26,417 native recordings/car styles validated; 71 unavailable entries were explicit. All 1,911 checked public project files were below 20 MB; largest main.bundle.js was 1,856,062 bytes.
- New tests cover explicit cap consent, two-task scheduling/cache reuse/failure retry, fresh playback instances, refresh reuse by ID/time, and respecting aggregate HTTP 403 without fallback probing.
- Read-only native ghost telemetry was added for objective race checks. Existing worker limit of ten distinct replay-physics engine groups is retained; it is not a ghost count, and all Original ghosts share one Original simulation group.
- Summer 1 custom-setup driving against Original ghosts and restarting passed in the 10/11/12 tests. The reported setup reset was not reproduced, so no speculative reset patch was made.
- Browser fresh-board Watch spot-check results and deployment verification are recorded below when performed.

## Untouched scope

Physics tiers, additional mechanics, record-storage redesign, personal Firebase/Ranked backend integration, physical wheel testing and touch testing were not part of this pass. Existing local saves and control bindings are retained.

Local preview: http://localhost:8082/ . Same-origin coexistence preview: http://localhost:8084/lab/ and /ranked/ (read-only).

Pages workflow now also publishes pushes to main, so a tested release does not wait for the scheduled weekly capture or manual dispatch. The existing Pages-enabled check and deployment permissions are retained.

Fresh browser Watch spot-checks passed through actual row selection and Watch selected: Summer 2 (13.988 s), La Infinita (48.184 s; 99 playable, one unavailable), and weekly Pickle Virus (33.592 s; 100 playable). Capture dates matched the fresh files; native replay speed and timer advanced, and player settings stayed unchanged. Summer 1 fresh board also displayed 21.999 s. Evidence: output/playwright/fresh-board-watch-proof.json and fresh-watch screenshots outside the repository.

Incoming automatic weekly-capture commits were merged, retaining their newer December 4 selection metadata for the same exact Pickle Virus ID and immutable assets. Full inventory validation, weekly capture regressions and the final package-size check passed after resolving that metadata-only conflict.
