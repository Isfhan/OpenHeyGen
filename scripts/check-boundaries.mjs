/** Fails when a workspace is undeclared, imports outside its allow-list, or leaks vendor names into neutral code. */
import { existsSync, readdirSync, readFileSync, statSync } from 'node:fs';
import { join, relative } from 'node:path';

const allowed = {
  'packages/contracts': [],
  'packages/ui-theme': ['react', 'lucide-react', '@fontsource'],
  'packages/providers': ['@openheygen/contracts'],
  'packages/studio-core': ['@openheygen/contracts'],
  'apps/web': ['@openheygen/contracts', '@openheygen/providers', '@openheygen/studio-core', '@openheygen/ui-theme', 'react', 'react-dom', 'lucide-react'],
  'apps/runner': ['node'],
};

const problems = [];
for (const root of ['packages', 'apps']) {
  if (!existsSync(root)) continue;
  for (const entry of readdirSync(root)) {
    const dir = `${root}/${entry}`;
    if (statSync(dir).isDirectory() && !(dir in allowed)) problems.push(`${dir}: workspace is not declared in scripts/check-boundaries.mjs`);
  }
}

const files = (d) => !existsSync(d) ? [] : readdirSync(d).flatMap((n) => {
  const p = join(d, n);
  if (statSync(p).isDirectory()) return files(p);
  if (/\.(test|spec)\.[cm]?tsx?$/.test(n)) return [];
  return /\.([cm]?tsx?|[cm]?js|css)$/.test(n) ? [p] : [];
});

const importPattern = /(?:(?:^|[\s;])import\s+(?:type\s+)?(?:[^'"`]*?\s+from\s+)?|import\s*\(\s*|@import\s+)['"]([^'"]+)['"]/gm;

for (const [mod, ok] of Object.entries(allowed)) {
  for (const f of files(join(mod, 'src'))) {
    const src = readFileSync(f, 'utf8');
    for (const m of src.matchAll(importPattern)) {
      const spec = m[1];
      if (spec.startsWith('.')) {
        if (relative(mod, join(f, '..', spec)).startsWith('..')) problems.push(`${f}: reaches outside its module (${spec})`);
        continue;
      }
      if (/^@openheygen\/[^/]+\/.+/.test(spec) && spec !== '@openheygen/ui-theme/theme.css') problems.push(`${f}: deep import ${spec}`);
      if (!ok.some((o) => spec === o || spec.startsWith(`${o}/`) || (o === 'node' && spec.startsWith('node:')) || (o === '@fontsource' && spec.startsWith('@fontsource')))) {
        problems.push(`${f}: ${mod} may not import ${spec}`);
      }
    }
  }
}

// Product, theme and core modules must never name a specific AI vendor or competitor.
const neutral = ['packages/ui-theme/src', 'packages/studio-core/src', 'apps/web/src'];
const vendorPattern = /\b(imagineart|elevenlabs|openai|replicate|kokoro|echomimic)\b|fal\.run|fal-ai/i;
for (const dir of neutral) {
  for (const f of files(dir)) {
    if (vendorPattern.test(readFileSync(f, 'utf8'))) problems.push(`${f}: names a vendor or competitor; use the provider contract or BRAND`);
  }
}

if (problems.length) { console.error(problems.join('\n')); process.exit(1); }
console.log('Module boundaries OK');
