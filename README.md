# Gear AI Hub – Multi AI Sidebar

A Manifest V3 browser extension for **Chrome, Microsoft Edge, Brave, Arc, and other Chromium browsers** that puts **ChatGPT**, **Grok**, **Google Gemini**, **Claude**, **DeepSeek**, **Microsoft Copilot**, and custom AI sites inside one persistent side panel — with two-provider split comparison, selected-text prompt handoff, dark/light themes, and strict respect for site security policies.

![Gear AI Hub Dark Sidebar](store-assets/01-sidepanel-dark.png)

## Features

- **Unified Multi-AI Sidebar** — Switch quickly between 6 default AI services plus unlimited custom AI websites (Perplexity, local UIs, etc.).
- **Two-Provider Split Comparison** — Resizable in-panel dual view for embeddable sites, plus **Native Dual Windows** tiling for frame-restricted official AI sites (preserving 100% of your existing logins).
- **Selected-Text Prompt Bridge** — Right-click selected text on any page (or press `Alt+Shift+Q`) with templates (`Raw`, `Explain`, `Summarize`, `Rewrite`, `Review Code`, `Translate`, `Custom`). One-time local handoffs — never auto-submits.
- **Dark, Light & System Themes** — Synchronized live across the side panel and Settings.
- **Keyboard-First** — `Alt+Shift+G` (open sidebar), `Alt+Shift+N` (next provider), `Alt+Shift+S` (split mode), `Alt+Shift+Q` (grab selection), `⌘K`/`Ctrl+K` (search).
- **Privacy-First** — Zero developer servers, zero analytics, zero cookies/password access, and zero `X-Frame-Options` / `CSP` header stripping.

![Gear AI Hub Split Compare](store-assets/02-split-compare-dark.png)

## Free Installation (Chrome, Edge, Brave, Arc)

1. Go to the [Releases](https://github.com/proveerhaldar-1206/gear-ai-hub/releases) page and download `gear-ai-hub-v1.0.0.zip`.
2. Unzip the downloaded file to a permanent folder on your computer.
3. Open `chrome://extensions` (or `edge://extensions` / `brave://extensions`).
4. Turn on **Developer mode** (top-right toggle).
5. Click **Load unpacked** and select the unzipped folder containing `manifest.json`.
6. Pin **Gear AI Hub** from the toolbar puzzle icon and press `Alt+Shift+G`.

For more details, see [docs/INSTALLATION.md](docs/INSTALLATION.md).

## Project Structure

```text
gear-ai-hub/
├── manifest.json                 # Manifest V3 config
├── background/service-worker.js  # Side panel, menus, shortcuts, tab/window orchestration
├── content/prompt-bridge.js      # Minimal content script (6 official AI origins only)
├── shared/                       # Providers, inline SVG icons, storage helpers, theme tokens
├── sidepanel/                    # Persistent side panel UI, split view, composer, custom modal
├── options/                      # Settings & Provider Manager page
├── icons/                        # PNG icons (16, 32, 48, 128)
├── store-assets/                 # Screenshots (1280×800) & promo tile (440×280)
├── docs/                         # Installation guide & store submission pack
├── PRIVACY.md                    # Public privacy policy
└── scripts/                      # Validation suite & packaging script
```

## Development, Validation & Packaging

```bash
node scripts/validate.mjs
./scripts/package.sh          # Standard release zip (includes README & install guide)
./scripts/package.sh --store  # Clean store-only zip (runtime files only)
```

## Privacy

Gear AI Hub stores all data locally in your browser via `chrome.storage` and never transmits data to any developer server. See the full [Privacy Policy](PRIVACY.md).

## Disclaimer

Gear AI Hub is an independent third-party launcher and productivity tool. It is not affiliated with, sponsored by, or endorsed by OpenAI, xAI, Google, Anthropic, DeepSeek, or Microsoft. All product names and trademarks belong to their respective owners.
