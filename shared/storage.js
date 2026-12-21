/**
 * Local-only Chrome Storage layer for Gear AI Hub.
 * No remote servers, no cookies, no passwords, no conversation collection.
 */

import { DEFAULT_PROVIDERS, DEFAULT_PROMPT_TEMPLATES } from './providers.js';

export const STORAGE_KEY = 'gearAiHubState';
export const SCHEMA_VERSION = 1;

export const DEFAULT_PREFERENCES = {
  theme: 'dark', // 'dark' | 'light' | 'system'
  navCollapsed: false,
  workspaceWidthMode: 'full', // 'compact' | 'standard' | 'full' | 'custom'
  workspaceCustomWidth: 460, // px for custom inner max-width
  companionWindowWidth: 520, // px for dedicated popup window
  reuseExistingTab: true,
  singleClickOpenTab: true,
  contextMenuEnabled: true,
  promptTemplateId: 'raw',
  customPromptTemplate: '{{text}}',
  autoCopyOnSend: true,
  showCompatibilityTips: true,
  embedAttemptByDefault: false,
  splitLayout: 'auto', // 'auto' | 'horizontal' | 'vertical'
  splitRatio: 50, // percentage 25..75
  composerOpen: false
};

export function buildDefaultState() {
  return {
    schemaVersion: SCHEMA_VERSION,
    providers: structuredClone(DEFAULT_PROVIDERS),
    promptTemplates: structuredClone(DEFAULT_PROMPT_TEMPLATES),
    lastProviderId: 'chatgpt',
    splitMode: false,
    splitLeftId: 'chatgpt',
    splitRightId: 'claude',
    preferences: { ...DEFAULT_PREFERENCES },
    compatibilityCache: {} // { [providerId]: { status, headerSummary, checkedAt } }
  };
}

function mergeProviders(storedProviders) {
  if (!Array.isArray(storedProviders) || storedProviders.length === 0) {
    return structuredClone(DEFAULT_PROVIDERS);
  }
  const byId = new Map();
  for (const p of storedProviders) {
    if (p && typeof p.id === 'string' && typeof p.url === 'string') {
      byId.set(p.id, p);
    }
  }
  // Ensure every default provider exists (if not intentionally removed; defaults can only be disabled)
  const merged = [];
  for (const def of DEFAULT_PROVIDERS) {
    const existing = byId.get(def.id);
    if (existing) {
      merged.push({
        ...def,
        ...existing,
        isDefault: true,
        iconKey: def.iconKey
      });
      byId.delete(def.id);
    } else {
      merged.push(structuredClone(def));
    }
  }
  // Append custom providers
  for (const custom of byId.values()) {
    merged.push({
      ...custom,
      isDefault: false
    });
  }
  merged.sort((a, b) => (a.order ?? 999) - (b.order ?? 999));
  return merged.map((p, idx) => ({ ...p, order: idx }));
}

export function normalizeState(raw) {
  const base = buildDefaultState();
  if (!raw || typeof raw !== 'object') return base;
  const providers = mergeProviders(raw.providers);
  const enabledIds = providers.filter((p) => p.enabled).map((p) => p.id);
  const fallbackId = enabledIds[0] || providers[0]?.id || 'chatgpt';

  const lastProviderId = providers.some((p) => p.id === raw.lastProviderId)
    ? raw.lastProviderId
    : fallbackId;
  const splitLeftId = providers.some((p) => p.id === raw.splitLeftId)
    ? raw.splitLeftId
    : fallbackId;
  const splitRightId = providers.some((p) => p.id === raw.splitRightId)
    ? raw.splitRightId
    : (enabledIds.find((id) => id !== splitLeftId) || fallbackId);

  return {
    schemaVersion: SCHEMA_VERSION,
    providers,
    promptTemplates: Array.isArray(raw.promptTemplates) && raw.promptTemplates.length > 0
      ? raw.promptTemplates
      : structuredClone(DEFAULT_PROMPT_TEMPLATES),
    lastProviderId,
    splitMode: Boolean(raw.splitMode),
    splitLeftId,
    splitRightId,
    preferences: {
      ...DEFAULT_PREFERENCES,
      ...(raw.preferences && typeof raw.preferences === 'object' ? raw.preferences : {})
    },
    compatibilityCache:
      raw.compatibilityCache && typeof raw.compatibilityCache === 'object'
        ? raw.compatibilityCache
        : {}
  };
}

export async function loadState() {
  const result = await chrome.storage.local.get(STORAGE_KEY);
  return normalizeState(result[STORAGE_KEY]);
}

export async function saveState(state) {
  const normalized = normalizeState(state);
  await chrome.storage.local.set({ [STORAGE_KEY]: normalized });
  return normalized;
}

export async function updateState(updater) {
  const current = await loadState();
  const next = await updater(structuredClone(current));
  return saveState(next || current);
}

export async function updatePreferences(partial) {
  return updateState((state) => {
    state.preferences = { ...state.preferences, ...partial };
    return state;
  });
}

export function getEnabledProviders(state) {
  return (state.providers || [])
    .filter((p) => p.enabled)
    .sort((a, b) => (a.order ?? 999) - (b.order ?? 999));
}

export function resolveTheme(themePref) {
  if (themePref === 'light' || themePref === 'dark') return themePref;
  if (typeof window !== 'undefined' && window.matchMedia) {
    return window.matchMedia('(prefers-color-scheme: light)').matches ? 'light' : 'dark';
  }
  return 'dark';
}

export function formatPromptWithTemplate(state, rawText) {
  const text = (rawText || '').trim();
  if (!text) return '';
  const tplId = state.preferences?.promptTemplateId || 'raw';
  if (tplId === 'custom') {
    const custom = state.preferences?.customPromptTemplate || '{{text}}';
    return custom.includes('{{text}}') ? custom.replaceAll('{{text}}', text) : `${custom}\n\n${text}`;
  }
  const tpl = (state.promptTemplates || DEFAULT_PROMPT_TEMPLATES).find((t) => t.id === tplId);
  if (!tpl || !tpl.template.includes('{{text}}')) return text;
  return tpl.template.replaceAll('{{text}}', text);
}

export function createCustomProviderId(name) {
  const slug = String(name || 'custom')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 24);
  const rand = Math.random().toString(36).slice(2, 7);
  return `custom-${slug || 'ai'}-${rand}`;
}

export function onStateChange(callback) {
  const listener = (changes, areaName) => {
    if (areaName === 'local' && changes[STORAGE_KEY]) {
      callback(normalizeState(changes[STORAGE_KEY].newValue));
    }
  };
  chrome.storage.onChanged.addListener(listener);
  return () => chrome.storage.onChanged.removeListener(listener);
}
