# Kiroween 2026 — Submission Checklist & Demo Kit (`LAZARUS.SWF`)

> **Deadline Reminder:** **December 4, 2026, 2:00 PM Pacific Time** (December 5, 2026, 06:00 Beijing Time). No late submissions accepted.

---

## 1. Mandatory Kiroween 2026 Compliance Checklist

Before hitting Submit on Devpost (`https://kiroween.devpost.com/`), verify every single item below:

- [ ] **Real Kiro Usage (CRITICAL):** Kiroween 2026 requires applications to be built/developed using **Kiro** (IDE, CLI, Web, or Kiro Crew). Open this folder (`lazarus-swf`) in **Kiro IDE**, review `.kiro/specs/lazarus-swf/`, run your Kiro Agent Hooks / iterate on features or polish directly inside Kiro, and accurately document your real Kiro workflow in the Devpost write-up.
- [ ] **Public GitHub Repository:** Push this repository to a **public GitHub repo** (GitLab/Bitbucket are not accepted).
- [ ] **Open-Source License:** `LICENSE` (MIT) is present at repo root.
- [ ] **Root `.kiro/` Directory Committed:** Verify `.kiro/specs/`, `.kiro/steering/`, and `.kiro/hooks/` are visible on GitHub (never in `.gitignore`).
- [ ] **Working App URL:** Deploy to Vercel / Netlify / Cloudflare Pages (`npx vercel --prod`) and test the live HTTPS URL in an Incognito browser window (confirm both Ruffle Ghost and Native HTML5 load cleanly).
- [ ] **Public YouTube Demo Video (< 3 minutes):** Upload as Public (or Unlisted if Devpost accepts it — official rule states **public YouTube video under 3 minutes**, so set visibility to **Public**!).
- [ ] **Category Selection:** Select **Resurrection** (and optionally fill out any eligible Bonus Prize fields such as Startup Profile if applicable).

---

## 2. Devpost Text Description (Ready to Customize)

### Tagline
> **Ruffle keeps Flash on life support. LAZARUS.SWF resurrects it as native modern web code.**

### Inspiration
Adobe Flash powered an entire golden era of interactive physics courseware, indie games, and expressive web art before reaching End-of-Life in 2020. Today, emulators like Ruffle let us *watch* `.swf` files inside a black box, but creators, educators, and archivists still can't inspect, edit, mobile-adapt, or embed those interactive works into modern web stacks. For **Kiroween 2026 — Resurrection**, we wanted to go beyond emulation and build a true resurrection workbench inside a spooky dark-mode homage to **Macromedia Flash 8**.

### What it does
**LAZARUS.SWF** is a 100% browser-native Flash Resurrection Studio:
1. **Binary SWF Autopsy:** Open a supported `.swf` (`FWS` or `CWS`; ZWS and AS3 are detected and audited only) — or click one of our 4 built-in, copyright-free binary `.swf` specimens — to dissect its exact tags, vector shapes (`DefineShape1–4`), `PlaceObject1–3` transforms, interactive `DefineButton1–2` states, `DefineSound` audio, and ActionScript 1/2 (`DoAction`) bytecode.
2. **Flash 8 Dark Halloween IDE Shell:** Inspect extracted layers, keyframes (`●`), motion tween spans, scene labels, and `a` ActionScript markers on an interactive timeline, plus browse extracted SVGs and playable WAV audio in the Library panel.
3. **Side-by-Side Resurrection Stage:** Watch **The Ghost** (the original `.swf` running in self-hosted Ruffle WASM) side-by-side against **The Resurrected** (zero-Ruffle native HTML5 Canvas2D + Web Audio running in a sandboxed iframe). Click interactive buttons in both panes, toggle **X-Ray hitboxes**, or switch to **Mobile Touch Viewport**.
4. **Live Edit, Spec Generation & Export:** Automatically generates a structured `resurrection-spec.md`, lets you edit and hot-reload the generated HTML5 code live, supports optional BYOK AI semantic upgrades, and exports a standalone `.html` or complete `.zip` project (`index.html`, `runtime.js`, `ResurrectedFlash.tsx`, `resurrection-spec.md`, `.svg` & `.wav` assets).

### How we built it
- **Frontend & Studio UI:** React 19, TypeScript (strict), Vite 6, Tailwind CSS v4.
- **Deterministic SWF Compiler:** Pure TypeScript MSB/LSB bitstream reader, SWF quadratic Bézier edge-chaining SVG/Canvas compiler, AVM1 bytecode disassembler & JS transpiler, RIFF WAV / PNG binary asset extractors, and `fflate` zlib/ZIP engine.
- **Side-by-Side Verification:** Self-hosted `@ruffle-rs/ruffle` WASM paired with sandboxed `<iframe sandbox="allow-scripts">` execution and bidirectional `postMessage` timeline synchronization.
- **Kiro Workflow:** See [KIRO.md](./KIRO.md). Kiro Crew built friendly diagnostics, best-frame SSIM and the file:// ZIP under the `.kiro/steering/` rules. The `test-on-engine-change` hook guarded each change (5 → 51 tests). Kiro then recorded the criteria as Requirements 6–8 and verified them in headless Edge.

---

## 3. 3-Minute YouTube Demo Video Script (2:50 Target)

Record at **1920×1080** in a fresh Incognito window on the live URL ([celialuovea-commits.github.io/lazarus-swf](https://celialuovea-commits.github.io/lazarus-swf/)), so the first-visit guide strip shows. Read about 150 words per minute; each row's narration fits its time slot.

| Time | On screen | Narration |
| :--- | :--- | :--- |
| **0:00 – 0:15** | Live URL loads. The first-visit guide strip reads "① Left / ② Right / ③ Parity". Haunted Pendulum plays in both panes. | "Flash died in 2020. Ruffle can still play old `.swf` files, but only inside a black box. LAZARUS.SWF takes them apart and rebuilds them as plain HTML5 you can read, edit and ship." |
| **0:15 – 0:40** | Click **Sync Restart Both**. Click Play / Pause / Reset in BOTH panes. Toggle **X-Ray**. | "Left is the original binary in Ruffle. Right is our rebuild: Canvas and Web Audio, no Ruffle at all. The Flash buttons were ActionScript bytecode. We decompiled them to JavaScript, so they work the same on both sides." |
| **0:40 – 1:05** | The **Parity** badge appears by itself (about 3 s after load). Hover it to show the tooltip, then click **Parity Check** again. | "Looking alike is not proof, so we measure it. Parity grabs the live Ruffle frame and renders every native frame. It then scores them with SSIM. This one scores about 99 percent. The worst frame scores about 85 percent as a control, so the number really can tell frames apart." |
| **1:05 – 1:35** | Open **Specimens** → **Pumpkin Clicker**. Play title → wave 1 → victory. Switch to **Mobile** view. Open **Library**, play one WAV. | "Here is a mini-game with four scenes, moving targets and score variables. It also runs in a phone viewport with touch controls. Every vector becomes an SVG, and every embedded sound becomes a WAV." |
| **1:35 – 1:55** | Drag a renamed PNG onto the drop zone (the **"This is a PNG image"** banner shows). Then drop a cut-off `.swf` (the **"compressed SWF is damaged"** banner shows). | "Real archives are messy. Drop the wrong file and LAZARUS tells you what it really is: a PNG, a `.fla` source, a projector `.exe` or a broken download. Then it tells you what to do next." |
| **1:55 – 2:20** | **Code** view: show `resurrection-spec.md`, the AVM1 tab and the HTML5 tab. Edit one line → **Apply & Re-Run**. Click **Export .ZIP**, unzip it, double-click `index.html`. | "You get a readable spec, the decompiled ActionScript and editable HTML5. Export a ZIP, unzip it, double-click `index.html`, and it runs straight from disk. No server, no install." |
| **2:20 – 2:50** | Show `.kiro/specs/lazarus-swf/requirements.md` (Requirements 6–8), `tasks.md` (tasks 10–14), `.kiro/steering/`, `.kiro/hooks/`, then a terminal running `npm test` → **51 passed**. | "Kiro built this spec-first. Each new feature began as an EARS requirement. Steering kept it client-side only. A hook re-runs the tests on every engine change, and the suite grew from 5 to 51 tests. Flash is dead. Long live the web it left behind." |

**Prepare before recording:**
- A PNG renamed to `photo.swf`.
- A cut-off SWF. In PowerShell: `$b=[IO.File]::ReadAllBytes("public\specimens\pumpkin-clicker.swf"); [IO.File]::WriteAllBytes("$HOME\Desktop\pumpkin-broken.swf", $b[0..3999])`
- Set the YouTube video to **Public**. Keep it under **3:00**.
