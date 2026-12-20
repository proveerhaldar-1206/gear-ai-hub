/**
 * Gear AI Hub – Manifest V3 Background Service Worker
 *
 * Responsibilities:
 * - Configure Chrome Side Panel behavior (open on action click, global persistence)
 * - Build and dynamically sync context menus when providers change
 * - Handle keyboard shortcut commands
 * - Launch/reuse official AI tabs & companion windows preserving existing browser auth
 * - Launch Native Split-Screen comparison windows side-by-side
 * - Coordinate one-time, expiring local prompt handoffs to content/prompt-bridge.js
 * - Optional read-only HTTP header compatibility check (only after user grants host permission)
 *
 * Privacy guarantee:
 * - Never strips security headers (X-Frame-Options / CSP)
 * - Never reads passwords, authentication cookies, or chat histories
 * - Zero external telemetry or servers
 */

import { buildPromptUrl, normalizeUrl } from '../shared/providers.js';
import {
  STORAGE_KEY,
  formatPromptWithTemplate,
  getEnabledProviders,
  loadState,
  saveState,
  updateState
} from '../shared/storage.js';

const PENDING_HANDOFF_KEY = 'gearPendingPromptHandoff';
const DRAFT_COMPOSER_KEY = 'gearPendingComposerDraft';
const HANDOFF_TTL_MS = 45_000;

let menuRebuildTimer = null;

function scheduleContextMenuRebuild() {
  clearTimeout(menuRebuildTimer);
  menuRebuildTimer = setTimeout(() => {
    rebuildContextMenus().catch((err) => {
      console.warn('[Gear AI Hub] Context menu rebuild error:', err);
    });
  }, 80);
}

async function rebuildContextMenus() {
  const state = await loadState();
  await chrome.contextMenus.removeAll();

  if (!state.preferences?.contextMenuEnabled) {
    return;
  }

  const enabled = getEnabledProviders(state);

  chrome.contextMenus.create({
    id: 'gear-open-hub',
    title: 'Open Gear AI Hub Side Panel',
    contexts: ['page', 'frame', 'link']
  });

  chrome.contextMenus.create({
    id: 'gear-selection-root',
    title: 'Ask Gear AI Hub: "%s"',
    contexts: ['selection']
  });

  chrome.contextMenus.create({
    id: 'gear-send-composer',
    parentId: 'gear-selection-root',
    title: 'Open in Hub Prompt Composer',
    contexts: ['selection']
  });

  chrome.contextMenus.create({
    id: 'gear-send-split',
    parentId: 'gear-selection-root',
    title: 'Compare in 2 Providers (Split)',
    contexts: ['selection']
  });

  if (enabled.length > 0) {
    chrome.contextMenus.create({
      id: 'gear-sel-sep',
      parentId: 'gear-selection-root',
      type: 'separator',
      contexts: ['selection']
    });

    for (const provider of enabled.slice(0, 12)) {
      chrome.contextMenus.create({
        id: `gear-ask:${provider.id}`,
        parentId: 'gear-selection-root',
        title: `Ask ${provider.name}`,
        contexts: ['selection']
      });
    }
  }
}

async function ensureSidePanelBehavior() {
  try {
    await chrome.sidePanel.setPanelBehavior({ openPanelOnActionClick: true });
    await chrome.sidePanel.setOptions({
      path: 'sidepanel/sidepanel.html',
      enabled: true
    });
  } catch (err) {
    console.warn('[Gear AI Hub] Side panel setup warning:', err);
  }
}

chrome.runtime.onInstalled.addListener(async (details) => {
  await ensureSidePanelBehavior();
  const state = await loadState();
  if (details.reason === 'install') {
    await saveState(state);
  }
  await rebuildContextMenus();
});

chrome.runtime.onStartup.addListener(async () => {
  await ensureSidePanelBehavior();
  await rebuildContextMenus();
});

chrome.storage.onChanged.addListener((changes, areaName) => {
  if (areaName === 'local' && changes[STORAGE_KEY]) {
    scheduleContextMenuRebuild();
  }
});

// Helper: store a short-lived local prompt handoff in session storage
async function setPendingHandoff(targetOrigin, providerId, promptText) {
  if (!promptText || !targetOrigin) return;
  await chrome.storage.session.set({
    [PENDING_HANDOFF_KEY]: {
      targetOrigin,
      providerId,
      text: promptText,
      createdAt: Date.now()
    }
  });
}

async function consumePendingHandoff(senderOrigin) {
  const result = await chrome.storage.session.get(PENDING_HANDOFF_KEY);
  const payload = result[PENDING_HANDOFF_KEY];
  if (!payload) return null;

  const expired = Date.now() - (payload.createdAt || 0) > HANDOFF_TTL_MS;
  if (expired) {
    await chrome.storage.session.remove(PENDING_HANDOFF_KEY);
    return null;
  }

  if (payload.targetOrigin !== senderOrigin) {
    return null;
  }

  // Consume once so prompts never leak across reloads
  await chrome.storage.session.remove(PENDING_HANDOFF_KEY);
  return {
    providerId: payload.providerId,
    text: payload.text
  };
}

// Helper: open or reuse an existing browser tab for a provider (preserves existing logins)
async function openProviderInTab(provider, options = {}) {
  const state = await loadState();
  const promptText = options.promptText || '';
  const forceNew = Boolean(options.forceNew);
  const targetUrl = promptText ? buildPromptUrl(provider, promptText) : provider.url;
  const parsed = normalizeUrl(targetUrl);
  if (!parsed) throw new Error('Invalid provider URL.');

  if (promptText) {
    await setPendingHandoff(parsed.origin, provider.id, promptText);
  }

  const reuse = !forceNew && state.preferences?.reuseExistingTab !== false && !promptText;
  if (reuse) {
    try {
      const existingTabs = await chrome.tabs.query({});
      const match = existingTabs.find((tab) => {
        if (!tab.url) return false;
        try {
          return new URL(tab.url).origin === parsed.origin;
        } catch {
          return false;
        }
      });
      if (match && match.id !== undefined) {
        await chrome.tabs.update(match.id, { active: true });
        if (match.windowId !== undefined) {
          await chrome.windows.update(match.windowId, { focused: true });
        }
        return { tabId: match.id, reused: true, url: match.url };
      }
    } catch (err) {
      console.warn('[Gear AI Hub] Existing tab lookup fallback:', err);
    }
  }

  const created = await chrome.tabs.create({ url: parsed.url, active: true });

  // If reusing an already-open tab isn't requested and we have a prompt, prompt-bridge handles insertion on load.
  return { tabId: created.id, reused: false, url: parsed.url };
}

// Helper: open a provider in a dedicated resizable companion popup window
async function openProviderInCompanionWindow(provider, options = {}) {
  const state = await loadState();
  const promptText = options.promptText || '';
  const width = Math.max(360, Math.min(1400, Number(options.width || state.preferences?.companionWindowWidth || 520)));
  const height = Math.max(460, Math.min(1200, Number(options.height || 820)));
  const targetUrl = promptText ? buildPromptUrl(provider, promptText) : provider.url;
  const parsed = normalizeUrl(targetUrl);
  if (!parsed) throw new Error('Invalid provider URL.');

  if (promptText) {
    await setPendingHandoff(parsed.origin, provider.id, promptText);
  }

  const currentWin = await chrome.windows.getCurrent().catch(() => null);
  let left;
  let top;
  if (currentWin && typeof currentWin.left === 'number' && typeof currentWin.width === 'number') {
    left = Math.max(0, currentWin.left + currentWin.width - width - 16);
    top = Math.max(24, (currentWin.top || 40) + 40);
  }

  const createData = {
    url: parsed.url,
    type: 'popup',
    width,
    height,
    focused: true
  };
  if (typeof left === 'number') createData.left = left;
  if (typeof top === 'number') createData.top = top;

  const win = await chrome.windows.create(createData);
  return { windowId: win.id, url: parsed.url };
}

// Helper: open two providers side-by-side in native Chrome windows (works even for frame-restricted AIs!)
async function openNativeSplitWindows(leftProvider, rightProvider, options = {}) {
  const promptText = options.promptText || '';
  const screenBounds = options.screenBounds || {};
  const availLeft = Number.isFinite(screenBounds.availLeft) ? screenBounds.availLeft : 0;
  const availTop = Number.isFinite(screenBounds.availTop) ? screenBounds.availTop : 28;
  const availWidth = Number.isFinite(screenBounds.availWidth) && screenBounds.availWidth >= 700
    ? screenBounds.availWidth
    : 1280;
  const availHeight = Number.isFinite(screenBounds.availHeight) && screenBounds.availHeight >= 480
    ? screenBounds.availHeight
    : 820;

  const gap = 8;
  const halfWidth = Math.max(380, Math.floor((availWidth - gap) / 2));
  const winHeight = Math.max(500, availHeight - 16);

  const leftUrl = promptText ? buildPromptUrl(leftProvider, promptText) : leftProvider.url;
  const rightUrl = promptText ? buildPromptUrl(rightProvider, promptText) : rightProvider.url;
  const leftParsed = normalizeUrl(leftUrl);
  const rightParsed = normalizeUrl(rightUrl);
  if (!leftParsed || !rightParsed) {
    throw new Error('One or both provider URLs are invalid.');
  }

  const [leftWin, rightWin] = await Promise.all([
    chrome.windows.create({
      url: leftParsed.url,
      type: 'normal',
      left: availLeft,
      top: availTop,
      width: halfWidth,
      height: winHeight,
      focused: false
    }),
    chrome.windows.create({
      url: rightParsed.url,
      type: 'normal',
      left: availLeft + halfWidth + gap,
      top: availTop,
      width: halfWidth,
      height: winHeight,
      focused: true
    })
  ]);

  if (promptText) {
    // Store handoff for the right window origin (last focused); user also has clipboard copy
    await setPendingHandoff(rightParsed.origin, rightProvider.id, promptText);
  }

  return {
    leftWindowId: leftWin?.id,
    rightWindowId: rightWin?.id
  };
}

// Helper: safely copy text using active tab if possible (or fallback via session draft for sidepanel)
async function storeComposerDraft(text, providerId = null, openComposer = true) {
  await chrome.storage.session.set({
    [DRAFT_COMPOSER_KEY]: {
      text: String(text || ''),
      providerId,
      openComposer,
      createdAt: Date.now()
    }
  });
}

async function openSidePanelSafely(tab) {
  try {
    if (tab?.windowId !== undefined) {
      await chrome.sidePanel.open({ windowId: tab.windowId });
      return true;
    }
    const [active] = await chrome.tabs.query({ active: true, currentWindow: true });
    if (active?.windowId !== undefined) {
      await chrome.sidePanel.open({ windowId: active.windowId });
      return true;
    }
  } catch (err) {
    console.warn('[Gear AI Hub] Could not programmatically open side panel:', err.message);
  }
  return false;
}

// Context menu click handler
chrome.contextMenus.onClicked.addListener(async (info, tab) => {
  const state = await loadState();
  const menuId = String(info.menuItemId || '');

  if (menuId === 'gear-open-hub') {
    await openSidePanelSafely(tab);
    return;
  }

  const selectionText = (info.selectionText || '').trim();
  if (!selectionText) return;

  const formatted = formatPromptWithTemplate(state, selectionText);

  if (menuId === 'gear-send-composer') {
    await storeComposerDraft(formatted, state.lastProviderId, true);
    await updateState((s) => {
      s.preferences.composerOpen = true;
      return s;
    });
    await openSidePanelSafely(tab);
    return;
  }

  if (menuId === 'gear-send-split') {
    await storeComposerDraft(formatted, state.splitLeftId, true);
    await updateState((s) => {
      s.splitMode = true;
      s.preferences.composerOpen = true;
      return s;
    });
    await openSidePanelSafely(tab);
    return;
  }

  if (menuId.startsWith('gear-ask:')) {
    const providerId = menuId.slice('gear-ask:'.length);
    const provider = state.providers.find((p) => p.id === providerId);
    if (!provider) return;

    await updateState((s) => {
      s.lastProviderId = provider.id;
      return s;
    });
    await storeComposerDraft(formatted, provider.id, false);
    await openProviderInTab(provider, { promptText: formatted, forceNew: false });
  }
});

// Keyboard command handler
chrome.commands.onCommand.addListener(async (command, tab) => {
  const state = await loadState();
  const enabled = getEnabledProviders(state);

  if (command === 'next-provider' && enabled.length > 0) {
    const idx = enabled.findIndex((p) => p.id === state.lastProviderId);
    const next = enabled[(idx + 1) % enabled.length];
    await updateState((s) => {
      s.lastProviderId = next.id;
      return s;
    });
    return;
  }

  if (command === 'toggle-split-mode') {
    await updateState((s) => {
      s.splitMode = !s.splitMode;
      return s;
    });
    await openSidePanelSafely(tab);
    return;
  }

  if (command === 'send-selection') {
    let selected = '';
    if (tab?.id !== undefined) {
      selected = await grabSelectionFromTab(tab.id).catch(() => '');
    }
    if (selected) {
      const formatted = formatPromptWithTemplate(state, selected);
      await storeComposerDraft(formatted, state.lastProviderId, true);
      await updateState((s) => {
        s.preferences.composerOpen = true;
        return s;
      });
    }
    await openSidePanelSafely(tab);
  }
});

async function grabSelectionFromTab(tabId) {
  let targetTabId = tabId;
  if (targetTabId === undefined) {
    const [activeTab] = await chrome.tabs.query({ active: true, currentWindow: true });
    targetTabId = activeTab?.id;
  }
  if (targetTabId === undefined) return '';

  const results = await chrome.scripting.executeScript({
    target: { tabId: targetTabId },
    func: () => {
      const sel = window.getSelection();
      return sel ? sel.toString().trim() : '';
    }
  });
  return results?.[0]?.result || '';
}

// Optional, user-initiated read-only compatibility probe for X-Frame-Options / CSP frame-ancestors
async function checkEmbedCompatibility(rawUrl) {
  const parsed = normalizeUrl(rawUrl);
  if (!parsed) {
    return { status: 'unknown', headerSummary: 'Invalid URL', embeddable: false, checkedAt: Date.now() };
  }

  const originPattern = `${parsed.origin}/*`;
  const hasPermission = await chrome.permissions.contains({ origins: [originPattern] });
  if (!hasPermission) {
    return {
      needsPermission: true,
      originPattern,
      status: 'unknown',
      headerSummary: 'Grant temporary read-only permission for this origin to inspect framing headers.',
      checkedAt: Date.now()
    };
  }

  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), 7000);
  try {
    let resp;
    try {
      resp = await fetch(parsed.url, {
        method: 'HEAD',
        redirect: 'follow',
        credentials: 'omit',
        signal: controller.signal
      });
      if (resp.status === 405 || resp.status === 403 || resp.status === 501) {
        resp = await fetch(parsed.url, {
          method: 'GET',
          redirect: 'follow',
          credentials: 'omit',
          signal: controller.signal
        });
      }
    } catch {
      resp = await fetch(parsed.url, {
        method: 'GET',
        redirect: 'follow',
        credentials: 'omit',
        signal: controller.signal
      });
    }

    const xfo = (resp.headers.get('x-frame-options') || '').trim();
    const csp = (resp.headers.get('content-security-policy') || '').trim();
    const faMatch = csp.match(/frame-ancestors\s+([^;]+)/i);
    const frameAncestors = faMatch ? faMatch[1].trim() : '';

    let blocked = false;
    const reasons = [];

    if (xfo && /^(deny|sameorigin|allow-from)/i.test(xfo)) {
      blocked = true;
      reasons.push(`X-Frame-Options: ${xfo}`);
    }

    if (frameAncestors) {
      const normalized = frameAncestors.toLowerCase();
      if (
        normalized === "'none'" ||
        normalized === "'self'" ||
        (!normalized.includes('*') && !normalized.includes('chrome-extension:'))
      ) {
        blocked = true;
      }
      reasons.push(`CSP frame-ancestors: ${frameAncestors}`);
    }

    return {
      status: blocked ? 'restricted' : 'compatible',
      embeddable: !blocked,
      httpStatus: resp.status,
      xFrameOptions: xfo || null,
      frameAncestors: frameAncestors || null,
      headerSummary: reasons.length > 0
        ? reasons.join(' · ')
        : `HTTP ${resp.status}: No restrictive X-Frame-Options or CSP frame-ancestors header detected (site may still block via JS or auth cookies).`,
      checkedAt: Date.now()
    };
  } catch (err) {
    return {
      status: 'unknown',
      embeddable: false,
      headerSummary: `Could not reach ${parsed.hostname}: ${err.name === 'AbortError' ? 'Request timed out' : err.message}`,
      checkedAt: Date.now()
    };
  } finally {
    clearTimeout(timeout);
  }
}

// Runtime message router
chrome.runtime.onMessage.addListener((message, sender, sendResponse) => {
  if (!message || typeof message.type !== 'string') return false;

  (async () => {
    switch (message.type) {
      case 'GET_PENDING_PROMPT': {
        let senderOrigin = '';
        try {
          senderOrigin = sender?.url ? new URL(sender.url).origin : '';
        } catch {
          senderOrigin = '';
        }
        const handoff = await consumePendingHandoff(senderOrigin);
        return { ok: true, handoff };
      }

      case 'CONSUME_COMPOSER_DRAFT': {
        const res = await chrome.storage.session.get(DRAFT_COMPOSER_KEY);
        const draft = res[DRAFT_COMPOSER_KEY] || null;
        if (draft) {
          await chrome.storage.session.remove(DRAFT_COMPOSER_KEY);
        }
        return { ok: true, draft };
      }

      case 'OPEN_PROVIDER_TAB': {
        const state = await loadState();
        const provider = state.providers.find((p) => p.id === message.providerId);
        if (!provider) return { ok: false, error: 'Provider not found.' };
        const result = await openProviderInTab(provider, {
          promptText: message.promptText || '',
          forceNew: Boolean(message.forceNew)
        });
        return { ok: true, ...result };
      }

      case 'OPEN_PROVIDER_WINDOW': {
        const state = await loadState();
        const provider = state.providers.find((p) => p.id === message.providerId);
        if (!provider) return { ok: false, error: 'Provider not found.' };
        const result = await openProviderInCompanionWindow(provider, {
          promptText: message.promptText || '',
          width: message.width,
          height: message.height
        });
        return { ok: true, ...result };
      }

      case 'OPEN_NATIVE_SPLIT': {
        const state = await loadState();
        const left = state.providers.find((p) => p.id === message.leftId);
        const right = state.providers.find((p) => p.id === message.rightId);
        if (!left || !right) return { ok: false, error: 'Select two valid providers.' };
        const result = await openNativeSplitWindows(left, right, {
          promptText: message.promptText || '',
          screenBounds: message.screenBounds
        });
        return { ok: true, ...result };
      }

      case 'GRAB_PAGE_SELECTION': {
        const text = await grabSelectionFromTab(message.tabId);
        return { ok: true, text };
      }

      case 'CHECK_EMBED_COMPATIBILITY': {
        const report = await checkEmbedCompatibility(message.url);
        if (message.providerId && !report.needsPermission) {
          await updateState((s) => {
            s.compatibilityCache[message.providerId] = {
              status: report.status,
              headerSummary: report.headerSummary,
              checkedAt: report.checkedAt
            };
            const target = s.providers.find((p) => p.id === message.providerId);
            if (target && (report.status === 'restricted' || report.status === 'compatible')) {
              target.embedStatus = report.status;
              target.embedNote = report.headerSummary;
            }
            return s;
          });
        }
        return { ok: true, report };
      }

      case 'OPEN_OPTIONS_PAGE': {
        await chrome.runtime.openOptionsPage();
        return { ok: true };
      }

      case 'REBUILD_MENUS': {
        await rebuildContextMenus();
        return { ok: true };
      }

      case 'PING': {
        return { ok: true, version: chrome.runtime.getManifest().version };
      }

      default:
        return { ok: false, error: `Unknown message type: ${message.type}` };
    }
  })()
    .then((response) => sendResponse(response))
    .catch((err) => {
      console.error('[Gear AI Hub] Message error:', message.type, err);
      sendResponse({ ok: false, error: err?.message || String(err) });
    });

  return true;
});
