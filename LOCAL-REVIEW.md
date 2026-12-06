# PolyTrack Lab 1.11 review

Reviewed December 5, 2026 (America/Los_Angeles). Lab only. No Ranked or Frostline edits, subagents, engine physics rewrite, record migration, or wheel-binding changes.

## Ghost Party without a fixed cap

Ordinary races remain at ten until explicit opt-in. Selection warns when going past 10, 20, 40, 50, 100, and every further 50. Bulk selection presents the warning for the highest crossed milestone. Cancel preserves the selection. Use normal limit restores ten. Consent is per track and session. There is no fixed Ghost Party car cap; available recordings and browser resources still determine what can actually be raced. Each saved Kodub Top 100 board naturally contains at most 100 recordings, independent of the race limit.

Add 10 and Select available reduce repetitive selection. Missing/unsupported recordings are excluded. Direct and resumed public selection launches use the same consent, validation and bounded decode path. Native launch validators use the selected mode's dynamic limit; the ten distinct physics-engine-group safeguard is unchanged and is not a car count. Original ghosts all share an untouched Original simulation group.

**Real browser races passed at 10, 20 and 100 distinct ghosts**, with keyboard driving and restart. All measured ghosts had unique recording IDs and native rendered-car identities, advancing native replay frames and XYZ positions. All used stock/Original physics, while the player retained acceleration 3, braking 2, speed cap 2, and car scale 0.5.

| Race | Distinct moving ghosts | Minimum frame advance | Minimum movement |
| --- | --- | --- | --- |
| 10 | 10 | 354 | 8.941 m |
| 20 | 20 | 2544 | 67.862 m |
| 100 | 100 | 1045 | 22.347 m |

UI cancellation and milestone approvals were browser-tested. Unit checks include warning boundaries above 100, up to 1,001 requested ghosts. **Driving above 100 is untested. Warnings cannot guarantee against freezes or crashes.** There is no automatic unlimited replay download. Two-task download/decode scheduling, four-track capture cache, 32-template decoded cache, fresh playback instances, timeouts, and visible missing-file failures are retained.

Browser callback: tests/ghost-party.browser.js. Local evidence outside the repository: output/playwright/ghost-milestone-proof.json and milestone-race-10.png, milestone-race-20.png, milestone-race-100.png in the Codex workspace. Physical wheel and touch were not tested.

## Extra Tracks synced to Ranked

267 public catalog entries match source revision 881486b37f793f249434a12a402d5bdf2856a483, checked 2026-12-06T01:14:00.672Z. All required codes and thumbnails are present. New archive entries: Magician's Residence, Uplink⛐Error, Phantom Imperium and Pickle Virus. Imported users' tracks and local saves are untouched.

scripts/sync-extra-tracks.mjs pins the upstream commit, reads only the public Extra Tracks and Kodub asset inventories, strips Ranked/private fields, verifies source Git blob hashes, validates new native-format course identities, and publishes the catalog after successful downloads. Historical weekly assets are mapped to Lab-owned static paths. Denial/rate-limit failures preserve the last good catalog. There are no player, score, Firebase or Ranked event-backend copies.

The existing six-hour workflow now runs the public catalog sync with a five-minute timeout. A failed sync leaves the saved catalog in place. It does not upload Lab runs. Current source and capture time are recorded in extra-tracks/sync-status.json.

## Full dated board coverage

The resumed capture now covers **357/357 IDs**, with 350 populated boards and 7 legitimately empty boards. No stale, blocked, unsupported-board or pending IDs remain. The three former Kackiest Kacky exceptions (#27, #33, #43) returned valid totals on this retry; no validator was weakened. The three new archive IDs were also captured. Pickle Virus was already indexed as the weekly ID, so 267 catalog entries increase the deduplicated board inventory from 354 to 357.

Capture cycle began 2026-12-05T04:08:13.049Z and finished 2026-12-06T01:16:45.668Z. These are dated saved snapshots, not live boards. Existing good boards retain their actual individual capture dates. Replay coverage: 26725 playable, 71 explicitly unavailable/unsupported car styles, 0 missing. Capture validation checks exact inventory IDs, dates, row/time alignment and manifests. Lab results stay local.

## Casual featured screen

A two-column, Ranked-style featured dialog contains Kodub's weekly selection and Rolling Hills Racer, with original course previews and native play actions. There is no event leaderboard, event scoring or cloud backend. The player's setup is preserved. The screen is reached from Featured tracks in the native track selector and becomes one column on narrow screens. Close, backdrop click and scoped Escape are supported; Escape does not navigate the underlying menu. Existing wheel dialog navigation remains available, without a physical-hardware test claim.

## Preserved prior fixes

- Summer 1 and Summer 2: preview, normal Play, actual acceleration, native restart retained acceleration 3, braking 2, speed cap 2, car size 0.5. No settings-write call occurred during either launch. The reported reset was not reproduced, so no speculative engine fix was made.
- Summer 1 Watch and Race with the real bundled Original JerrtHu recording retained that custom setup. Actual driving and restart passed. Native mixed-engine regression preserved 3000 Original control steps byte-for-byte alongside the custom player.
- Actual Lab and Ranked runtimes loaded in one browser context and the same origin under /lab/ and /ranked/. Ranked was running Summer 1 while Lab drove Rolling Hills Racer. Non-GET external requests were blocked during this test. A second Lab tab still displayed the native duplicate-instance warning.
- Lab uses polytrack-lab-single-instance, preserving the native guard protocol. No save keys were renamed.
- Removed the injected Lab privacy footer link. privacy.html, analytics consent/privacy controls, Terms & Privacy and network restrictions remain intact. Analytics/network regressions passed.
- Native logo now loads one SVG containing the PolyTrack art and LAB vector lettering, rather than appending a separately painted wordmark.
- In-track secondary controls are grouped under semantic Lab Tools details/summary, with keyboard focus and Escape/outside close. The wheel tools shortcut routes into this menu; bindings/storage formats are retained. Keyboard open/Escape were browser-tested. Physical wheel/touch were not retested this pass.
- Run status uses Original Physics, Custom Physics or TAS Practice. Original Physics shows no save number; custom status retains its setup name. Existing local/TAS versus snapshot presentation/storage is retained.
- Exact Rolling Hills Racer code and image came from official Ranked GitHub, not an approximation. Canonical native ID: fb769ac2ea77e8f19a21a9dd3071742f2342bd49c41e4748d7e8c7903d4f0778. Native load and driving passed. Returning to Custom Tracks showed exactly one imported/native card; the built-in card is suppressed when that identity is imported. No Ranked event rules, leaderboard runtime or backend were imported.

## Checks and scope

- Full npm test passed: native physics/mixed physics, records/setups/TAS/replay compatibility, wheel controls, network/analytics restrictions, sync validation, server and package sizes. All 357 replay boards aligned with displayed times; 26,725 native recordings/car styles validated and 71 unsupported entries stayed explicit. All 1,947 checked public files were below 20 MB.
- Focused run-action and Ghost Party tests passed again after adding resumed-selection consent. Syntax and diff checks passed.
- Music remains a proposal. This pass does not bundle songs, change music playback, or add new car physics.
- Local preview: http://localhost:8080/ .

Featured browser checks passed: both cards launched and drove while retaining the custom player setup; previews loaded at wide and 390 px layouts; Escape closed without navigating the underlying selector. All 12 archived weekly courses parsed through the native engine with exact catalog identities, including all four new entries. Callback: tests/featured.browser.js. Local evidence: output/playwright/featured-proof.json and featured-wide.png / featured-narrow.png.

Additional browser checks passed: backdrop click closed Featured tracks without navigating the underlying menu; the Extra Tracks library opened and searching Magician exposed the newly synced course. Browser input tests used keyboard/mouse automation; physical wheel and touch were not tested.
