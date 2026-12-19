# ux2_ — iOS UNLOCK for the Rod voice pack (2026-12-19, One Room)

## Why
Rodrigo's iPhone verdict on vp1_/ux1_ (16:44 / 16:46 / 16:50 EST, three tests):
the pack NEVER played — woman's voice every time, greeting not in his voice
at all. EBai verified from the main chat: ux1 code live, all 12 clips live
(HTTP 206). Code and files were right; the phone still said no.

## Root cause (found in code, One Room)
The pack is the ONLY voice lane that plays through a fresh
HTMLAudioElement. iOS refuses `play()` on an element that was never blessed
by a user gesture. Every Rod line is spoken seconds after his tap — after
the ear transcribes and the brain routes — far outside the gesture window,
so `play()` rejected (NotAllowedError) and vp1SpeakPack's own fallback
handed the line to the lane chain = the woman. Silent by design, and
invisible on desktop: Chromium does not enforce the gesture rule, which is
why the suites passed while his phone failed.

Second trap in the same lane: vp1SpeakPack routed the element through a
WebAudio analyser created on the spot. On iOS that AudioContext starts
suspended; an element routed into a suspended graph is muted even when
playback "works".

## The fix (app.js, ux2_ block)
1. `vp1Unlock()` — on the FIRST pointerdown anywhere in the app (capture),
   it plays + pauses the pack element inside the gesture (blesses that
   exact element for the whole page session) and builds + resumes the
   WebAudio amp context inside the same gesture. Later pack lines — tap,
   wake word, any surface — then play in his voice.
2. `vp1Audio()` preloads hello.mp3 at element creation.
3. `vp1SpeakPack` attaches the analyser ONLY when the context is already
   running; otherwise the element plays straight through (jaw uses the
   state rhythm for that line). A suspended graph can never mute a line
   again.

## Verification
- Suite: ~/workspace/autodirector-ux2-test/test-ux2.mjs — 33/33 PASS
  (ux1's 29, with S5 re-pointed at ?v=ux2 and U2 given a settle wait —
  U2 initially "failed" because a routing-check clip was genuinely still
  playing; that was the fix working, not a bug — plus new X1–X4 unlock
  checks).
- app.js MD5 a5f1386cbe9e3473e10e0d73f2177ef0 · bust ?v=ux2.
- iOS itself can only be judged on Rodrigo's phone: open the ux2 link,
  tap Rod once (any first tap unlocks), then say "Hi Rod" → the hello
  must play in HIS voice.

## Scope
Test copy only (autodirector-preview). Real app untouched. $0.
