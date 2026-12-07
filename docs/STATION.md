# JARVIS Station — what everything means

The Station (dashboard key `0`) is a 3D control room built only from live
state. Nothing in it is decorative-random: every light, colour and moving
part is driven by something real, and when that something can't be read the
scene says so instead of filling in.

All of it comes from one mapping, `src/station/model.ts` (`buildModel`), so
the scene, the labels, the tooltips and the panels can't disagree. Recent
changes become one-shot events in `src/station/events.ts`, always by
comparing one hub snapshot with the next — never from a timer.

## Modes and controls

| Control | What it does |
|---|---|
| **Walk** mode (`F`) | On foot, first person. `W A S D` / arrows to move, `Shift` to run, the mouse to look (click the room to capture it, `Esc` lets go — or just drag). You can't walk through the console, pads, build bay or walls; the open glass panel straight ahead leads out onto the terrace, round the pool to the balustrade. Look at the desk and `E` (or a click, once the mouse is captured) sits you at it; look at one of its monitors and it takes you into that screen; facing a zone, it opens it. The hint in the middle says which. Talking works as usual. While walking, W A S D and E are taken for walking before the app's own shortcuts (D diagnostics, E panels). |
| **Esc** | Back to the station's overview (Command), from anywhere: Talk, Walk or Cinematic, a zone or pad close-up, or a dashboard page. While JARVIS is listening, thinking or talking it stands him down instead, as before; an open picture, the palette or a desk screen closes first; while you're typing it does nothing. Walking with the mouse captured, the first Esc lets the mouse go. |
| **Talk** mode (`J`, the default) | Sat at the centre console, camera just behind the chair (close enough that the monitors read), looking out over the desk and its monitors to the room, with JARVIS's hologram over the desk. The desk panel on the left has three tabs. **JARVIS**: the conversation, with a line to type to him, his state and the tool he's using. You don't need to click the box first: typing a letter, digit or symbol anywhere on the Talk page, or pasting, with no other text box focused, focuses it and puts the text in (Space, Option/Command/Control chords, other inputs and dialogs are left alone, and nothing is sent, unmuted or interrupted; Enter sends once it has focus). Dictation by Wispr Flow lands the same way (`talkchat.tsx` Composer). When JARVIS asks a multiple-choice question (the AskUserQuestion tool), or a decision or key is waiting in Needs, it shows as a quiz card in the chat: the question, two to four big option buttons (his recommendation first, each with a one-line description) and an Other box; several questions run one after another. A click is the answer — it goes back to the waiting tool call and into the chat as what you said — and the tab pulses amber while one is open (`talkchat.tsx` `QuizCard`, `bridge/hub/survey.mjs`). **Claude Code**: real Claude Code sessions in a project folder (JARVIS, Automaton, Roblox, Finance or home) streaming as they work — what it says, each tool call, a short ⎿ result; reply to continue the same session, Stop to abort the turn. In write mode it edits and runs commands as in a terminal; read-only (`jarvis --safe`), anything that would change something asks you here first (Allow once / Deny). The project's CLAUDE.md applies. **Ideas**: the board — type one or say "Jarvis, idea: …"; *Develop with JARVIS* has him put notes on it (angle, first steps, risk, cost); *Build with Claude Code* opens a session with the idea filled in; Done / Park / Delete. The tabs show when Claude Code is working (pulsing) or waiting on you (amber), and how many ideas are new. JARVIS can start sessions himself ("have Claude Code fix the footer in Automaton") but never changes the tab: you stay in the chat until you click one, and a finished session you haven't looked at shows a count on the Claude Code tab. The **Tasks** sidebar on the right (collapsible) holds what's running, what finished, and the next steps behind a count badge — see COMMAND_CENTER.md. The room stays quiet: names only, no panels. The chat is remembered per browser: the visible conversation (latest 50 lines) and the unsent text in the message box are saved on every change and come back after a reload, a reconnect or a restart if you were last here within the window (Settings → Voice → *Remember the chat for*, 1 to 4 hours, default 4); older, it starts fresh. A restored chat is only put back on screen: nothing is spoken again, no tool runs, the draft is not sent and the microphone stays as muted as on any load (`lib/chatmemory.ts`). |
| **Command** mode | Panels, zone labels, tooltips, detail panel. For working. |
| **Cinematic** mode (`C`) | Panels away; camera pulls back and drifts round the station; names only on the zones; a caption strip with every system's live state and each event as it lands. Same data, so it never becomes a screensaver. |
| Camera presets | Overview, Roblox, Automaton, Finance, Jobs, Needs Markus, Jarvis Core. Smooth flights; grabbing the view mid-flight hands control back. |
| Reset (`R`) | Clears the selection and flies back to the overview. |
| Connections (`L`) | Brightens every link and labels it with its state and what it carries. |
| Click | (In Talk or Cinematic, clicking something switches to Command.) Anything in the room, a zone label, a job or a Needs item in the panels: selects it, flies to its zone, opens the detail panel and narrows the terminal to lines about it. Click empty space to deselect. |
| The camera | In Talk and Cinematic it stays in the room: scroll out, turn or pick a zone and it stops short of the ceiling, the walls and the glass, drawn in along its line of sight. Command, with the roof off, looks in from above as before. (`camera.tsx` keepInRoom) |
| Go into a screen | Click one of the desk's four monitors (from the chair, Command or Cinematic; walking, look at it and press `E`): the camera flies in until it fills the view, it powers on as the real page — Business → Automaton, Work → Jobs, Zones → the overview, Systems → the live terminal — and you use it as normal, its nav and all. **Esc**, the **◂ Room** button in its top bar, or its Station tab powers it off (to a line, to a point, like a monitor) and the camera eases back to the chair. Pointing at a monitor lights its frame and says what it opens. The room stays loaded under the page but stops drawing. (`camera.tsx` ScreenFlight; `stationStore.ts` SCREENS) |
| Click the desk | From Command or Cinematic (walking: look at it and press `E`, or click): the desk lights up under the pointer ("The desk — click to sit down") and a click flies you to the chair in Talk. |
| Hover | A tooltip with the thing's status and its source. |
| Wispr Flow | The **Wispr Flow** button, left of Overview on the top bar. For when "Hey Jarvis" doesn't catch and he dictates with Wispr Flow instead: it takes you to the Talk chat input and, while it's on (highlighted, with a "Wispr Flow listening" note), a fresh paste (⌘V) is sent at once, no wake word — the way **Send now** does it (his voice is cut, then it goes as a normal typed message, so it's in the chat, logged and remembered). Pastes into other text boxes are left alone. The clipboard itself is never read (not on focus, on toggle or on a timer), so something he copied earlier can't be sent; text the page copied itself (a Copy button) or that a job card or the error banner shows is ignored even if pasted, and the same message twice within a few seconds is sent once (`lib/sendguard.ts`). While it is on the **microphone is fully off** — the same release as the M key: stream closed, recogniser stopped — so neither ambient audio nor the wake word reaches him, and M, Space and the Mic button can't turn it back on; click Wispr Flow again and he listens as before. A chip beside the button always shows the mic: **Mic live** (green), **Mic off** (muted: the default on a reload, or M) or **Wispr mode** (teal); the Talk composer, the Core's Microphone pylon and the Overview status line say so too. Typing alone still never interrupts him. The **Option** key (Wispr Flow's own shortcut) also keeps him from listening, anywhere on the page: the moment it goes down he stops talking (audio and anything queued) and the microphone closes, recognition and wake word with it, so the dictation is never heard as speech; about 1.5 seconds after release it goes back as it was (never on if it was off). Option alone sends nothing and touches nothing in progress, the text box included. The key still reaches Wispr Flow. Speaking over him cuts him off at once too (see COMMAND_CENTER.md). (`wispr.tsx`, `App.tsx`, `lib/optionmute.ts`) |
| Quality | Low / High / Ultra on the top bar (or Settings). A blank-frame guard steps down automatically if a setting renders nothing on this machine. |
| Opening flight | Each time the app opens on the Mac (auto-start on, the default) it goes straight here — no start screen; JARVIS powers up behind the loading screen, which shows how far he's got. A phone keeps tap-to-start. The station loads behind letterbox bars with the real place, time and weather, over a loading screen of Cycles-rendered stills of the estate and the drones panning and crossfading (`tools/blender/showcase.py`, the night shot first after dark); then, the way GTA Online opens, a run of short shots with hard cuts (a brief flash on each): low over the waves past the boats, the whole estate on its headland, the terrace and the pool, in through the open glass, and round the stage to settle behind the chair in Talk (`intro.tsx`, five shots, about 12.6 s). JARVIS says hello as the camera comes in through the glass, not out over the sea — straight away if you skip. Any key, a click, a double clap or a double finger snap skips it (the clap or snap once the microphone has been allowed — the opening never asks for it; `lib/clap.ts` listens for a sharp strike that dies away within a tenth of a second, and needs two within about a second, so talking, music, a knock and a single clap or snap don't count). He starts with the microphone muted unless this is a first load or a refresh by hand; saying "Hey Jarvis" during the opening, or right after a double clap or snap skipped it, turns it on. Not with reduced motion, and not on a phone, which opens with its own lock screen instead (`ui/PhoneLock.tsx`). |
| Reduced motion | Settings → reduced motion: flows stop, flights jump, rotations slow to a crawl. |
| Update mode | For the stretches when builds restart JARVIS and refresh the page again and again. Settings → **Update mode**, `?update=1` on the URL, or "update mode on" to JARVIS (tool `update_mode`): the page reloads to a black screen with only the blue reactor, drawn on a canvas at the display's own pixel ratio (4K stays 4K), with no opening, panels, rails or suggestions, and nothing powered up — the microphone stays muted, nothing is connected except a quiet listener for "update mode off". It is remembered across reloads (`localStorage` `jarvis.updateMode`). Off: the faint **Exit update mode** at the bottom right, or "update mode off" to JARVIS from another page; the normal page comes up in place with its usual opening, still muted. App is not mounted while it is on (`ui/UpdateMode.tsx`, `lib/updatemode.ts`). |

## The room

| Element | Source | Changes when | Means | Click / hover | When unavailable |
|---|---|---|---|---|---|
| **The house** (travertine floors, black marble stage, concrete walls, white ceiling with a coffer, a 180° curved glass wall in black frames; outside a terrace with an infinity pool and glass balustrade under a cantilevered roof, limestone cliffs, gardens) | Modelled and lit in Blender (`tools/blender/lair.py`): a 4K detail map per surface (travertine pores and veins, marble veins, hairline cracks, board-formed concrete) and a Cycles lightmap that keeps three kinds of light apart — the house's warm lights, JARVIS's light, the sky's light through the glass | Time of day, weather, JARVIS's state | The sky's light is coloured live by the real sky; JARVIS's by his state; the warm lights carry the house at night. The floor and stage mirror the room live on High and Ultra. In Command the roof and the near wall are cut away | — | If its files are missing the rest of the station still draws and JARVIS says why |
| **The sky** | The clock and where you are (`sky.ts`): the sun's and moon's real positions, the moon's real phase, the stars turned to sidereal time; the colour from scattering in the atmosphere | Every few seconds | Day, golden hour, sunset, twilight, night as they really are for you. The glass faces west, so sunsets are in view. Sunlight (or moonlight) comes in through the glass in panes striped by the frames, only when the sun is low enough to get under the roof | — | Location falls back to the time zone |
| **The weather** | Where you are from your IP address (ipapi.co, geojs.io fallback, remembered a day) and the current conditions from Open-Meteo, every 15 min (`weather.ts`) | Every 15 min, eased in over a minute | Cloud cover from fair to overcast; rain or snow falling past the glass and onto the terrace (none under the roof), drops on the glass, rings on the pool, a choppier sea and a wet, glossy terrace for a while after; fog; lightning in thunderstorms | — | Fair weather with a few clouds |
| **Outside** (sea, boats, coast) | Drawn in shaders (`outside.tsx`, `boats.tsx`) | Every frame | Per-pixel waves, rougher in wind, with whitecaps, ripples up close and drifting cloud shadows; the sun's or moon's glitter path; surf at the foot of the cliffs. A yacht, two sailboats, a speedboat, two jet skis and a container ship on long loops, wakes drawn in the water, navigation lights after dark. Coast towns light up at dusk | — | — |
| **The estate** (after Tony Stark's Malibu house) | Modelled in Blender with its shading baked (`tools/blender/estate.py`); grounds placed on load (`estate.tsx`) | Time of day | White disc-roofed pavilions round the house, stacked at different heights: the north one out over the cliff on a great column, the south one a storey down in the cliff with a terrace on its roof, the big two-storey one behind joined to the house by a glass link. Curving garden walls, a round helipad with its H behind a parapet and a ramp sweeping down to the turning circle, the drive winding in from the coast road, a mown lawn with flower beds, palms, Italian cypresses, broad trees and shrubs (`trees.ts`: bark-textured trunks and branches, alpha-cut leaf and frond cards, swaying and fluttering in the live wind, shadows included; the coast's chaparral and scrub oaks and the house's own garden are built the same way). Their glass mirrors the sky by day and glows warm after dark; the helipad's edge lights come on | — | Drawn without it if its files are missing |
| **The coast** (the bay round the house) | Worked out in the shaders and on load (`coast.tsx`) | Time of day, weather | The house's headland sits at the back of a wide bay: sandstone cliffs with coves, scree and boulders at their foot and beaches below, chaparral up the hills (thicker in the canyons and on north-facing slopes), mountains fading into the haze; houses along the cliff tops; the coast road with streetlights, and cars' lights after dark. The house's own cliff and ground are shaded the same way, so they meet the coast without a seam | — | — |
| Coffer halo over the console, line of light round the stage, and their light on the room | JARVIS's state | Every frame | His colour, brightening with his voice | — | — |
| **Zone light on the stage** | Each zone's state and events | A zone's state or events change | Pools of light round each zone: brighter when active, steady when it needs you, a red-orange pulse when it's in error; a ripple from the zone when an event lands there; a red flash when something fails there | — | The zone's pool goes dark |
| **Centre console** (platform, command desk, chair) | Modelled in Blender, surfaces baked with Cycles (`tools/blender/console.py`) | — | Brushed steel, seamed panels, vented plinth and plated platform with ray-traced ambient occlusion; 4096 px textures on Ultra, 2048 on High, 1024 on Low | Click it (Command, Cinematic), or look at it walking and press `E`, to sit | — |
| Console light strips (platform ring, back step, desk edges, monitor shelf, end panels, chair back) | JARVIS's voice phase (`useStore.phase`, `level`) | Every frame | His colour: standby blue, listening orange, thinking / working violet, speaking cyan — brightening with his voice; a light over the desk takes the same colour | — | Offline: dim |
| Desk holo pads | Open Needs Markus items, jobs waiting on Markus | Hub update | Amber and pulsing while something needs your input; his colour otherwise | — | — |
| Platform completion wave | `complete` events | A job finishes | A ring of light leaves the platform | — | — |
| Platform red segment | Voice error or bridge down | Error appears/clears | Localised on the platform ring only, so the rest stays readable | — | — |
| **Build bay** (holo-table straight back from the console) | Job feed (`state.jobs`): running, waiting on you, failed and done (last hour), queued — up to nine | Hub update | One tower per job in its project's colour. Running: one floor per step the job reports (`done` of `total`), the rest scaffolding, a laser sweeping the floor being printed; a job that doesn't report steps shows only scaffolding with the laser hunting up and down — never an invented figure. Waiting on you: paused, amber beacon. Queued: an empty plot. Done: the finished tower, lit. Failed: red, its top fallen in. A new floor flashes as it lands; a finished job sends a ring across the table. The crane swings to the job being built. The table's front reads the counts and that job's step | Click a tower: its job card | Nothing on the table; "Nothing being built right now" |
| **Drones** (six 5-inch FPV quads docked in the floor behind the build bay; three tiny whoops perched on the build bay's rim; modelled in Blender, `tools/blender/fpv.py`) | Station events, zone states, JARVIS's state | An event lands; a zone's live data changes; a zone is busy, needs you or errors; JARVIS is thinking or working | Each has its own livery: the quads' battery stripes and mounts in orange, green, magenta, blue, purple or yellow with props to match, the whoops' shells blue, mint and pink. They fly like FPV drones — nose down into speed, banked into turns, the odd roll on a long straight — props blurring as they spin up. The quads carry each live event as a delivery, a glowing packet in the colour of what's carried: work handed out goes from the console to the zone; a finished job from its zone to the build bay; a new item from its project to Needs Markus; new leads come in from outside, out through the open glass and back over the terrace, to Automaton; a Roblox queue move goes from the build bay to Roblox; a voice turn from the console to Jarvis Core; a failure brings a drone to hold a red scan over the zone. Between deliveries, zones that are busy, need you or are in error get a quad hovering over them, scanning in the zone's colour (amber, red). The whoops do data runs: when a zone's live data changes, one zips from it to the console trailing the zone's colour; while JARVIS thinks or works they circle high over the console. Each drone's FPV camera is on a gimbal and never left staring at the floor: it's on you at the desk (docked, perched, circling, bringing data to the console) or on where it's working (where it's flying to, the spot it picks up from or drops at, the zone it's scanning); hovering, a drone turns to face it, and in flight it tilts no more than a real one would indoors. Sat at the desk in Talk, nothing flies through the view over the desk and its monitors: drones passing over it go up by the ceiling. Nothing happening: docked and perched | — | Docked |
| **Dum-E** (Tony's workshop robot arm, beside the build bay; modelled in Blender, `tools/blender/dume.py`: bolted base, yoke, railed upper arm with a hydraulic piston and cable loom, forearm, wrist, a two-finger claw, orange joint caps, a red status light) | Station events, JARVIS's state | Work handed out; a job finishing or failing; JARVIS waking, listening, speaking, thinking | Leans over the build bay and works at it (claw going) when work is handed out; nods when a job finishes; droops for a few seconds after a failure; turns to you, claw up and head cocked, when you wake JARVIS or he's listening or speaking; turns to the bay when JARVIS is thinking or working; otherwise idles, breathing, glancing round at you now and then. Every joint eases to its pose, the base slowest, the claw quickest | — | Idle |
| Drone docks (in the floor) | The drones | A drone launches or lands | Its pedestal rises out of the floor and its vents slide open; it waits raised while the drone is out and sinks back with it; ring amber while out, green while charging | — | — |
| **Floor plates** round the console | JARVIS's voice phase and level, `complete` events | Every frame | Machined plates between the pathways, his colour in the seams: flush at rest; lifting and settling in a wave round the ring while he listens or speaks (higher the louder); a slow ripple while he thinks; all kick up once when a job finishes | — | Flush |
| **JARVIS** (hologram over the desk, between the middle monitors, from a projector in the desk; `hologram.tsx`) | Voice phase and level | Every frame | A clear core with a bright rim and scan bands, a turning nucleus, three orbit rings, HUD arcs that face you, drifting light, a ring that moves with his voice. Dim and breathing standing by; amber listening; rings spread and spin up while he thinks; pulsing with his voice as he speaks | — | Dim |
| Holo keyboard | Typing at the desk (any tab) | Each keystroke | Lights up while you type to JARVIS, fades after a second | — | — |
| **The four desk monitors** (`monitors.tsx`) | The job feed (`state.jobs`, as `job_list` and `hub_overview` read it), the job's terminal lines, Needs, the call batch (`leads:call:` items), walkthrough Needs items, previews | Hub update, once a second for elapsed time on running jobs | One screen per running job (then jobs waiting on you, failed in the last 30 min, done in the last 10): title, project, stage, progress as the job reports it (a hunting bar and "no step count" when it doesn't), elapsed time, last output lines, a DONE / FAILED / NEEDS YOU / NO HEARTBEAT chip. A real estate job also shows its walkthrough's thumbnail or the latest frame it mentioned, and its transition lines; a tower explorer or client-site job shows the latest screenshot it mentioned (else the latest site preview); a lead engine job shows the open call batch. Fewer than four: the next Needs step (with the call batch if it is a call), then Systems, the next queued job, Work, Zones, Business as calm status screens. Screens re-assign as jobs start and finish, with a short flicker and scan line; a job stays where it is. Click a job screen to pin it (click again to release); double-click opens its detail; walking, `E` still goes into the page. A calm screen opens its page as before (Systems → terminal, Work → Jobs, Zones → overview, Business → Automaton, Needs → Needs) | Click, double-click; hover says which | Pictures only when a path exists; "no frame yet" / "no screenshot yet" otherwise. The walkthrough's shot plan file is not served to the page, so transition lines are only what the job itself printed |

## Zones

Each zone sits on a pad; the pad's rim colour and pulse are the zone's state:
loading (dim), idle (steady), active (pulsing), needs you (fast pulse), error
(red), unavailable (dark). Its label shows the name, the state, one headline,
and the data's freshness when it isn't live.

| Zone | Source | 3D structure | Click / detail actions | When unavailable |
|---|---|---|---|---|
| **Roblox** (paused: no pad, label, camera preset or links unless Settings → Show Roblox) | Studio queue (`projects.roblox`, read from the studio repo) | Hub with a rotating wire cube (speed = how busy); one cube per game (14): bright while building, amber when blocked, ring = active game, cyan dot = published | Game: tasks running/queued/blocked, flags, last playtest. Zone: Refresh now, open Roblox page | "Studio unreachable" with the error; cubes absent |
| **Automaton** | Site probe of automaton.llc; site pipeline; leads | Wire globe (cyan = site up with ping, red pulsing = not answering, grey = unchecked); six stage pillars, height = sites at that stage; one dot per lead (aggregated, max 36) | Stage: count and site names. Zone: Refresh now, open Automaton page | Pillars drawn as grey wireframe ghosts with the reason ("Pipeline unavailable — …"); no lead dots, reason shown |
| **Finance** | Local service checks; Quant View config | Curved terminal listing each service and its state, the Quant View name, and "No broker connected — no positions, balances or P&L"; one pylon per service (green light = running) | Service: status and latency. Zone: Refresh now, open Finance page | Monitoring only — never shows invented prices, positions or P&L |
| **Jobs** | Job feed (`state.jobs`) | A rail: queued capsules stacked on the left, running (and waiting-on-you) along the middle, done and failed (last hour) on the right. Stale ones (no heartbeat) turn orange | Job: the dashboard's own job card with real Cancel when the worker supports it | Feed offline shown on the label; no invented progress |
| **Needs Markus** | Open items (`state.items`) | One amber beacon per item, height and pulse by priority (P1 tallest, fastest) | Item: the dashboard's own item card — its real checks, "I'm on it", Snooze 4h | "Nothing needs you" — a dim ring |
| **Jarvis Core** | Bridge link, `/health` (model, write mode, voice), mic, phone pairing, status-line allowance reading | An orb in JARVIS's current colour; one pylon per capability, ring colour = ok / warn / off / error | Capability: its detail, e.g. "3% of 5h left", "not paired" | Allowance shows "unavailable — no fresh status-line reading" rather than a number |

## Projects he's building

The three projects JARVIS builds himself (real estate walkthroughs, the
YouTube channel, the AI influencer) stand on an outer ring of pads behind the
stage, along the glass, mirrored like the six on it: YouTube straight out
behind the desk, real estate on the left, the influencer on the right. A lit
track on the floor joins them, and a pathway plugs each into the stage's edge.
Source: each project's brief and autopilot (`/api/streams`, as on the Projects
page) and the jobs feed.

| What | Means |
|---|---|
| The build on a pad | One level per milestone in the project's brief: solid once done, a scaffold for the next, a faint outline for the rest — so it rises a level at a time as he works through them. The icon floats where the top will be |
| Scanner ring and beam from the ceiling | A run of his is on that project now |
| Pathway flowing out to it | Same: he's working on it |
| Amber rim, pathway flowing back | It's waiting on you (its Needs are on the Needs list) |
| Dim rim | Paused |
| Label | Name, levels done of total, and in Command what he's doing or the next milestone |

Click a pad to go over to it; click again, or its label, for the Projects page.
Walking, face one and `E` opens it there. The drones' way out and the opening
flight pass over the middle one.

## Connections

| Link | Style → meaning |
|---|---|
| Console → each zone (pathway across the deck) | **active**: bright dashes flowing out to the zone · **queued**: slow dim pulses · **idle**: faint line · **attention**: amber, flowing back towards the console · **disconnected**: grey, broken in the middle, no flow · **failed**: red, broken, flickering · turns **green** for a moment when a job there completes |
| Jobs → project (arc) | Jobs running for that project |
| Needs → project (arc) | Items waiting on you for that project |
| Packets | One per live event: work assigned goes out from the console; results, leads, studio moves and voice come in; a new item comes in from its project and goes back out to Needs Markus |

Arcs stay faint unless Connections View is on or one of their ends is
selected or hovered.

## Panels (Command mode)

| Panel | Notes |
|---|---|
| Business & money | Each figure carries its source and age (site probe, pipeline, leads table, expense ledger, status line, this bridge's requests). Green dot = fresh, amber = stale (over 20 min), grey = unavailable. Trading is labelled monitoring-only. |
| Terminal | Filters: All, Voice, Jobs, Code, Phone, Studio, **Errors**. With a selection open it shows only lines about it ("show all" to undo). |
| Detail | Opens on selection: what it is, where its data comes from, and only real actions. |
| Needs Markus / Running | Click a row to select it in the room. |
| **Mission control** (top centre, Command and Talk) | Five tiles for the current focus (`bases/PRIORITIES.md`): Higgsfield walkthroughs, Walkthrough pipeline, Tower explorer, Automaton, Premium websites. Each shows its progress, how many agents are working and how many things wait on you. Click one for the panel (Esc, ✕ or a click outside closes it): the jobs and desk Claude Code sessions working on it now with stage, elapsed time and last output line; what is waiting on you (open Needs items, jobs and sessions asking for you, milestones marked waiting); the last jobs finished in a week, failed ones marked; and a bar with one segment per milestone on the brief, ticked ones lit, with the next one named. Work is sorted by project, working folder and the words in its title; milestones by their brief (real estate: the pipeline is the whole brief, Higgsfield the milestones that name it, so it is a part of the pipeline's count; sites: explorer, then premium, else Automaton, by the milestone's name). Struck-through milestones are left out. No brief to read shows a dashed bar and "—", never zero. Updates live with the hub, the briefs every 30 s. |

## Keeping it light

The station only draws what the camera can see on the way in and from the desk:

- The drones are drawn by kind, all at once (one instanced mesh per part of the model), not each on its own: about 45 draw calls for nine drones, not 300. `fpv.py` holds them to a game budget (a whoop's duct frame 9k triangles, each quad rotor 1.8k).
- Trees, scrub, the estate's pavilions and the island's cliff are drawn in pieces by where they stand, so the pieces behind the camera are skipped. From the desk, looking out to sea, none of the estate is drawn.
- Only what's near the house casts shadows (the shadow map covers just the house); the coast's scrub, rocks and homes don't.

In development, `window.__gl` reads the last frame's draw calls and triangles.

## Files

| File | Role |
|---|---|
| `model.ts` | Live state → scene mapping (zones, nodes, links, freshness) |
| `events.ts` | Snapshot diffs → one-shot events |
| `stationStore.ts` | Selection, hover, mode, camera view, Connections View, events |
| `layout.ts` | Where everything is; camera presets; pathway geometry |
| `lair.tsx` | The house: Blender model, detail maps and baked lightmaps, live mirror floor, glass, pool |
| `houselight.ts` | Sun and moon through the glass only (the house's shape in the shaders); the lightmaps' three kinds of light |
| `sky.ts` | Sun, moon and stars from the clock; atmospheric scattering; the sky's shaders; weather state |
| `weather.ts` | Location from IP, current weather from Open-Meteo, easing, lightning |
| `intro.tsx` | The opening's shots and cuts, and its letterbox overlay |
| `outside.tsx` | Sky backdrop, sea, surf, wakes |
| `estate.tsx`, `tools/blender/estate.py` | The estate's pavilions, helipad and walls; its grounds (palms, cypresses, trees, drive) |
| `split.ts` | Splits a big mesh into pieces by where they lie, so those out of view aren't drawn |
| `trees.ts`, `garden.ts`, `tools/textures/foliage.py`, `tools/garden.mjs` | Game-style trees and shrubs with wind sway; their leaf, frond and bark textures; where the house's garden plants stand (read from `lair.glb`) |
| `tools/blender/showcase.py` | Cycles stills of the estate for the loading screen (uses the Blender Agent Skills) |
| `coast.tsx`, `coastland.ts` | The land round the bay: cliffs, beaches, hills, houses, road; the bay's shape and the ground's shading (the house's cliff and garden use it too) |
| `boats.tsx`, `wakes.ts` | The boats and jet skis, and what the sea needs to draw their wakes |
| `rain.tsx` | Rain and snow |
| `environment.tsx` | Reflections and ambient light: the room and the sky, re-rendered as the sky moves |
| `foundry.tsx` | The build bay |
| `robot.tsx`, `tools/blender/dume.py` | Dum-E, the robot arm by the build bay |
| `drones.tsx`, `tools/blender/fpv.py` | The FPV drones (model from Blender), their docks and perches, their flight plans and FPV flight |
| `floorworks.tsx` | The moving floor plates round the console |
| `metal.ts`, `tools/textures/metal.py` | Machined metal plating textures for the hardware |
| `holo.ts` | Shared hologram look, hover and click |
| `floor.tsx` | Zone light on the stage; contact shadows |
| `console.tsx` | The centre console: Blender model and baked textures, live lights |
| `mission.ts`, `missioncontrol.tsx` | Mission control: the five focus tiles and their panel; what goes on which tile and the progress from the briefs' milestones |
| `feed.ts`, `livefeed.tsx`, `usefeed.ts` | The live activity feed: what is running on the focus now, in Command's panel and Talk's strip |
| `monitors.tsx` | The four desk monitors: which job or status goes on which, their drawing, pin and open |
| `clusters.tsx` | The six zone structures |
| `projectpads.tsx` | The project pads behind the stage: builds, track, pathways |
| `links.tsx` | Pathways, arcs, packets |
| `camera.tsx` | Orbit controls, flights, cinematic drift |
| `walk.tsx` | Walk mode: first-person movement, collisions, E to use |
| `labels.tsx` | Zone/link labels with collision avoidance (never over the console), tooltip |
| `describe.ts` | Words for any selected thing, and which terminal lines are about it |
| `Detail.tsx`, `Station.tsx` | Detail panel; HUD, toolbar, modes, the desk panel |
| `desk.tsx`, `bridge/hub/code.mjs`, `bridge/hub/ideas.mjs` | The desk's Claude Code and Ideas tabs, and their bridge side |
| `hologram.tsx` | JARVIS's hologram over the desk |
