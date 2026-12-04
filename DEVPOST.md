# Devpost Submission Text — LAZARUS.SWF

Copy each section into the matching Devpost field.

---

## Project name
LAZARUS.SWF — Flash Resurrection Studio

## Tagline (≤ 200 chars)
Ruffle keeps Flash on life support. LAZARUS.SWF takes a dead .swf apart and rebuilds it as plain HTML5 you can read, edit and ship, and it measures how faithful the rebuild is.

## Category
Resurrection

## Links
- **App:** https://celialuovea-commits.github.io/lazarus-swf/
- **Code (MIT):** https://github.com/celialuovea-commits/lazarus-swf
- **Video:** *(paste the public YouTube URL)*

## Built with (tags)
kiro, typescript, react, vite, tailwindcss, ruffle, webassembly, html5-canvas, web-audio, fflate, vitest, playwright, github-pages

---

## Inspiration
Adobe Flash powered a whole era of physics lessons, mini-games and web art. It reached end-of-life in 2020. Ruffle, a Flash emulator, can still play those files, but only inside a black box. You cannot read the logic, fix it for phones or drop it into a modern site. We wanted to bring the files themselves back, not just keep them on life support.

## What it does
1. **Autopsy.** Open a supported FWS or CWS `.swf`, or pick one of four built-in, copyright-free specimens. AVM1 (ActionScript 1/2) content is rebuilt. ZWS (LZMA) and AS3 files are detected and audited, not converted. A pure-TypeScript bit reader decodes shapes, placements, buttons, sprites, sounds, bitmaps, frame labels and ActionScript 1/2 bytecode.
2. **Rebuild.** The AVM1 bytecode becomes JavaScript. Vector shapes become Path2D and SVG. Sounds become WAV. The timeline becomes a small Canvas2D + Web Audio runtime with no Ruffle inside.
3. **Compare.** The original plays in Ruffle on one side and the rebuild plays on the other. Buttons work on both. X-Ray shows hitboxes, and a mobile view adds touch controls.
4. **Measure.** **Best-frame SSIM** grabs one live Ruffle frame and renders every native frame, then keeps the closest match. The two stages play on separate clocks, so live positions can differ; the score measures visual match only. Single runs in headless Edge (Dec 3 2026): pendulum 99.3 % and pumpkin title scene 99.5 % at 1600×900, pendulum 95.8 % at 390×844. The worst frame (78–85 %) is shown as a control. Interactive fidelity is proven separately: the exported ZIP is played offline to victory.
5. **Explain bad files.** Drop a `.fla`, a projector `.exe`, a PNG or a cut-off download, and the studio names the real format and the next step.
6. **Export.** Download a ZIP with `index.html`, `runtime.js`, a React component, a resurrection spec, the decompiled ActionScript and every SVG/WAV. Unzip it and double-click `index.html`; it runs from disk with no server.

## How we built it
- React 19, TypeScript (strict), Vite 6 and Tailwind CSS v4, styled as a dark Macromedia Flash 8 IDE.
- A hand-written SWF bit reader, a Bézier edge-chaining shape compiler, an AVM1 disassembler and transpiler, and WAV/PNG extractors. `fflate` handles zlib and ZIP.
- Self-hosted Ruffle WASM for the original. The rebuild runs in an `<iframe sandbox="allow-scripts">` and talks to the studio by `postMessage`.
- Fully client-side, deployed to GitHub Pages by a GitHub Actions workflow that runs the tests first.

## How we used Kiro
See [KIRO.md](https://github.com/celialuovea-commits/lazarus-swf/blob/main/KIRO.md).

The first prototype was generated with a general-purpose AI coding agent. It came with the `.kiro/` specs, steering and hooks that describe it (tasks 1–9).

All later work used **Kiro Crew**:
- **Gap analysis.** Kiro checked the repo against the hackathon rules. It found no commits, no live URL, only 5 tests, cryptic upload errors, parity judged only by eye, and an untested "double-click the ZIP" claim.
- **Criteria → tests → spec.** The gap list was agreed in the Kiro Crew chat. Kiro built each item with its tests in the same pass. It then recorded the acceptance criteria as EARS Requirements 6–8 in `.kiro/specs/lazarus-swf/requirements.md`, plus tasks 10–16 in `tasks.md`.
- **Worked example (Requirement 8).** "Double-click `index.html`" was only a claim. Kiro turned it into a criterion: no external script, stylesheet, fetch, import or relative asset. It wrote 13 tests in `export.test.ts` for all 4 specimens. It then opened the exported ZIP over `file://` in headless Edge. The video plays that exported Pumpkin Clicker offline, through to victory with a score of 350.
- **Steering.** `architecture.md` ("deterministic first, zero backend") ruled out a server-side image diff, so parity runs in the browser. `swf-binary-spec.md` drove the format sniffing.
- **Hooks.** `test-on-engine-change` re-runs the tests on every engine edit. The suite grew from 5 to 51 tests, including fuzzing with random and bit-flipped SWFs.
- **Real-browser checks.** Kiro drove headless Edge against the production build. It measured parity, checked the error banners, opened the exported ZIP over `file://`, and played Pumpkin Clicker through to victory. It also reviewed screenshots at 390, 1280 and 1920 px and fixed the layout problems it found.

## Challenges
- Ruffle's WebGL canvas cannot always be read back, so captures came out blank. We detect blank frames and remount the original with Ruffle's Canvas renderer.
- Ruffle exposes no frame counter, so we cannot ask it which frame it is on. Instead the rebuild renders every frame and we keep the best match.
- GitHub Pages serves the app under a sub-path, which broke hard-coded `/ruffle/` and `/specimens/` URLs.

## Accomplishments
- A measured visual match (best-frame SSIM 99.3 % for the pendulum at 1600×900, single run), with a worst-frame control.
- An exported game that plays offline from disk, through every scene to victory.
- A ZIP export that a teacher can e-mail and a student can double-click.
- 51 tests, and no crash on 90 fuzzed inputs.

## What we learned
Emulation preserves Flash, but only a rebuild makes it maintainable. A similarity score also needs a control before anyone should trust it.

## What's next
- ZWS (LZMA) decompression.
- More AVM1 opcodes and `DefineMorphShape` tweens.
- Batch-converting whole Flash archives.
- An AS3 audit that can suggest a port plan.

---

## Image gallery (upload in this order)
1. `1-split-parity.png`: Ghost vs Resurrected with the Parity badge
2. `2-timeline-library.png`: Flash 8 timeline and the extracted Library
3. `3-code-spec.png`: resurrection spec and decompiled ActionScript
4. `5-diagnostics.png`: friendly error for a PNG renamed to `.swf`
5. `7-pumpkin-victory.png`: Pumpkin Clicker played through to victory
6. `6-mobile.png`: phone layout with touch controls
