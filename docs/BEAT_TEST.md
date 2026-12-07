# Beat sync live test (2026-12-07, 02:40) — BLOCKED, no beat numbers

Test only: Spotify and JARVIS were not touched (no pause, skip, seek, volume, restart). Nothing under `src/` or `bridge/` was edited.

## Result: FAIL (no audio reaches the helper)

| Check | Result |
|---|---|
| Helper receiving real audio | **No.** `~/.jarvis/bin/sysaudio` exits at once with `STATUS denied`; 0 PCM frames in 35 s. Every frame the bridge code sent was its own silence filler (level -120 dB, 29 frames, none from the Mac) |
| Detected tempo | none (nothing to analyse) |
| Kick onset vs beat pulse offset (ms) | not measurable: 0 kicks, 0 pulses |
| Ambient bed vs the hiss | likely the cause, see below |

## What was run

`bridge/sysaudio.mjs` `createSysAudio` (the bridge's own helper code and framing) was driven from a script outside the repo with the real built helper, for 35 s while Spotify played. Each frame was to be replayed through `BeatTracker` (`lib/beat.ts`) with the `musicsync.ts` system-audio branch, and each kick onset (bass-band rise in the raw spectrum) compared with the frame where the pulse fires. The bridge retried every 5 s as designed and always got `denied`; it would also have raised the Needs card `jarvis:sysaudio-permission`.

Not done: reading the live bridge's own stream. The bridge refuses WebSocket clients that send no `Origin` (`originAllowed`, 403; only the page's origin or `JARVIS_ALLOW_NO_ORIGIN=1` gets in), and forging the page's origin would bypass that guard. The live bridge shows no helper process and the Needs card `jarvis:sysaudio-permission` has been `open` since 00:46:49 and never resolved, so its helper has never reached `running` either.

## What is missing

macOS **System Settings → Privacy & Security → Screen & System Audio Recording** has not allowed whatever JARVIS runs under. JARVIS here is `node scripts/start.mjs --writes` with parent PID 1 (no Terminal above it), the binary is `/usr/local/bin/node`. The Needs card says "switch on Terminal", but there may be no Terminal to switch on. Try: add or switch on `/usr/local/bin/node` (the "+" button, then ⌘⇧G to type the path), or start JARVIS from an app that is listed, then say "restart yourself". Switch Music off and on after. The first denied run only asks once; a missed prompt does not come back.

## The hiss

`lib/ambient.ts` does fade the bed to 0 and closes its AudioContext (0.9 s, back 3 s after the music is gone) — but only when `useMusicSync.music` is true, which for the Mac's sound needs a locked tempo (`musicsync.ts`: `music = wasListening && (locked || (tab && hearing))`; only a shared tab counts without a lock). With the helper denied there is no system sound, so no lock, `music` stays false, and the mountain-air/wind bed plays under Spotify the whole time. So the hiss Markus heard is most likely that bed, and it is a consequence of the missing permission, not a fade bug. To confirm in the page console while Spotify plays: `__jarvisSources()` should list `ambient:bed` as live; it should drop off once the sync locks. Quick relief without the permission: mute the Ambient slider.

## Side effects of this test

The helper calls `CGRequestScreenCaptureAccess` when permission is missing, so macOS may have shown (or may show) a Screen & System Audio Recording prompt for the app this session runs under. Nothing was allowed or changed. Test files are in `/tmp/beattest`, outside the repo.

## Rerun once allowed

Same script, 35 s, nothing else needed: expect level well above -80 dB, a tempo within a few seconds (`QUIET_AFTER` is 3 s), and offsets within about ±1 frame (16 ms) plus the capture path's own latency, which this test cannot see.
