# Privacy Policy — Gear AI Hub

**Last updated:** December 20, 2026  
**Extension:** Gear AI Hub – Multi AI Sidebar (Chrome Extension, Manifest V3)

Gear AI Hub is designed to run entirely locally inside your browser. We do **not** operate any backend servers, collect personal information, display ads, or run analytics/telemetry.

## 1. Data Stored Locally on Your Device

Gear AI Hub uses Chrome's built-in storage APIs strictly to keep the extension working for you:

- **Persistent local settings (`chrome.storage.local`):** Your provider list (default and custom AI URLs you add), prompt templates, UI preferences (theme, layout, split-view settings, context menu toggle), last active provider, and optional framing-header compatibility cache (`status`, `headerSummary`, `checkedAt`).
- **Temporary session handoffs (`chrome.storage.session`):** When you send selected text to an AI provider or the hub composer, the prompt is held briefly in browser session memory and automatically removed once consumed (or expired after 45 seconds for provider handoffs).

This data stays on your device and is never transmitted to the extension developer.

## 2. Data We Never Collect or Access

Gear AI Hub does **not** collect, read, transmit, or sell:

- Passwords, login credentials, authentication tokens, or cookies
- Browsing history or tabs outside matching an open AI provider origin to reuse your tab
- Existing conversation histories from any AI website
- Personal identity data (name, email, IP address, location)
- Usage analytics, crash telemetry, or advertising identifiers

## 3. Permissions & Network Activity

- **No developer servers:** The extension never phones home to any external API controlled by the developer.
- **Optional compatibility probe:** Only if you explicitly trigger the framing compatibility check in Settings and grant temporary host permission for that specific origin, Gear AI Hub makes a single read-only `HEAD`/`GET` request with `credentials: "omit"` (no cookies sent) directly to that URL to inspect `X-Frame-Options` and `CSP frame-ancestors` headers.
- **Third-party AI websites:** When you open ChatGPT, Grok, Gemini, Claude, DeepSeek, Copilot, or any custom AI website (in a tab, companion window, or side-panel iframe), your browser connects directly to that service under its own terms and privacy policy. Gear AI Hub does not proxy, log, or alter your traffic with those sites, and never strips or bypasses security headers.

## 4. Content Script Scope

The extension includes a minimal content script (`content/prompt-bridge.js`) scoped exclusively to the six default AI provider origins (`chatgpt.com`, `grok.com`, `gemini.google.com`, `claude.ai`, `chat.deepseek.com`, `copilot.microsoft.com`). It runs only to insert a one-time prompt handoff that you initiated into an empty composer box (never auto-submitting) and never reads existing chat messages or account data.

## 5. Data Retention & Deletion

Because all data is stored locally in Chrome:

- You can edit or delete custom providers and reset settings inside the extension's Options page at any time.
- You can revoke any optional site permissions under `chrome://extensions` → **Gear AI Hub** → **Details** → **Site access**.
- Uninstalling Gear AI Hub immediately removes all locally stored extension data.

## 6. Changes to This Policy

If a future version of Gear AI Hub changes how data is handled, this policy will be updated with a new effective date before the updated extension is released.

## 7. Contact

For privacy questions or support, please open an issue at:  
[https://github.com/proveerhaldar-1206/gear-ai-hub/issues](https://github.com/proveerhaldar-1206/gear-ai-hub/issues)

Source / repository:  
[https://github.com/proveerhaldar-1206/gear-ai-hub](https://github.com/proveerhaldar-1206/gear-ai-hub)
