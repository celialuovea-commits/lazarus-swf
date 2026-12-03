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
