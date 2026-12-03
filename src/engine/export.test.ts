import fs from 'node:fs';
import path from 'node:path';
import { strFromU8, unzipSync } from 'fflate';
import { describe, expect, it } from 'vitest';
import { buildResurrectionZip } from './exporter';
import { compileSwfToBundle } from './html5Compiler';
import { parseSwfBinary } from './swfParser';

const specimensDir = path.resolve(__dirname, '..', '..', 'public', 'specimens');
const SPECIMENS = ['haunted-pendulum.swf', 'pumpkin-clicker.swf', 'spectral-orbs.swf', 'y2k-cyber-banner.swf'];

function build(file: string) {
  const doc = parseSwfBinary(new Uint8Array(fs.readFileSync(path.join(specimensDir, file))), file);
  const bundle = compileSwfToBundle(doc);
  const zip = unzipSync(buildResurrectionZip(doc, bundle));
  return { doc, bundle, zip };
}

function inlineScripts(html: string): string[] {
  return [...html.matchAll(/<script(?<attrs>[^>]*)>(?<body>[\s\S]*?)<\/script>/gi)].map((m) => {
    expect(m.groups?.attrs ?? '').not.toMatch(/src\s*=/i);
    return m.groups?.body ?? '';
  });
}

describe('ZIP export — opens directly from disk (file://) with zero dependencies', () => {
  it.each(SPECIMENS)('%s: index.html is fully self-contained', (file) => {
    const html = strFromU8(build(file).zip['index.html']);

    // No external scripts, stylesheets, fetches or module imports that file:// would block.
    expect(html).not.toMatch(/<script[^>]+src=/i);
    expect(html).not.toMatch(/<link[^>]+href=/i);
    expect(html).not.toMatch(/\bfetch\s*\(/);
    expect(html).not.toMatch(/^\s*import\s/m);
    expect(html).not.toMatch(/type=["']module["']/i);
    expect(html).not.toMatch(/ruffle\.js|RufflePlayer/);

    // Every embedded asset is an inline data: URL, never a relative path.
    const assetRefs = [...html.matchAll(/"(?:data:[^"]{0,40}|[^"\s]+\.(?:svg|wav|mp3|png|jpe?g))"/g)].map((m) => m[0]);
    for (const ref of assetRefs) expect(ref).toMatch(/^"data:/);
  });

  it.each(SPECIMENS)('%s: inline runtime script is valid JavaScript', (file) => {
    const scripts = inlineScripts(strFromU8(build(file).zip['index.html']));
    expect(scripts.length).toBeGreaterThan(0);
    for (const body of scripts) expect(() => new Function(body)).not.toThrow();
  });

  it('runtime.js is a valid ES module exporting mountResurrectedSwf', async () => {
    const js = strFromU8(build('haunted-pendulum.swf').zip['runtime.js']);
    const mod = await import(/* @vite-ignore */ `data:text/javascript;charset=utf-8,${encodeURIComponent(js)}`);
    expect(typeof mod.mountResurrectedSwf).toBe('function');
  });

  it('embeds every extracted sound and shape as a separate asset file', () => {
    const { doc, zip } = build('y2k-cyber-banner.swf');
    const paths = Object.keys(zip);
    expect(paths.filter((p) => p.startsWith('assets/audio/')).length).toBe(Object.keys(doc.sounds).length);
    expect(paths.filter((p) => p.startsWith('assets/shapes/')).length).toBe(Object.keys(doc.shapes).length);
    for (const p of paths.filter((p) => p.endsWith('.wav'))) {
      expect(strFromU8(zip[p].subarray(0, 4))).toBe('RIFF');
    }
  });

  it('README in the ZIP tells the user to just double-click index.html', () => {
    const readme = strFromU8(build('pumpkin-clicker.swf').zip['README.md']);
    expect(readme).toMatch(/Double-click `index.html`/);
  });

  it('exports edited HTML when the user changed the live code', () => {
    const fileName = 'spectral-orbs.swf';
    const doc = parseSwfBinary(new Uint8Array(fs.readFileSync(path.join(specimensDir, fileName))), fileName);
    const bundle = compileSwfToBundle(doc);
    const edited = bundle.standaloneHtml.replace('</body>', '<!-- edited --></body>');
    const zip = unzipSync(buildResurrectionZip(doc, bundle, edited));
    expect(strFromU8(zip['index.html'])).toContain('<!-- edited -->');
  });

  it('the native runtime answers parity probes', () => {
    const html = build('haunted-pendulum.swf').bundle.standaloneHtml;
    expect(html).toContain("msg.cmd === 'probe'");
    expect(html).toContain('LAZARUS_PROBE');
    expect(html).toContain('probeFrames');
  });
});
