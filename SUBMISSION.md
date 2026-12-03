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
1. **Binary SWF Autopsy:** Drop any `.swf` (`FWS` or `CWS` compressed) — or click one of our 4 built-in, copyright-free binary `.swf` specimens — to dissect its exact tags, vector shapes (`DefineShape1–4`), `PlaceObject1–3` transforms, interactive `DefineButton1–2` states, `DefineSound` audio, and ActionScript 1/2 (`DoAction`) bytecode.
2. **Flash 8 Dark Halloween IDE Shell:** Inspect extracted layers, keyframes (`●`), motion tween spans, scene labels, and `a` ActionScript markers on an interactive timeline, plus browse extracted SVGs and playable WAV audio in the Library panel.
3. **Side-by-Side Resurrection Stage:** Watch **The Ghost** (the original `.swf` running in self-hosted Ruffle WASM) side-by-side against **The Resurrected** (zero-Ruffle native HTML5 Canvas2D + Web Audio running in a sandboxed iframe). Click interactive buttons in both panes, toggle **X-Ray hitboxes**, or switch to **Mobile Touch Viewport**.
4. **Live Edit, Spec Generation & Export:** Automatically generates a structured `resurrection-spec.md`, lets you edit and hot-reload the generated HTML5 code live, supports optional BYOK AI semantic upgrades, and exports a standalone `.html` or complete `.zip` project (`index.html`, `runtime.js`, `ResurrectedFlash.tsx`, `resurrection-spec.md`, `.svg` & `.wav` assets).

### How we built it
- **Frontend & Studio UI:** React 19, TypeScript (strict), Vite 6, Tailwind CSS v4.
- **Deterministic SWF Compiler:** Pure TypeScript MSB/LSB bitstream reader, SWF quadratic Bézier edge-chaining SVG/Canvas compiler, AVM1 bytecode disassembler & JS transpiler, RIFF WAV / PNG binary asset extractors, and `fflate` zlib/ZIP engine.
- **Side-by-Side Verification:** Self-hosted `@ruffle-rs/ruffle` WASM paired with sandboxed `<iframe sandbox="allow-scripts">` execution and bidirectional `postMessage` timeline synchronization.
- **Kiro Workflow:** See [KIRO.md](./KIRO.md). Requirements 6–8 (friendly diagnostics, measured parity, file:// ZIP) were specified in `.kiro/specs/` first, built by Kiro under the `.kiro/steering/` rules, and guarded by the `test-on-engine-change` hook (5 → 51 tests). They were then verified in headless Edge, where parity scored 98.7–99.9 % SSIM.

---

## 3. 3-Minute YouTube Demo Video Script (2:50 Target)

| Timestamp | Visual on Screen | Narration Talking Points |
| :--- | :--- | :--- |
| **0:00 – 0:20** | Open `LAZARUS.SWF` live URL showing Split-Screen `haunted-pendulum.swf` swinging identically in both panes | "Millions of interactive Flash courseware modules and indie games died in 2020. Ruffle keeps them on life support inside a black box — **LAZARUS.SWF** resurrects them into clean, editable, zero-Ruffle HTML5 and React code." |
| **0:20 – 1:00** | Click **Pause / Play / Reset** buttons inside BOTH The Ghost (Ruffle) and The Resurrected (Native HTML5); scrub the Flash 8 Timeline; toggle **X-Ray** mode | "Here's a genuine CWS-compressed `.swf` physics lab. On the left is Ruffle running the original binary. On the right is pure native HTML5 Canvas compiled directly in the browser — notice the Play, Pause, and Reset AVM1 buttons work identically, the Flash 8 playhead syncs in real time, and X-Ray mode reveals every extracted bounding box and button hitbox." |
| **1:00 – 1:40** | Switch to **`pumpkin-clicker.swf`** in the Specimens Vault → play through Title → Wave 1 → Wave 2 → Victory on **Mobile Viewport** with touch HUD; open **Library** tab to show extracted SVG vectors & click Play on extracted WAV SFX | "Next, let's resurrect a multi-scene Flash mini-game (`pumpkin-clicker.swf`) with moving targets and `FrameLabel` scene jumps — even running natively in a responsive mobile viewport! In the Library panel, every vector shape is extracted as clean SVG and every embedded sound is playable WAV." |
| **1:40 – 2:15** | Open **Code & Spec Inspector** (`resurrection-spec.md`, `ActionScript AVM1`, `Native HTML5`, `ResurrectedFlash.tsx`), tweak one line in HTML5 & click **Apply & Re-Run**, then open **Tag Autopsy** and click **Export .ZIP** | "LAZARUS.SWF automatically generates a structured Resurrection Spec, disassembles AVM1 bytecode, and lets you edit the HTML5 output live or export a complete `.zip` project with a ready-to-use React component — plus optional BYOK AI enhancement." |
| **2:15 – 2:50** | Show your Kiro IDE window with `.kiro/specs/`, `.kiro/steering/`, `.kiro/hooks/` and `npm test` passing | "Show how you built & iterated LAZARUS.SWF using Kiro's spec-driven workflow, steering docs, and automated test hooks. Flash is dead — long live resurrected web code!" |
