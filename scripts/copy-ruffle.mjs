import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const rootDir = path.resolve(__dirname, '..');
const srcDir = path.join(rootDir, 'node_modules', '@ruffle-rs', 'ruffle');
const destDir = path.join(rootDir, 'public', 'ruffle');

if (!fs.existsSync(srcDir)) {
  console.warn('[setup:ruffle] @ruffle-rs/ruffle not found in node_modules. Skipping copy.');
  process.exit(0);
}

fs.mkdirSync(destDir, { recursive: true });

const entries = fs.readdirSync(srcDir, { withFileTypes: true });
let copied = 0;
for (const entry of entries) {
  if (!entry.isFile()) continue;
  // Ship Ruffle's MIT + Apache-2.0 license texts next to the self-hosted JS/WASM.
  if (
    entry.name.endsWith('.js') ||
    entry.name.endsWith('.wasm') ||
    entry.name.endsWith('.map') ||
    entry.name.startsWith('LICENSE')
  ) {
    fs.copyFileSync(path.join(srcDir, entry.name), path.join(destDir, entry.name));
    copied++;
  }
}

console.log(`[setup:ruffle] Copied ${copied} Ruffle self-hosted files into public/ruffle/`);
