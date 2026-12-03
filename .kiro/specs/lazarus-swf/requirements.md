# Requirements Document — LAZARUS.SWF (Flash Resurrection Studio)

## Introduction

**LAZARUS.SWF** is a browser-native Flash Resurrection Studio built for the **Kiroween 2026 — Resurrection** category. Whereas legacy emulators like Ruffle keep dead `.swf` binaries on life support inside a black-box runtime, LAZARUS.SWF dissects real binary Adobe Flash (`.swf`) files, extracts deterministic vector shapes, bitmaps, audio, timelines, and ActionScript bytecode, synthesizes a human-readable Resurrection Specification, and compiles a clean, zero-Ruffle, modern HTML5 Canvas / SVG / Web Audio / React application that users can inspect, edit live, test side-by-side against Ruffle, and export as a standalone web project.

The studio wraps this resurrection engine inside a dark Halloween reimagining of the iconic **Macromedia Flash 8** IDE (timeline with keyframes/tweens/script markers, symbol library, stage inspector).

## Requirements

### Requirement 1: Deterministic SWF Binary Autopsy
**User Story:** As a developer or archivist holding a legacy `.swf` file, I want to drop it into the studio and inspect its exact binary anatomy in the browser with zero server uploads.

#### Acceptance Criteria
1. WHEN a user uploads or selects an `.swf` file with `FWS` (uncompressed) or `CWS` (zlib-compressed) signature, THE SWF Parser SHALL decompress and decode the SWF header (version, stage dimensions in pixels, frame rate, frame count) within 100ms for typical files.
2. WHEN the SWF binary contains `SetBackgroundColor`, `DefineShape1–4`, `DefineSprite`, `DefineButton1–2`, `PlaceObject1–3`, `RemoveObject1–2`, `ShowFrame`, `FrameLabel`, `DefineSound`, `StartSound`, `DefineBits*`, `DefineText`/`DefineEditText`, `DoAction`, or `DoABC` tags, THE SWF Parser SHALL extract a structured Intermediate Representation (IR) and an ordered Tag Autopsy list with byte offsets, tag codes, and payloads.
3. WHEN an `.swf` file uses `ZWS` (LZMA) compression or ActionScript 3 (`DoABC`) bytecode, THE SWF Parser SHALL gracefully report detected structures and produce a clear Compatibility & Degradation Audit rather than crashing.

### Requirement 2: ActionScript 1/2 (AVM1) Disassembly & Transpilation
**User Story:** As a developer modernizing interactive Flash courseware or mini-games, I want embedded ActionScript bytecode disassembled into readable logic and transpiled into modern JavaScript.

#### Acceptance Criteria
1. WHEN a `DoAction` tag or `DefineButton2` button condition contains AVM1 bytecode, THE Disassembler SHALL decode opcodes (play/stop/gotoFrame/gotoLabel, stack pushes, constant pools, variables, arithmetic/logic comparisons, branches, traces, URL/sound actions) into readable ActionScript-like pseudocode and modern JavaScript handlers.
2. WHEN a frame contains script bytecode, THE Timeline UI SHALL mark that frame with the iconic Flash `a` script indicator and let the user jump straight to its disassembled code.

### Requirement 3: Dual-Stage Split-Screen Resurrection & Live Editing
**User Story:** As a hackathon judge or creator, I want to verify fidelity visually by comparing the original `.swf` in Ruffle against the resurrected zero-Ruffle HTML5 output side by side.

#### Acceptance Criteria
1. WHEN any specimen or uploaded `.swf` is loaded, THE Stage SHALL support Split-Screen Comparison (`THE GHOST [Ruffle WASM]` vs `THE RESURRECTED [Native HTML5 Canvas]`), Ghost Only, Native Only, and Mobile Responsive Viewport modes.
2. WHEN the user enables Mobile Touch Controls, THE Resurrected Preview SHALL inject responsive touch-friendly controls and scale cleanly to phone aspect ratios.
3. WHEN the user edits the generated HTML5/JS code in the Code & Spec Inspector and clicks Re-Run, THE Native Preview iframe SHALL hot-reload the edited code safely in a sandboxed iframe.

### Requirement 4: Zero-Friction Built-in Specimens & Flash 8 IDE Shell
**User Story:** As a first-time visitor or judge without `.swf` files on hand, I want 1-click access to authentic, copyright-free `.swf` binaries to experience resurrection immediately.

#### Acceptance Criteria
1. THE Studio SHALL ship with at least 4 genuine, spec-compliant binary `.swf` specimens (interactive physics lab, vector motion tween short, interactive mini-game, and Y2K interactive soundboard) that run both in Ruffle and through the Resurrection Engine.
2. THE Studio SHALL render an authentic dark-Halloween Macromedia Flash 8 timeline (depth layers, frame ruler, keyframe solid/hollow dots, tween spans, `a` script badges, and interactive red playhead) and Symbol Library (SVG previews for shapes, playable Web Audio previews for extracted sounds).

### Requirement 5: Spec Generation, Export & Optional BYOK AI Refactoring
**User Story:** As a developer migrating legacy Flash content into a modern web app, I want downloadable standalone HTML5, React TSX, Resurrection Spec Markdown, extracted assets, and optional AI semantic enhancement.

#### Acceptance Criteria
1. THE Resurrection Engine SHALL work 100% deterministically with zero API keys required.
2. THE Exporter SHALL generate a single-file standalone `.html`, a complete `.zip` project bundle (`index.html`, `runtime.js`, `ResurrectedFlash.tsx`, `resurrection-spec.md`, extracted `.svg`/`.wav` assets, `README.md`), and clipboard copy actions.
3. WHEN a user optionally supplies an OpenAI-compatible, Gemini, or Anthropic API key in the AI Enhancer panel, THE AI Engine SHALL send the extracted `resurrection-spec.md` and generated code to produce an AI-refactored modern version with a transparent status indicator and fallback to the deterministic build on error.
