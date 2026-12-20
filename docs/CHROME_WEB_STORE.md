# Chrome Web Store Submission Pack — Gear AI Hub

Everything you need to upload **Gear AI Hub – Multi AI Sidebar** cleanly to the Chrome Web Store (and optionally Microsoft Edge Add-ons).

> **Before publishing:** Host [PRIVACY.md](../PRIVACY.md) at a public URL (GitHub Pages works great). Your store assets are already ready in `store-assets/`.

---

## 1. Upload Package

- **Store-ready zip:** `dist/gear-ai-hub-v1.0.0-store.zip` (built via `./scripts/package.sh --store`; contains only runtime files, excludes `docs/` and `README.md`)
- **Manifest checks passed:**
  - `manifest_version`: `3`
  - `name`: `Gear AI Hub – Multi AI Sidebar` (30 / 45 chars)
  - `short_name`: `Gear AI Hub` (11 / 12 chars)
  - `description`: 124 / 132 chars (trimmed to satisfy the Chrome Web Store 132-character limit)

---

## 2. Store Listing Copy

- **Title:** `Gear AI Hub – Multi AI Sidebar`
- **Summary (from `manifest.json`):**  
  `Access ChatGPT, Grok, Gemini, Claude, DeepSeek, Copilot & custom AI sites in a unified Chrome side panel with split compare.`
- **Category:** `Productivity` → `Tools` (or `Workflow & Planning`)
- **Language:** `English`

### Detailed Description (copy-paste ready)

```text
Gear AI Hub brings your favorite AI assistants into one fast, clean Chrome Side Panel — without bypassing website security or touching your logins.

KEY FEATURES
• Unified Multi-AI Sidebar: Quickly switch between ChatGPT, Grok, Google Gemini, Claude, DeepSeek, and Microsoft Copilot, plus add unlimited custom AI websites (Perplexity, local tools, or internal assistants).
• Two-Provider Split Comparison: Compare two AI services side by side using either an in-panel resizable split view (for embeddable sites) or Native Dual Windows tiling (for frame-restricted official sites while keeping 100% of your browser logins).
• Selected-Text Prompt Handoff: Right-click selected text on any page (or press Alt+Shift+Q) to send it into the built-in Prompt Composer or directly to a provider using reusable templates (Raw, Explain, Summarize, Rewrite, Review Code, Translate, or Custom).
• Safe & Non-Intrusive: Prompt handoffs are one-time, local, expire quickly, and never auto-submit.
• Keyboard-First Workflow: Toggle sidebar, switch providers (Alt+Shift+N), toggle split mode (Alt+Shift+S), and grab selected text (Alt+Shift+Q).
• Dark, Light & System Themes: Synchronized live across the side panel and Options page.

PRIVACY & SECURITY FIRST
• 100% local storage — no developer servers, no analytics, no telemetry, no ads.
• Never strips X-Frame-Options or Content-Security-Policy headers.
• Never reads passwords, authentication cookies, tokens, or chat histories.
• Optional framing compatibility check requests read-only host permission only for the specific origin you choose to test.

DISCLAIMER
Gear AI Hub is an independent third-party launcher and productivity tool. It is not affiliated with, sponsored by, or endorsed by OpenAI, xAI, Google, Anthropic, DeepSeek, or Microsoft. All product names and trademarks belong to their respective owners.
```

---

## 3. Privacy Practices Tab (Exact Answers)

### Single Purpose Description
```text
Gear AI Hub provides a unified Chrome side panel to launch, organize, compare side-by-side, and send user-selected text prompts to AI web assistants and user-configured custom AI URLs.
```

### Permission Justifications

| Field | Justification (copy-paste ready) |
| :--- | :--- |
| **`sidePanel`** | Renders the extension's persistent multi-AI sidebar workspace inside Chrome's native Side Panel API. |
| **`storage`** | Stores user preferences, provider lists, custom prompt templates, and optional framing-header test cache in `chrome.storage.local`, plus short-lived (max 45s) one-time prompt handoffs in `chrome.storage.session`. No data leaves the device to any developer server. |
| **`contextMenus`** | Adds right-click menu entries allowing users to open the side panel or send selected webpage text to the Prompt Composer, split compare, or a chosen AI provider. |
| **`activeTab`** | Allows reading selected text from the currently active tab strictly when triggered by the user's keyboard shortcut (`Alt+Shift+Q`) or "Grab Selection" button. |
| **`tabs`** | Checks whether an already-open tab matches the origin of a chosen AI provider so the extension can focus and reuse that existing tab instead of opening duplicate tabs and disrupting user logins. |
| **`scripting`** | Executes a small inline function on the active tab (only after explicit user action via `activeTab`) to read `window.getSelection().toString()` for the Prompt Composer. |
| **`clipboardWrite`** | Lets users copy formatted prompts to the clipboard so they can easily paste into frame-restricted AI sites or native split windows. |
| **`optional_host_permissions` (`https://*/*`, `http://*/*`)** | Not requested at install time. Used solely when a user explicitly clicks to run a read-only compatibility probe for a specific provider URL in Settings, checking `X-Frame-Options` and `CSP frame-ancestors` headers with `credentials: "omit"`. |
| **`content_scripts` (6 official AI origins)** | Scoped strictly to `chatgpt.com`, `grok.com`, `gemini.google.com`, `claude.ai`, `chat.deepseek.com`, and `copilot.microsoft.com`. Retrieves a one-time user-initiated prompt handoff from `chrome.storage.session` and places it into an empty composer box with a dismissible toast. Never auto-submits or reads existing conversations/cookies. |
| **Remote Code** | **No, I am not using remote code.** All JavaScript, CSS, SVG icons, and HTML are packaged locally inside the extension. |

### Data Collection Disclosures
- **Does the extension collect or transmit user data to external servers?** → **No** (all storage is local on-device via `chrome.storage`).
- **Certify compliance with Chrome Web Store Limited Use & Data policies:**
  - Not sold to third parties: **Yes**
  - Not used for unrelated purposes: **Yes**
  - Not used to determine creditworthiness or lending: **Yes**
- **Privacy Policy URL:** Public URL pointing to your hosted `PRIVACY.md` (e.g., `https://<username>.github.io/<repo>/PRIVACY`).

---

## 4. Reviewer Testing Notes (Paste into "Notes for reviewer")

```text
1. Click the Gear AI Hub toolbar icon (or press Alt+Shift+G) to open the Side Panel.
2. The 6 default AI providers are intentionally marked as frame-restricted to respect X-Frame-Options / CSP frame-ancestors policies; clicking Launch opens or reuses a standard browser tab or companion window preserving existing Chrome logins.
3. Click Split Mode (or Alt+Shift+S) to test Native Dual Windows tiling or in-panel split view with embeddable custom URLs.
4. Select text on any webpage, right-click → "Ask Gear AI Hub", and choose "Open in Hub Prompt Composer" or a provider to test the one-time local handoff (never auto-submits).
5. Open Options → Compatibility Check to see the optional per-origin host permission prompt (only triggered manually; uses fetch with credentials: "omit").
```

---

## 5. Store Visual Assets Checklist

| Asset | Required Size | Notes |
| :--- | :--- | :--- |
| Store icon | `128 × 128` PNG | Ready: `icons/icon128.png` |
| Screenshots (1–5) | `1280 × 800` or `640 × 400` PNG/JPG | Suggested shots: (1) Side panel dark theme, (2) Split mode comparison, (3) Prompt Composer + templates, (4) Options & Custom Provider Manager, (5) Light theme |
| Small promo tile *(recommended)* | `440 × 280` PNG/JPG | Clean logo + "Multi-AI Sidebar & Split Compare" |

---

## 6. Publishing Steps

### Chrome Web Store
1. Sign up at the [Chrome Web Store Developer Dashboard](https://chrome.google.com/webstore/devconsole) (one-time \$5 fee).
2. Click **New Item** and upload `dist/gear-ai-hub-v1.0.0-store.zip`.
3. Fill in the **Store Listing**, **Privacy Practices**, and **Distribution** tabs using Sections 2–5 above.
4. Tip: Consider publishing as **Unlisted** first to test installation via link, then switch to **Public** once confirmed.
5. Submit for review (typical review takes 1–3 business days).

### Microsoft Edge Add-ons *(Free alternative / bonus)*
- The exact same `dist/gear-ai-hub-v1.0.0-store.zip` works on [Microsoft Edge Partner Center](https://partner.microsoft.com/dashboard/microsoftedge/overview) with **no registration fee**.
