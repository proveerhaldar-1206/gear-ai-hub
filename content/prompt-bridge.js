/**
 * Gear AI Hub – Minimal Prompt Bridge Content Script
 *
 * Scoped exclusively to the 6 official AI provider origins in manifest.json.
 * Privacy guarantee:
 * - Only asks the background service worker for a one-time user-initiated prompt handoff.
 * - Never reads passwords, cookies, tokens, or existing conversation messages.
 * - Never transmits any data to external servers.
 * - Never auto-submits prompts.
 */

(() => {
  'use strict';

  const HOST_ID = 'gear-ai-hub-prompt-toast';

  function findComposerElement() {
    const selectors = [
      '#prompt-textarea',
      'textarea[placeholder]',
      'textarea:not([disabled]):not([readonly])',
      'div[contenteditable="true"][role="textbox"]',
      'div[contenteditable="true"].ProseMirror',
      'div[contenteditable="true"]'
    ];
    for (const sel of selectors) {
      const candidates = document.querySelectorAll(sel);
      for (const el of candidates) {
        const rect = el.getBoundingClientRect();
        if (rect.width > 80 && rect.height > 20) {
          return el;
        }
      }
    }
    return null;
  }

  function isComposerEmpty(el) {
    if (!el) return false;
    if (el.tagName === 'TEXTAREA' || el.tagName === 'INPUT') {
      return !el.value.trim();
    }
    return !(el.innerText || el.textContent || '').trim();
  }

  function insertTextIntoComposer(el, text) {
    if (!el || !text) return false;
    el.focus();

    if (el.tagName === 'TEXTAREA' || el.tagName === 'INPUT') {
      const proto = Object.getPrototypeOf(el);
      const setter = Object.getOwnPropertyDescriptor(proto, 'value')?.set;
      if (setter) {
        setter.call(el, text);
      } else {
        el.value = text;
      }
      el.dispatchEvent(new Event('input', { bubbles: true }));
      el.dispatchEvent(new Event('change', { bubbles: true }));
      return true;
    }

    if (el.isContentEditable) {
      // Use standard execCommand fallback or Range insertion so React/ProseMirror registers the edit
      const inserted = document.execCommand && document.execCommand('insertText', false, text);
      if (!inserted) {
        el.textContent = text;
        el.dispatchEvent(new InputEvent('input', { bubbles: true, inputType: 'insertText', data: text }));
      }
      return true;
    }

    return false;
  }

  function showToast(text, initiallyInserted) {
    const existing = document.getElementById(HOST_ID);
    if (existing) existing.remove();

    const host = document.createElement('div');
    host.id = HOST_ID;
    host.style.cssText = 'position:fixed;bottom:20px;right:20px;z-index:2147483647;font-family:-apple-system,BlinkMacSystemFont,"Segoe UI",Roboto,sans-serif;';

    const shadow = host.attachShadow({ mode: 'open' });
    const style = document.createElement('style');
    style.textContent = `
      .card {
        display: flex;
        align-items: center;
        gap: 10px;
        max-width: 400px;
        padding: 10px 12px;
        border-radius: 14px;
        background: rgba(11, 18, 32, 0.96);
        color: #f1f5f9;
        border: 1px solid rgba(56, 189, 248, 0.4);
        box-shadow: 0 12px 34px rgba(0, 0, 0, 0.45);
        backdrop-filter: blur(12px);
        font-size: 12.5px;
        line-height: 1.35;
      }
      .dot {
        width: 8px;
        height: 8px;
        border-radius: 50%;
        background: linear-gradient(135deg, #22d3ee, #6366f1);
        flex-shrink: 0;
      }
      .msg {
        flex: 1;
        min-width: 0;
      }
      .title {
        font-weight: 600;
        font-size: 12px;
        color: #38bdf8;
      }
      .sub {
        color: #cbd5e1;
        font-size: 11.5px;
        white-space: nowrap;
        overflow: hidden;
        text-overflow: ellipsis;
      }
      .actions {
        display: flex;
        align-items: center;
        gap: 6px;
        flex-shrink: 0;
      }
      button {
        border: 1px solid rgba(148, 163, 184, 0.25);
        background: rgba(30, 41, 59, 0.85);
        color: #f8fafc;
        border-radius: 8px;
        padding: 5px 9px;
        font-size: 11.5px;
        font-weight: 600;
        cursor: pointer;
      }
      button:hover {
        background: rgba(51, 65, 85, 0.95);
      }
      button.primary {
        background: linear-gradient(135deg, #06b6d4, #6366f1);
        border-color: transparent;
        color: #fff;
      }
      button.close {
        padding: 4px 7px;
        background: transparent;
        border-color: transparent;
        color: #94a3b8;
      }
    `;

    const card = document.createElement('div');
    card.className = 'card';

    const dot = document.createElement('span');
    dot.className = 'dot';

    const msg = document.createElement('div');
    msg.className = 'msg';
    const title = document.createElement('div');
    title.className = 'title';
    title.textContent = initiallyInserted ? 'Gear AI Hub · Prompt inserted' : 'Gear AI Hub · Prompt ready';
    const sub = document.createElement('div');
    sub.className = 'sub';
    sub.textContent = initiallyInserted
      ? 'Review and press Enter when ready.'
      : text.replace(/\s+/g, ' ').slice(0, 72);
    msg.append(title, sub);

    const actions = document.createElement('div');
    actions.className = 'actions';

    if (!initiallyInserted) {
      const insertBtn = document.createElement('button');
      insertBtn.className = 'primary';
      insertBtn.textContent = 'Insert';
      insertBtn.addEventListener('click', () => {
        const el = findComposerElement();
        if (el && insertTextIntoComposer(el, text)) {
          title.textContent = 'Gear AI Hub · Prompt inserted';
          sub.textContent = 'Review and press Enter when ready.';
          insertBtn.remove();
        } else {
          sub.textContent = 'Click the chat box, or use Copy.';
        }
      });
      actions.appendChild(insertBtn);
    }

    const copyBtn = document.createElement('button');
    copyBtn.textContent = 'Copy';
    copyBtn.addEventListener('click', async () => {
      try {
        await navigator.clipboard.writeText(text);
        copyBtn.textContent = 'Copied';
        setTimeout(() => {
          copyBtn.textContent = 'Copy';
        }, 1400);
      } catch {
        copyBtn.textContent = 'Failed';
      }
    });

    const closeBtn = document.createElement('button');
    closeBtn.className = 'close';
    closeBtn.setAttribute('aria-label', 'Dismiss');
    closeBtn.textContent = '×';
    closeBtn.addEventListener('click', () => host.remove());

    actions.append(copyBtn, closeBtn);
    card.append(dot, msg, actions);
    shadow.append(style, card);
    document.documentElement.appendChild(host);

    setTimeout(() => {
      if (host.isConnected) host.remove();
    }, 18000);
  }

  async function init() {
    if (window.top !== window.self) return; // Never inject prompt toast inside embedded iframes
    if (!chrome?.runtime?.sendMessage) return;

    let response;
    try {
      response = await chrome.runtime.sendMessage({ type: 'GET_PENDING_PROMPT' });
    } catch {
      return;
    }

    const text = response?.handoff?.text;
    if (!text) return;

    // Wait briefly for SPA composer hydration (up to ~4 seconds)
    let attempts = 0;
    const tryInsert = () => {
      attempts += 1;
      const composer = findComposerElement();
      if (composer && isComposerEmpty(composer)) {
        const ok = insertTextIntoComposer(composer, text);
        showToast(text, ok);
        return;
      }
      if (attempts < 10) {
        setTimeout(tryInsert, 400);
      } else {
        showToast(text, false);
      }
    };

    tryInsert();
  }

  init();
})();
