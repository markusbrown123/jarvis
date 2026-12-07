# Skills / MCPs / loops that raise frontend design quality (checked 2026-12-07)

Stars, last push and licence come from `gh api repos/OWNER/REPO` run today. Install commands were NOT run. Nothing installed, nothing paid.

## Already installed locally (do not re-add)
- Skills in ~/.claude/skills: animation-performance, audit-ai-design-slop, audit-reference-originality, better-* (accessibility, colors, interface, layout, typography, ui), design-critique, emil-design-eng, improve-animations, interface-review, landing-page-design, no-ai-design-slop, product-proof-saas, review-animations, web-design-engineer, skill-creator, higgsfield-*, tripo-studio-mcp.
- Plugins: `frontend-design@claude-plugins-official` v1.1.1 (this IS Anthropic's frontend-design skill; its SKILL.md in anthropics/skills matches) and `superpowers` 7.0.2.
- MCP servers in ~/.claude.json: Spline, 21st (hosted), tripo. Not present: Playwright, Chrome DevTools, shadcn.
- The qa/ harness already drives a browser from .mjs files (some use playwright/puppeteer). node_modules in the repo has no playwright/pixelmatch/axe/lighthouse.

## Top 10, ranked by design-quality gain per unit risk

### 1. Impeccable (pbakaus/impeccable)
- URL: https://github.com/pbakaus/impeccable
- For us: 24 steer/review commands (critique, audit, polish, typeset, layout, bolder) plus `npx impeccable detect <dir|url>`: 62 deterministic slop and quality rules, no LLM, no API key, exit code 2 on findings, JSON/SARIF output. The detector can sit in the generator's QA gate. Plain HTML is supported.
- Install: `npx impeccable install --providers=claude --scope=project` (project scope, not global). Detector only, no install: `npx impeccable detect --json site-out/`.
- Stars 123,396. Last push 2026-12-07. Licence Apache-2.0. All verified. Latest release engine-v0.1.38, 2026-12-06.
- Risk: the installer offers a design hook (say no at first). The skill's engine binary downloads once into ~/.impeccable/bin/ (network, runs code). `live` mode edits source and runs your `impeccable:manual-edit-validate` script. It overlaps our audit-ai-design-slop, so run `detect` as a second opinion before adopting the skills.
- Verdict: adopt `detect` first. It is the best deterministic gate found.

### 2. Playwright Test `toHaveScreenshot` (visual-regression loop)
- URL: https://github.com/microsoft/playwright
- For us: per-section baseline screenshots of each generated site, with masked animations, so a generator change that breaks a hero or pinned stage fails the run. It is the loop for "V3 stays byte-identical" style checks.
- Install (project-local only): `npm i -D @playwright/test && npx playwright install chromium`.
- Stars 102,012. Last push 2026-12-07. Licence Apache-2.0. Verified.
- Risk: runs code locally, no network after the browser download. Baselines are OS-specific (macOS vs CI).
- Verdict: adopt. Highest-leverage regression loop, no AI surface.

### 3. Playwright MCP (microsoft/playwright-mcp)
- URL: https://github.com/microsoft/playwright-mcp
- For us: lets Claude open the built page, screenshot it at 375/768/1440 and critique its own output (a look, fix, look loop). It is already in the official marketplace (external_plugins/playwright, not installed).
- Install: `/plugin install playwright@claude-plugins-official`. Or `claude mcp add playwright --scope project -- npx @playwright/mcp@latest`.
- Stars 40,665. Last push 2026-12-07. Licence Apache-2.0. Verified.
- Risk: the config uses unpinned `@latest`. A browser tool that reads page text is a prompt-injection surface, so use it on local files only (no scraping of lead sites). Pin a version.
- Verdict: adopt, local pages only.

### 4. Chrome DevTools MCP (ChromeDevTools/chrome-devtools-mcp)
- URL: https://github.com/ChromeDevTools/chrome-devtools-mcp
- For us: performance traces and insights (LCP/CLS), network and console, screenshots. It is the best way to check that the scroll-film and hero pages are fast on throttled mobile.
- Install: `claude mcp add chrome-devtools --scope project -- npx -y chrome-devtools-mcp@latest --no-usage-statistics --no-performance-crux`. Plugin route per README: `/plugin marketplace add ChromeDevTools/chrome-devtools-mcp`.
- Stars 61,663. Last push 2026-12-07. Licence Apache-2.0. Verified.
- Risk: usage statistics are ON by default and trace URLs can go to Google CrUX, so use both opt-out flags. It exposes full browser control. I did not confirm a dedicated Lighthouse tool in the README, so UNVERIFIED for Lighthouse audits.
- Verdict: adopt with the flags. Overlaps #3, so one may be enough.

### 5. Lighthouse CI (GoogleChrome/lighthouse-ci)
- URL: https://github.com/GoogleChrome/lighthouse-ci
- For us: performance, accessibility and best-practices budgets as a pass/fail gate on built static output.
- Install (no global): `npx @lhci/cli autorun --collect.staticDistDir=./out --assert.preset=lighthouse:recommended`.
- Stars 7,177. Last push 2026-12-05. Licence Apache-2.0. Verified.
- Risk: runs local Chrome, no upload unless you configure a target. Scores are noisy on a busy laptop, so use 3 runs. Do not enable the temporary-public-storage upload.
- Verdict: adopt as the budget gate. No good community Lighthouse MCP found (priyankark/lighthouse-mcp: 220 stars, MIT, pushed 2026-11-13, so skip).

### 6. axe-core via @axe-core/playwright
- URL: https://github.com/dequelabs/axe-core
- For us: automated contrast, label, landmark and focus checks inside the Playwright loop. It catches CTA-band contrast failures before a client sees them.
- Install: `npm i -D @axe-core/playwright`.
- Stars 7,990. Last push 2026-12-05. Licence MPL-2.0. Verified.
- Risk: MPL-2.0 is file-level copyleft and fine for dev-time use, but do not bundle it into delivered sites. Finds roughly a third of issues, not all.
- Verdict: adopt in dev only.

### 7. web-design-guidelines (vercel-labs/agent-skills)
- URL: https://github.com/vercel-labs/agent-skills/tree/main/skills/web-design-guidelines
- For us: 100+ rule review (a11y, focus, forms, performance, UX) with terse `file:line` output. The rules are bundled and pinned by SHA, and the skill says not to fetch from the network, which is good hygiene.
- Install: `npx skills add vercel-labs/agent-skills --skill web-design-guidelines`. UNVERIFIED that the `skills` CLI syntax is current; the safe route is to copy the skill folder into ~/.claude/skills by hand after reading it.
- Stars 35,607. Last push 2026-11-20. Licence: GitHub reports NONE and there is no root LICENSE (the `LICENSE` contents lookup 404'd). That is a licence trap, so do not redistribute it. Reading and using it locally is low risk.
- Risk: React/Next bias in the rest of the repo (take only this skill). It overlaps better-accessibility and interface-review.
- Verdict: nice-to-have. Install it only after diffing it against what you already have.

### 8. pixelmatch (mapbox/pixelmatch)
- URL: https://github.com/mapbox/pixelmatch
- For us: a 150-line pure-JS image diff to compare two screenshot sets (before/after a generator change, or "do two leads look too alike"). It fits the existing qa/*.mjs scripts with no framework.
- Install: `npm i -D pixelmatch pngjs`.
- Stars 7,044. Last push 2026-11-24. Licence ISC. Verified.
- Risk: none material (local, no network). It is a library, not a loop, so you write the glue.
- Verdict: adopt if #2 feels too heavy. The better pick for cross-lead similarity scoring.

### 9. juliobsz/skills `/awwwards` and `/jury`
- URL: https://github.com/juliobsz/skills
- For us: an Awwwards-style jury rubric as a pre-ship score. Carried from RESEARCH_PREMIUM section 3 (verified same day): 1,826 stars, pushed 2026-12-06, MIT. Not re-researched, per instructions.
- Install: not re-checked. Read the repo README first.
- Risk: a prompt-only skill, so the main risk is LLM self-grading inflation. Use it alongside the deterministic gates (#1, #2, #5).
- Verdict: use as the subjective gate.

### 10. nateherkai/scroll-craft
- URL: https://github.com/nateherkai/scroll-craft
- For us: references (hero-depth, feel, taste, uniqueness, verify) and `scripts/shoot.mjs`. Carried from RESEARCH_PREMIUM: 5,786 stars, pushed 2026-09-30, MIT.
- Install: clone to a scratch dir and read. Do not install into the live skills.
- Risk: young repo, and the 62 KB runtime has not been mobile-tested by us.
- Verdict: mine for references. Adopt the runtime only after a mobile test.

## Skip list
- Anthropic frontend-design (anthropics/skills, 205,421 stars, Apache-2.0 per the skill LICENSE.txt): already installed as a plugin. The repo root reports no SPDX id, but the skill folder carries Apache-2.0.
- shadcn MCP (shadcn-ui/ui, 130,157 stars, MIT, pushed 2026-12-07): React/registry oriented and our output is plain HTML. Only worth it for reading component structure.
- Magic UI MCP (magicuidesign/mcp, 235 stars, MIT): React and Tailwind registry, same problem, low maintenance signal.
- 21st-dev/magic-mcp (6,882 stars, ISC, last push 2026-09-09): needs an API key, stale, and the hosted 21st MCP is already connected.
- Figma MCP (figma/mcp-server-guide 2,485 stars, no SPDX; GLips/Figma-Context-MCP 16,404 stars, MIT): there is no Figma step in our pipeline. The official one is capped at 6 calls per month on Starter and View/Collab seats, and the community one needs a token.
- Spline MCP: already connected. Rive MCP: nothing credible found.
- reg-viz/reg-suit (1,311 stars, MIT, pushed 2026-12-07): needs S3/GCS or a cloud notifier plugin. Skip while spend and uploads are zero.
- lost-pixel/lost-pixel: ARCHIVED on GitHub (last push 2026-04-22). Do not adopt.
- nextlevelbuilder/ui-ux-pro-max-skill (160,334 stars, MIT): large Python rule database that overlaps our design engine. I read only the README, not the code. UNVERIFIED quality, so skip for now.
- Awesome lists: ComposioHQ/awesome-claude-skills (81,188 stars, no licence, last push 2026-09-18), travisvn (16,029 stars, no licence, last push 2026-04-28), VoltAgent/awesome-agent-skills (37,889 stars, MIT, active). They are discovery lists only and carry a prompt-injection risk if you install from them blindly.
- INSANE0777/Awwwards-mcp: already researched (non-commercial awards endpoints), not ranked here.

## What I could not verify
- Whether chrome-devtools-mcp ships a Lighthouse audit tool (README grep found none).
- The current `npx skills add` syntax for Vercel skills, and the licence of vercel-labs/agent-skills (none found).
- The contents of Impeccable's design hook and engine binary (read the README only, not the code or hashes).
- Star counts for the two carried repos (#9 and #10) come from the earlier pass, not re-queried.

## Summary
1. Best new find: Impeccable's deterministic `npx impeccable detect` (Apache-2.0, 123k stars, active). Use it as the slop gate.
2. Build the QA loop from Apache/ISC parts: Playwright Test `toHaveScreenshot`, pixelmatch, Lighthouse CI, axe-core. No paid calls, all local.
3. Add Playwright MCP or Chrome DevTools MCP (not both at first), with telemetry flags off and local pages only.
4. Anthropic frontend-design and 21st are already installed, so there is no gain from adding shadcn, Magic UI or Figma MCPs.
5. Licence traps: vercel-labs/agent-skills has no licence, axe-core is MPL-2.0 (dev only), and lost-pixel is archived.
