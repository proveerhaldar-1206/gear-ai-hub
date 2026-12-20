#!/usr/bin/env node
/**
 * Comprehensive static & logic validation suite for Gear AI Hub MV3 Extension.
 */

import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { execFileSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const root = path.resolve(__dirname, '..');

let passed = 0;
function test(name, fn) {
  try {
    fn();
    passed += 1;
    console.log(`  PASS  ${name}`);
  } catch (err) {
    console.error(`  FAIL  ${name}\n        ${err.message}`);
    process.exitCode = 1;
  }
}

console.log('Gear AI Hub – Validation Suite\n');

// 1. Manifest V3 structure & security audit
const manifestPath = path.join(root, 'manifest.json');
const manifest = JSON.parse(fs.readFileSync(manifestPath, 'utf8'));

test('manifest_version is 3', () => {
  assert.equal(manifest.manifest_version, 3);
});

test('manifest text fields satisfy Chrome Web Store length limits', () => {
  assert.ok(manifest.name && manifest.name.length <= 75, `name exceeds 75 chars (${manifest.name?.length})`);
  assert.ok(
    !manifest.short_name || manifest.short_name.length <= 12,
    `short_name exceeds 12 chars (${manifest.short_name?.length})`
  );
  assert.ok(
    manifest.description && manifest.description.length <= 132,
    `description exceeds 132 chars (${manifest.description?.length})`
  );
});

test('required files referenced by manifest exist', () => {
  const paths = [
    manifest.side_panel?.default_path,
    manifest.options_page,
    manifest.background?.service_worker,
    ...Object.values(manifest.icons || {}),
    ...Object.values(manifest.action?.default_icon || {}),
    ...(manifest.content_scripts || []).flatMap((cs) => cs.js || [])
  ].filter(Boolean);

  for (const rel of paths) {
    assert.ok(fs.existsSync(path.join(root, rel)), `Missing file: ${rel}`);
  }
});

test('permissions are minimal and avoid <all_urls> / cookies / webRequest', () => {
  const perms = manifest.permissions || [];
  assert.ok(perms.includes('sidePanel'));
  assert.ok(perms.includes('storage'));
  assert.ok(perms.includes('contextMenus'));
  assert.ok(!perms.includes('cookies'), 'Must never request cookies permission');
  assert.ok(!perms.includes('webRequest'), 'Must never request webRequest');
  assert.ok(!perms.includes('declarativeNetRequest'), 'Must never strip security headers');
  assert.ok(!perms.includes('<all_urls>'), 'Must not request <all_urls>');
  const csMatches = (manifest.content_scripts || []).flatMap((c) => c.matches || []);
  assert.ok(!csMatches.includes('<all_urls>'), 'Content scripts must stay scoped to official AI origins');
  assert.equal(csMatches.length, 6, 'Content script should match the 6 default AI providers');
});

test('icons have exact PNG signatures and non-zero dimensions', () => {
  const expected = [16, 32, 48, 128];
  for (const sz of expected) {
    const buf = fs.readFileSync(path.join(root, 'icons', `icon${sz}.png`));
    assert.deepEqual([...buf.subarray(0, 8)], [137, 80, 78, 71, 13, 10, 26, 10]);
    assert.equal(buf.readUInt32BE(16), sz, `icon${sz}.png width`);
    assert.equal(buf.readUInt32BE(20), sz, `icon${sz}.png height`);
  }
});

test('no suspicious header-stripping or cookie-reading APIs in source', () => {
  const scanDirs = ['background', 'content', 'shared', 'sidepanel', 'options'];
  const forbidden = [
    /chrome\.cookies/,
    /document\.cookie/,
    /declarativeNetRequest/,
    /x-frame-options.*remove/i,
    /eval\(/,
    /new Function\(/
  ];
  for (const d of scanDirs) {
    for (const file of fs.readdirSync(path.join(root, d))) {
      if (!file.endsWith('.js')) continue;
      const content = fs.readFileSync(path.join(root, d, file), 'utf8');
      for (const rx of forbidden) {
        assert.ok(!rx.test(content), `Forbidden pattern ${rx} in ${d}/${file}`);
      }
    }
  }
});

test('no remote external font/script URLs in HTML/CSS', () => {
  const files = [
    'sidepanel/sidepanel.html',
    'sidepanel/sidepanel.css',
    'options/options.html',
    'options/options.css',
    'shared/theme.css'
  ];
  for (const rel of files) {
    const content = fs.readFileSync(path.join(root, rel), 'utf8');
    assert.ok(!/https?:\/\/fonts\.googleapis\.com/i.test(content), `Remote font in ${rel}`);
    assert.ok(!/<script[^>]+src="https?:/i.test(content), `Remote script in ${rel}`);
  }
});

test('commands count <= 4 suggested_key entries (Chrome MV3 limit)', () => {
  const withKey = Object.entries(manifest.commands || {}).filter(([, v]) => v.suggested_key);
  assert.ok(withKey.length <= 4, `Too many suggested_key commands: ${withKey.length}`);
});

// 2. JavaScript syntax check via node --check
const jsFiles = [
  'background/service-worker.js',
  'content/prompt-bridge.js',
  'shared/providers.js',
  'shared/icons.js',
  'shared/storage.js',
  'sidepanel/sidepanel.js',
  'options/options.js'
];

for (const rel of jsFiles) {
  test(`syntax valid: ${rel}`, () => {
    execFileSync(process.execPath, ['--check', path.join(root, rel)]);
  });
}

// 3. Unit tests for shared/providers.js and shared/storage.js pure helpers
const providersMod = await import(`file://${path.join(root, 'shared/providers.js')}`);
const storageMod = await import(`file://${path.join(root, 'shared/storage.js')}`);

test('default providers include all 6 required official AI services', () => {
  const ids = providersMod.DEFAULT_PROVIDERS.map((p) => p.id);
  for (const req of ['chatgpt', 'grok', 'gemini', 'claude', 'deepseek', 'copilot']) {
    assert.ok(ids.includes(req), `Missing default provider: ${req}`);
  }
  assert.equal(providersMod.DEFAULT_PROVIDERS.length, 6);
  for (const p of providersMod.DEFAULT_PROVIDERS) {
    assert.ok(p.url.startsWith('https://'), `${p.id} must use https://`);
    assert.equal(p.embedStatus, 'restricted');
    assert.ok(providersMod.PROVIDER_SVG_MAP[p.iconKey], `Missing SVG icon for ${p.id}`);
  }
});

test('normalizeUrl validates and normalizes URLs safely', () => {
  assert.equal(providersMod.normalizeUrl('perplexity.ai').url, 'https://perplexity.ai/');
  assert.equal(providersMod.normalizeUrl('https://example.com/chat').origin, 'https://example.com');
  assert.equal(providersMod.normalizeUrl('javascript:alert(1)'), null);
  assert.equal(providersMod.normalizeUrl('data:text/html,hi'), null);
  assert.equal(providersMod.normalizeUrl(''), null);
});

test('buildPromptUrl encodes prompt query safely', () => {
  const chatgpt = providersMod.DEFAULT_PROVIDERS.find((p) => p.id === 'chatgpt');
  const url = providersMod.buildPromptUrl(chatgpt, 'hello world & more?');
  assert.equal(url, 'https://chatgpt.com/?q=hello%20world%20%26%20more%3F');
});

test('escapeHtml neutralizes XSS vectors', () => {
  assert.equal(
    providersMod.escapeHtml(`<script>"a"&'b'</script>`),
    '&lt;script&gt;&quot;a&quot;&amp;&#39;b&#39;&lt;/script&gt;'
  );
});

test('normalizeState preserves custom providers and fills missing defaults', () => {
  const partial = {
    lastProviderId: 'custom-px',
    providers: [
      { id: 'claude', name: 'Claude', url: 'https://claude.ai/', enabled: false, order: 0 },
      { id: 'custom-px', name: 'Perplexity', url: 'https://www.perplexity.ai/', enabled: true, order: 1 }
    ],
    preferences: { theme: 'light' }
  };
  const norm = storageMod.normalizeState(partial);
  assert.equal(norm.preferences.theme, 'light');
  assert.equal(norm.preferences.reuseExistingTab, true);
  assert.equal(norm.lastProviderId, 'custom-px');
  assert.equal(norm.providers.length, 7);
  assert.equal(norm.providers.find((p) => p.id === 'claude').enabled, false);
  assert.equal(norm.providers.find((p) => p.id === 'custom-px').isDefault, false);
});

test('formatPromptWithTemplate applies built-in and custom templates', () => {
  const state = storageMod.buildDefaultState();
  state.preferences.promptTemplateId = 'summarize';
  assert.ok(storageMod.formatPromptWithTemplate(state, 'Test paragraph').includes('Summarize the key points'));
  state.preferences.promptTemplateId = 'custom';
  state.preferences.customPromptTemplate = 'TLDR: {{text}}!';
  assert.equal(storageMod.formatPromptWithTemplate(state, 'Hello'), 'TLDR: Hello!');
});

test('content_scripts matches align strictly with default provider origins', () => {
  const csMatches = manifest.content_scripts[0].matches;
  for (const p of providersMod.DEFAULT_PROVIDERS) {
    assert.ok(csMatches.includes(`${p.origin}/*`), `Missing content script match for ${p.origin}`);
  }
});

console.log(`\nCompleted: ${passed} checks passed.`);
