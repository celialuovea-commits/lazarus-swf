# ⚡ LAZARUS.SWF — Flash Resurrection Studio

> **Ruffle keeps Flash on life support. LAZARUS.SWF resurrects it as native modern web code.**

**▶ Live demo: [celialuovea-commits.github.io/lazarus-swf](https://celialuovea-commits.github.io/lazarus-swf/)**

![LAZARUS.SWF studio: the original SWF in Ruffle (left) beside its zero-Ruffle HTML5 rebuild (right), with a measured 99.3% parity score](./public/og-preview.png)

Built for **Kiroween 2026 — Resurrection**, **LAZARUS.SWF** is a browser-native Flash Resurrection Studio that dissects dead Adobe Flash (`.swf`) binaries bit-by-bit, extracts deterministic vector geometry, timelines, audio, and ActionScript 1/2 bytecode, synthesizes a Kiro-style `resurrection-spec.md`, and compiles a **zero-Ruffle, modern HTML5 Canvas2D + Web Audio + React** application — all wrapped inside a dark Halloween tribute to the classic **Macromedia Flash 8 IDE**.

---

![Pumpkin Clicker resurrected: the native HTML5 rebuild played through title, wave 1 and wave 2 to the victory scene](./docs/pumpkin-victory.png)

## ✨ Key Capabilities

* **True Binary SWF Autopsy (`FWS` / `CWS` / `ZWS` header detection)** — 100% client-side TypeScript bitstream parser supporting `DefineShape1–4` (quadratic Bézier edge chaining), `PlaceObject1–3` (`MATRIX` + `CXFORMWITHALPHA`), `DefineButton1–2`, `DefineSprite`, `DefineSound` (PCM → WAV / MP3), `DefineBitsLossless*` & JPEG, `DefineEditText`, `FrameLabel`, `DoAction`, and `DoABC` (AS3 discovery + Compatibility Audit).
* **ActionScript 1/2 (AVM1) Disassembler & JS Transpiler** — Recovers readable ActionScript pseudocode and transpiles frame/button handlers (`play`, `stop`, `gotoAndPlay`, `gotoLabel`, variables, arithmetic, branches, `trace`) into clean modern JavaScript.
* **Best-frame SSIM (visual parity)** — **Parity Check** captures one live Ruffle frame, renders every native frame, and reports SSIM + pixel match for the closest one (plus the worst frame as a control). The two stages play on separate clocks, so live positions can differ; the score measures visual match only. Single runs in headless Edge, Dec 3 2026: pendulum 99.3 % and pumpkin title scene 99.5 % at 1600×900; pendulum 95.8 % at 390×844. Interactive fidelity is shown by playing the exported ZIP offline to victory.
* **Friendly Upload Diagnostics** — Dropped a `.fla`, a projector `.exe`, a PNG or a half-downloaded `.swf`? The studio names the real format and tells you the next step instead of throwing a parser error.
* **Split-Screen Resurrection Stage** — Compare **The Ghost** (original `.swf` binary running in self-hosted **Ruffle WASM**) side-by-side against **The Resurrected** (zero-Ruffle native HTML5 Canvas2D running in a sandboxed iframe), plus **Mobile Touch Viewport** and **X-Ray Wireframe / Hitbox** overlays.
* **Authentic Macromedia Flash 8 Dark Halloween Shell** — Interactive frame ruler, depth layers, keyframe dots (`●`), motion tween spans, `a` script markers, synced red playhead scrubbing, and an Asset Library with live SVG vector previews and playable WAV audio clips.
* **Live Code Editing & One-Click Export** — Edit the resurrected HTML5 code live and hot-reload the stage, or export a standalone single-file `.html` or a complete `.zip` bundle (`index.html`, `runtime.js`, `ResurrectedFlash.tsx`, `resurrection-spec.md`, `disassembled-actionscript.as`, extracted `.svg` & `.wav` assets).
* **Zero API Key Required + Optional BYOK AI Enhancer** — Works 100% deterministically out of the box with zero backend. Optionally bring your own OpenAI-compatible, Google Gemini, or Anthropic key to apply AI semantic upgrades (touch polish, CRT remaster, accessibility, or AS3 synthesis) while preserving lossless vector geometry.

---

## ⚖️ What Is Supported

| Input | Parsed | Rebuilt as HTML5 |
| :--- | :--- | :--- |
| `FWS` (uncompressed) / `CWS` (zlib) | ✅ full tag walk | ✅ |
| AVM1 / ActionScript 1–2 | ✅ disassembled | ✅ common timeline, variable, arithmetic, branch, `trace` and button actions; unknown opcodes are kept as comments |
| `ZWS` (LZMA, Flash 11+) | header only | ❌ detected and audited; play it in the Ruffle pane |
| AVM2 / ActionScript 3 (`DoABC`) | symbols listed | ❌ detected and audited; no AS3 transpilation |
| Video, filters, `DefineMorphShape` | skipped safely (unsupported tags are named in Tag Autopsy) | ❌ |

The Ruffle runtime is self-hosted from `@ruffle-rs/ruffle` (MIT / Apache-2.0); its `LICENSE_MIT` and `LICENSE_APACHE` are copied into `ruffle/` with the JS and WASM.

---

## 🧪 Built-In Copyright-Free `.swf` Specimens

Open the app and resurrect 4 genuine, spec-compliant binary `.swf` files in one click — or open a supported FWS / CWS `.swf` from your machine:

| Specimen | Category | Compression | Highlights |
| :--- | :--- | :---: | :--- |
| `haunted-pendulum.swf` | Physics Courseware | `CWS` (Zlib) | 48-frame harmonic oscillation, 3 interactive `DefineButton2` controls (`Play`/`Pause`/`Reset`), embedded PCM chime |
| `pumpkin-clicker.swf` | Arcade Mini-Game | `CWS` (Zlib) | 4 scenes (`title` → `wave_1` → `wave_2` → `victory`), moving clickable targets, AVM1 `gotoLabel` & score vars |
| `spectral-orbs.swf` | Vector Short | `FWS` | 60-frame multi-layer orbital `MATRIX` motion tweens, quadratic Bézier ghost & crescent moon, `CXFORM` alpha pulsing |
| `y2k-cyber-banner.swf` | Interactive Console | `CWS` (Zlib) | Classic 2002 Flash soundboard with 3 clickable synth mode pads, animated equalizer bars & 3 synthesized SFX |

---

## 🏗️ Architecture

```mermaid
flowchart LR
  SWF[".swf Binary (Upload / Vault)"] --> Parser["SWF Bitstream Parser"]
  SWF --> Ruffle["Ruffle WASM (The Ghost)"]
  Parser --> IR["SwfDocument IR + Tag Autopsy"]
  IR --> AVM1["AVM1 Disassembler & Transpiler"]
  IR --> Spec["Resurrection Spec (.md)"]
  AVM1 --> Compiler["Deterministic HTML5 & React Compiler"]
  Spec --> AI["Optional BYOK AI Enhancer"]
  Compiler --> Preview["Sandboxed Native HTML5 Stage"]
  AI --> Preview
  Compiler --> Export["Standalone .html & .zip Bundle"]
```

---

## 🚀 Quick Start

```bash
npm install
npm run dev
```

Open `http://localhost:5173`. Ruffle self-hosted WASM files are automatically copied from `@ruffle-rs/ruffle` into `public/ruffle/` via `predev` / `prebuild`.

### Useful Scripts

```bash
npm test                # 51 Vitest tests: parser, AVM1, diagnostics + fuzz, parity metric, file:// ZIP export
npm run typecheck       # Strict TypeScript check
npm run build           # Production static bundle in dist/
npm run generate:specimens  # Regenerate the 4 genuine binary .swf specimens
```

### Deploy (Static Hosting)

LAZARUS.SWF runs 100% client-side with zero backend. Every push to `main` runs the tests and publishes to **GitHub Pages** via `.github/workflows/deploy-pages.yml` (enable *Settings → Pages → Source: GitHub Actions*). For other hosts, `npm run build` and upload `dist/`; `vercel.json` is included for Vercel.

---

## 📂 `.kiro` Project Structure

This repository keeps `.kiro/` tracked at the root:

* `.kiro/specs/lazarus-swf/requirements.md` — EARS user stories & acceptance criteria
* `.kiro/specs/lazarus-swf/design.md` — System architecture & security isolation design
* `.kiro/specs/lazarus-swf/tasks.md` — Tracked implementation checklist
* `.kiro/steering/` — Architecture, Macromedia Flash 8 UI aesthetic, and SWF binary format steering rules
* `.kiro/hooks/` — Automated test & spec-sync Kiro agent hooks

How Kiro was used to build this project is documented in [KIRO.md](./KIRO.md).

---

## 📄 License

[MIT](./LICENSE)
