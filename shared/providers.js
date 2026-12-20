/**
 * Shared provider registry, official URLs, default compatibility metadata,
 * prompt templates, and brand SVG marks (no external assets or tracking).
 */

export const DEFAULT_PROVIDERS = [
  {
    id: 'chatgpt',
    name: 'ChatGPT',
    shortName: 'ChatGPT',
    vendor: 'OpenAI',
    url: 'https://chatgpt.com/',
    origin: 'https://chatgpt.com',
    promptUrlTemplate: 'https://chatgpt.com/?q={{prompt}}',
    accent: '#10a37f',
    description: 'OpenAI conversational assistant, reasoning, coding, and voice.',
    category: 'General AI',
    enabled: true,
    isDefault: true,
    order: 0,
    openMode: 'smart',
    embedStatus: 'restricted',
    embedNote: 'ChatGPT enforces X-Frame-Options / CSP frame-ancestors to protect user accounts and logins.',
    iconKey: 'chatgpt'
  },
  {
    id: 'grok',
    name: 'Grok',
    shortName: 'Grok',
    vendor: 'xAI',
    url: 'https://grok.com/',
    origin: 'https://grok.com',
    promptUrlTemplate: '',
    accent: '#e2e8f0',
    description: 'xAI real-time assistant with web awareness and fast reasoning.',
    category: 'General AI',
    enabled: true,
    isDefault: true,
    order: 1,
    openMode: 'smart',
    embedStatus: 'restricted',
    embedNote: 'Grok applies frame restrictions and first-party session cookies; launch in a tab or companion window for full login.',
    iconKey: 'grok'
  },
  {
    id: 'gemini',
    name: 'Google Gemini',
    shortName: 'Gemini',
    vendor: 'Google',
    url: 'https://gemini.google.com/',
    origin: 'https://gemini.google.com',
    promptUrlTemplate: '',
    accent: '#4285f4',
    description: 'Google multimodal assistant integrated with your Google account.',
    category: 'General AI',
    enabled: true,
    isDefault: true,
    order: 2,
    openMode: 'smart',
    embedStatus: 'restricted',
    embedNote: 'Google Gemini blocks cross-origin framing and Google Sign-In prohibits embedded iframes.',
    iconKey: 'gemini'
  },
  {
    id: 'claude',
    name: 'Claude',
    shortName: 'Claude',
    vendor: 'Anthropic',
    url: 'https://claude.ai/',
    origin: 'https://claude.ai',
    promptUrlTemplate: '',
    accent: '#d97757',
    description: 'Anthropic assistant focused on deep reasoning, writing, and code.',
    category: 'General AI',
    enabled: true,
    isDefault: true,
    order: 3,
    openMode: 'smart',
    embedStatus: 'restricted',
    embedNote: 'Claude enforces strict CSP frame-ancestors policies to prevent clickjacking.',
    iconKey: 'claude'
  },
  {
    id: 'deepseek',
    name: 'DeepSeek',
    shortName: 'DeepSeek',
    vendor: 'DeepSeek',
    url: 'https://chat.deepseek.com/',
    origin: 'https://chat.deepseek.com',
    promptUrlTemplate: '',
    accent: '#4d6bfe',
    description: 'Open-weights frontier reasoning and coding assistant.',
    category: 'Reasoning & Code',
    enabled: true,
    isDefault: true,
    order: 4,
    openMode: 'smart',
    embedStatus: 'restricted',
    embedNote: 'DeepSeek may restrict iframe embedding and third-party cookie auth; tab or companion window preserves login reliably.',
    iconKey: 'deepseek'
  },
  {
    id: 'copilot',
    name: 'Microsoft Copilot',
    shortName: 'Copilot',
    vendor: 'Microsoft',
    url: 'https://copilot.microsoft.com/',
    origin: 'https://copilot.microsoft.com',
    promptUrlTemplate: '',
    accent: '#22b8cf',
    description: 'Microsoft AI companion for everyday research, writing, and work.',
    category: 'General AI',
    enabled: true,
    isDefault: true,
    order: 5,
    openMode: 'smart',
    embedStatus: 'restricted',
    embedNote: 'Microsoft Copilot enforces frame-ancestors / Microsoft account iframe restrictions.',
    iconKey: 'copilot'
  }
];

export const DEFAULT_PROMPT_TEMPLATES = [
  { id: 'raw', label: 'Raw text', template: '{{text}}' },
  { id: 'explain', label: 'Explain', template: 'Explain the following clearly and concisely:\n\n{{text}}' },
  { id: 'summarize', label: 'Summarize', template: 'Summarize the key points as bullet items:\n\n{{text}}' },
  { id: 'rewrite', label: 'Rewrite', template: 'Rewrite the following to be clearer and more polished:\n\n{{text}}' },
  { id: 'code', label: 'Review Code', template: 'Review this code for bugs, edge cases, and improvements:\n\n```\n{{text}}\n```' },
  { id: 'translate', label: 'Translate', template: 'Translate the following to English (preserving tone and meaning):\n\n{{text}}' }
];

export const PROVIDER_SVG_MAP = {
  chatgpt: `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.75" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
    <path d="M12 3a4.2 4.2 0 0 1 3.9 2.66 4.2 4.2 0 0 1 4.17 5.29A4.2 4.2 0 0 1 17.5 18a4.2 4.2 0 0 1-5.5 3 4.2 4.2 0 0 1-7.43-1.4A4.2 4.2 0 0 1 3.93 13a4.2 4.2 0 0 1 2.57-7A4.2 4.2 0 0 1 12 3Z"/>
    <polygon points="12 8.2 15.3 10.1 15.3 13.9 12 15.8 8.7 13.9 8.7 10.1 12 8.2" stroke-width="1.5"/>
  </svg>`,
  grok: `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
    <path d="M4 20 20 4"/>
    <circle cx="12" cy="12" r="7.5" stroke-width="1.7"/>
    <path d="M8.5 8.5 15.5 15.5" stroke-width="1.5" stroke-opacity="0.55"/>
  </svg>`,
  gemini: `<svg viewBox="0 0 24 24" fill="currentColor" aria-hidden="true">
    <path d="M12 2.2c.65 4.85 4.95 9.15 9.8 9.8-4.85.65-9.15 4.95-9.8 9.8-.65-4.85-4.95-9.15-9.8-9.8 4.85-.65 9.15-4.95 9.8-9.8Z"/>
  </svg>`,
  claude: `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" aria-hidden="true">
    <path d="M12 3v18M3 12h18M5.6 5.6l12.8 12.8M18.4 5.6 5.6 18.4"/>
    <circle cx="12" cy="12" r="2.2" fill="currentColor" stroke="none"/>
  </svg>`,
  deepseek: `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
    <path d="M3 13c1.6-4.5 5.4-7 9.8-7 3.7 0 6.5 2 8.2 5.4-1.5 4.7-4.8 7.6-9.5 7.6-2.5 0-4.7-.8-6.4-2.3"/>
    <circle cx="15.5" cy="10.2" r="1.2" fill="currentColor" stroke="none"/>
    <path d="M3 13c2.4 0 3.7 1.3 4.8 3.2"/>
  </svg>`,
  copilot: `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
    <path d="M6.5 16.5C4.5 15 4 11.8 5.8 9.2c1.4-2 3.8-3 6.2-2.2 1.8.6 3 2.3 2.8 4.4"/>
    <path d="M17.5 7.5c2 1.5 2.5 4.7.7 7.3-1.4 2-3.8 3-6.2 2.2-1.8-.6-3-2.3-2.8-4.4"/>
    <circle cx="12" cy="12" r="1.6" fill="currentColor" stroke="none"/>
  </svg>`
};

export function getProviderIconMarkup(provider) {
  if (provider?.iconKey && PROVIDER_SVG_MAP[provider.iconKey]) {
    return PROVIDER_SVG_MAP[provider.iconKey];
  }
  const label = (provider?.customIcon || provider?.shortName || provider?.name || 'AI').trim();
  const isEmoji = /[\p{Extended_Pictographic}]/u.test(label);
  if (isEmoji) {
    return `<span class="provider-emoji">${escapeHtml([...label][0])}</span>`;
  }
  const initials = label
    .split(/\s+/)
    .slice(0, 2)
    .map((p) => p[0] || '')
    .join('')
    .toUpperCase()
    .slice(0, 2);
  return `<span class="provider-initials">${escapeHtml(initials || 'AI')}</span>`;
}

export function normalizeUrl(raw) {
  const value = (raw || '').trim();
  if (!value) return null;
  const candidate = /^https?:\/\//i.test(value) ? value : `https://${value}`;
  try {
    const parsed = new URL(candidate);
    if (parsed.protocol !== 'https:' && parsed.protocol !== 'http:') {
      return null;
    }
    return {
      url: parsed.href,
      origin: parsed.origin,
      hostname: parsed.hostname,
      isHttps: parsed.protocol === 'https:'
    };
  } catch {
    return null;
  }
}

export function buildPromptUrl(provider, promptText) {
  if (!provider?.promptUrlTemplate || !promptText) return provider?.url || '';
  if (!provider.promptUrlTemplate.includes('{{prompt}}')) return provider.url;
  const encoded = encodeURIComponent(promptText);
  return provider.promptUrlTemplate.replace('{{prompt}}', encoded);
}

export function escapeHtml(str) {
  return String(str ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

export function isValidCustomIconColor(color) {
  return typeof color === 'string' && /^#[0-9a-fA-F]{6}$/.test(color);
}
