# How Kiro Was Used to Build LAZARUS.SWF

This file records how Kiro was used on this project, phase by phase. The `.kiro/` folder in this repo holds the specs, steering and hooks named below.

---

## Phase 1: Prototype

The first prototype (SWF parser, AVM1 transpiler, HTML5 compiler, studio UI) was generated with a general-purpose AI coding agent, together with the `.kiro/` specs, steering and hooks that describe it (tasks 1–9). All later work used Kiro.

Artifacts from this phase:

| Kiro artifact | Role |
| :--- | :--- |
| `.kiro/specs/lazarus-swf/requirements.md` | EARS user stories, Requirements 1–5 |
| `.kiro/specs/lazarus-swf/design.md` | Engine architecture, iframe sandbox isolation |
| `.kiro/specs/lazarus-swf/tasks.md` | Tasks 1–9 |
| `.kiro/steering/swf-binary-spec.md` | SWF bit-level rules (twips, LSB/MSB, tag headers) |
| `.kiro/steering/architecture.md` | "Deterministic first, AI optional"; no backend |
| `.kiro/steering/ui-aesthetic.md` | Dark Macromedia Flash 8 look |
| `.kiro/hooks/test-on-engine-change.kiro.hook` | Run `npm test` when `src/engine/**` or `scripts/**` changes |
| `.kiro/hooks/spec-sync-reminder.kiro.hook` | Keep the spec in sync when features change |

---

## Phase 2: Hardening and proof (Kiro Crew agent, Dec 3 2026)

Phase 2 was done in a **Kiro Crew** session (the Kiro agent layer with memory, sub-agents and a browser). It followed the spec-first loop.

### 1. Gap analysis against the hackathon rules
The agent checked the repo against the Kiroween 2026 submission requirements. It found these gaps: no commits, no public repo, no live URL, and only 5 tests. It also found three product weaknesses: cryptic upload errors, "parity" that could only be judged by eye, and an unproven "double-click the ZIP" claim.

### 2. Spec before code
Each weakness became an EARS requirement in `requirements.md` **before** implementation:
- **Requirement 6:** friendly diagnostics
- **Requirement 7:** measured visual parity
- **Requirement 8:** ZIP export that opens from disk

Tasks 10–14 were added to `tasks.md` and ticked off as each one landed.

### 3. Steering kept the agent on-architecture
- `architecture.md` ("deterministic first, zero backend") ruled out a server-side image diff. Parity is computed in the browser: the sandboxed native runtime renders its own frames and returns them through `postMessage`.
- `swf-binary-spec.md` drove the diagnostics. Real SWFs start with `FWS`/`CWS`/`ZWS`, and `.fla` files are OLE2 (CS4 and older) or ZIP (CS5+). So the sniffer names those formats rather than a generic "invalid signature".

### 4. The test hook as a safety net
Every change to `src/engine/**` matches the `test-on-engine-change` hook pattern. The suite went from **5 → 51 tests**:
- `diagnostics.test.ts`: 13 wrong-format cases, damaged CWS, truncated FWS, random-garbage fuzz and a bit-flip fuzz over a real specimen
- `parity.test.ts`: SSIM properties, best-frame search, alpha compositing, blank-capture detection
- `export.test.ts`: proves the exported `index.html` is self-contained and `runtime.js` imports as an ES module, for all 4 specimens

### 5. Verified in a real browser, not just unit tests
The agent drove headless Microsoft Edge (Playwright) against the production build:

| Check | Result |
| :--- | :--- |
| Parity, Haunted Pendulum | 98.7 % SSIM (worst-frame control 85 %) |
| Parity, Pumpkin Clicker | 99.5 % (control 78 %) |
| Parity, Spectral Orbs | 99.9 % (control 79 %) |
| Parity, Y2K Soundboard | 99.3 % (control 80 %) |
| PNG renamed to `.swf` | "This is a PNG image, not a Flash .swf" |
| CWS cut to 4 KB | "This compressed SWF is damaged" |
| Exported ZIP opened via `file://` | Canvas renders (59 colours), animation advances, 0 console errors |

Exact numbers vary by a few tenths between runs, because the Ruffle frame is captured live.

### 6. Problems Kiro found and fixed along the way
- **GitHub Pages sub-path:** the app hard-coded `/ruffle/` and `/specimens/`, which broke under `/lazarus-swf/`. Fixed with Vite `base` + `%BASE_URL%` and `import.meta.env.BASE_URL`.
- **Ruffle pixels may not be readable:** Ruffle's WebGL canvas is created without `preserveDrawingBuffer`, so a read-back can come out blank. The capture detects blank frames and remounts the Ghost with Ruffle's Canvas renderer.
- **Parity race after a specimen switch:** a still-running check from the previous specimen could leave the new one stuck on "did not answer". Each run now carries an id, so stale runs drop their results. The probe is re-sent until the booting iframe answers, with one quiet retry.
- **Game playthrough:** Kiro clicked through Pumpkin Clicker on the native stage in headless Edge. The labels went `title → wave_1 → wave_2 → victory`, with a final score of 350.
- **Honest metric:** a near-uniform background makes any similarity score look good. So the badge also shows the **worst** frame's score as a control, which proves the metric tells frames apart.
