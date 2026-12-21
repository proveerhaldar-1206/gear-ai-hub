/**
 * Gear AI Hub – Settings & Provider Manager Controller
 */

import { icon } from '../shared/icons.js';
import {
  escapeHtml,
  getProviderIconMarkup,
  isValidCustomIconColor,
  normalizeUrl
} from '../shared/providers.js';
import {
  buildDefaultState,
  createCustomProviderId,
  loadState,
  normalizeState,
  onStateChange,
  resolveTheme,
  saveState,
  updatePreferences,
  updateState
} from '../shared/storage.js';

let state = null;
let filterQuery = '';
let toastTimer = null;

function showToast(msg) {
  const toast = document.getElementById('toast');
  toast.textContent = msg;
  toast.classList.add('visible');
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => toast.classList.remove('visible'), 2300);
}

function applyTheme() {
  const effective = resolveTheme(state.preferences?.theme || 'dark');
  document.documentElement.setAttribute('data-theme', effective);
  for (const card of document.querySelectorAll('.theme-card')) {
    card.classList.toggle('active', card.dataset.themePref === (state.preferences?.theme || 'dark'));
  }
}

function hydrateIcons() {
  document.getElementById('tabBtnProviders').innerHTML = `${icon('sparkles')}<span>Providers</span>`;
  document.getElementById('tabBtnAppearance').innerHTML = `${icon('sun')}<span>Appearance</span>`;
  document.getElementById('tabBtnWorkflow').innerHTML = `${icon('keyboard')}<span>Workflow</span>`;
  document.getElementById('tabBtnPrivacy').innerHTML = `${icon('shield')}<span>Privacy &amp; Info</span>`;
  document.getElementById('btnAddProvider').innerHTML = `${icon('plus')}<span>Add Custom AI</span>`;
  document.getElementById('btnExportFooter').innerHTML = `${icon('download')}<span>Export Backup</span>`;
  document.getElementById('btnExportJson').innerHTML = `${icon('download')}<span>Export Settings JSON</span>`;
  document.getElementById('importLabelSlot').innerHTML = `${icon('upload')}<span>Import Settings JSON</span>`;
  document.getElementById('btnResetAll').innerHTML = `${icon('trash')}<span>Reset to Defaults</span>`;
  document.getElementById('btnOptCloseModal').innerHTML = icon('close');

  try {
    const manifest = chrome.runtime.getManifest();
    document.getElementById('extVersion').textContent = `v${manifest.version}`;
  } catch {
    // ignore outside extension context
  }
}

function switchTab(tabId) {
  for (const btn of document.querySelectorAll('.tab-btn')) {
    btn.classList.toggle('active', btn.dataset.tab === tabId);
  }
  for (const panel of document.querySelectorAll('.tab-panel')) {
    panel.classList.toggle('hidden', panel.id !== `panel-${tabId}`);
  }
}

function renderStatusBadge(p) {
  if (p.embedStatus === 'compatible') {
    return `<span class="badge badge-ok">Embed Ready</span>`;
  }
  if (p.embedStatus === 'restricted') {
    return `<span class="badge badge-warn">Tab / Window</span>`;
  }
  return `<span class="badge badge-info">Unverified</span>`;
}

function renderProviders() {
  const list = [...(state.providers || [])].sort((a, b) => (a.order ?? 999) - (b.order ?? 999));
  const enabledCount = list.filter((p) => p.enabled).length;
  const customCount = list.filter((p) => !p.isDefault).length;

  document.getElementById('providerSummary').innerHTML = `
    <span class="badge badge-ok">${enabledCount} enabled</span>
    <span class="badge badge-neutral">${list.length - enabledCount} disabled</span>
    <span class="badge badge-info">${customCount} custom</span>
  `;

  const q = filterQuery.trim().toLowerCase();
  const visible = q
    ? list.filter(
        (p) =>
          p.name.toLowerCase().includes(q) ||
          (p.url || '').toLowerCase().includes(q) ||
          (p.vendor || '').toLowerCase().includes(q)
      )
    : list;

  const container = document.getElementById('providerCards');
  if (visible.length === 0) {
    container.innerHTML = `<div class="card-section" style="text-align:center;color:var(--text-muted)">No providers match your filter.</div>`;
    return;
  }

  container.innerHTML = visible
    .map((p) => {
      const idx = list.findIndex((item) => item.id === p.id);
      const cached = state.compatibilityCache?.[p.id];
      const note = cached?.headerSummary || '';
      return `
        <div class="p-card ${p.enabled ? '' : 'disabled'}" data-provider-theme="${escapeHtml(p.iconKey || p.id)}" style="--provider-accent:${escapeHtml(p.accent || '#38bdf8')}">
          <div class="provider-avatar">${getProviderIconMarkup(p)}</div>
          <div class="p-card-info">
            <div class="p-card-top">
              <span class="p-card-name">${escapeHtml(p.name)}</span>
              ${p.isDefault ? '<span class="badge badge-neutral">Official</span>' : '<span class="badge badge-info">Custom</span>'}
              ${renderStatusBadge(p)}
            </div>
            <div class="p-card-url">${escapeHtml(p.url)}</div>
            ${note ? `<div class="p-card-note">${escapeHtml(note)}</div>` : ''}
          </div>

          <div class="p-card-controls">
            <select class="field-select" data-mode-id="${escapeHtml(p.id)}" aria-label="Launch mode for ${escapeHtml(p.name)}">
              <option value="smart" ${p.openMode === 'smart' ? 'selected' : ''}>Smart</option>
              <option value="embed" ${p.openMode === 'embed' ? 'selected' : ''}>Try Embed</option>
              <option value="tab" ${p.openMode === 'tab' ? 'selected' : ''}>Tab</option>
              <option value="window" ${p.openMode === 'window' ? 'selected' : ''}>Window</option>
            </select>
            <button type="button" class="icon-btn" data-probe-id="${escapeHtml(p.id)}" title="Check framing headers">${icon('shield')}</button>
            <button type="button" class="icon-btn" data-move-up="${escapeHtml(p.id)}" ${idx === 0 ? 'disabled' : ''} title="Move up">${icon('chevronUp')}</button>
            <button type="button" class="icon-btn" data-move-down="${escapeHtml(p.id)}" ${idx === list.length - 1 ? 'disabled' : ''} title="Move down">${icon('chevronDown')}</button>
            <button type="button" class="icon-btn" data-edit-id="${escapeHtml(p.id)}" title="Edit provider">${icon('edit')}</button>
            ${
              p.isDefault
                ? ''
                : `<button type="button" class="icon-btn" data-delete-id="${escapeHtml(p.id)}" title="Delete custom provider" style="color:var(--danger)">${icon('trash')}</button>`
            }
            <label class="switch" title="${p.enabled ? 'Disable' : 'Enable'} ${escapeHtml(p.name)}">
              <input type="checkbox" data-toggle-id="${escapeHtml(p.id)}" ${p.enabled ? 'checked' : ''} />
              <span class="switch-slider"></span>
            </label>
          </div>
        </div>
      `;
    })
    .join('');

  // Bind controls
  for (const input of container.querySelectorAll('[data-toggle-id]')) {
    input.addEventListener('change', async () => {
      const id = input.dataset.toggleId;
      state = await updateState((s) => {
        const target = s.providers.find((p) => p.id === id);
        if (target) target.enabled = input.checked;
        return s;
      });
      renderProviders();
      showToast(input.checked ? 'Provider enabled' : 'Provider disabled');
    });
  }

  for (const sel of container.querySelectorAll('[data-mode-id]')) {
    sel.addEventListener('change', async () => {
      const id = sel.dataset.modeId;
      state = await updateState((s) => {
        const target = s.providers.find((p) => p.id === id);
        if (target) target.openMode = sel.value;
        return s;
      });
      showToast('Launch mode updated');
    });
  }

  for (const btn of container.querySelectorAll('[data-move-up]')) {
    btn.addEventListener('click', () => reorderProvider(btn.dataset.moveUp, -1));
  }
  for (const btn of container.querySelectorAll('[data-move-down]')) {
    btn.addEventListener('click', () => reorderProvider(btn.dataset.moveDown, 1));
  }
  for (const btn of container.querySelectorAll('[data-edit-id]')) {
    btn.addEventListener('click', () => {
      const target = state.providers.find((p) => p.id === btn.dataset.editId);
      if (target) openModal(target);
    });
  }
  for (const btn of container.querySelectorAll('[data-delete-id]')) {
    btn.addEventListener('click', async () => {
      const id = btn.dataset.deleteId;
      const target = state.providers.find((p) => p.id === id);
      if (!target || target.isDefault) return;
      state = await updateState((s) => {
        s.providers = s.providers.filter((p) => p.id !== id).map((p, i) => ({ ...p, order: i }));
        return s;
      });
      renderProviders();
      showToast(`${target.name} removed`);
    });
  }
  for (const btn of container.querySelectorAll('[data-probe-id]')) {
    btn.addEventListener('click', () => probeProvider(btn.dataset.probeId, btn));
  }
}

async function reorderProvider(id, delta) {
  state = await updateState((s) => {
    const ordered = [...s.providers].sort((a, b) => (a.order ?? 999) - (b.order ?? 999));
    const idx = ordered.findIndex((p) => p.id === id);
    const nextIdx = idx + delta;
    if (idx < 0 || nextIdx < 0 || nextIdx >= ordered.length) return s;
    const [item] = ordered.splice(idx, 1);
    ordered.splice(nextIdx, 0, item);
    s.providers = ordered.map((p, i) => ({ ...p, order: i }));
    return s;
  });
  renderProviders();
}

async function probeProvider(providerId, btn) {
  const provider = state.providers.find((p) => p.id === providerId);
  if (!provider) return;
  const parsed = normalizeUrl(provider.url);
  if (!parsed) return;

  btn.disabled = true;
  try {
    let res = await chrome.runtime.sendMessage({
      type: 'CHECK_EMBED_COMPATIBILITY',
      providerId,
      url: parsed.url
    });
    if (res?.ok && res.report?.needsPermission) {
      const granted = await chrome.permissions.request({ origins: [res.report.originPattern] });
      if (!granted) {
        showToast('Origin permission declined.');
        return;
      }
      res = await chrome.runtime.sendMessage({
        type: 'CHECK_EMBED_COMPATIBILITY',
        providerId,
        url: parsed.url
      });
    }
    state = await loadState();
    renderProviders();
    if (res?.ok && res.report) {
      showToast(
        res.report.status === 'compatible'
          ? 'No restrictive frame headers found'
          : res.report.status === 'restricted'
            ? 'Site restricts iframe embedding'
            : 'Probe inconclusive'
      );
    }
  } finally {
    btn.disabled = false;
  }
}

function renderPreferences() {
  const prefs = state.preferences || {};

  document.getElementById('optWidthMode').value = prefs.workspaceWidthMode || 'full';
  const customPx = Number(prefs.workspaceCustomWidth || 460);
  document.getElementById('optCustomWidthSlider').value = String(customPx);
  document.getElementById('optCustomWidthLabel').textContent = `${customPx}px`;
  document.getElementById('optCustomWidthRow').style.opacity = prefs.workspaceWidthMode === 'custom' ? '1' : '0.5';

  document.getElementById('optCompanionWidth').value = String(prefs.companionWindowWidth || 540);
  document.getElementById('optNavCollapsed').checked = Boolean(prefs.navCollapsed);
  document.getElementById('optSplitLayout').value = prefs.splitLayout || 'auto';
  document.getElementById('optEmbedDefault').checked = Boolean(prefs.embedAttemptByDefault);

  document.getElementById('optSingleClickTab').checked = prefs.singleClickOpenTab !== false;
  document.getElementById('optReuseTab').checked = prefs.reuseExistingTab !== false;
  document.getElementById('optContextMenu').checked = prefs.contextMenuEnabled !== false;
  document.getElementById('optAutoCopy').checked = prefs.autoCopyOnSend !== false;

  const tplSel = document.getElementById('optPromptTpl');
  const tpls = [...(state.promptTemplates || []), { id: 'custom', label: 'Custom Template' }];
  tplSel.innerHTML = tpls
    .map((t) => `<option value="${escapeHtml(t.id)}" ${t.id === (prefs.promptTemplateId || 'raw') ? 'selected' : ''}>${escapeHtml(t.label)}</option>`)
    .join('');

  document.getElementById('optCustomTpl').value = prefs.customPromptTemplate || '{{text}}';
}

// Modal Logic
function openModal(provider = null) {
  document.getElementById('optFormError').classList.add('hidden');
  if (provider) {
    document.getElementById('optModalTitle').textContent = provider.isDefault
      ? `Configure ${provider.name}`
      : 'Edit Custom AI Website';
    document.getElementById('optPId').value = provider.id;
    document.getElementById('optPName').value = provider.name || '';
    document.getElementById('optPUrl').value = provider.url || '';
    document.getElementById('optPDesc').value = provider.description || '';
    document.getElementById('optPIcon').value = provider.customIcon || '';
    document.getElementById('optPColor').value = isValidCustomIconColor(provider.accent) ? provider.accent : '#38bdf8';
    document.getElementById('optPOpenMode').value = provider.openMode || 'smart';
    document.getElementById('optPEmbedStatus').value = provider.embedStatus || 'unknown';
    document.getElementById('optPPromptTpl').value = provider.promptUrlTemplate || '';
    document.getElementById('optPUrl').readOnly = Boolean(provider.isDefault);
  } else {
    document.getElementById('optModalTitle').textContent = 'Add Custom AI Website';
    document.getElementById('optPId').value = '';
    document.getElementById('optPName').value = '';
    document.getElementById('optPUrl').value = '';
    document.getElementById('optPDesc').value = '';
    document.getElementById('optPIcon').value = '';
    document.getElementById('optPColor').value = '#38bdf8';
    document.getElementById('optPOpenMode').value = 'smart';
    document.getElementById('optPEmbedStatus').value = 'unknown';
    document.getElementById('optPPromptTpl').value = '';
    document.getElementById('optPUrl').readOnly = false;
  }
  document.getElementById('optModalBackdrop').classList.remove('hidden');
}

function closeModal() {
  document.getElementById('optModalBackdrop').classList.add('hidden');
}

function showModalError(msg) {
  const err = document.getElementById('optFormError');
  err.textContent = msg;
  err.classList.remove('hidden');
}

async function handleSaveProvider(e) {
  e.preventDefault();
  document.getElementById('optFormError').classList.add('hidden');

  const id = document.getElementById('optPId').value.trim();
  const name = document.getElementById('optPName').value.trim();
  const parsed = normalizeUrl(document.getElementById('optPUrl').value);
  const promptTpl = document.getElementById('optPPromptTpl').value.trim();

  if (!name) return showModalError('Display name is required.');
  if (!parsed) return showModalError('Please enter a valid http(s) URL.');
  if (promptTpl && !normalizeUrl(promptTpl.replaceAll('{{prompt}}', 'test'))) {
    return showModalError('Prompt query URL must be valid and include {{prompt}}.');
  }

  state = await updateState((s) => {
    if (id) {
      const target = s.providers.find((p) => p.id === id);
      if (target) {
        target.name = name;
        target.shortName = name.slice(0, 16);
        if (!target.isDefault) {
          target.url = parsed.url;
          target.origin = parsed.origin;
          target.vendor = parsed.hostname.replace(/^www\./, '');
        }
        target.description = document.getElementById('optPDesc').value.trim();
        target.customIcon = document.getElementById('optPIcon').value.trim();
        target.accent = document.getElementById('optPColor').value;
        target.openMode = document.getElementById('optPOpenMode').value;
        target.embedStatus = document.getElementById('optPEmbedStatus').value;
        target.promptUrlTemplate = promptTpl;
      }
    } else {
      s.providers.push({
        id: createCustomProviderId(name),
        name,
        shortName: name.slice(0, 16),
        vendor: parsed.hostname.replace(/^www\./, ''),
        url: parsed.url,
        origin: parsed.origin,
        description: document.getElementById('optPDesc').value.trim() || `Custom AI hosted at ${parsed.hostname}.`,
        customIcon: document.getElementById('optPIcon').value.trim(),
        accent: document.getElementById('optPColor').value,
        openMode: document.getElementById('optPOpenMode').value,
        embedStatus: document.getElementById('optPEmbedStatus').value,
        embedNote: 'Custom provider added in Gear AI Hub Settings.',
        promptUrlTemplate: promptTpl,
        category: 'Custom',
        enabled: true,
        isDefault: false,
        order: s.providers.length,
        iconKey: ''
      });
    }
    return s;
  });

  closeModal();
  renderProviders();
  showToast(id ? 'Provider saved' : 'Custom AI provider added');
}

function exportBackup() {
  const blob = new Blob([JSON.stringify(state, null, 2)], { type: 'application/json' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = `gear-ai-hub-backup-${new Date().toISOString().slice(0, 10)}.json`;
  a.click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
  showToast('Settings backup exported');
}

function bindEvents() {
  for (const btn of document.querySelectorAll('.tab-btn')) {
    btn.addEventListener('click', () => switchTab(btn.dataset.tab));
  }

  document.getElementById('optProviderSearch').addEventListener('input', (e) => {
    filterQuery = e.target.value;
    renderProviders();
  });

  document.getElementById('btnAddProvider').addEventListener('click', () => openModal());
  document.getElementById('btnOptCloseModal').addEventListener('click', closeModal);
  document.getElementById('btnOptCancelModal').addEventListener('click', closeModal);
  document.getElementById('optModalBackdrop').addEventListener('click', (e) => {
    if (e.target.id === 'optModalBackdrop') closeModal();
  });
  document.getElementById('optProviderForm').addEventListener('submit', handleSaveProvider);

  // Theme cards
  for (const card of document.querySelectorAll('.theme-card')) {
    card.addEventListener('click', async () => {
      state = await updatePreferences({ theme: card.dataset.themePref });
      applyTheme();
      showToast('Theme updated');
    });
  }

  // Appearance controls
  document.getElementById('optWidthMode').addEventListener('change', async (e) => {
    state = await updatePreferences({ workspaceWidthMode: e.target.value });
    renderPreferences();
    showToast('Width preset saved');
  });

  const slider = document.getElementById('optCustomWidthSlider');
  slider.addEventListener('input', () => {
    document.getElementById('optCustomWidthLabel').textContent = `${slider.value}px`;
  });
  slider.addEventListener('change', async () => {
    state = await updatePreferences({ workspaceCustomWidth: Number(slider.value), workspaceWidthMode: 'custom' });
    renderPreferences();
    showToast('Custom width saved');
  });

  document.getElementById('optCompanionWidth').addEventListener('change', async (e) => {
    state = await updatePreferences({ companionWindowWidth: Number(e.target.value) });
    showToast('Companion window width updated');
  });

  document.getElementById('optNavCollapsed').addEventListener('change', async (e) => {
    state = await updatePreferences({ navCollapsed: e.target.checked });
  });

  document.getElementById('optSplitLayout').addEventListener('change', async (e) => {
    state = await updatePreferences({ splitLayout: e.target.value });
  });

  document.getElementById('optEmbedDefault').addEventListener('change', async (e) => {
    state = await updatePreferences({ embedAttemptByDefault: e.target.checked });
  });

  // Workflow controls
  document.getElementById('optSingleClickTab').addEventListener('change', async (e) => {
    state = await updatePreferences({ singleClickOpenTab: e.target.checked });
  });

  document.getElementById('optReuseTab').addEventListener('change', async (e) => {
    state = await updatePreferences({ reuseExistingTab: e.target.checked });
  });

  document.getElementById('optContextMenu').addEventListener('change', async (e) => {
    state = await updatePreferences({ contextMenuEnabled: e.target.checked });
    chrome.runtime.sendMessage({ type: 'REBUILD_MENUS' }).catch(() => {});
  });

  document.getElementById('optAutoCopy').addEventListener('change', async (e) => {
    state = await updatePreferences({ autoCopyOnSend: e.target.checked });
  });

  document.getElementById('optPromptTpl').addEventListener('change', async (e) => {
    state = await updatePreferences({ promptTemplateId: e.target.value });
  });

  document.getElementById('optCustomTpl').addEventListener('change', async (e) => {
    state = await updatePreferences({ customPromptTemplate: e.target.value });
    showToast('Custom template saved');
  });

  document.getElementById('btnCustomizeShortcuts').addEventListener('click', () => {
    chrome.tabs.create({ url: 'chrome://extensions/shortcuts' });
  });

  // Export / Import / Reset
  document.getElementById('btnExportFooter').addEventListener('click', exportBackup);
  document.getElementById('btnExportJson').addEventListener('click', exportBackup);

  document.getElementById('importJsonInput').addEventListener('change', async (e) => {
    const file = e.target.files?.[0];
    if (!file) return;
    try {
      const text = await file.text();
      const parsed = JSON.parse(text);
      state = await saveState(normalizeState(parsed));
      applyTheme();
      renderProviders();
      renderPreferences();
      showToast('Settings imported successfully');
    } catch {
      showToast('Invalid JSON backup file');
    } finally {
      e.target.value = '';
    }
  });

  document.getElementById('btnResetAll').addEventListener('click', async () => {
    const confirmed = window.confirm('Reset all Gear AI Hub providers, custom sites, and preferences to defaults?');
    if (!confirmed) return;
    state = await saveState(buildDefaultState());
    applyTheme();
    renderProviders();
    renderPreferences();
    showToast('All settings reset to defaults');
  });

  onStateChange((next) => {
    state = next;
    applyTheme();
    renderProviders();
    renderPreferences();
  });
}

async function init() {
  hydrateIcons();
  state = await loadState();
  applyTheme();
  renderProviders();
  renderPreferences();
  bindEvents();
}

init();
