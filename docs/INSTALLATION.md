# Gear AI Hub – Installation & User Guide

## Requirements

- Google Chrome **116 or newer** (Chrome Side Panel API support)
- Works on macOS, Windows, Linux, and ChromeOS

---

## Option 1: Install from the Extension Folder (Unpacked)

1. Open Google Chrome.
2. Navigate to `chrome://extensions` in the address bar.
3. Turn on **Developer mode** using the toggle in the top-right corner.
4. Click **Load unpacked**.
5. Select the `gear-ai-hub` directory containing `manifest.json`.
6. Click the **Extensions (puzzle piece)** icon in the Chrome toolbar and **pin** **Gear AI Hub**.
7. Click the Gear AI Hub icon (or press `Alt+Shift+G`) to open the persistent side panel.

## Option 2: Install from the Packaged Archive

1. Unzip `dist/gear-ai-hub-v1.0.0.zip` into a permanent folder on your computer.
2. Follow steps 2–7 above, selecting the unzipped folder containing `manifest.json`.

> **Tip:** Do not delete the folder after loading it as an unpacked extension; Chrome reads extension files directly from that location.

---

## Quick Start

- **Switch Providers:** Click any AI icon in the collapsible navigation rail, or press `1`–`9` when focus is inside the side panel.
- **Search Providers:** Press `⌘K` (macOS) or `Ctrl+K` (Windows/Linux) inside the side panel to filter providers instantly.
- **Collapse Navigation Rail:** Click the sidebar toggle button at the top of the rail, or press `⌘\` / `Ctrl+\`.
- **Add Custom AI Websites:** Click **Add Custom AI** at the bottom of the navigation rail (or open **Settings → Providers**). You can customize name, URL, accent color, icon/emoji, default launch mode, and an optional query template such as `https://www.perplexity.ai/search?q={{prompt}}`.
- **Send Selected Webpage Text:**
  - Right-click any highlighted text on a webpage → **Ask Gear AI Hub** → choose a provider, **Open in Hub Prompt Composer**, or **Compare in 2 Providers (Split)**.
  - Or click **Grab Selection** inside the Prompt Bridge drawer (shortcut: `Alt+Shift+Q`).
  - On the 6 official AI sites, Gear AI Hub safely passes the one-time prompt handoff locally (45-second expiry) and inserts it into the composer without auto-submitting — or offers a floating **Insert / Copy / Dismiss** banner.
- **Theme & Width Controls:**
  - Toggle **Dark Obsidian** / **Crisp Light** directly from the top bar (or choose **Match System** in Settings).
  - Click the **Width & Layout** icon (`↔`) in the header to switch workspace presets (`Compact`, `Standard`, `Full`, `Custom px`) or set the default **Companion Window** width (`400 / 540 / 720 / 960 px`).
  - *Note:* Chrome itself owns the outer native Side Panel width; drag the left border of Chrome's side panel to resize it directly.

---

## Keyboard Shortcuts

### Global Shortcuts (customizable at `chrome://extensions/shortcuts`)

| Shortcut | Action |
| :--- | :--- |
| `Alt+Shift+G` | Open Gear AI Hub side panel |
| `Alt+Shift+N` | Switch to next enabled AI provider |
| `Alt+Shift+Q` | Grab selected webpage text into Prompt Bridge |
| `Alt+Shift+S` | Toggle two-provider Split Comparison mode |

### In-Panel Shortcuts

| Shortcut | Action |
| :--- | :--- |
| `⌘K` / `Ctrl+K` | Focus provider search |
| `⌘\` / `Ctrl+\` | Collapse / expand navigation rail |
| `⌘,` / `Ctrl+,` | Open Settings & Provider Manager |
| `⌘⇧S` / `Ctrl+Shift+S` | Toggle Split Comparison mode |
| `1` – `9` | Quick-switch to enabled provider |
| `Esc` | Clear search / close open modal or popover |

---

## Provider Compatibility & Split-Screen Findings

### Why some AI sites block iframe embedding

Major consumer AI platforms send `X-Frame-Options: DENY` / `SAMEORIGIN` and/or `Content-Security-Policy: frame-ancestors` headers to protect users from clickjacking and preserve first-party sign-in security. **Gear AI Hub never strips or bypasses security headers.**

| Provider | Official URL | Default Framing Policy | Recommended Mode |
| :--- | :--- | :--- | :--- |
| ChatGPT | `https://chatgpt.com/` | Restricted (`XFO`/`CSP`) | Tab / Companion Window / Dual Split |
| Grok | `https://grok.com/` | Restricted (`XFO`/`CSP`) | Tab / Companion Window / Dual Split |
| Google Gemini | `https://gemini.google.com/` | Restricted (Google Auth + `CSP`) | Tab / Companion Window / Dual Split |
| Claude | `https://claude.ai/` | Restricted (`CSP frame-ancestors`) | Tab / Companion Window / Dual Split |
| DeepSeek | `https://chat.deepseek.com/` | Restricted / Session-gated | Tab / Companion Window / Dual Split |
| Microsoft Copilot | `https://copilot.microsoft.com/` | Restricted (MS Auth + `CSP`) | Tab / Companion Window / Dual Split |
| Custom AI Sites | User-defined | Depends on target server | **Check Headers** or **Try Embedded View** |

For any provider, you can:
1. Click **Open in Tab** (reuses an already-open tab if enabled in Settings) — preserves 100% of existing Chrome logins.
2. Click **Companion Window** — opens a clean resizable popup window positioned beside your browser.
3. Click **Try Embedded View** — loads the URL in a standard iframe when you want to test embedding directly.
4. Click **Check Headers** — optionally requests temporary read-only permission *only for that origin* to inspect `X-Frame-Options` and `CSP frame-ancestors`.

### Two-Provider Split Comparison Mode

Gear AI Hub implements **two complementary split modes**:

1. **In-Panel Dual View:** Resizable two-pane comparison inside the Chrome side panel (with Auto Side-by-Side / Stacked switching and draggable divider). Best for embed-compatible custom AI web apps and side-by-side launch cards.
2. **Launch Dual Windows (Native Browser Split):** Opens and tiles two normal Chrome windows side-by-side covering your screen. Works reliably with **every** AI provider (ChatGPT, Claude, Gemini, Grok, DeepSeek, Copilot) while keeping full authentication, cookies, extensions, and site security intact.

---

## Privacy & Permissions

- **Zero passwords collected.**
- **Zero cookies extracted.**
- **Zero external servers, analytics, or telemetry.**
- **Zero header-stripping / security bypasses.**
- Preferences and custom providers are stored solely in `chrome.storage.local`.
- One-time prompt handoffs are stored briefly (max 45 seconds) in RAM (`chrome.storage.session`) and cleared immediately after consumption.

| Permission | Why It Is Needed |
| :--- | :--- |
| `sidePanel` | Renders the persistent Chrome Side Panel UI. |
| `storage` | Saves providers, theme, layout preferences, and temporary local prompt handoffs. |
| `contextMenus` | Adds the right-click **Ask Gear AI Hub** menu for highlighted webpage text. |
| `activeTab` + `scripting` | Reads highlighted text only when you click **Grab Selection** or press `Alt+Shift+Q`. |
| `tabs` | Reuses existing open tabs for a provider instead of creating duplicates. |
| `clipboardWrite` | Copies prompts cleanly to your clipboard. |
| `optional_host_permissions` | Requested per-origin *only* when you click **Check Headers**. |

---

## Manual Verification Checklist

After loading the unpacked extension in Chrome:

1. **Provider Switching:** Click each of the 6 default providers; verify icons, URLs, and compatibility cards update immediately.
2. **Sidebar Persistence:** Switch to Claude, collapse the nav rail, close the side panel, open a new tab, and reopen Gear AI Hub — Claude and the collapsed rail should persist.
3. **Authentication Preservation:** Sign in to ChatGPT/Gemini/Claude in a normal tab, then launch from Gear AI Hub via **Open in Tab**, **Companion Window**, and **Launch Dual Windows** — your existing session remains signed in.
4. **Custom Provider CRUD:** Add a custom AI site from the side panel, edit it in Settings, reorder it, disable/enable it, confirm context menus update, and delete it.
5. **Selection Handoff:** Highlight text on any webpage, right-click → **Ask Gear AI Hub** → **Open in Hub Prompt Composer** (and also test **Ask ChatGPT**).
6. **Theme & Width:** Toggle Dark / Light / System themes across both the side panel and Settings, adjust workspace width presets and companion window widths.
7. **Backup & Reset:** Export Settings JSON from **Settings → Privacy & Info**, reset defaults, and re-import the backup.
8. **Error Handling:** Try saving an invalid URL (e.g., `javascript:alert(1)`) or empty name — verify inline validation blocks it cleanly.
