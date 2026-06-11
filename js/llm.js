// Provider-agnostic LLM client for bring-your-own-key, browser-direct use.
//
// This site is deliberately dependency-free (no bundler, no CDN scripts), so
// providers are called over raw fetch:
//   - Anthropic: the Messages API supports CORS when the request includes the
//     `anthropic-dangerous-direct-browser-access: true` header. Safe here
//     because the key is the *user's own*, entered locally and never shipped.
//   - Everything else (OpenAI, OpenRouter, Ollama, LM Studio, etc.) speaks the
//     OpenAI-compatible /chat/completions shape.

export const PROVIDER_DEFAULTS = {
  anthropic: { model: 'claude-opus-4-8', baseUrl: 'https://api.anthropic.com' },
  openai: { model: 'gpt-4o-mini', baseUrl: 'https://api.openai.com/v1' },
  openrouter: { model: 'anthropic/claude-sonnet-4-6', baseUrl: 'https://openrouter.ai/api/v1' },
  ollama: { model: 'llama3.2', baseUrl: 'http://localhost:11434/v1' },
  custom: { model: '', baseUrl: '' },
};

// Ask the model a question and get a JSON object back.
// `schema` is a JSON Schema used for structured output where the provider
// supports it; parsing falls back to fence-stripping for providers that don't.
export async function chatJSON(settings, { system, user, schema }) {
  const text =
    settings.provider === 'anthropic'
      ? await anthropicChat(settings, { system, user, schema })
      : await openaiChat(settings, { system, user, schema });
  return parseLooseJSON(text);
}

async function anthropicChat(settings, { system, user, schema }) {
  const body = {
    model: settings.model || PROVIDER_DEFAULTS.anthropic.model,
    max_tokens: 2048,
    thinking: { type: 'adaptive' },
    system,
    messages: [{ role: 'user', content: user }],
  };
  if (schema) {
    body.output_config = { format: { type: 'json_schema', schema } };
  }

  let res = await anthropicFetch(settings, body);
  if (res.status === 400 && (schema || body.thinking)) {
    // Older models may reject structured outputs or adaptive thinking —
    // retry plain and rely on the JSON-parsing fallback.
    delete body.output_config;
    delete body.thinking;
    res = await anthropicFetch(settings, body);
  }
  if (!res.ok) throw await apiError('Anthropic', res);

  const data = await res.json();
  const block = data.content.find((b) => b.type === 'text');
  if (!block) throw new Error('Anthropic returned no text content');
  return block.text;
}

function anthropicFetch(settings, body) {
  return fetch('https://api.anthropic.com/v1/messages', {
    method: 'POST',
    headers: {
      'content-type': 'application/json',
      'x-api-key': settings.apiKey,
      'anthropic-version': '2023-06-01',
      'anthropic-dangerous-direct-browser-access': 'true',
    },
    body: JSON.stringify(body),
  });
}

async function openaiChat(settings, { system, user, schema }) {
  const defaults = PROVIDER_DEFAULTS[settings.provider] || PROVIDER_DEFAULTS.custom;
  const baseUrl = (settings.baseUrl || defaults.baseUrl).replace(/\/$/, '');
  if (!baseUrl) throw new Error('Set a base URL for this provider in settings');

  const headers = { 'content-type': 'application/json' };
  if (settings.apiKey) headers.authorization = `Bearer ${settings.apiKey}`;

  const body = {
    model: settings.model || defaults.model,
    messages: [
      { role: 'system', content: system },
      { role: 'user', content: user },
    ],
  };
  if (schema) body.response_format = { type: 'json_object' };

  let res = await fetch(`${baseUrl}/chat/completions`, {
    method: 'POST',
    headers,
    body: JSON.stringify(body),
  });
  if (res.status === 400 && body.response_format) {
    delete body.response_format;
    res = await fetch(`${baseUrl}/chat/completions`, {
      method: 'POST',
      headers,
      body: JSON.stringify(body),
    });
  }
  if (!res.ok) throw await apiError('LLM provider', res);

  const data = await res.json();
  const text = data.choices?.[0]?.message?.content;
  if (!text) throw new Error('Provider returned no text content');
  return text;
}

async function apiError(name, res) {
  let detail = '';
  try {
    const data = await res.json();
    detail = data.error?.message || JSON.stringify(data).slice(0, 200);
  } catch {
    /* non-JSON error body */
  }
  return new Error(`${name} error (HTTP ${res.status}): ${detail}`);
}

function parseLooseJSON(text) {
  const start = text.indexOf('{');
  const end = text.lastIndexOf('}');
  if (start === -1 || end === -1) throw new Error(`Model did not return JSON: ${text.slice(0, 120)}`);
  return JSON.parse(text.slice(start, end + 1));
}
