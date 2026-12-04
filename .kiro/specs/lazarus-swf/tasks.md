# Implementation Plan — LAZARUS.SWF

- [x] 1. Initialize Vite + React 19 + TypeScript + Tailwind CSS v4 project structure, MIT license, Ruffle self-hosted copy script, and `.kiro` configuration
- [x] 2. Implement SWF binary bitstream reader (`bitReader.ts`) and core typed IR (`types.ts`)
- [x] 3. Implement ActionScript 1/2 (AVM1) bytecode disassembler and JS transpiler (`avm1.ts`)
- [x] 4. Implement SWF tag parser (`swfParser.ts`) supporting `FWS`/`CWS`, `DefineShape1–4` vector edge chaining, `PlaceObject1–3`, `DefineButton1–2`, `DefineSprite`, `DefineSound`/`StartSound`, `DefineBits*`, `FrameLabel`, `DoAction`, and `DoABC` compatibility audit
- [x] 5. Implement genuine SWF binary assembler (`scripts/generate-specimens.ts`) and generate 4 interactive copyright-free `.swf` specimens in `public/specimens/`
- [x] 6. Implement Resurrection Spec generator (`specGenerator.ts`), deterministic standalone HTML5/Canvas + React TSX compiler (`html5Compiler.ts`), ZIP exporter (`exporter.ts`), and optional BYOK AI Enhancer (`aiEnhancer.ts`)
- [x] 7. Build Flash 8 Dark Halloween Studio UI (`TopBar`, `TimelinePanel`, `SplitStage` with Ruffle + Native HTML5 + Mobile/Touch modes, `RightSidebar`, `CodeInspector`, `AutopsyPanel`, `AiModal`)
- [x] 8. Write comprehensive Vitest unit & round-trip tests covering binary parsing, AVM1 transpilation, specimen compilation, and ZIP export
- [x] 9. Verify live browser playback (Ruffle + Native side-by-side) and finalize git repository

## Phase 2 — Hardening & Proof (built with Kiro)

- [x] 10. Friendly upload diagnostics (`src/engine/swfDiagnostics.ts`, Requirement 6): magic-byte sniffing for 13 wrong formats incl. `.fla` and projector `.exe`, damaged CWS, truncated FWS warning, empty/oversized files; two-level error/warning banner in `App.tsx`
- [x] 11. Visual parity metric (`src/engine/parity.ts`, `src/components/parityCapture.ts`, Requirement 7): windowed SSIM + pixel match, native `probe` command in the generated runtime, Ruffle shadow-DOM capture with Canvas-renderer fallback, Parity badge in `SplitStage.tsx`
- [x] 12. ZIP-from-disk guarantee (Requirement 8): tests assert the exported `index.html` is self-contained and `runtime.js` imports as an ES module; verified by opening the unzipped bundle over `file://` in Edge
- [x] 13. Test suite 5 → 51 (`diagnostics.test.ts`, `parity.test.ts`, `export.test.ts`), including a bit-flip fuzz over a real specimen
- [x] 14. GitHub Pages deployment (`.github/workflows/deploy-pages.yml`, `base` sub-path support)
- [x] 15. UI polish from screenshot review at 390 / 1280 / 1920 px: specimen vault becomes a drawer below `lg`, icon-only top bar on phones, timeline collapsed by default on phones, two-pane split from `lg`, first-visit guide strip, parity auto-runs 3 s after each load, Open Graph tags
- [x] 16. Review fixes: Top/Bottom wording in the guide on stacked layouts, toast lifted clear of the status bar, `|◀` / `▶|` step buttons in the touch HUD, stale-run guard + probe retry for parity, `og:image` + `summary_large_image`, README screenshots, `DEVPOST.md`
- [x] 17. Second review: badge renamed to "Best-frame SSIM" with a tooltip and guide text explaining separate clocks; single-run results with viewport and date replace the old range; upload copy narrowed to supported FWS/CWS with AVM1 rebuild scope and ZWS/AS3 audit-only; README support table; `copy-ruffle.mjs` ships Ruffle's `LICENSE_MIT` / `LICENSE_APACHE`; KIRO.md states the real order (code + tests, then spec) and walks through Requirement 8 end to end