# Station performance

**Starting quality.** The first visit starts by screen size (`src/lib/startquality.ts`, used by `loadPrefs` in `src/hub/client.ts`):

| Screen | Starts at | Why |
| --- | --- | --- |
| Touch screen (phone, tablet) | Low | as before |
| Up to 1.8M CSS pixels (a 1440×900 laptop is 1.3M) | High | its pixel ratio is capped at 1.5 instead of Ultra's 2 (`QUALITY.maxDpr` in `StationScene.tsx`) |
| Larger (1920×1080 and up) | Ultra | as before |

A saved choice (`graphics` in `localStorage` `jarvis.dashboard`) always wins, and the default is only used while nothing is saved. The adaptive step-down still applies on top: `PerformanceMonitor` lowers the pixel ratio when frames drop, and `stepDown` drops a quality when the card resets or draws a blank frame. Tested in `src/lib/startquality.test.mjs`.
