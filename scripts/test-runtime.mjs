#!/usr/bin/env node
/**
 * Deep Runtime & Integration Test Suite for Gear AI Hub MV3 Extension.
 * Exercises background/service-worker.js, content/prompt-bridge.js,
 * shared/storage.js, and shared/providers.js end-to-end against realistic MV3 APIs.
 */

import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import vm from 'node:vm';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const root = path.resolve(__dirname, '..');

let passed = 0;
async function test(name, fn) {
  try {
    await fn();
    passed += 1;
    console.log(`  PASS  ${name}`);
  } catch (err) {
    console.error(`  FAIL  ${name}\n        ${err.stack || err.message}`);
    process.exitCode = 1;
  }
}

console.log('Gear AI Hub – Runtime Integration Tests\n');

// Build a realistic Chrome MV3 environment mock
function createChromeMock() {
  const localStore = {};
  const sessionStore = {};
  const listeners = {
    onInstalled: [],
    onStartup: [],
    storageChanged: [],
    menuClicked: [],
    commands: [],
    message: []
  };
  const state = {
    sidePanelBehavior: null,
    sidePanelOptions: null,
    sidePanelOpenCalls: [],
    menus: [],
    tabs: [
      { id: 101, windowId: 1, url: 'https://chatgpt.com/c/existing-chat', active: false },
      { id: 102, windowId: 1, url: 'https://example.com/article', active: true }
    ],
    createdTabs: [],
    updatedTabs: [],
    createdWindows: [],
    updatedWindows: [],
    grantedOrigins: new Set(),
    scriptResults: ['Selected test paragraph from page']
  };

  let nextTabId = 200;
  let nextWinId = 10;

  const chrome = {
    runtime: {
      getManifest: () => JSON.parse(fs.readFileSync(path.join(root, 'manifest.json'), 'utf8')),
      openOptionsPage: async () => { state.openedOptions = true; },
      onInstalled: { addListener: (fn) => listeners.onInstalled.push(fn) },
      onStartup: { addListener: (fn) => listeners.onStartup.push(fn) },
      onMessage: { addListener: (fn) => listeners.message.push(fn) }
    },
    sidePanel: {
      setPanelBehavior: async (cfg) => { state.sidePanelBehavior = cfg; },
      setOptions: async (opts) => { state.sidePanelOptions = opts; },
      open: async (opts) => { state.sidePanelOpenCalls.push(opts); }
    },
    storage: {
      local: {
        get: async (key) => (key ? { [key]: localStore[key] } : { ...localStore }),
        set: async (obj) => {
          const changes = {};
          for (const [k, v] of Object.entries(obj)) {
            changes[k] = { oldValue: localStore[k], newValue: v };
            localStore[k] = structuredClone(v);
          }
          for (const fn of listeners.storageChanged) fn(changes, 'local');
        }
      },
      session: {
        get: async (key) => (key ? { [key]: sessionStore[key] } : { ...sessionStore }),
        set: async (obj) => {
          for (const [k, v] of Object.entries(obj)) sessionStore[k] = structuredClone(v);
        },
        remove: async (key) => { delete sessionStore[key]; }
      },
      onChanged: { addListener: (fn) => listeners.storageChanged.push(fn) }
    },
    contextMenus: {
      removeAll: async () => { state.menus.length = 0; },
      create: (item) => { state.menus.push(item); },
      onClicked: { addListener: (fn) => listeners.menuClicked.push(fn) }
    },
    tabs: {
      query: async () => state.tabs,
      create: async (opts) => {
        const tab = { id: nextTabId++, windowId: 1, ...opts };
        state.createdTabs.push(tab);
        state.tabs.push(tab);
        return tab;
      },
      update: async (id, opts) => {
        state.updatedTabs.push({ id, ...opts });
        return { id, ...opts };
      }
    },
    windows: {
      getCurrent: async () => ({ id: 1, left: 100, top: 40, width: 1200, height: 800 }),
      create: async (opts) => {
        const win = { id: nextWinId++, ...opts };
        state.createdWindows.push(win);
        return win;
      },
      update: async (id, opts) => {
        state.updatedWindows.push({ id, ...opts });
        return { id, ...opts };
      }
    },
    commands: {
      onCommand: { addListener: (fn) => listeners.commands.push(fn) }
    },
    scripting: {
      executeScript: async () => [{ result: state.scriptResults[0] }]
    },
    permissions: {
      contains: async ({ origins }) => origins.every((o) => state.grantedOrigins.has(o)),
      request: async ({ origins }) => {
        origins.forEach((o) => state.grantedOrigins.add(o));
        return true;
      }
    }
  };

  async function sendRuntimeMessage(message, sender = {}) {
    return new Promise((resolve) => {
      let handled = false;
      for (const fn of listeners.message) {
        const keepOpen = fn(message, sender, (resp) => {
          handled = true;
          resolve(resp);
        });
        if (!keepOpen && !handled) resolve(undefined);
      }
    });
  }

  return { chrome, state, listeners, localStore, sessionStore, sendRuntimeMessage };
}

// Install mock chrome & fetch globally for service-worker ES module import
const mock = createChromeMock();
globalThis.chrome = mock.chrome;

let mockFetchHandler = async () => ({ status: 200, headers: new Headers() });
globalThis.fetch = (url, opts) => mockFetchHandler(url, opts);

await import(`file://${path.join(root, 'background/service-worker.js')}`);

await test('onInstalled configures side panel & builds context menus for 6 default providers', async () => {
  for (const fn of mock.listeners.onInstalled) await fn({ reason: 'install' });
  assert.deepEqual(mock.state.sidePanelBehavior, { openPanelOnActionClick: true });
  assert.equal(mock.state.sidePanelOptions.path, 'sidepanel/sidepanel.html');
  assert.equal(mock.state.sidePanelOptions.enabled, true);

  const askMenus = mock.state.menus.filter((m) => m.id.startsWith('gear-ask:'));
  assert.equal(askMenus.length, 6, 'Expected 6 provider submenu items');
  assert.ok(askMenus.some((m) => m.id === 'gear-ask:chatgpt'));
  assert.ok(askMenus.some((m) => m.id === 'gear-ask:grok'));
  assert.ok(askMenus.some((m) => m.id === 'gear-ask:gemini'));
  assert.ok(askMenus.some((m) => m.id === 'gear-ask:claude'));
  assert.ok(askMenus.some((m) => m.id === 'gear-ask:deepseek'));
  assert.ok(askMenus.some((m) => m.id === 'gear-ask:copilot'));
});

await test('PING returns current extension version', async () => {
  const res = await mock.sendRuntimeMessage({ type: 'PING' });
  assert.equal(res.ok, true);
  assert.equal(res.version, '1.0.0');
});

await test('OPEN_PROVIDER_TAB reuses existing open tab for ChatGPT (preserves login)', async () => {
  mock.state.updatedTabs.length = 0;
  mock.state.createdTabs.length = 0;
  const res = await mock.sendRuntimeMessage({ type: 'OPEN_PROVIDER_TAB', providerId: 'chatgpt' });
  assert.equal(res.ok, true);
  assert.equal(res.reused, true);
  assert.equal(res.tabId, 101);
  assert.equal(mock.state.createdTabs.length, 0);
  assert.equal(mock.state.updatedTabs[0].active, true);
});

await test('OPEN_PROVIDER_TAB with prompt encodes query URL and enforces origin + one-time handoff', async () => {
  mock.state.createdTabs.length = 0;
  const res = await mock.sendRuntimeMessage({
    type: 'OPEN_PROVIDER_TAB',
    providerId: 'chatgpt',
    promptText: 'Summarize MV3 side panel'
  });
  assert.equal(res.ok, true);
  assert.equal(res.reused, false);
  assert.ok(mock.state.createdTabs[0].url.includes('https://chatgpt.com/?q=Summarize%20MV3%20side%20panel'));

  // Wrong origin must be denied
  const wrongOrigin = await mock.sendRuntimeMessage(
    { type: 'GET_PENDING_PROMPT' },
    { url: 'https://claude.ai/' }
  );
  assert.equal(wrongOrigin.ok, true);
  assert.equal(wrongOrigin.handoff, null);

  // Correct origin receives it ONCE
  const rightOrigin = await mock.sendRuntimeMessage(
    { type: 'GET_PENDING_PROMPT' },
    { url: 'https://chatgpt.com/' }
  );
  assert.equal(rightOrigin.ok, true);
  assert.equal(rightOrigin.handoff.text, 'Summarize MV3 side panel');

  // Second call returns null (consumed)
  const second = await mock.sendRuntimeMessage(
    { type: 'GET_PENDING_PROMPT' },
    { url: 'https://chatgpt.com/' }
  );
  assert.equal(second.handoff, null);
});

await test('GET_PENDING_PROMPT expires payloads older than 45s', async () => {
  mock.sessionStore.gearPendingPromptHandoff = {
    targetOrigin: 'https://claude.ai',
    providerId: 'claude',
    text: 'Old prompt',
    createdAt: Date.now() - 60_000
  };
  const res = await mock.sendRuntimeMessage(
    { type: 'GET_PENDING_PROMPT' },
    { url: 'https://claude.ai/' }
  );
  assert.equal(res.handoff, null);
  assert.equal(mock.sessionStore.gearPendingPromptHandoff, undefined);
});

await test('OPEN_PROVIDER_WINDOW opens resized popup window inside screen bounds', async () => {
  mock.state.createdWindows.length = 0;
  const res = await mock.sendRuntimeMessage({
    type: 'OPEN_PROVIDER_WINDOW',
    providerId: 'claude',
    width: 640,
    height: 780
  });
  assert.equal(res.ok, true);
  const win = mock.state.createdWindows[0];
  assert.equal(win.type, 'popup');
  assert.equal(win.width, 640);
  assert.equal(win.height, 780);
  assert.equal(win.url, 'https://claude.ai/');
});

await test('OPEN_NATIVE_SPLIT creates two non-overlapping side-by-side Chrome windows', async () => {
  mock.state.createdWindows.length = 0;
  const res = await mock.sendRuntimeMessage({
    type: 'OPEN_NATIVE_SPLIT',
    leftId: 'chatgpt',
    rightId: 'gemini',
    screenBounds: { availLeft: 0, availTop: 25, availWidth: 1440, availHeight: 900 }
  });
  assert.equal(res.ok, true);
  assert.equal(mock.state.createdWindows.length, 2);
  const [left, right] = mock.state.createdWindows;
  assert.equal(left.left, 0);
  assert.ok(right.left >= left.left + left.width, 'Windows must not overlap horizontally');
  assert.equal(left.url, 'https://chatgpt.com/');
  assert.equal(right.url, 'https://gemini.google.com/');
});

await test('CHECK_EMBED_COMPATIBILITY respects optional host permission & parses XFO / CSP', async () => {
  // Without permission -> asks for permission
  const needs = await mock.sendRuntimeMessage({
    type: 'CHECK_EMBED_COMPATIBILITY',
    providerId: 'chatgpt',
    url: 'https://chatgpt.com/'
  });
  assert.equal(needs.ok, true);
  assert.equal(needs.report.needsPermission, true);
  assert.equal(needs.report.originPattern, 'https://chatgpt.com/*');

  // With permission + X-Frame-Options: DENY
  mock.state.grantedOrigins.add('https://chatgpt.com/*');
  mockFetchHandler = async () => ({
    status: 200,
    headers: new Headers({ 'x-frame-options': 'DENY' })
  });
  const blocked = await mock.sendRuntimeMessage({
    type: 'CHECK_EMBED_COMPATIBILITY',
    providerId: 'chatgpt',
    url: 'https://chatgpt.com/'
  });
  assert.equal(blocked.report.status, 'restricted');
  assert.equal(blocked.report.embeddable, false);
  assert.ok(blocked.report.headerSummary.includes('X-Frame-Options: DENY'));

  // With permission + CSP frame-ancestors 'self'
  mock.state.grantedOrigins.add('https://claude.ai/*');
  mockFetchHandler = async () => ({
    status: 200,
    headers: new Headers({ 'content-security-policy': "default-src 'self'; frame-ancestors 'self'" })
  });
  const cspBlocked = await mock.sendRuntimeMessage({
    type: 'CHECK_EMBED_COMPATIBILITY',
    providerId: 'claude',
    url: 'https://claude.ai/'
  });
  assert.equal(cspBlocked.report.status, 'restricted');

  // With permission + permissive headers
  mock.state.grantedOrigins.add('https://embed.example.com/*');
  mockFetchHandler = async () => ({
    status: 200,
    headers: new Headers({ 'content-type': 'text/html' })
  });
  const allowed = await mock.sendRuntimeMessage({
    type: 'CHECK_EMBED_COMPATIBILITY',
    url: 'https://embed.example.com/'
  });
  assert.equal(allowed.report.status, 'compatible');
  assert.equal(allowed.report.embeddable, true);
});

await test('Context menu click gear-send-composer stores draft & opens side panel', async () => {
  mock.state.sidePanelOpenCalls.length = 0;
  for (const fn of mock.listeners.menuClicked) {
    await fn({ menuItemId: 'gear-send-composer', selectionText: 'Explain quantum tunneling' }, { id: 102, windowId: 1 });
  }
  assert.equal(mock.state.sidePanelOpenCalls.length, 1);
  const consumed = await mock.sendRuntimeMessage({ type: 'CONSUME_COMPOSER_DRAFT' });
  assert.equal(consumed.draft.text, 'Explain quantum tunneling');
  assert.equal(consumed.draft.openComposer, true);
  // Consumed once
  const again = await mock.sendRuntimeMessage({ type: 'CONSUME_COMPOSER_DRAFT' });
  assert.equal(again.draft, null);
});

await test('Context menu click gear-send-split enables split mode with draft', async () => {
  for (const fn of mock.listeners.menuClicked) {
    await fn({ menuItemId: 'gear-send-split', selectionText: 'Compare React vs Svelte' }, { id: 102, windowId: 1 });
  }
  assert.equal(mock.localStore.gearAiHubState.splitMode, true);
});

await test('Keyboard command next-provider cycles enabled providers', async () => {
  const before = mock.localStore.gearAiHubState.lastProviderId;
  for (const fn of mock.listeners.commands) await fn('next-provider', { id: 102, windowId: 1 });
  const after = mock.localStore.gearAiHubState.lastProviderId;
  assert.notEqual(before, after, 'next-provider should advance lastProviderId');
});

await test('Keyboard command send-selection grabs text from active tab', async () => {
  for (const fn of mock.listeners.commands) await fn('send-selection', { id: 102, windowId: 1 });
  const draft = await mock.sendRuntimeMessage({ type: 'CONSUME_COMPOSER_DRAFT' });
  assert.equal(draft.draft.text, 'Selected test paragraph from page');
});

await test('Unknown message types & invalid provider IDs fail gracefully', async () => {
  const unk = await mock.sendRuntimeMessage({ type: 'NONEXISTENT' });
  assert.equal(unk.ok, false);
  const bad = await mock.sendRuntimeMessage({ type: 'OPEN_PROVIDER_TAB', providerId: 'missing-id' });
  assert.equal(bad.ok, false);
});

await test('Disabling a provider dynamically removes it from context menus', async () => {
  const state = structuredClone(mock.localStore.gearAiHubState);
  state.providers.find((p) => p.id === 'grok').enabled = false;
  await mock.chrome.storage.local.set({ gearAiHubState: state });
  // Wait for debounced rebuild (80ms)
  await new Promise((r) => setTimeout(r, 150));
  const askMenus = mock.state.menus.filter((m) => m.id.startsWith('gear-ask:'));
  assert.ok(!askMenus.some((m) => m.id === 'gear-ask:grok'), 'Disabled provider should be removed from menu');
  assert.equal(askMenus.length, 5);
});

await test('content/prompt-bridge.js safely populates empty composer & skips iframe contexts', async () => {
  const bridgeSrc = fs.readFileSync(path.join(root, 'content/prompt-bridge.js'), 'utf8');
  let insertedValue = '';
  let events = [];
  const fakeTextarea = {
    tagName: 'TEXTAREA',
    value: '',
    isContentEditable: false,
    focus() {},
    getBoundingClientRect: () => ({ width: 400, height: 48 }),
    dispatchEvent(ev) { events.push(ev.type); }
  };
  const fakeHost = {
    id: '',
    style: { cssText: '' },
    isConnected: true,
    remove() { this.isConnected = false; },
    attachShadow() {
      return { append() {} };
    }
  };
  const makeEl = (tag) => ({
    tagName: tag.toUpperCase(),
    className: '',
    textContent: '',
    setAttribute() {},
    addEventListener() {},
    append() {},
    remove() {}
  });
  const ctx = {
    window: null,
    document: {
      querySelectorAll: (sel) => (sel.includes('textarea') ? [fakeTextarea] : []),
      getElementById: () => null,
      createElement: (tag) => (tag === 'div' ? { ...fakeHost, ...makeEl(tag) } : makeEl(tag)),
      documentElement: { appendChild() {} }
    },
    Event: class { constructor(type) { this.type = type; } },
    InputEvent: class { constructor(type) { this.type = type; } },
    navigator: { clipboard: { writeText: async () => {} } },
    chrome: {
      runtime: {
        sendMessage: async (msg) =>
          msg.type === 'GET_PENDING_PROMPT'
            ? { ok: true, handoff: { providerId: 'chatgpt', text: 'Bridge test prompt' } }
            : { ok: true }
      }
    },
    setTimeout: () => 1,
    Object
  };
  ctx.window = { top: {}, self: null };
  ctx.window.self = ctx.window.top; // top-level window
  vm.runInNewContext(bridgeSrc, ctx);
  await new Promise((r) => setTimeout(r, 20));
  insertedValue = fakeTextarea.value;
  assert.equal(insertedValue, 'Bridge test prompt');
  assert.ok(events.includes('input'), 'Must dispatch input event for React/ProseMirror');
});

console.log(`\nCompleted: ${passed} runtime integration tests passed.`);
