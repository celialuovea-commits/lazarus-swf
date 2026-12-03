# Architecture & Engineering Steering — LAZARUS.SWF

## Core Principles
1. **Deterministic First, AI Second:** Never rely on an LLM to hallucinate vector coordinates, frame timing, or binary structures. Parse `.swf` binaries deterministically into exact SVG/Canvas geometry and timeline IR first; layer optional AI enhancement strictly on top of structured `resurrection-spec.md` and disassembled script logic.
2. **Zero-Friction Judging Experience:** Every feature must work out of the box with zero API keys, zero backend setup, and zero manual `.swf` hunting. Always keep 4 working built-in `.swf` specimens one click away.
3. **Strict Sandbox Isolation:** Transpiled HTML5 output and user-edited code must only run inside a sandboxed `<iframe sandbox="allow-scripts">`. Never `eval` SWF-derived JavaScript in the parent window.
4. **TypeScript Strictness:** Keep `strict: true`, zero `any` leaks in `src/engine/`, and deterministic pure functions in `src/engine/` so Vitest can test every compiler stage without a browser DOM.
5. **Self-Hosted Ruffle Reliability:** Load Ruffle from `/ruffle/ruffle.js` (copied via `npm run setup:ruffle`) with explicit `publicPath: '/ruffle/'` so local dev and Vercel/Netlify static builds never suffer CDN/WASM path breakage.
