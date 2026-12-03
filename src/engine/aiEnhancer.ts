import type { ResurrectionBundle, SwfDocument } from './types';

export type AiProvider = 'openai-compatible' | 'gemini' | 'anthropic';

export interface AiEnhanceRequest {
  provider: AiProvider;
  apiKey: string;
  baseUrl?: string;
  model: string;
  instruction: string;
  doc: SwfDocument;
  bundle: ResurrectionBundle;
}

export interface AiEnhanceResult {
  enhancedHtml: string;
  summary: string;
}

export const AI_PRESETS: Array<{ id: string; label: string; prompt: string }> = [
  {
    id: 'mobile-polish',
    label: 'Mobile & Touch Polish',
    prompt:
      'Enhance the resurrected HTML5 app with responsive mobile touch ergonomics, visual tap ripple feedback on button clicks, keyboard shortcuts (Space = Play/Pause, R = Restart, Left/Right = Step Frame), and crisp subtle HUD status badge without altering any SWF vector geometry.',
  },
  {
    id: 'spooky-crt',
    label: 'Kiroween CRT Remaster',
    prompt:
      'Add an optional toggleable Halloween CRT phosphor glow, delicate scanlines, and subtle spectral vignette around the resurrected Flash canvas while preserving 100% of the deterministic animations and interactive button handlers.',
  },
  {
    id: 'a11y-refactor',
    label: 'Accessibility & Modern Clean-Up',
    prompt:
      'Add full keyboard accessibility, ARIA live announcements for scene/frame changes and traces, a clean accessible toolbar, and clear educational comments explaining how the original Flash AVM1 logic maps to modern Web APIs.',
  },
  {
    id: 'as3-synthesis',
    label: 'Synthesize Missing AS3 / Extra Interactivity',
    prompt:
      'Inspect the resurrection-spec.md and any recovered ActionScript / DoABC symbols, then augment the standalone HTML5 app with modern interactive controls (speed slider 0.5x–2x, frame scrubber, interactive trace console overlay) cleanly wired into mountResurrectedSwf.',
  },
];

function buildPromptPayload(req: AiEnhanceRequest): string {
  // Keep prompt compact by focusing on the spec + wrapper HTML shell while preserving SWF_MODEL
  const htmlHead = req.bundle.standaloneHtml;
  const modelMarker = 'const SWF_MODEL = ';
  const markerIdx = htmlHead.indexOf(modelMarker);
  const shellPreview =
    markerIdx !== -1
      ? htmlHead.slice(0, markerIdx) +
        'const SWF_MODEL = __LAZARUS_SWF_MODEL__;\n' +
        htmlHead.slice(htmlHead.indexOf('\n', markerIdx) + 1)
      : htmlHead;

  return `You are an expert web modernization engineer inside LAZARUS.SWF (Flash Resurrection Studio).

Given the following Resurrection Specification and the deterministic standalone HTML5 template (where \`__LAZARUS_SWF_MODEL__\` is a placeholder that will be re-injected verbatim after your edit — DO NOT remove or rename \`__LAZARUS_SWF_MODEL__\`!):

### User Enhancement Goal
${req.instruction}

### Resurrection Spec
${req.bundle.specMarkdown.slice(0, 4500)}

### Current Deterministic HTML5 Template
\`\`\`html
${shellPreview}
\`\`\`

### Output Rules
1. Return ONLY the complete enhanced HTML document wrapped inside a single \`\`\`html ... \`\`\` fenced block, followed by a 2-sentence summary prefixed with \`SUMMARY:\`.
2. Preserve \`const SWF_MODEL = __LAZARUS_SWF_MODEL__;\` verbatim so all binary vector geometry and audio remain 100% lossless.
3. Keep the \`LAZARUS_CMD\` and \`LAZARUS_STATE\` \`window.postMessage\` bridge intact so the parent Flash 8 timeline stays synced.
4. Zero external CDN dependencies — everything must run offline inside a sandboxed iframe.`;
}

function extractHtmlAndSummary(rawText: string, originalHtml: string): AiEnhanceResult {
  const fenceMatch = rawText.match(/```html\s*([\s\S]*?)```/i);
  let html = fenceMatch ? fenceMatch[1].trim() : rawText.trim();

  // Re-inject exact SWF_MODEL JSON payload
  const modelMatch = originalHtml.match(/const SWF_MODEL = ([\s\S]*?);\r?\n/);
  if (modelMatch && html.includes('__LAZARUS_SWF_MODEL__')) {
    html = html.replace('__LAZARUS_SWF_MODEL__', modelMatch[1]);
  }

  if (!html.toLowerCase().includes('<html') && !html.toLowerCase().includes('<!doctype')) {
    throw new Error('Model response did not contain a valid standalone HTML document.');
  }

  const summaryMatch = rawText.match(/SUMMARY:\s*([\s\S]+)$/i);
  const summary = summaryMatch
    ? summaryMatch[1].trim()
    : 'Enhanced resurrected HTML5 output while preserving deterministic SWF geometry and timeline sync.';

  return { enhancedHtml: html, summary };
}

export async function runAiEnhancement(req: AiEnhanceRequest): Promise<AiEnhanceResult> {
  if (!req.apiKey.trim()) {
    throw new Error('Please enter an API key to run BYOK AI enhancement.');
  }

  const prompt = buildPromptPayload(req);
  let rawText = '';

  if (req.provider === 'gemini') {
    const model = req.model.trim() || 'gemini-2.5-flash';
    const endpoint = `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(
      model,
    )}:generateContent?key=${encodeURIComponent(req.apiKey.trim())}`;
    const res = await fetch(endpoint, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        contents: [{ parts: [{ text: prompt }] }],
        generationConfig: { temperature: 0.3 },
      }),
    });
    if (!res.ok) {
      throw new Error(`Gemini API error (${res.status}): ${(await res.text()).slice(0, 200)}`);
    }
    const data = (await res.json()) as {
      candidates?: Array<{ content?: { parts?: Array<{ text?: string }> } }>;
    };
    rawText = data.candidates?.[0]?.content?.parts?.map((p) => p.text ?? '').join('\n') ?? '';
  } else if (req.provider === 'anthropic') {
    const model = req.model.trim() || 'claude-3-7-sonnet-latest';
    const res = await fetch('https://api.anthropic.com/v1/messages', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'x-api-key': req.apiKey.trim(),
        'anthropic-version': '2023-06-01',
        'anthropic-dangerous-direct-browser-access': 'true',
      },
      body: JSON.stringify({
        model,
        max_tokens: 4096,
        messages: [{ role: 'user', content: prompt }],
      }),
    });
    if (!res.ok) {
      throw new Error(`Anthropic API error (${res.status}): ${(await res.text()).slice(0, 200)}`);
    }
    const data = (await res.json()) as { content?: Array<{ text?: string }> };
    rawText = data.content?.map((c) => c.text ?? '').join('\n') ?? '';
  } else {
    const base = (req.baseUrl?.trim() || 'https://api.openai.com/v1').replace(/\/+$/, '');
    const model = req.model.trim() || 'gpt-4o-mini';
    const res = await fetch(`${base}/chat/completions`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${req.apiKey.trim()}`,
      },
      body: JSON.stringify({
        model,
        temperature: 0.3,
        messages: [{ role: 'user', content: prompt }],
      }),
    });
    if (!res.ok) {
      throw new Error(`OpenAI-compatible API error (${res.status}): ${(await res.text()).slice(0, 200)}`);
    }
    const data = (await res.json()) as {
      choices?: Array<{ message?: { content?: string } }>;
    };
    rawText = data.choices?.[0]?.message?.content ?? '';
  }

  return extractHtmlAndSummary(rawText, req.bundle.standaloneHtml);
}
