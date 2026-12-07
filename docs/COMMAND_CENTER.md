# JARVIS command center

One window for the Roblox studio, Automaton and finance research, with JARVIS
on top. Everything shown comes from a real source; anything that isn't
connected says so instead of showing a placeholder.

## Run it

```bash
jarvis              # start in write mode (installs changed dependencies first), link the phone the
                    # first time, show what's running, open http://localhost:5173 in Chrome
jarvis --safe       # the same, read-only: he looks things up but can't act
jarvis stop         # stop
jarvis logs         # follow ~/Library/Logs/jarvis.log
jarvis setup-claude # forward Claude Code's status line + hooks (usage %, session activity)
jarvis setup-claude --remove   # undo exactly that
jarvis watch        # the live terminal feed, in colour, in this Terminal window
jarvis setup-phone telegram|pushover|remove   # phone tokens into the Keychain
bin/jarvis-secret set NAME    # any key into the Keychain (service "jarvis"), typing hidden; `get NAME` prints it for a script or job
jarvis remote       # talk to him live from your iPhone over Tailscale (jarvis remote off to undo)
```

**Start-up.** The intro runs a real systems check the moment the window opens —
bridge, brain (model, effort, read-only or write access), voice (ElevenLabs or
browser), microphone, command center, phone link, graphics card — with a short
briefing beside it (what needs you, what's running, spend this month, Claude
allowance). Then any of these brings him up: say **"Jarvis"** (or "wake up"),
**any key**, a **click**, a **double clap or double snap** (two within about a
second; one does nothing) — or nothing: with *Start by himself*
on (default) he counts down 3-2-1 and boots on his own whenever Chrome allows the
page to make sound, which it does once the microphone is allowed for it. Esc holds
the countdown. While he powers up, the intro shows the real steps (sound, brain
link, microphone, voice loop), then fades into the station. If he was started
hands-free and Chrome still holds his voice, a notice asks for one key press and
he greets you right after it.

**The microphone starts muted.** Every load, he comes up with the mic off, and
only these turn it on by themselves: a first load or a refresh by hand (during
the intro), saying **"Hey Jarvis"** during the intro, or saying it right after a
double clap or snap woke him (for about 20 seconds). A reload the dev server
does, a reconnect, an auto-resume or a restarted voice loop never unmutes him,
and never mutes one that is listening. `M`, Space and the Mic button still turn
it on and off by hand; Wispr Flow keeps it fully off, and turning that off puts
the mic back as it was.

**One command.** `jarvis` is the only thing to run. It starts him in **write mode**
(he can act: files, shell, browser, phone, sending; `jarvis --safe` for read-only,
and if he's already running in the other mode it restarts him in the one asked
for). The first time, it offers to link your phone right there in the terminal
(a Telegram bot token, then a `/start` code to send it); the paired chat is kept,
so the same chat works on every start after that. Then it prints a status board —
brain, write mode, voice, phone, urgent alerts, Claude Code forwarding — with the
command that fixes anything not set up, and opens the window. Started by the clap
(no terminal), it asks nothing.

## Station

The landing view (`0`, or **Station** in the nav): a 3D control room built in
code — no downloaded models — where every light and moving part is live state:

- **The console** in the middle: a raised platform with a wide command desk,
  a command chair and four holo monitors (Systems, Zones, Work, Business) —
  modelled in Blender and textured with Cycles-baked 4K maps. Its light strips
  are JARVIS's state (blue standby, orange listening, violet thinking, cyan
  speaking, brighter with his voice), the desk's holo pads go amber when
  something needs you, a ring leaves the platform when a job completes, and a
  red segment lights on an error.
- **Six zones on pads** round it — Roblox (one cube per game), Automaton (site
  globe, pipeline stage pillars, lead dots), Finance (service terminal, monitoring
  only), Jobs (queued → running → done rail), Needs Markus (a beacon per item),
  Jarvis Core (a pylon per capability). The pad and the deck light round it show
  the zone's state; anything that can't be read is drawn as unavailable, never
  filled in.
- **Connections** from the console to each zone flow, pulse, break or flash
  with what is really happening; packets travel them as events land.
- **The build bay** straight ahead of the desk: a holo-table where each job
  is a tower rising floor by floor as it reports its steps, with a crane
  lowering the next floor; queued jobs are empty plots, finished ones stand
  lit, failed ones fall in.
- **Drones** — 5-inch FPV quads and tiny whoops, modelled in Blender
  (`tools/blender/fpv.py`) and flown like FPV drones — fly the station's
  real deliveries (work out to a zone, a finished job to the build bay, new
  leads in from outside through the open glass), carry data from a zone to
  the console when its live data changes, hover over zones that are busy or
  need you, and circle the console while JARVIS works. Their docks rise out
  of the floor to launch them. At the desk, nothing flies across the view. The floor plates round the console lift
  in a wave while JARVIS listens or speaks.
- **The house** is a round glass pavilion on a sea cliff, Malibu-style:
  travertine floors round a black marble stage, concrete behind, a curved
  glass wall opening onto a terrace with an infinity pool — modelled in
  Blender with its light ray-traced in Cycles (`tools/blender/lair.py`).
  Outside is the real sky for this moment where you are: the sun and moon
  where they really are, sunsets, stars, and the actual weather (clouds,
  rain on the glass, storms), over a live sea with boats and jet skis, in a
  bay of sandstone cliffs and chaparral hills with houses and the coast road.
  Round it, the rest of the estate after Tony Stark's: stacked white disc
  pavilions (one cantilevered over the cliff on a column), a helipad with a
  sweeping ramp, the drive, a lawn with palms and cypresses.

Each time it opens, the station plays an **opening flight**, like a game's
loading screen: letterboxed, with the place, time and weather, Cycles-rendered
stills of the estate and the drones pan and crossfade while the house loads;
then it cuts to the live scene and flies in over the waves, up over the estate,
through the open glass and round the room to the desk. Any key or a click
skips it.

The stills and the drone renders are made with the Blender Agent Skills
(`github.com/EL4CTEO/blender-skills`: time of day, rendering, geometry-nodes
scatter, look-dev turntables, asset QA). With a checkout of them:

```
.bpy/bin/python tools/blender/showcase.py --skills ~/blender-skills      # aerial, night → public/station/loading/ (--shots cliff for the spare)
```
- **Panels** over the room: Business & money (each figure with its source and
  age), Terminal (filters incl. Errors; narrows to the selection), Needs
  Markus, Running, and a detail panel for whatever is selected.

It opens in **Talk** mode (`J`): sat at the console, seen over the chair,
looking out across the desk and its monitors to the room and the sea (with
a gentle depth of field on High and Ultra), and the whole conversation on the left
with a line to type to him. **Walk** (`Shift+F`) gets you up: first person,
`W A S D` and the mouse, `E` to sit back down at the console or open the
zone you're facing.

In Talk, the **Tasks** sidebar on the right (outside the conversation; the chevron collapses it, and it starts closed on a narrow screen) lists what is running — jobs and desk Claude Code sessions — as cards: title, one line of status, a thin bar from the job's own `done` of `total` (a sliding bar when it reports no step count, never an invented figure) and a timer that ticks each second. A small **Running only** / **Show all** toggle under the header (on by default, remembered in the browser) hides the finished lines and shows a count such as "2 running · 19 hidden". Jobs that finished in the last hour are one muted line each with their duration; a failed one says why in a few words (turn limit, restart, sign-in or key, usage limit, else the error) and has **Retry**, which starts it again from the instructions the bridge kept (`runner.mjs` keeps the first 400 characters, and a longer brief is retried with a note saying so). The Needs count is a small badge at the top of the sidebar; click it for the next steps (`src/station/sidebar.tsx`, `tasks.ts`, `nextsteps.tsx`).

**Copy-and-paste cards.** Anything meant to be pasted somewhere else shows as a titled card (a small label such as PROMPT or COMMAND, a monospace body that wraps and scrolls on its own, and a Copy button top right that copies the exact text and says Copied for two seconds), the way ChatGPT shows code. In the Talk chat that is every fenced code block: the tag after the fence gives the label (```` ```prompt ```` is Prompt, bash/sh/shell is Command, a bare fence is Code). In `display` panels and blades it is `<div class="hud-copy" data-title="Prompt">text</div>` (the only class and data attribute added to the sanitiser; the card and its click handler are React's, mounted after sanitising, so no script runs). The next-step cards' Terminal block uses the same Copy behaviour. (`src/ui/CopyCard.tsx`, `copycard.css`, `sanitise.ts`, the `display` tool text in `bridge/panels.mjs`)

To rebuild the console's model and textures, see `tools/blender/console.py`.

Click anything (or a panel row) to focus it; hover for a tooltip. Camera
presets, Reset (`R`), Connections View (`L`), and **Talk / Command /
Cinematic / Walk** (`J` / `Shift+C` / `Shift+F`) sit under the clock, with **Focus** (`F`: just the chat and what is running) and **Clean** (`C`: the room as a film with only the chat over it; STATION.md). Cinematic pulls the camera back and drifts round the
whole station with a live caption strip — the same data, not a screensaver.
The full element-by-element mapping is in [STATION.md](STATION.md).

Graphics: **Low** (for battery), **High** (shadows, reflective floor), **Ultra**
(wider soft shadows, 4096 shadow maps, ambient occlusion, full-res reflections,
grain, lens fringing) — switch on the station's top bar or in Settings. A
performance monitor lowers the resolution if frames drop, and if a setting ever
draws a blank frame (or the GPU resets) the station steps down a level by itself
and says so; the 3D scene starts once he's powered up.

## Terminal

`7`, the station's left panel, or `jarvis watch` in Terminal: one line per thing
happening — what you said and JARVIS's answer, every tool he uses, each
background-job step, your Claude Code sessions' tool use (tool + file name +
description — never commands or file contents), phone messages, studio events.
Filters: Voice · Jobs · Code · Phone · Studio. Typing at the prompt talks to JARVIS.
Memory only; the Activity log stays the durable record.

## Layout

| Area | What it shows |
|---|---|
| Top bar | JARVIS's real input state, command-center link, model, 5-hour allowance |
| Left | Station · Overview · Projects · Roblox (paused: hidden until Settings → Show Roblox) · Finance · Automaton · Needs Markus · Jobs · Terminal · Activity · Settings, plus active jobs |
| Overview | Constellation of live project state around the core, and a strip: running, changed, latest render, needs you, allowance |
| Right | Needs Markus, one step at a time: the single next step, with Done and Skip (`bridge/hub/needsfocus.mjs`). Whatever unblocks building and testing the sites and demos comes first; keys and payments only show once a run is blocked on them; "Call ..." items stay hidden, and are counted, until he says testing is finished (the button under the step, or "testing is finished" by voice). The card is the action itself: one or two plain sentences with the exact link, command or words inline, a small dim project tag, and why it matters. **Copy** shows only for a real command or text (never a file path), **Open** for a link, and **Do it for me** on a step JARVIS can do or start (it sends the request as if he'd said it, so JARVIS acts and asks only for the click that's his: a login, a consent screen, a payment). A step with `after: <id>` waits until that one is done, so a sequence shows one card at a time. Talk shows the whole queue (the one the bridge ranks, so its count is the number `hub_overview` gives) as numbered cards in the Tasks sidebar, the top one outlined: a command sits in a **Terminal** block with a Copy button; a decision or key shows its choices as buttons (the recommended one first, then Done, Later, Skip) and a line to tell JARVIS something else. Steps for paused streams (Roblox, finance, the influencer) never show (and Roblox's stored jobs, steps, previews and activity are left out of the dashboard, the station, `hub_overview`, the phone and the voice tools, and no job is ever started for it, unless Settings → Show Roblox is on for that page), one title from two sources counts once, and Done removes every copy. `hub_overview` and `/needs` give the count in a few words and name only the top step |
| Bottom | Transcript · the voice visualizer (centred; under the core on the overview) · text box, Talk / Finish / Stop talking / Cancel reply / Mic, talk mode |
| Behind the pages | The living backdrop (`src/backdrop/`): a procedural scene, a new one each time the page loads, with the projects built into it — Roblox games as towers, Automaton leads as lights, running jobs as streams, the allowance as a fuel rail, a beacon for what needs you. **B** next scene (shift-B back), **N** the knowledge graph over it. Settings → Appearance turns it off; not on a phone. |
| Voice view (`I`) | The burst (`src/station/burst.ts`, `src/scene/BurstView.tsx`): a hollow core with filaments and comets that swell with his voice and spin up while he thinks or speaks, three node clusters lit by real counts (magenta Roblox, violet jobs, green Automaton), and tags floating on it with the live figures. Settings → Appearance switches back to the crystal core. |
| `Voice view` / `I` | Immersive view: nebula, filaments, live words |

Colours mean one thing everywhere: violet working, amber needs you, red
failed, cyan healthy, grey dashed not connected.

Keys (never while typing): `0` station · `1`–`9` sections · `[` `]` collapse panels · `I`
voice view · in the station `J` talk, `F` focus, `Shift+F` walk (then `W A S D`, `E`), `C` clean view, `Shift+C` cinematic, `R` reset view, `L` connections ·
`⌘K` command palette · `Space` talk · `Enter` finish speaking ·
`M` mic on/off · `Esc` stand down · `T` audio test. The live voice diagnostics panel has no key: switch it on in Settings (Voice), off by default and remembered per browser.

## Where the data comes from

| Project | Source | Notes |
|---|---|---|
| Roblox | `queue/tasks.json`, `publish/places.json`, `evidence/playtests/*.md`, `assets/logos/*` in `markusbrown123/traderedge` (branch in `~/.jarvis/projects.json`) | Read with `git fetch` into a private ref and `git show` — never checks out or changes anything. Uses your clone if one exists, else a blob-less copy in `~/.jarvis/repos`. Tasks → jobs, `human` → Needs Markus, history → activity, renders → asset previews. Each game's **gallery** lists `evidence/` (world renders and 4K, maps, every UI screen by device, 4K UI, characters, creatures, props, logo/icon mock-ups) by name from git; a picture is copied out of git into `~/.jarvis/cache` only when it's opened. Studio-wide pictures (people pilot, style bible, blind tests) sit under the game list. |
| Automaton | Local repo (git state, `AI_TASK_BOARD.md`), `portfolio_sites` status columns and `leads.sale_stage` via Supabase's public anon key (read from the repo at run time), a GET of automaton.llc, and a GET of each deployed site's published URL (at most every 30 min) | Never reads `generated_html`; never publishes, emails or calls. **Deployed** is what the pipeline recorded; **publicly verified** means the URL answered and the page shows the business's name (else *wrong page* or *not answering*). Two failed checks in a row → activity + a Needs Markus item that clears itself when the site passes; Refresh re-checks every site now. |
| Finance | Health of master-hub (`:8501`) and Futures Trader Scout (`:8000`), repo revisions, TradingView widgets; master-hub's `findings` and `equity_points` (its `HUB_DATABASE_URL`, else `masterhub.db`) and the Scout's `trader_profiles`, `live_streams` and `sources` (`data/scout.db`, or the app's under Application Support), opened read-only | Monitoring only. No broker or account exists; findings are labelled review-only research, equity curves paper trades (realized only), rankings other people's public results. **Start / Stop** runs each service from its own `.venv` (`streamlit run dashboard/app.py`, `uvicorn app.main:app`), logging to `~/.jarvis/logs/`; JARVIS only stops what he started, and a missing venv shows the one-time setup command instead. |
| Claude usage | Status line `rate_limits` (via `jarvis setup-claude`), JARVIS's own `rate_limit_event` and per-request usage | Missing windows show "unavailable", never full. A passed reset shows "needs a fresh reading". The cost figure is Claude Code's list-price estimate, not a bill. |
| Claude sessions | Claude Code hooks (via `jarvis setup-claude`) | Tool names and their descriptions only — never commands, files or prompts. A permission prompt becomes a Needs Markus item that sends you to the session; nothing is approved from the dashboard. |

State lives in `~/.jarvis/`: `state.json` (snapshot), `events.jsonl`
(history), `projects.json` (paths and links — edit freely), `token` (local
API secret, mode 600), `cache/` (renders), `repos/`.

## JARVIS and the hub

JARVIS answers project questions from the same data (`hub_overview`,
`hub_project`), moves the dashboard ("show me Sky Spire"), and runs long work
as **background jobs** (`job_start`): separate agent sessions in the
project's folder, behind the same read-only/write gate. Talking over him,
"stop" and "cancel reply" never touch them; "cancel that task" or the job's
cancel shows *cancellation requested* until the session has really stopped.

**One line for heavy sessions** (`bridge/hub/queue.mjs`). Desk Claude Code
(`desk_code`, `self_build`), background jobs (`job_start`, `project_work`, the
autopilot, reviews) are whole agent processes, so only a few run at once (default
3, Settings → Heavy sessions, or by voice: "allow five sessions at once", tool
`session_limit`; kept in `~/.jarvis/queue.json`). The rest are **queued** — state
"queued" with their place in line on Jobs and in `job_list`, and on the desk tab —
and start by themselves, never ahead of their turn: Markus's current focus first
(real estate walkthroughs, the tower explorer, premium sites), then fixes he just
asked for, then self-review, research and the autopilot's own picks, each in the
order they came. A queued session is only started while the 1-minute load average
is no higher than the Mac's core count (checked every 20 seconds). A start into a
free slot with nothing waiting is immediate. The limit only governs new starts:
sessions already running are never paused, killed or counted out, a lowered limit
just means nothing new starts until fewer than that are running, and a restart
drops the line (queued jobs show as stopped; the task ledger can resume them).

**He speaks first** (Settings → Proactive talk, on by default; `bridge/hub/proactive.mjs`). When a job, desk session or cloud build finishes, fails, gets stuck (a running session or job with no progress for ten minutes, once per stall) or needs you (a new P1/P2 Needs item, a cloud build's question, a desk session waiting on a decision), the bridge sends the page one short line, "Sir, ...", with no paths. A page that is open, visible and not idle past *Go Clean after idle* says it aloud (even with the mic muted, never over a conversation) and shows a small toast; otherwise the bridge texts it to your phone, and rings (`phone_call`, never urgent, so its 11pm-8am hold and daily cap apply) only for a genuine blocker (a P1 item, a cloud question, a held decision) and only once you have been gone for the phone's away time. Events within 30 seconds of the last line are one line, at most ten lines an hour, and nothing is said in the phone's quiet hours (Settings → Phone; a blocker still texts, silently). What the phone report already texts when you are away is not texted twice. Anything naming Ridge Rd or Furman St is dropped before it is said or sent, whatever the date. The older page-side announcer (Settings → "Say important things out loud") only speaks while Proactive talk is off.

## The desk: Claude Code and ideas

Sat at the desk in the station (Talk), two tabs sit beside the conversation
(details in STATION.md):

- **Claude Code** — real sessions (the Agent SDK's Claude Code: same agent,
  same tools) in a project folder: JARVIS's own repo, Automaton, the Roblox
  studio, the finance services or home. They stream to the desk as they work,
  replies resume the same session, Stop aborts the turn. The bridge's one gate
  decides what runs: with write mode on it edits and runs commands; read-only
  (`jarvis --safe`), whatever would change something waits at the desk for
  Allow once / Deny. The project's CLAUDE.md goes into the prompt; its settings
  files are not loaded, so their allow rules can't get round the gate. Like
  background jobs, it never sends, deploys, publishes or pays unless asked in
  that session. API: `POST /api/code/start {project, prompt}`,
  `/api/code/:id/send|stop|approve|close`; updates on `/api/stream` as `code`.
- **Ideas** — `~/.jarvis/ideas.json`. Typed at the desk or said to JARVIS
  (`idea_save`); he develops them on request (`idea_develop`: notes, state) and
  can hand one to Claude Code (`desk_code`). API: `GET/POST /api/ideas`,
  `POST /api/ideas/:id` (update), `/api/ideas/:id/delete`; updates on
  `/api/stream` as `ideas`.

## The streams of work

Six things Markus is building, each with a **base** in `bases/` (see `bases/README.md`): real estate AI video walkthroughs, a faceless YouTube automation channel, high-end client websites (Automaton), Roblox games and servers for kids, MNQ trading and the portfolio through QuantVue (Finance — monitoring only), and an AI virtual influencer, always labelled as AI. A base's `BRIEF.md` says what it is, how it works, the first milestones, the rules and the status.

- JARVIS knows them: a short list is in his prompt, `streams` gives each one's status, and `stream_brief` reads the whole brief before he advises on or starts work on one.
- The three new ones (`realestate`, `youtube`, `influencer`) are projects of their own: Ideas, desk Claude Code sessions and background jobs can target them, and run in `bases/<project>` with that folder's `CLAUDE.md`. They show under Jarvis Core in the station. The other three are the existing Automaton, Roblox and Finance projects.
- **Projects** (nav, `P`) shows all six: status, the brief's milestones as they're ticked, and the brief itself; the three with pages of their own link to them.
- **JARVIS builds four himself** (`autopilot.mjs`): real estate and the client websites (Markus's focus), YouTube and the influencer. The client sites' runs work in `bases/sites`: they read the Automaton repos, and anything meant for them is made on a local branch in a separate worktree, never pushed, for Markus to merge. Each run is a background job in the project's folder: it does the brief's next milestone for real (files, scripts, documents, research with sources), ticks it, rewrites the Status line, commits that folder and pushes. What only Markus can give — a choice, an account, photos, money — comes back as NEED lines on his Needs list (`NEED: <the action> :: <what to do, with the exact link or command> :: <why, under 20 words> [:: DO: <what JARVIS can start>]`; a need that only points at a file is reworded or thrown away and shows on the activity feed, `bridge/hub/needline.mjs`), and that milestone is marked "(waiting on Markus)" in the brief (⏸ waiting on you on Projects): later runs pass over it to the next one that can move, until he answers (a note) or marks one of that project's needs Done, which puts it back in play. Only when nothing left can move does a run say BLOCKED and the project wait for him. A run commits only its own folder and pushes it (never from main, and never pulling new code under the running JARVIS); if GitHub has newer work the push waits, and `jarvis update` brings the two together. A run left unfinished by a restart is marked stopped, not left "running". Its card on Projects shows the run going now and the step it's on, the last run's result, what it's waiting on, **Work on it now**, **Pause**, and a line to tell JARVIS something (it goes into the brief, under "From Markus", for the next run). On his own he runs them side by side, each in its own lane: a project's next run starts at least two hours after its own last one finished (`JARVIS_AUTOPILOT_GAP_MIN`), one new start every five minutes at most, his focus first when several are due, none with the 5-hour allowance past 70%, and not at all in read-only mode (`jarvis --safe`), where a run couldn't save anything. By voice: "work on the YouTube channel" (`project_work`), "for the YouTube channel, go with …" (`project_note`), "pause the influencer" (`project_autopilot`). `JARVIS_NO_AUTOPILOT=1` turns it off. Needs write mode (plain `jarvis`) to write files.
- The Ideas board starts with one idea per stream, pointing at its base (once; delete one and it stays deleted).
- Finance: QuantVue is Quant View, and the page lists where Markus trades (QuantVue, Tradovate, the TradingView MNQ chart) as links. Nothing is connected: no orders, no invented positions or P&L.
- Rules in every brief hold, and a few are fixed: nothing is sent, posted, published, deployed or paid without Markus; the influencer is always disclosed as AI and stays inside Instagram's rules; a Roblox game for kids doesn't lean on them to spend.

## Building JARVIS himself

Ask him to add to or change himself — a gesture, a project, a page — and it
gets built, two ways (he picks; say "here" or "the cloud" to choose):

- **Here, at his desk** (`self_build`): Claude Code in his own repo builds it
  while you watch in the desk's Claude Code tab, checks it (tsc, oxlint,
  build), commits, and pushes to his branch so the cloud has it too. Page
  changes reload by themselves; for anything in the bridge, "restart yourself"
  (`jarvis restart`).
- **In the cloud** (`cloud_build`): he files a GitHub issue on his repo,
  labelled `jarvis-build`, with the brief. A scheduled Claude Code session in
  the cloud (the "JARVIS cloud builds" scheduled task, hourly) picks up open
  ones you opened, builds and tests them — screenshots included — pushes to
  his branch, comments and closes the issue; if something's unclear or risky
  it asks on the issue instead (label `jarvis-question`; answer there and it
  carries on). Each request shows in Jobs: queued, working, needs you, done —
  done reaches your phone. Then "update yourself" (`jarvis update`) brings it
  in.

Needs the GitHub CLI signed in on this Mac, once: `brew install gh` and
`gh auth login`. Nothing is ever pushed to main.

**Reviewing himself.** Each night between 3 and 6 am (and on "review yourself",
or `POST /api/review`) a background job reads what you've said to him over the
last week (`memory.recentUserTurns`), checks it against his own code and docs,
and reports what's done and what's missing. What it learns about how you like
things done is kept as lessons in his memory; what's missing and buildable goes
to Claude in the cloud as build requests, at most two a night. Needs a week's
conversation to have anything to look at; `JARVIS_NO_REVIEW=1` turns the
nightly run off. It never changes the JARVIS that's running: builds land on his
branch and he only updates when you say "update yourself". (`review.mjs`)

## Memory and learning

JARVIS remembers across restarts, reloads and `jarvis stop` — in read-only mode too
(write mode is only about changing files and running commands on the Mac).

- **Conversation log:** every exchange, voice and phone, is kept in
  `~/.jarvis/conversation.jsonl`. Each new session starts with the last few days of it.
- **Facts:** when you tell him how something is set up, a decision, a goal or a name, he
  saves one short sentence (`memory_save`). Every session starts with all of them.
  A near-identical fact on the same topic replaces the old one, so "make it 12, not 10"
  updates rather than duplicates.
- **Lessons:** when you correct him or something fails, he writes the rule to follow next
  time (`learn_lesson`); lessons are put first in every session.
- **Background jobs** start with his lessons and facts, end with `LESSON:` lines that are
  saved automatically, and their results go into the conversation log — so research
  builds on itself. "What did we find about …" searches all of it (`memory_recall`).
- **Quant View:** telling him what it is records it (`finance_set_quant_view`), links it on
  the Finance page and resolves the Needs Markus item.
- **Automatic recall:** older conversation and job findings that bear on what you just said
  are attached to your message before he sees it, so he answers from memory without
  stopping to search. Memory housekeeping is silent — no filler line, no working badge.
- **Thinking:** quick exchanges run at the configured effort (fast); advice, plans,
  analysis, trading and business questions switch that turn to deep reasoning
  (`JARVIS_DEEP_EFFORT`, default high); "think hard" goes deeper still. Background jobs
  run at `JARVIS_JOB_EFFORT` (default high). For advice he leads with a recommendation,
  the reasons with your numbers, and the next step — tied to your goals.
- Settings → **Memory** lists every lesson and fact (delete any, or add your own) and can
  clear the conversation log. Files: `~/.jarvis/memory.json`, `~/.jarvis/conversation.jsonl`.

## Business expenses

Finance → **Expenses** (and the station's Business panel). A plain ledger in
`~/.jarvis/expenses.json`; receipt photos kept in `~/.jarvis/receipts`.

- **By voice:** "Jarvis, I paid $19 for Netlify, Automaton hosting" → `expense_log`
  (amount, vendor, business, category, date). He confirms in one line and never
  guesses an amount — if it's unclear he asks. "What did I spend this month?" →
  `expense_report`. "That Netlify one was $21" → `expense_fix`.
- **By phone:** text a receipt photo to the JARVIS bot (add a caption like "office
  stuff for Automaton" if the business isn't obvious). He reads the vendor, total,
  date and currency, keeps the photo, and logs it — or asks if the total isn't legible.
- **On the dashboard:** month / last month / year totals, spend by business and by
  category, an add form, every entry with its receipt, delete, and **Download CSV**
  for your accountant.
- Businesses: automaton · roblox · trading · jarvis · personal · other. Categories:
  software · ai · hosting · marketing · contractors · equipment · office · travel ·
  meals · fees · education · other. Mixed currencies are flagged, never converted.
- Nothing here connects to a bank or card, imports anything, or pays anything.

## Phone

Telegram is the two-way line; Pushover is the urgent line. Both are optional.

- **Set up:** `jarvis` offers it the first time you run it; or any time,
  `jarvis setup-phone telegram` (bot token from @BotFather) and
  `jarvis setup-phone pushover` (User Key + app token from pushover.net). Tokens go
  into the login Keychain (`jarvis-telegram`, `jarvis-pushover-user`,
  `jarvis-pushover-token`) — never a file or the repo. `jarvis setup-phone remove`
  deletes them.
- **Pair:** `jarvis` shows a `/start <code>` in the terminal and waits for it, or
  Settings → Phone → Pair my phone; send the code to your bot. The pairing is kept
  (`~/.jarvis/phone.json`): the same chat works every time he starts. Only that chat is answered; other chats are ignored and logged. Five
  wrong codes burn the code.
- **Talk:** text or voice-note the bot. It is a real JARVIS conversation (same
  tools and permission gate, its own memory of the thread). Voice notes are
  transcribed with ElevenLabs Scribe and answered with a voice note in your voice
  plus text. `/status`, `/needs`, `/jobs` answer instantly without the model.
- **On screen:** what you text the bot, JARVIS's reply, and each background job's result also appear in the
  JARVIS chat at once, with a small source tag ("Telegram", "Job"), whatever the page is doing: no wake phrase or
  keystroke needed. They are plain lines pushed over the bridge socket (`feed` frames, `room.mirror` in
  `bridge/room.mjs`, fed by `memory.onTurn`): they never take a turn, stop his speech or open the microphone. A
  page that reconnects is sent the recent ones (the last six hours) and skips what it already shows.
- **Reports:** JARVIS background jobs finishing or failing, new P1/P2 Needs Markus
  items, failed studio tasks — only after `awayMinutes` without dashboard input
  (or always, if chosen), silently during quiet hours. A job started with
  "text me when it's done" reports regardless.
- **Urgent:** `phone_notify(urgent)` — only when you ask, or when a job flagged
  urgent fails — sends Telegram plus a Pushover emergency (priority 2: repeats every
  60 s for up to 30 min until acknowledged). Allow Critical Alerts in the Pushover
  app so it rings through Do Not Disturb / silent.
- The bot long-polls from the Mac; no port is opened. State: `~/.jarvis/phone.json`.

### Phone calls (JARVIS rings you)

For when you are out and have to come back or decide something. `bridge/hub/voicecall.mjs`
rings **your number only** (`voicecall.number` in `~/.jarvis/projects.json`, default in
`bridge/hub/config.mjs`; nothing a tool or job says can change it). It says one or two short
sentences, what is needed and the single next step, then listens for one short answer (yes, no,
later, or a short instruction). The outcome (answered, voicemail, no answer) goes on the activity
feed and your answer is texted back to you on Telegram.

- **Triggers:** the `phone_call(reason, message, urgent)` tool; a Needs item with `urgent: true`;
  a job started with `notify: "urgent"` that fails; a job started with `notify: "call"` ("call me
  when X is done") that finishes or fails.
- **Rules, enforced in the module:** no calls 11pm-8am New York unless urgent (it texts instead);
  at most `maxPerDay` (4) a day, retries included; links, keys, tokens, passwords and long numbers
  are scrubbed from what is spoken; never anyone but you.
- **No answer or voicemail:** it falls back to `phone_notify` (a text, urgent if the call was), and
  an urgent call is retried once after `retryMinutes` (5).
- **Dry run:** `"dryRun": true` under `voicecall` in `projects.json`, or `JARVIS_CALL_DRY_RUN=1`,
  logs "would phone Markus" with the words instead of dialling. `node --test bridge/test/voicecall.test.mjs`.
- **Provider:** an ElevenLabs agent on a Twilio number (`provider: "elevenlabs"`, it listens, so the
  answer comes back) or plain Twilio (`"twilio"`, speaks only). Until it is set up, a Needs item
  lists the steps and the agent prompt to paste. Keys: the ElevenLabs key is already in the
  Keychain (`elevenlabs`); `jarvis setup-phone voice` stores the agent and phone-number IDs and
  `jarvis setup-phone twilio` the Twilio ones (Keychain only, never a file).
- Phase two, JARVIS taking part in a meeting for him, is a separate design awaiting approval:
  `docs/MEETING_PHASE2.md`.

## iPhone (live voice)

Talk to him from the iPhone the way you do at the desk, over your own Tailscale
network. Set up once:

1. Install Tailscale on the Mac and the iPhone, signed in to the same account;
   in the Tailscale admin console turn on **MagicDNS** and **HTTPS certificates**.
2. `jarvis remote` — runs `tailscale serve` for the page (`:5173`) and the bridge
   (`:8788`) on the Mac's tailnet name over HTTPS, records the name and your
   login in `~/.jarvis/remote.json`, and prints the address
   (`https://<mac>.<tailnet>.ts.net:5173`). The serve setting persists, so every
   `jarvis` start after that works from the phone too.
3. Open it in Safari on the iPhone, then Share → **Add to Home Screen**: JARVIS
   gets his own icon and opens full screen, like an app (no App Store; it
   updates whenever JARVIS does). Allow the microphone the first time.

The phone app opens on a **lock screen**: the time, and JARVIS's emblem in
blue — rings of light round a glowing core, electricity crackling over them.
Tap it (Safari needs a tap before he can speak or listen): it charges up,
flashes, and dives through the core into the app (`ui/PhoneLock.tsx`). No
flight in from the sea on the phone, and no clap or "Hey Jarvis" to start
him behind the lock — the tap is the way in. If the Mac can't be reached
(asleep, JARVIS not running, Tailscale off) the app says so on its own
screen instead of Safari's error (`public/offline.html`, shown by a service
worker that caches nothing else, so updates are never stale).

Tailnet only — never Funnel, never the internet. The page finds the bridge on
the same name; the bridge accepts a request that came through Tailscale's
proxy only if it carries your own login (`Tailscale-User-Login`, which the
proxy sets) and, when it has an origin, that it's the Mac's own tailnet name.
`jarvis remote off` turns it off. Until it's set up, a P3 Needs Markus item
says how.

**Both at once.** The Mac and the iPhone can be open at the same time, and
neither disconnects the other: a new page joins beside the ones already there
(`bridge/room.mjs`). They share one conversation — the same question and answer
as it streams, the same panels and blades, the same interface commands — and
either can ask. A page opened mid-conversation catches up on the last exchange
and what is still on screen; one that drops and comes back rejoins the same
conversation (the bridge only starts a fresh one when the last page leaves). A
new question from either page takes the floor the way a barge-in does, except
typing: a message typed on either device while he talks waits until he has
finished, so the rule above holds across devices. Camera requests go to the
device you are talking to. Only the device that asked speaks the answer; the
other shows the transcript and says nothing, so the same words are never coming
out of two speakers at once.

On the phone the dashboard is one column, laid out for a thumb: a tab bar
along the bottom — Home, Projects, a big round **Talk** button in the middle,
Needs (with its count) and More (a sheet with the station, the other pages and
the voice view). Talk does what the moment calls for: start talking, Done
while he's listening, Stop while he's speaking, Cancel while he's thinking.
Above the tabs, what he said last and a line to type to him; at the top his
state in a word, and icons for the microphone (on/off) and the voice view. The
talk mode is in Settings. The overview is four cards and the core with its
four areas; Activity lists each change full width (`dash/PhoneTabBar.tsx`). A new phone starts on the
overview at Low graphics (the station at Ultra is more than Safari will hold);
the station is a tap away, with the conversation in the lower half and the
room above. Walk mode isn't offered on a touch screen. The page server listens
on 127.0.0.1 only, which is where `tailscale serve` sends the phone.

The phone can't reach a sleeping Mac, so `jarvis` keeps it awake while JARVIS
runs (`caffeinate`: no idle sleep, and none on the charger; the display still
sleeps, and closing the lid still sleeps the Mac). The status board's Awake row
says whether it's held.

## Security

- The bridge listens on `127.0.0.1` only (`JARVIS_BIND` to change, on purpose).
- `/api/*` needs the page's own origin or `Authorization: Bearer <~/.jarvis/token>`.
- Hook, status line and worker payloads are data. Nothing in one is executed.
- No secret is in the frontend. Supabase is read with the public anon key the
  site already ships; service keys stay in Netlify.

## Voice behaviour

- **His volume** has its own control on the Station's top bar: a speaker
  icon and a 0-100 slider that set only his spoken voice, apart from the
  system volume (so music can stay loud). Clicking the icon mutes and unmutes
  him; the transcript carries on either way. That mute is the page's master
  mute: the ambient bed (wind, rain), the cues and chimes, the opening music
  and the terrace's sounds go silent with it and come back at their own
  levels (the ambient slider and its own mute are untouched). It is kept in this browser
  (`jarvis.voiceVolume.v1`) and applies at once to the ElevenLabs and Kokoro
  voices; the system voice picks it up from the next sentence
  (`src/lib/voicevolume.ts`).
- **He speaks up** when something important lands while you're at the station:
  a new P1 on Needs Markus ("Sir, something needs you: …"), and a background
  job you gave him finishing or failing. Once each (remembered across
  reloads), only while he's idle — never over a conversation — only with the
  window in view, and never in the phone's quiet hours (away, the phone has
  it). What was already there when he started is in the briefing, not
  repeated. Settings → *Say important things out loud* turns it off.

- **A chime says he needs you** (`src/hub/attention.ts`, `sfx.chime`): a short
  synthesised sci-fi chime (Web Audio, no files) and one pulse of the reactor
  when a new Needs item appears, a job finishes or fails, or a job or Claude
  Code session is waiting on an answer. It is output only, so it plays with the
  mic muted; it never starts while he is mid-sentence (it waits for the end),
  rings at most once every 30 seconds, and merges events that land together.
  Typing and keystrokes never cut it or his speech. His spoken announcements
  wait for it to finish. What was already there at start is silent. Settings →
  Appearance → *Attention chime* and its volume slider (on, 60% by default).
  Nothing in the hub says "a restart is needed" yet; `requestAttention()` is the
  hook for that and for the planned speak-first feature.

- Speech starts as soon as a text block ends (no wait for the turn's result).
- Resuming speech extends a held endpoint; continuing while he prepares an
  answer is joined to the request (never after a tool has run).
- "stop", "stop listening", "cancel that", "cancel that task" are handled
  locally. `M` / "stop listening" closes the microphone (light goes out).
- Talk modes: Auto, Hold (Space), Tap (Space). Enter finishes a thought.
- He stops the moment you speak. While he talks, Markus's voice on the
  microphone cuts him off at once and he never resumes the interrupted
  sentence: what you say becomes the next turn. Typing never does it:
  keystrokes (Space, V, T and the rest), typing in the text box, a click or
  knock on the mic (too short to count as speech) and the echo of his own
  voice (held off by the raised guard threshold) do not. Stop, `Esc`, his name
  ("Hey Jarvis") and the **Option** key also cut him off. While he is only
  thinking or working, only his name does. A message typed while he talks is
  sent when he stops (the round arrow). **Send now**, next to the text box and
  live only while he is speaking — or Enter, then — cuts his voice on this page
  at once and sends the message as a normal turn (`lib/sendnow.ts`); his reply
  stays in the chat. It never stops the agent: if the answer is still arriving,
  the message goes the moment it ends. `M` still mutes the mic, and typing
  works while muted.
- **Option held means he does not listen.** Option/Alt (left of Command) is
  Wispr Flow's dictation key, so the instant it goes down his audio is cut and
  anything queued is cancelled, and the microphone closes — recognition and the
  wake phrase stop with it — so dictation is never heard as speech. About 1.5
  seconds after the key comes up, once Wispr's pasted text has landed, the mic
  goes back as it was: never on if it was already off, left alone if you turned
  it on yourself meanwhile, and not reopened in Wispr Flow mode. Pressing it
  again within that time keeps it closed. Option never sends anything and
  touches nothing in progress: not a reply, a job, a half-formed request or
  the text box. The key is never consumed, so Wispr Flow still gets it.
  (`lib/optionmute.ts`, `App.tsx` `pauseMic`)
- The built-in Mac microphone is preferred over an iPhone or AirPods.
- Settings → Voice shows median/p95 from this browser's own turns.

Simulated measurements (fake microphone, real model, Sonnet low effort, 5
questions): end of speech → first audio median 4.6 s before, 3.7 s after the
streaming fix. Real-microphone numbers appear in Settings once you use it.

## Rollback

```bash
cd ~/jarvis
git log --oneline            # pick the commit to return to
git checkout edadc0c         # the last version before the command center
jarvis setup-claude --remove # if you connected Claude Code
rm -rf ~/.jarvis             # forget hub state (optional)
```

## Not done yet

- **Live Roblox gameplay** needs a capture path from Roblox Studio on the
  Windows PC; the preview says so and shows the latest playtest report and
  committed renders instead.
- **Claude artifacts registry**, TradingView alert webhooks and broker
  monitoring aren't built; no broker or webhook source exists yet.
- **Checked only in a test browser** (software graphics, fake microphone):
  real-hardware voice timing, the iPhone over Tailscale, and the station's
  movement at full frame rate have to be confirmed on the Mac and the phone.
- **Finance numbers** were checked against stand-in databases with the real
  table layouts, not against your own master-hub and Scout data.
