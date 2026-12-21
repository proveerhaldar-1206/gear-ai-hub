/**
 * Gear AI Hub – Side Panel Controller
 * Implements real Chrome Side Panel workflows:
 * - Provider switching & persistence
 * - Searchable collapsible navigation rail
 * - Honest iframe embedding + non-bypass compatibility fallback
 * - Two-provider split comparison (in-panel resizable dual view + native dual Chrome windows)
 * - Selected webpage text capture & prompt template handoff
 * - Custom AI website modal CRUD
 * - Dark / Light theme & workspace/window width controls
 * - Keyboard shortcuts
 */

import { icon } from '../shared/icons.js';
import {
  escapeHtml,
  getProviderIconMarkup,
  isValidCustomIconColor,
  normalizeUrl
} from '../shared/providers.js';
import {
  createCustomProviderId,
  formatPromptWithTemplate,
  getEnabledProviders,
  loadState,
  onStateChange,
  resolveTheme,
  updatePreferences,
  updateState
} from '../shared/storage.js';

let state = null;
let searchQuery = '';
let toastTimer = null;
let selectedColor = '#38bdf8';

// Per-pane live iframe toggle overrides during current session: Map<paneKey, boolean>
const embedOverrides = new Map();

// Cached DOM refs
const els = {
  brandSub: document.getElementById('brandSub'),
  btnToggleComposer: document.getElementById('btnToggleComposer'),
  btnToggleSplit: document.getElementById('btnToggleSplit'),
  btnWidthMenu: document.getElementById('btnWidthMenu'),
  widthPopover: document.getElementById('widthPopover'),
  livePanelWidth: document.getElementById('livePanelWidth'),
  widthModeGroup: document.getElementById('widthModeGroup'),
  customWidthRow: document.getElementById('customWidthRow'),
  customWidthSlider: document.getElementById('customWidthSlider'),
  customWidthValue: document.getElementById('customWidthValue'),
  windowWidthGroup: document.getElementById('windowWidthGroup'),
  btnToggleTheme: document.getElementById('btnToggleTheme'),
  btnOpenSettings: document.getElementById('btnOpenSettings'),
  navRail: document.getElementById('navRail'),
  btnCollapseNav: document.getElementById('btnCollapseNav'),
  searchIconSlot: document.getElementById('searchIconSlot'),
  providerSearch: document.getElementById('providerSearch'),
  providerList: document.getElementById('providerList'),
  btnAddCustom: document.getElementById('btnAddCustom'),
  addIconSlot: document.getElementById('addIconSlot'),
  workspaceInner: document.getElementById('workspaceInner'),
  singleView: document.getElementById('singleView'),
  splitView: document.getElementById('splitView'),
  composerDrawer: document.getElementById('composerDrawer'),
  composerIconSlot: document.getElementById('composerIconSlot'),
  composerTargetBadge: document.getElementById('composerTargetBadge'),
  btnGrabSelection: document.getElementById('btnGrabSelection'),
  btnCloseComposer: document.getElementById('btnCloseComposer'),
  templatePills: document.getElementById('templatePills'),
  composerInput: document.getElementById('composerInput'),
  btnCopyPrompt: document.getElementById('btnCopyPrompt'),
  btnSendPrompt: document.getElementById('btnSendPrompt'),
  customModalBackdrop: document.getElementById('customModalBackdrop'),
  customModalTitle: document.getElementById('customModalTitle'),
  btnCloseCustomModal: document.getElementById('btnCloseCustomModal'),
  btnCancelCustomModal: document.getElementById('btnCancelCustomModal'),
  customProviderForm: document.getElementById('customProviderForm'),
  customId: document.getElementById('customId'),
  customName: document.getElementById('customName'),
  customUrl: document.getElementById('customUrl'),
  customIcon: document.getElementById('customIcon'),
  customOpenMode: document.getElementById('customOpenMode'),
  customPromptTpl: document.getElementById('customPromptTpl'),
  colorSwatches: document.getElementById('colorSwatches'),
  customColorPicker: document.getElementById('customColorPicker'),
  customFormError: document.getElementById('customFormError'),
  toast: document.getElementById('toast')
};

function hydrateStaticIcons() {
  els.btnToggleComposer.innerHTML = icon('sparkles');
  els.btnToggleSplit.innerHTML = icon('split');
  els.btnWidthMenu.innerHTML = icon('width');
  els.btnOpenSettings.innerHTML = icon('gear');
  els.btnCollapseNav.innerHTML = icon('sidebar');
  els.searchIconSlot.innerHTML = icon('search');
  els.addIconSlot.innerHTML = icon('plus');
  els.composerIconSlot.innerHTML = icon('sparkles');
  els.btnGrabSelection.innerHTML = `${icon('selection')}<span>Grab Selection</span>`;
  els.btnCloseComposer.innerHTML = icon('close');
  els.btnCopyPrompt.innerHTML = `${icon('copy')}<span>Copy</span>`;
  els.btnCloseCustomModal.innerHTML = icon('close');
}

function showToast(msg, duration = 2200) {
  els.toast.textContent = msg;
  els.toast.classList.add('visible');
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => {
    els.toast.classList.remove('visible');
  }, duration);
}

function applyTheme() {
  const effective = resolveTheme(state.preferences?.theme || 'dark');
  document.documentElement.setAttribute('data-theme', effective);
  els.btnToggleTheme.innerHTML = icon(effective === 'dark' ? 'sun' : 'moon');
  els.btnToggleTheme.title = effective === 'dark' ? 'Switch to Light theme' : 'Switch to Dark theme';
}

function applyWorkspaceWidth() {
  const mode = state.preferences?.workspaceWidthMode || 'full';
  const customPx = Number(state.preferences?.workspaceCustomWidth || 460);

  if (mode === 'compact') {
    els.workspaceInner.style.maxWidth = '380px';
  } else if (mode === 'standard') {
    els.workspaceInner.style.maxWidth = '560px';
  } else if (mode === 'custom') {
    els.workspaceInner.style.maxWidth = `${Math.max(320, Math.min(1100, customPx))}px`;
  } else {
    els.workspaceInner.style.maxWidth = 'none';
  }

  for (const btn of els.widthModeGroup.querySelectorAll('.seg-btn')) {
    btn.classList.toggle('active', btn.dataset.widthMode === mode);
  }
  els.customWidthRow.classList.toggle('hidden', mode !== 'custom');
  els.customWidthSlider.value = String(customPx);
  els.customWidthValue.textContent = `${customPx}px`;

  const winW = String(state.preferences?.companionWindowWidth || 540);
  for (const btn of els.windowWidthGroup.querySelectorAll('.seg-btn')) {
    btn.classList.toggle('active', btn.dataset.winWidth === winW);
  }

  els.livePanelWidth.textContent = `${window.innerWidth}px`;
}

function getActiveProvider() {
  const enabled = getEnabledProviders(state);
  return enabled.find((p) => p.id === state.lastProviderId) || enabled[0] || state.providers[0];
}

function getProviderById(id) {
  return state.providers.find((p) => p.id === id) || getActiveProvider();
}

function shouldAttemptEmbed(provider, paneKey) {
  if (embedOverrides.has(paneKey)) {
    return embedOverrides.get(paneKey);
  }
  if (provider.openMode === 'embed') return true;
  if (provider.openMode === 'tab' || provider.openMode === 'window') return false;
  if (state.preferences?.embedAttemptByDefault) return true;
  return provider.embedStatus === 'compatible';
}

function renderStatusBadge(provider) {
  if (provider.embedStatus === 'compatible') {
    return `<span class="badge badge-ok" title="No blocking frame headers detected">Embed Ready</span>`;
  }
  if (provider.embedStatus === 'restricted') {
    return `<span class="badge badge-warn" title="Site restricts iframe embedding">Tab / Window</span>`;
  }
  return `<span class="badge badge-info" title="Embedding not yet verified">Unverified</span>`;
}

function renderProviderList() {
  const enabled = getEnabledProviders(state);
  els.brandSub.textContent = `${enabled.length} active ${enabled.length === 1 ? 'provider' : 'providers'}`;
  els.navRail.classList.toggle('collapsed', Boolean(state.preferences?.navCollapsed));

  const q = searchQuery.trim().toLowerCase();
  const filtered = q
    ? enabled.filter(
        (p) =>
          p.name.toLowerCase().includes(q) ||
          (p.vendor || '').toLowerCase().includes(q) ||
          (p.url || '').toLowerCase().includes(q)
      )
    : enabled;

  if (filtered.length === 0) {
    els.providerList.innerHTML = `<div class="empty-search">No providers match “${escapeHtml(q)}”.</div>`;
    return;
  }

  els.providerList.innerHTML = filtered
    .map((p, idx) => {
      const isActive = !state.splitMode && p.id === state.lastProviderId;
      const isSplitMember = state.splitMode && (p.id === state.splitLeftId || p.id === state.splitRightId);
      const statusClass = p.embedStatus === 'compatible' ? 'compatible' : p.embedStatus === 'restricted' ? 'restricted' : 'unknown';
      const shortcutHint = !q && idx < 9 ? `<span class="provider-kbd">${idx + 1}</span>` : '';
      return `
        <button
          type="button"
          class="provider-item ${isActive || isSplitMember ? 'active' : ''}"
          data-provider-id="${escapeHtml(p.id)}"
          data-provider-theme="${escapeHtml(p.iconKey || p.id)}"
          title="${escapeHtml(p.name)}${!state.splitMode && (p.openMode === 'tab' || (state.preferences?.singleClickOpenTab !== false && p.openMode !== 'embed')) ? ' — Click to open in full tab' : ''} — ${escapeHtml(p.url)}"
          style="--provider-accent: ${escapeHtml(p.accent || '#38bdf8')}"
        >
          <span class="provider-avatar">
            ${getProviderIconMarkup(p)}
            <span class="status-dot ${statusClass}"></span>
          </span>
          <span class="provider-meta">
            <span class="provider-name">${escapeHtml(p.shortName || p.name)}</span>
            <span class="provider-vendor">${escapeHtml(p.vendor || (p.isDefault ? 'Official' : 'Custom'))}</span>
          </span>
          ${shortcutHint}
        </button>
      `;
    })
    .join('');

  for (const item of els.providerList.querySelectorAll('.provider-item')) {
    item.addEventListener('click', () => {
      selectProvider(item.dataset.providerId);
    });
  }
}

function buildCompatibilityCardHtml(provider, paneKey, compact = false) {
  const cached = state.compatibilityCache?.[provider.id];
  const isOk = provider.embedStatus === 'compatible';
  const note = cached?.headerSummary || provider.embedNote || 'This site may restrict iframe embedding. Open it in a normal tab or companion window to keep your existing login.';
  const checkedAtLabel = cached?.checkedAt
    ? `Checked ${new Date(cached.checkedAt).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}`
    : '';

  return `
    <div class="compat-scroll">
      <article class="compat-card ${compact ? 'compact' : ''}" data-provider-theme="${escapeHtml(provider.iconKey || provider.id)}" style="--provider-accent: ${escapeHtml(provider.accent || '#38bdf8')}">
        <div class="compat-head">
          <div class="provider-avatar">${getProviderIconMarkup(provider)}</div>
          <div class="compat-head-text">
            <div class="compat-title-row">
              <h2 class="compat-title">${escapeHtml(provider.name)}</h2>
              ${renderStatusBadge(provider)}
            </div>
            <p class="compat-url">${escapeHtml(provider.url)}</p>
          </div>
        </div>

        ${compact ? '' : `<p class="compat-desc">${escapeHtml(provider.description || 'Custom AI provider added to Gear AI Hub.')}</p>`}

        <div class="compat-callout ${isOk ? 'ok' : ''}">
          ${icon(isOk ? 'check' : 'alert')}
          <div>
            <strong>${isOk ? 'Embedding permitted by headers.' : 'Direct sidebar framing restricted.'}</strong>
            <div>${escapeHtml(note)}</div>
            ${checkedAtLabel ? `<div style="margin-top:4px;opacity:0.7;font-size:10px;">${escapeHtml(checkedAtLabel)}</div>` : ''}
          </div>
        </div>

        <div class="compat-primary-actions">
          <button type="button" class="btn btn-primary" data-action="open-tab" data-provider-id="${escapeHtml(provider.id)}">
            ${icon('external')}<span>Open in Tab</span>
          </button>
          <button type="button" class="btn" data-action="open-window" data-provider-id="${escapeHtml(provider.id)}">
            ${icon('window')}<span>Companion Window</span>
          </button>
        </div>

        <div class="compat-secondary-actions">
          <button type="button" class="btn btn-sm btn-ghost" data-action="toggle-embed" data-pane-key="${escapeHtml(paneKey)}" data-value="true">
            ${icon('eye')}<span>Try Embedded View</span>
          </button>
          <button type="button" class="btn btn-sm btn-ghost" data-action="probe-headers" data-provider-id="${escapeHtml(provider.id)}">
            ${icon('shield')}<span>Check Headers</span>
          </button>
          ${
            compact
              ? ''
              : `<button type="button" class="btn btn-sm btn-ghost" data-action="open-split">
                  ${icon('split')}<span>Compare Split</span>
                </button>`
          }
          ${
            !provider.isDefault && !compact
              ? `<button type="button" class="btn btn-sm btn-ghost" data-action="edit-custom" data-provider-id="${escapeHtml(provider.id)}">
                  ${icon('edit')}<span>Edit</span>
                </button>`
              : ''
          }
        </div>

        ${
          compact
            ? ''
            : `<div class="compat-auth-note">
                ${icon('shield')}
                <span>Your browser login &amp; cookies stay in Chrome. Gear AI Hub never bypasses site security.</span>
              </div>`
        }
      </article>
    </div>
  `;
}

function buildEmbedShellHtml(provider, paneKey) {
  const safeId = escapeHtml(paneKey);
  return `
    <div class="embed-shell" data-embed-shell="${safeId}">
      <div class="embed-loading-bar" data-loader="${safeId}"></div>
      <iframe
        class="provider-iframe"
        src="${escapeHtml(provider.url)}"
        title="${escapeHtml(provider.name)}"
        allow="clipboard-read; clipboard-write"
        referrerpolicy="strict-origin-when-cross-origin"
        data-iframe="${safeId}"
      ></iframe>
      <div class="embed-fallback-strip">
        <span>Blank or sign-in blocked? Many AI sites block iframes.</span>
        <div class="embed-fallback-strip-actions">
          <button type="button" class="btn btn-sm" data-action="open-tab" data-provider-id="${escapeHtml(provider.id)}">
            ${icon('external')}<span>Tab</span>
          </button>
          <button type="button" class="btn btn-sm" data-action="open-window" data-provider-id="${escapeHtml(provider.id)}">
            ${icon('window')}<span>Win</span>
          </button>
          <button type="button" class="btn btn-sm btn-ghost" data-action="toggle-embed" data-pane-key="${safeId}" data-value="false" title="Show compatibility info">
            ${icon('info')}
          </button>
        </div>
      </div>
    </div>
  `;
}

function attachPaneActionHandlers(container) {
  for (const loader of container.querySelectorAll('[data-loader]')) {
    const key = loader.dataset.loader;
    const iframe = container.querySelector(`[data-iframe="${key}"]`);
    if (iframe) {
      const done = () => loader.classList.add('hidden');
      iframe.addEventListener('load', done, { once: true });
      iframe.addEventListener('error', done, { once: true });
      setTimeout(done, 6000);
    }
  }

  for (const btn of container.querySelectorAll('[data-action]')) {
    btn.addEventListener('click', async (e) => {
      e.stopPropagation();
      const action = btn.dataset.action;
      const providerId = btn.dataset.providerId;
      const paneKey = btn.dataset.paneKey;

      if (action === 'open-tab') {
        const res = await sendMsg({ type: 'OPEN_PROVIDER_TAB', providerId });
        if (res?.ok) {
          showToast(res.reused ? 'Switched to existing tab' : 'Opened in new tab');
        } else {
          showToast(res?.error || 'Could not open tab');
        }
      } else if (action === 'open-window') {
        const res = await sendMsg({
          type: 'OPEN_PROVIDER_WINDOW',
          providerId,
          width: state.preferences?.companionWindowWidth || 540
        });
        if (res?.ok) {
          showToast('Opened companion window');
        } else {
          showToast(res?.error || 'Could not open window');
        }
      } else if (action === 'toggle-embed') {
        embedOverrides.set(paneKey, btn.dataset.value === 'true');
        renderWorkspace();
      } else if (action === 'reload-iframe') {
        const iframe = container.querySelector(`[data-iframe="${paneKey}"]`);
        if (iframe) {
          const current = iframe.getAttribute('src');
          iframe.setAttribute('src', 'about:blank');
          requestAnimationFrame(() => iframe.setAttribute('src', current));
          showToast('Reloaded frame');
        }
      } else if (action === 'probe-headers') {
        await probeProviderHeaders(providerId, btn);
      } else if (action === 'open-split') {
        await toggleSplitMode(true);
      } else if (action === 'edit-custom') {
        const p = state.providers.find((item) => item.id === providerId);
        if (p) openCustomModal(p);
      }
    });
  }
}

async function probeProviderHeaders(providerId, triggerBtn) {
  const provider = state.providers.find((p) => p.id === providerId);
  if (!provider) return;
  const parsed = normalizeUrl(provider.url);
  if (!parsed) {
    showToast('Invalid URL');
    return;
  }

  const origHtml = triggerBtn?.innerHTML;
  if (triggerBtn) {
    triggerBtn.disabled = true;
    triggerBtn.textContent = 'Checking…';
  }

  try {
    let res = await sendMsg({
      type: 'CHECK_EMBED_COMPATIBILITY',
      providerId,
      url: parsed.url
    });

    if (res?.ok && res.report?.needsPermission) {
      const granted = await chrome.permissions.request({
        origins: [res.report.originPattern]
      });
      if (!granted) {
        showToast('Permission declined — check skipped.');
        return;
      }
      res = await sendMsg({
        type: 'CHECK_EMBED_COMPATIBILITY',
        providerId,
        url: parsed.url
      });
    }

    if (res?.ok && res.report) {
      showToast(
        res.report.status === 'compatible'
          ? 'Headers allow framing!'
          : res.report.status === 'restricted'
            ? 'Framing blocked by site policy'
            : 'Check inconclusive'
      );
      state = await loadState();
      renderWorkspace();
      renderProviderList();
    } else {
      showToast(res?.error || 'Header check failed');
    }
  } finally {
    if (triggerBtn && triggerBtn.isConnected && origHtml) {
      triggerBtn.disabled = false;
      triggerBtn.innerHTML = origHtml;
    }
  }
}

function renderSingleView() {
  const provider = getActiveProvider();
  if (!provider) {
    els.singleView.innerHTML = `<div class="compat-scroll"><p class="compat-desc">Enable at least one provider in Settings.</p></div>`;
    return;
  }

  const paneKey = `single:${provider.id}`;
  const isEmbedding = shouldAttemptEmbed(provider, paneKey);

  els.singleView.innerHTML = `
    <div class="stage-toolbar" data-provider-theme="${escapeHtml(provider.iconKey || provider.id)}" style="--provider-accent:${escapeHtml(provider.accent || '#38bdf8')}">
      <div class="stage-identity">
        <span class="provider-avatar">${getProviderIconMarkup(provider)}</span>
        <span class="stage-title">${escapeHtml(provider.name)}</span>
        ${renderStatusBadge(provider)}
      </div>
      <div class="stage-actions">
        ${
          isEmbedding
            ? `<button type="button" class="icon-btn btn-icon-sm" data-action="reload-iframe" data-pane-key="${escapeHtml(paneKey)}" title="Reload frame">${icon('refresh')}</button>`
            : ''
        }
        <button type="button" class="icon-btn btn-icon-sm" data-action="open-window" data-provider-id="${escapeHtml(provider.id)}" title="Open in Companion Window">${icon('window')}</button>
        <button type="button" class="icon-btn btn-icon-sm" data-action="open-tab" data-provider-id="${escapeHtml(provider.id)}" title="Open in Browser Tab">${icon('external')}</button>
      </div>
    </div>
    ${isEmbedding ? buildEmbedShellHtml(provider, paneKey) : buildCompatibilityCardHtml(provider, paneKey, false)}
  `;

  attachPaneActionHandlers(els.singleView);
}

function resolveSplitOrientation() {
  const pref = state.preferences?.splitLayout || 'auto';
  if (pref === 'horizontal' || pref === 'vertical') return pref;
  const availableWidth = els.workspaceInner.clientWidth || window.innerWidth;
  return availableWidth >= 600 ? 'horizontal' : 'vertical';
}

function renderSplitView() {
  const enabled = getEnabledProviders(state);
  if (enabled.length === 0) {
    els.splitView.innerHTML = `<div class="compat-scroll"><p class="compat-desc">Enable providers in Settings to use Split Mode.</p></div>`;
    return;
  }

  const left = enabled.find((p) => p.id === state.splitLeftId) || enabled[0];
  const right = enabled.find((p) => p.id === state.splitRightId) || enabled[Math.min(1, enabled.length - 1)];

  const buildOptions = (selectedId) =>
    enabled
      .map(
        (p) => `<option value="${escapeHtml(p.id)}" ${p.id === selectedId ? 'selected' : ''}>${escapeHtml(p.name)}</option>`
      )
      .join('');

  const orientation = resolveSplitOrientation();
  const ratio = Math.max(25, Math.min(75, Number(state.preferences?.splitRatio || 50)));
  const layoutPref = state.preferences?.splitLayout || 'auto';

  const leftKey = `splitL:${left.id}`;
  const rightKey = `splitR:${right.id}`;
  const leftEmbed = shouldAttemptEmbed(left, leftKey);
  const rightEmbed = shouldAttemptEmbed(right, rightKey);

  const paneStyleA = orientation === 'horizontal' ? `flex: 0 0 calc(${ratio}% - 3px);` : `flex: 0 0 calc(${ratio}% - 3px);`;
  const paneStyleB = 'flex: 1 1 0;';

  els.splitView.innerHTML = `
    <div class="split-toolbar">
      <div class="split-pickers">
        <select id="splitSelectLeft" class="field-select" aria-label="Left provider">${buildOptions(left.id)}</select>
        <button type="button" id="btnSwapSplit" class="icon-btn btn-icon-sm" title="Swap providers">${icon('swap')}</button>
        <select id="splitSelectRight" class="field-select" aria-label="Right provider">${buildOptions(right.id)}</select>
      </div>
      <div class="split-actions-row">
        <div class="split-layout-group" role="group" aria-label="Split layout direction">
          <button type="button" class="split-layout-btn ${layoutPref === 'auto' ? 'active' : ''}" data-split-dir="auto">Auto</button>
          <button type="button" class="split-layout-btn ${layoutPref === 'horizontal' ? 'active' : ''}" data-split-dir="horizontal">Side</button>
          <button type="button" class="split-layout-btn ${layoutPref === 'vertical' ? 'active' : ''}" data-split-dir="vertical">Stack</button>
        </div>
        <button type="button" id="btnLaunchNativeSplit" class="btn btn-sm btn-primary" title="Tile two full Chrome windows side-by-side (works for ALL sites with full login)">
          ${icon('window')}<span>Launch Dual Windows</span>
        </button>
      </div>
    </div>

    <div class="split-container ${orientation}" id="splitContainer">
      <div class="split-pane" id="splitPaneA" style="${paneStyleA}">
        <div class="split-pane-header" data-provider-theme="${escapeHtml(left.iconKey || left.id)}" style="--provider-accent:${escapeHtml(left.accent || '#38bdf8')}">
          <div class="split-pane-id">
            <span class="provider-avatar">${getProviderIconMarkup(left)}</span>
            <span>${escapeHtml(left.shortName || left.name)}</span>
          </div>
          <div>
            <button type="button" class="icon-btn btn-icon-sm" data-action="open-tab" data-provider-id="${escapeHtml(left.id)}" title="Open in Tab">${icon('external')}</button>
          </div>
        </div>
        ${leftEmbed ? buildEmbedShellHtml(left, leftKey) : buildCompatibilityCardHtml(left, leftKey, true)}
      </div>

      <div class="split-divider" id="splitDivider" role="separator" aria-orientation="${orientation === 'horizontal' ? 'vertical' : 'horizontal'}"></div>

      <div class="split-pane" id="splitPaneB" style="${paneStyleB}">
        <div class="split-pane-header" data-provider-theme="${escapeHtml(right.iconKey || right.id)}" style="--provider-accent:${escapeHtml(right.accent || '#38bdf8')}">
          <div class="split-pane-id">
            <span class="provider-avatar">${getProviderIconMarkup(right)}</span>
            <span>${escapeHtml(right.shortName || right.name)}</span>
          </div>
          <div>
            <button type="button" class="icon-btn btn-icon-sm" data-action="open-tab" data-provider-id="${escapeHtml(right.id)}" title="Open in Tab">${icon('external')}</button>
          </div>
        </div>
        ${rightEmbed ? buildEmbedShellHtml(right, rightKey) : buildCompatibilityCardHtml(right, rightKey, true)}
      </div>
    </div>
  `;

  attachPaneActionHandlers(els.splitView);

  document.getElementById('splitSelectLeft').addEventListener('change', async (e) => {
    state = await updateState((s) => {
      s.splitLeftId = e.target.value;
      return s;
    });
    renderSplitView();
    renderProviderList();
    renderComposer();
  });

  document.getElementById('splitSelectRight').addEventListener('change', async (e) => {
    state = await updateState((s) => {
      s.splitRightId = e.target.value;
      return s;
    });
    renderSplitView();
    renderProviderList();
    renderComposer();
  });

  document.getElementById('btnSwapSplit').addEventListener('click', async () => {
    state = await updateState((s) => {
      const tmp = s.splitLeftId;
      s.splitLeftId = s.splitRightId;
      s.splitRightId = tmp;
      return s;
    });
    renderSplitView();
  });

  for (const dirBtn of els.splitView.querySelectorAll('[data-split-dir]')) {
    dirBtn.addEventListener('click', async () => {
      state = await updatePreferences({ splitLayout: dirBtn.dataset.splitDir });
      renderSplitView();
    });
  }

  document.getElementById('btnLaunchNativeSplit').addEventListener('click', async () => {
    await launchNativeSplit(left.id, right.id, els.composerInput.value.trim());
  });

  // Draggable split divider
  const divider = document.getElementById('splitDivider');
  const container = document.getElementById('splitContainer');
  const paneA = document.getElementById('splitPaneA');
  divider.addEventListener('pointerdown', (e) => {
    e.preventDefault();
    divider.classList.add('dragging');
    divider.setPointerCapture(e.pointerId);
    const rect = container.getBoundingClientRect();

    const onMove = (ev) => {
      const pct =
        orientation === 'horizontal'
          ? ((ev.clientX - rect.left) / rect.width) * 100
          : ((ev.clientY - rect.top) / rect.height) * 100;
      const clamped = Math.max(25, Math.min(75, Math.round(pct)));
      paneA.style.flex = `0 0 calc(${clamped}% - 3px)`;
      state.preferences.splitRatio = clamped;
    };

    const onUp = async () => {
      divider.classList.remove('dragging');
      divider.removeEventListener('pointermove', onMove);
      divider.removeEventListener('pointerup', onUp);
      await updatePreferences({ splitRatio: state.preferences.splitRatio });
    };

    divider.addEventListener('pointermove', onMove);
    divider.addEventListener('pointerup', onUp);
  });
}

async function launchNativeSplit(leftId, rightId, promptText = '') {
  if (promptText && state.preferences?.autoCopyOnSend !== false) {
    await navigator.clipboard.writeText(promptText).catch(() => {});
  }
  const res = await sendMsg({
    type: 'OPEN_NATIVE_SPLIT',
    leftId,
    rightId,
    promptText,
    screenBounds: {
      availLeft: window.screen.availLeft ?? 0,
      availTop: window.screen.availTop ?? 28,
      availWidth: window.screen.availWidth ?? 1280,
      availHeight: window.screen.availHeight ?? 820
    }
  });
  if (res?.ok) {
    showToast(promptText ? 'Dual windows opened · prompt copied' : 'Dual comparison windows opened');
  } else {
    showToast(res?.error || 'Could not launch split windows');
  }
}

function renderWorkspace() {
  const isSplit = Boolean(state.splitMode);
  els.btnToggleSplit.classList.toggle('active', isSplit);
  els.singleView.classList.toggle('hidden', isSplit);
  els.splitView.classList.toggle('hidden', !isSplit);
  if (isSplit) {
    renderSplitView();
  } else {
    renderSingleView();
  }
  renderComposer();
}

function renderComposer() {
  const isOpen = Boolean(state.preferences?.composerOpen);
  els.composerDrawer.classList.toggle('hidden', !isOpen);
  els.btnToggleComposer.classList.toggle('active', isOpen);

  const active = getActiveProvider();
  if (state.splitMode) {
    const left = getProviderById(state.splitLeftId);
    const right = getProviderById(state.splitRightId);
    els.composerTargetBadge.textContent = `${left.shortName || left.name} + ${right.shortName || right.name}`;
    els.btnSendPrompt.innerHTML = `${icon('split')}<span>Send to Dual</span>`;
  } else {
    els.composerTargetBadge.textContent = active?.shortName || active?.name || 'AI';
    els.btnSendPrompt.innerHTML = `${icon('send')}<span>Send to ${escapeHtml(active?.shortName || active?.name || 'AI')}</span>`;
  }

  const activeTplId = state.preferences?.promptTemplateId || 'raw';
  const templates = [...(state.promptTemplates || []), { id: 'custom', label: 'Custom' }];
  els.templatePills.innerHTML = templates
    .map(
      (t) =>
        `<button type="button" class="tpl-pill ${t.id === activeTplId ? 'active' : ''}" data-tpl-id="${escapeHtml(t.id)}">${escapeHtml(t.label)}</button>`
    )
    .join('');

  for (const pill of els.templatePills.querySelectorAll('.tpl-pill')) {
    pill.addEventListener('click', async () => {
      state = await updatePreferences({ promptTemplateId: pill.dataset.tplId });
      renderComposer();
    });
  }
}

async function selectProvider(providerId) {
  const provider = state.providers.find((p) => p.id === providerId);
  if (state.splitMode) {
    // Update left slot in split mode for quick comparison swapping
    state = await updateState((s) => {
      s.lastProviderId = providerId;
      s.splitLeftId = providerId;
      return s;
    });
  } else {
    state = await updateState((s) => {
      s.lastProviderId = providerId;
      return s;
    });
  }
  renderProviderList();
  renderWorkspace();

  const shouldOpenTabOnClick =
    provider &&
    !state.splitMode &&
    (provider.openMode === 'tab' ||
      (state.preferences?.singleClickOpenTab !== false && provider.openMode !== 'embed'));

  if (shouldOpenTabOnClick) {
    const res = await sendMsg({ type: 'OPEN_PROVIDER_TAB', providerId });
    if (res?.ok) {
      showToast(
        res.reused
          ? `Switched to ${provider.shortName || provider.name} tab`
          : `Opened ${provider.shortName || provider.name} in full tab`
      );
    } else {
      showToast(res?.error || 'Could not open tab');
    }
  }
}

async function toggleSplitMode(forceValue) {
  const next = typeof forceValue === 'boolean' ? forceValue : !state.splitMode;
  state = await updateState((s) => {
    s.splitMode = next;
    if (next) {
      const enabled = getEnabledProviders(s);
      if (!enabled.some((p) => p.id === s.splitLeftId)) {
        s.splitLeftId = enabled[0]?.id || s.lastProviderId;
      }
      if (!enabled.some((p) => p.id === s.splitRightId) || s.splitRightId === s.splitLeftId) {
        s.splitRightId = enabled.find((p) => p.id !== s.splitLeftId)?.id || s.splitLeftId;
      }
    }
    return s;
  });
  renderProviderList();
  renderWorkspace();
}

// Custom Provider Modal
function openCustomModal(editingProvider = null) {
  els.customFormError.classList.add('hidden');
  if (editingProvider) {
    els.customModalTitle.textContent = 'Edit Custom AI Website';
    els.customId.value = editingProvider.id;
    els.customName.value = editingProvider.name || '';
    els.customUrl.value = editingProvider.url || '';
    els.customIcon.value = editingProvider.customIcon || '';
    els.customOpenMode.value = editingProvider.openMode || 'smart';
    els.customPromptTpl.value = editingProvider.promptUrlTemplate || '';
    setModalColor(isValidCustomIconColor(editingProvider.accent) ? editingProvider.accent : '#38bdf8');
  } else {
    els.customModalTitle.textContent = 'Add Custom AI Website';
    els.customId.value = '';
    els.customName.value = '';
    els.customUrl.value = '';
    els.customIcon.value = '';
    els.customOpenMode.value = 'smart';
    els.customPromptTpl.value = '';
    setModalColor('#38bdf8');
  }
  els.customModalBackdrop.classList.remove('hidden');
  setTimeout(() => els.customName.focus(), 40);
}

function closeCustomModal() {
  els.customModalBackdrop.classList.add('hidden');
}

function setModalColor(hex) {
  selectedColor = hex;
  els.customColorPicker.value = hex;
  for (const sw of els.colorSwatches.querySelectorAll('.swatch')) {
    sw.classList.toggle('active', sw.dataset.color.toLowerCase() === hex.toLowerCase());
  }
}

async function handleCustomFormSubmit(e) {
  e.preventDefault();
  els.customFormError.classList.add('hidden');

  const name = els.customName.value.trim();
  const parsed = normalizeUrl(els.customUrl.value);
  const promptTpl = els.customPromptTpl.value.trim();

  if (!name) {
    showFormError('Please enter a display name.');
    return;
  }
  if (!parsed) {
    showFormError('Please enter a valid http(s) website URL.');
    return;
  }
  if (promptTpl && !normalizeUrl(promptTpl.replaceAll('{{prompt}}', 'test'))) {
    showFormError('Prompt query URL must be a valid URL containing {{prompt}}.');
    return;
  }

  const existingId = els.customId.value.trim();
  const customIcon = els.customIcon.value.trim();
  const openMode = els.customOpenMode.value;

  state = await updateState((s) => {
    if (existingId) {
      const target = s.providers.find((p) => p.id === existingId);
      if (target) {
        target.name = name;
        target.shortName = name.slice(0, 16);
        target.url = parsed.url;
        target.origin = parsed.origin;
        target.accent = selectedColor;
        target.customIcon = customIcon;
        target.openMode = openMode;
        target.promptUrlTemplate = promptTpl;
      }
    } else {
      const newProvider = {
        id: createCustomProviderId(name),
        name,
        shortName: name.slice(0, 16),
        vendor: parsed.hostname.replace(/^www\./, ''),
        url: parsed.url,
        origin: parsed.origin,
        promptUrlTemplate: promptTpl,
        accent: selectedColor,
        customIcon,
        description: `Custom AI site hosted at ${parsed.hostname}.`,
        category: 'Custom',
        enabled: true,
        isDefault: false,
        order: s.providers.length,
        openMode,
        embedStatus: 'unknown',
        embedNote: 'Use “Check Headers” or “Try Embedded View” to verify framing support.',
        iconKey: ''
      };
      s.providers.push(newProvider);
      s.lastProviderId = newProvider.id;
    }
    return s;
  });

  closeCustomModal();
  renderProviderList();
  renderWorkspace();
  showToast(existingId ? 'Provider updated' : `${name} added to Gear AI Hub`);
}

function showFormError(msg) {
  els.customFormError.textContent = msg;
  els.customFormError.classList.remove('hidden');
}

async function consumePendingDraft() {
  const res = await sendMsg({ type: 'CONSUME_COMPOSER_DRAFT' });
  if (res?.ok && res.draft?.text) {
    els.composerInput.value = res.draft.text;
    if (res.draft.openComposer && !state.preferences?.composerOpen) {
      state = await updatePreferences({ composerOpen: true });
      renderComposer();
    }
    showToast('Selected text loaded into Prompt Bridge');
  }
}

async function sendMsg(payload) {
  try {
    return await chrome.runtime.sendMessage(payload);
  } catch (err) {
    return { ok: false, error: err?.message || 'Extension messaging unavailable.' };
  }
}

function bindEvents() {
  els.btnToggleComposer.addEventListener('click', async () => {
    state = await updatePreferences({ composerOpen: !state.preferences?.composerOpen });
    renderComposer();
    if (state.preferences.composerOpen) {
      els.composerInput.focus();
    }
  });

  els.btnCloseComposer.addEventListener('click', async () => {
    state = await updatePreferences({ composerOpen: false });
    renderComposer();
  });

  els.btnToggleSplit.addEventListener('click', () => toggleSplitMode());

  els.btnWidthMenu.addEventListener('click', (e) => {
    e.stopPropagation();
    els.livePanelWidth.textContent = `${window.innerWidth}px`;
    els.widthPopover.classList.toggle('hidden');
  });

  document.addEventListener('click', (e) => {
    if (!els.widthPopover.classList.contains('hidden') && !e.target.closest('.popover-anchor')) {
      els.widthPopover.classList.add('hidden');
    }
  });

  for (const btn of els.widthModeGroup.querySelectorAll('.seg-btn')) {
    btn.addEventListener('click', async () => {
      state = await updatePreferences({ workspaceWidthMode: btn.dataset.widthMode });
      applyWorkspaceWidth();
      if (state.splitMode) renderSplitView();
    });
  }

  els.customWidthSlider.addEventListener('input', () => {
    const val = Number(els.customWidthSlider.value);
    els.customWidthValue.textContent = `${val}px`;
    els.workspaceInner.style.maxWidth = `${val}px`;
  });

  els.customWidthSlider.addEventListener('change', async () => {
    const val = Number(els.customWidthSlider.value);
    state = await updatePreferences({ workspaceCustomWidth: val, workspaceWidthMode: 'custom' });
    applyWorkspaceWidth();
    if (state.splitMode) renderSplitView();
  });

  for (const btn of els.windowWidthGroup.querySelectorAll('.seg-btn')) {
    btn.addEventListener('click', async () => {
      const width = Number(btn.dataset.winWidth);
      state = await updatePreferences({ companionWindowWidth: width });
      applyWorkspaceWidth();
      showToast(`Companion window width set to ${width}px`);
    });
  }

  els.btnToggleTheme.addEventListener('click', async () => {
    const currentEffective = resolveTheme(state.preferences?.theme || 'dark');
    const nextTheme = currentEffective === 'dark' ? 'light' : 'dark';
    state = await updatePreferences({ theme: nextTheme });
    applyTheme();
  });

  els.btnOpenSettings.addEventListener('click', () => {
    sendMsg({ type: 'OPEN_OPTIONS_PAGE' });
  });

  els.btnCollapseNav.addEventListener('click', async () => {
    state = await updatePreferences({ navCollapsed: !state.preferences?.navCollapsed });
    renderProviderList();
    if (state.splitMode) renderSplitView();
  });

  els.providerSearch.addEventListener('input', (e) => {
    searchQuery = e.target.value;
    renderProviderList();
  });

  els.providerSearch.addEventListener('keydown', (e) => {
    if (e.key === 'Enter') {
      const first = els.providerList.querySelector('.provider-item');
      if (first) {
        selectProvider(first.dataset.providerId);
        searchQuery = '';
        els.providerSearch.value = '';
        renderProviderList();
      }
    } else if (e.key === 'Escape') {
      searchQuery = '';
      els.providerSearch.value = '';
      renderProviderList();
      els.providerSearch.blur();
    }
  });

  els.btnAddCustom.addEventListener('click', () => openCustomModal());
  els.btnCloseCustomModal.addEventListener('click', closeCustomModal);
  els.btnCancelCustomModal.addEventListener('click', closeCustomModal);
  els.customModalBackdrop.addEventListener('click', (e) => {
    if (e.target === els.customModalBackdrop) closeCustomModal();
  });

  for (const sw of els.colorSwatches.querySelectorAll('.swatch')) {
    sw.addEventListener('click', () => setModalColor(sw.dataset.color));
  }
  els.customColorPicker.addEventListener('input', (e) => setModalColor(e.target.value));
  els.customProviderForm.addEventListener('submit', handleCustomFormSubmit);

  // Composer actions
  els.btnGrabSelection.addEventListener('click', async () => {
    const res = await sendMsg({ type: 'GRAB_PAGE_SELECTION' });
    if (res?.ok && res.text) {
      els.composerInput.value = formatPromptWithTemplate(state, res.text);
      showToast('Grabbed selected text from page');
      els.composerInput.focus();
    } else {
      showToast('Highlight text on a webpage first, then click Grab Selection.');
    }
  });

  els.btnCopyPrompt.addEventListener('click', async () => {
    const text = els.composerInput.value.trim();
    if (!text) {
      showToast('Enter or grab a prompt first.');
      return;
    }
    try {
      await navigator.clipboard.writeText(text);
      showToast('Prompt copied to clipboard');
    } catch {
      showToast('Clipboard access failed');
    }
  });

  els.btnSendPrompt.addEventListener('click', async () => {
    const text = els.composerInput.value.trim();
    if (!text) {
      showToast('Enter or grab a prompt first.');
      return;
    }
    if (state.preferences?.autoCopyOnSend !== false) {
      await navigator.clipboard.writeText(text).catch(() => {});
    }
    if (state.splitMode) {
      await launchNativeSplit(state.splitLeftId, state.splitRightId, text);
      return;
    }
    const active = getActiveProvider();
    if (!active) return;
    const res = await sendMsg({
      type: 'OPEN_PROVIDER_TAB',
      providerId: active.id,
      promptText: text
    });
    if (res?.ok) {
      showToast(`Sent to ${active.shortName || active.name} · copied`);
    } else {
      showToast(res?.error || 'Could not open provider');
    }
  });

  // In-panel keyboard shortcuts
  document.addEventListener('keydown', async (e) => {
    const inInput = ['INPUT', 'TEXTAREA', 'SELECT'].includes(document.activeElement?.tagName || '');
    const mod = e.metaKey || e.ctrlKey;

    if (e.key === 'Escape') {
      if (!els.customModalBackdrop.classList.contains('hidden')) {
        closeCustomModal();
      } else if (!els.widthPopover.classList.contains('hidden')) {
        els.widthPopover.classList.add('hidden');
      }
      return;
    }

    if (mod && e.key.toLowerCase() === 'k') {
      e.preventDefault();
      if (state.preferences?.navCollapsed) {
        state = await updatePreferences({ navCollapsed: false });
        renderProviderList();
      }
      els.providerSearch.focus();
      els.providerSearch.select();
      return;
    }

    if (mod && e.key === '\\') {
      e.preventDefault();
      state = await updatePreferences({ navCollapsed: !state.preferences?.navCollapsed });
      renderProviderList();
      if (state.splitMode) renderSplitView();
      return;
    }

    if (mod && e.key === ',') {
      e.preventDefault();
      sendMsg({ type: 'OPEN_OPTIONS_PAGE' });
      return;
    }

    if (mod && e.shiftKey && e.key.toLowerCase() === 's') {
      e.preventDefault();
      toggleSplitMode();
      return;
    }

    if (!inInput && !mod && !e.altKey && /^[1-9]$/.test(e.key)) {
      const enabled = getEnabledProviders(state);
      const target = enabled[Number(e.key) - 1];
      if (target) {
        e.preventDefault();
        selectProvider(target.id);
      }
    }
  });

  // Responsive resize observer
  let resizeTimer = null;
  window.addEventListener('resize', () => {
    els.livePanelWidth.textContent = `${window.innerWidth}px`;
    clearTimeout(resizeTimer);
    resizeTimer = setTimeout(() => {
      if (state?.splitMode && state.preferences?.splitLayout === 'auto') {
        renderSplitView();
      }
    }, 120);
  });

  // Listen to storage updates from Options page or keyboard commands
  onStateChange((nextState) => {
    const prevSplit = state?.splitMode;
    const prevLast = state?.lastProviderId;
    state = nextState;
    applyTheme();
    applyWorkspaceWidth();
    renderProviderList();
    if (prevSplit !== state.splitMode || prevLast !== state.lastProviderId) {
      renderWorkspace();
    } else {
      renderComposer();
    }
    consumePendingDraft();
  });
}

async function init() {
  hydrateStaticIcons();
  state = await loadState();
  applyTheme();
  applyWorkspaceWidth();
  renderProviderList();
  renderWorkspace();
  bindEvents();
  await consumePendingDraft();
}

init();
