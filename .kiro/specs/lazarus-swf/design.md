# Design Document — LAZARUS.SWF

## Architecture Overview

LAZARUS.SWF runs 100% client-side in the browser (Vite + React 19 + TypeScript + Tailwind CSS v4) for instant zero-cold-start UX, static deployment to Vercel/Netlify/Cloudflare Pages, and complete privacy when dissecting local `.swf` binaries.

```mermaid
flowchart LR
  SWF[".swf Binary (Upload / Built-in Specimen)"] --> Parser["SWF Bitstream Parser (FWS/CWS/ZWS)"]
  SWF --> Ruffle["Ruffle WASM Player (The Ghost)"]
  Parser --> IR["Structured SwfDocument IR + Tag Autopsy"]
  IR --> AVM1["AVM1 Disassembler & JS Transpiler"]
  IR --> Assets["SVG / PNG / WAV Asset Extractor"]
  IR --> SpecGen["Resurrection Spec Generator (.md)"]
  AVM1 --> Compiler["Deterministic HTML5 Canvas + React Compiler"]
  Assets --> Compiler
  SpecGen --> AI["Optional BYOK AI Semantic Enhancer"]
  Compiler --> Native["Sandboxed HTML5 Preview (The Resurrected)"]
  AI --> Native
  Compiler --> Zip["Standalone .html & .zip Exporter (fflate)"]
  IR --> IDE["Flash 8 Dark Halloween IDE (Timeline + Library + X-Ray)"]
```

## Core Modules

1. **`src/engine/bitReader.ts`** — MSB/LSB bit-stream reader for SWF RECT, MATRIX, CXFORM, RGB/RGBA, FIXED8/16, FB/SB/UB bitfields, and CWS zlib decompression (`fflate.unzlibSync`).
2. **`src/engine/avm1.ts`** — ActionScript 1/2 bytecode disassembler & structured JS transpiler supporting frame navigation (`play`, `stop`, `gotoFrame`, `gotoLabel`, `nextFrame`, `prevFrame`), stack/variable ops, control flow, sound/URL triggers, and traces.
3. **`src/engine/swfParser.ts`** — Full SWF tag parser converting binary tags into a typed `SwfDocument` IR:
   - Shape edge-chaining algorithm converting SWF `StyleChangeRecord` / `StraightEdgeRecord` / `CurvedEdgeRecord` (in twips) into clean SVG paths and Canvas2D fill/stroke commands.
   - Multi-layer timeline reconstruction from `PlaceObject1–3`, `RemoveObject1–2`, `ShowFrame`, `FrameLabel`, and `DoAction`, including keyframe/tween detection for the Flash 8 Timeline UI.
   - Sound extraction (uncompressed PCM → standard RIFF WAV Data URL; MP3 stream framing) and lossless/JPEG bitmap extraction.
   - `DoABC` / AS3 detection and Compatibility Audit scoring.
4. **`src/engine/specGenerator.ts`** — Produces Kiro-style `resurrection-spec.md` documenting stage metadata, extracted symbol inventory, timeline flow, ActionScript behavior rules, compatibility notes, and modern responsive recommendations.
5. **`src/engine/html5Compiler.ts`** — Deterministic compiler generating:
   - Self-contained standalone HTML5 + Canvas2D + Web Audio + pointer/touch runtime (zero Ruffle, zero external dependencies), with interactive hit-testing for `DefineButton` states (`Up` / `Over` / `Down`) and real-time `postMessage` sync with the parent Flash 8 Timeline playhead!
   - Clean, idiomatic `ResurrectedFlash.tsx` React + TypeScript wrapper component.
   - ZIP archive generator (`fflate.zipSync`) bundling source, spec, and extracted SVG/WAV assets.
6. **`src/engine/aiEnhancer.ts`** — Optional BYOK AI refactoring adapter supporting OpenAI-compatible, Google Gemini, and Anthropic REST APIs directly from the browser (with graceful fallback and clear error messaging).
7. **`scripts/generate-specimens.ts`** — Genuine SWF binary assembler generating 4 real `.swf` files (`public/specimens/*.swf`) compliant with the Adobe SWF File Format Specification so both Ruffle and LAZARUS.SWF parse and run authentic Flash binaries.
8. **`src/components/*`** — Macromedia Flash 8 Dark Halloween Studio UI:
   - `TopBar.tsx` (Studio header, Specimen switcher, Upload, Export HTML/ZIP, AI Enhancer trigger)
   - `TimelinePanel.tsx` (Authentic Flash 8 layers, ruler, keyframes, tween spans, `a` script dots, synced playhead scrubbing)
   - `SplitStage.tsx` (Split Comparison / Ghost Ruffle / Native HTML5 / Mobile Viewport + X-Ray overlay + Virtual Touch Controls)
   - `LibraryPanel.tsx` (Built-in Specimens vault + Extracted Shapes SVG grid + Playable WAV sounds + Buttons/Scripts inventory)
   - `InspectorPanel.tsx` (Live editable Code & Spec tabs: `resurrection-spec.md`, `ActionScript AVM1`, `Native HTML5`, `React TSX`, `Tag Autopsy`, `Compatibility Audit`)
   - `AiModal.tsx` (BYOK AI semantic modernization dialog with custom enhancement presets)

## Security & Sandboxing

- All resurrected HTML5 previews execute inside `<iframe sandbox="allow-scripts">` using `srcDoc`, isolating user-uploaded SWF scripts from the host studio origin.
- BYOK API keys stay strictly in-memory or optional browser `sessionStorage` and are never sent to any third-party proxy.
