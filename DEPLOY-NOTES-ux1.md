# ux1_ deploy notes — ROD OVERLAY CLEANUP + PACK RE-KEY (point 6)

- Base: LIVE test-copy head vp1_, app.js MD5 `aa30c7ee9a4f340a6ff4678be38f1f1e`
  (this tree was cloned fresh from `rodkeratin/autodirector-preview` @ 964180d
  and MD5-matched before building).
- Bust: `?v=ux1` (app.js + styles.css, both in index.html).
- New app.js MD5: `678cb42016d81dea70f68464902d355f` · index.html
  `b8833dac73f5851785ad6381a1e5a319` · styles.css `94c8be28448b5cc9a247fba3089dd256`.
- Suite: **ux1_ 29/29 PASS** (2026-12-19, this tree via file://) — includes
  the vp1 regression checks re-pointed at the re-keyed pack and the point-6
  anti-miss checks P1–P3. All 12 clips generated on this machine (Chatterbox,
  2 tries max each, every line first-try OK; WAV→MP3 ffmpeg 64k/24kHz/mono,
  matching the vp1 clips' format).
- Files changed vs vp1_:
  - `app.js` — ux1_ layer appended (overlay cleanup) + vp1 pack re-keyed (point 6).
  - `styles.css` — ux1_ rules appended.
  - `index.html` — busts vp1/rod6 → ux1.
  - `assets/rod-lines/` — 12 NEW clips for the app's real fixed lines
    (hello, back, park, sleep, bye, name-hi, a-def, a-free, done-brief, act,
    eye-screen, eye-room). The 10 invented-line clips en-01..en-10.mp3 are
    DELETED (point 6: they were keyed to lines the app never speaks).
- Deploy route: same as sc1/all1/vp1 — upload the changed files to
  `rodkeratin/autodirector-preview` (GitHub web upload) or `git push` with
  auth. After upload verify: live app.js MD5 matches, page references
  `?v=ux1`, and `assets/rod-lines/hello.mp3` loads.

## What is in ux1_
1. **No floating text around Rod** — rod6 lane pill ("Rod · <lane> · EN"),
   rod6 state chip (duplicated "Listening…" pill), rod6 diag line
   ("⏱ 1.0s · brain ×1") and the #rod1-big-x ✕ are `display:none !important`
   (styles.css ux1_ block). Elements/painters/diag data keep working
   underneath; nothing deleted. Reason CARDS (rod5/rod6) stay — they appear
   only on a named ear failure and carry the fix buttons. Rod still closes
   via the center nav face button and the voice "leave".
2. **One speech box** — #rod5-cap, owned by a 120 ms supervisor: visible
   ONLY while the user is being captured (live interim transcript) or Rod
   is speaking (his current line, rod5State.lastSpoken), fading ~2 s after
   speech ends (CSS opacity/visibility transition). All other captions
   ("Tap Rod to talk", "Parked…", "Sleeping…", "Thinking…") never show.
3. **Tap = talk** — rod5Tap/wire untouched (removed pills were
   pointer-events:none). One exception: the docked-arm tap (point 4).
4. **Push to the side = dock, arm only** — a drag ending with Rod pushed
   ≥30% of his width off an edge docks him: 72 px sliver (the arm side)
   stays on screen at his low spot (bottom, above the nav). Side + pre-dock
   spot persist in localStorage `ad_ux1_dock`, re-applied on open/reload.
   Grabbing the arm undocks on pointerdown; a clean tap on the arm undocks
   WITHOUT firing rod5Tap (one swallowed tap via a rod5Tap wrap; asleep →
   tap undocks AND wakes). Jaw + blink keep working docked (verified).
   Reconciliation with rod2_'s whole-figure-inside law: rod2's clamp still
   governs every placement while no dock is saved; an ux1 rod1Place wrap
   stamps the dock geometry over it only while a dock exists, and the push
   intent is read off the RAW drag position (finger − grab offset) because
   the clamp never lets rod1Pos itself leave the screen. A tap never docks
   (house tap math guards the release handler).
5. **Untouched** — vp1 wrap semantics, lane order, amplitude jaw, blink,
   Live Face routing, bottom-nav center face button.
6. **Pack re-keyed to the app's REAL fixed lines** — root cause of the vp1
   live failure: the original 10 pack strings exist nowhere else in app.js;
   the app never speaks them (its real hello is rod5_hello
   "Hi! I'm Rod — ask me anything."). The 12 lines below were extracted
   verbatim from the i18n tables (script, not hand-typed), rendered with
   the same vp1 Chatterbox pipeline/voice ($0, this machine), and the map
   rebuilt on their vp1Norm forms. VP1_LINE_SOURCES in app.js keeps the
   originals; suite check P1 asserts every one occurs elsewhere in app.js
   outside the pack block, P3 asserts map keys exactly cover them.

   | clip | i18n key | spoken from | line |
   |---|---|---|---|
   | hello.mp3 | rod5_hello | rod5Speak, rod5Route greeting (~49520) | Hi! I'm Rod — ask me anything. |
   | back.mp3 | rod5_back_line | rod5Speak, rod5Unpark (~49300) | I'm back. |
   | park.mp3 | rod5_park_line | rod5Speak, rod5Park (~49286) | Moving to the side — say 'come back' when you want me back. |
   | sleep.mp3 | rod5_sleep_line | rod5Speak, rod5Sleep (~49312) | Going to sleep — tap me when you need me. |
   | bye.mp3 | rod5_bye_line | rod5Speak, rod5Leave (~49325) | Bye for now. |
   | name-hi.mp3 | ez_name_hi | ezSpeak, wake greeting (~8365) | Hey Rod, what's up? |
   | a-def.mp3 | ez_a_def | ezSpeak, ezHeard default answer (~8466) | Good call. Say it in one line — … step by step. |
   | a-free.mp3 | ez_a_free | ezSpeak, ezHeard free-fuel answer (~8464) | Your free fuel is on the Settings board — … |
   | done-brief.mp3 | ez_done_brief | ezSpeak, brief complete (~8660) | Done — your command is assembled below, in the Brief. Review it, then hit Generate. |
   | act.mp3 | ezact_line | ezSpeak, act1 execute (×3 sites) | Watch this! |
   | eye-screen.mp3 | eye1_screen_on | ezSpeak, Watch eye toggle (~50653) | Showing the screen |
   | eye-room.mp3 | eye1_room_on | ezSpeak, Watch eye toggle (~50653) | Showing the room |

   Not packed, deliberately: ez_greet (defined in i18n but never spoken —
   no call site), ez_a_qc / ez_a_next (real but long and narrow),
   rod6_heard_noanswer (carries a {x} placeholder — not a fixed string),
   ES/PT variants (vp2_ scope, as before).

## Suites
- ux1_ suite (`~/workspace/autodirector-ux1-test/test-ux1.mjs`, local
  testroot = this tree via file://): vp1 regression (pack routing/norm/
  picks/blink), ux1 source checks, point-6 anti-miss checks (P1–P3), and
  DOM checks for every point (hidden pills/✕, idle box hidden, capture +
  speaking box show/fade, tap wake, tap swallow, drag-dock geometry +
  persistence + arm-tap undock, jaw/blink while docked, zero page errors).
