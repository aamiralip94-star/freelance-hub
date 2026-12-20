import { randomUUID } from 'node:crypto';
import fs from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { GoogleGenAI } from '@google/genai';
import { AIProviderConfig, AIGeneratedAsset } from '../models/ai-os.js';
import { Asset } from '../models/platform.js';
import { ApiError } from '../utils/apiError.js';
import { ollamaEndpoint, validateAIResult } from './ai-runtime.js';
import { reserveUpload } from './upload.service.js';
import { recordAIUsage, logAIError } from './ai-audit.service.js';

const UPLOADS_DIR = fileURLToPath(new URL('../../uploads/', import.meta.url));

let geminiClient = null;
let geminiBetaClient = null;
const providerInvalidUntil = new Map();
const INVALID_KEY_COOLDOWN_MS = 5 * 60 * 1000;

function isProviderHealthy(name) {
  const until = providerInvalidUntil.get(name) || 0;
  return Date.now() >= until;
}

function getGeminiClient(beta = false) {
  const apiKey = process.env.GEMINI_API_KEY;
  if (!apiKey) throw new ApiError('GEMINI_API_KEY is not configured on the server', 503);
  if (beta) {
    if (!geminiBetaClient) {
      geminiBetaClient = new GoogleGenAI({
        apiKey,
        apiVersion: 'v1beta',
        httpOptions: { headers: { 'User-Agent': 'aistudio-build' }, timeout: 300000 },
      });
    }
    return geminiBetaClient;
  }
  if (!geminiClient) {
    geminiClient = new GoogleGenAI({
      apiKey,
      httpOptions: { headers: { 'User-Agent': 'aistudio-build' } },
    });
  }
  return geminiClient;
}

function isProviderKeyPresent(name) {
  if (name === 'gemini') return !!process.env.GEMINI_API_KEY;
  if (name === 'openai') return !!process.env.OPENAI_API_KEY;
  if (name === 'anthropic') return !!process.env.ANTHROPIC_API_KEY;
  if (name === 'ollama') return !!process.env.OLLAMA_MODEL;
  return false;
}

function defaultModelFor(provider) {
  if (provider === 'gemini') return process.env.GEMINI_MODEL || 'gemini-helium';
  if (provider === 'openai') return process.env.OPENAI_MODEL || 'gpt-4.1-mini';
  if (provider === 'anthropic') return process.env.ANTHROPIC_MODEL || 'claude-sonnet-4-20250514';
  return process.env.OLLAMA_MODEL || '';
}

export async function getAIConfig() {
  let doc = await AIProviderConfig.findOne({ key: 'global' }).lean();
  const preferredEnv = process.env.AI_PROVIDER;
  const pickConfiguredProvider = () => {
    if (preferredEnv && ['gemini', 'openai', 'anthropic', 'ollama'].includes(preferredEnv) && isProviderKeyPresent(preferredEnv)) {
      return preferredEnv;
    }
    if (process.env.GEMINI_API_KEY) return 'gemini';
    if (process.env.OPENAI_API_KEY) return 'openai';
    if (process.env.ANTHROPIC_API_KEY) return 'anthropic';
    if (process.env.OLLAMA_MODEL) return 'ollama';
    return 'gemini';
  };

  if (!doc) {
    const defaultProvider = pickConfiguredProvider();
    doc = (
      await AIProviderConfig.create({
        key: 'global',
        active_text_provider: defaultProvider,
        active_image_provider: process.env.OPENAI_API_KEY ? 'openai' : 'gemini',
        active_video_provider: process.env.RUNWAY_API_KEY ? 'runway' : 'gemini',
        text_model: defaultModelFor(defaultProvider),
        pricing_mode: process.env.AI_USER_PRICING === 'paid' ? 'paid' : 'free',
        text_credit_cents: Number(process.env.AI_TEXT_CREDIT_CENTS || 10),
        image_credit_cents: Number(process.env.AI_IMAGE_CREDIT_CENTS || 100),
      })
    ).toObject();
  } else if (!isProviderKeyPresent(doc.active_text_provider)) {
    const fallbackProvider = pickConfiguredProvider();
    if (isProviderKeyPresent(fallbackProvider)) {
      doc = {
        ...doc,
        active_text_provider: fallbackProvider,
        text_model: defaultModelFor(fallbackProvider),
      };
    }
  }
  return doc;
}

export async function updateAIConfig(updates, actorId) {
  const allowedKeys = [
    'active_text_provider',
    'active_image_provider',
    'active_video_provider',
    'active_speech_provider',
    'text_model',
    'reasoning_model',
    'image_model',
    'video_model',
    'fallback_enabled',
    'pricing_mode',
    'text_credit_cents',
    'image_credit_cents',
    'video_credit_cents',
    'website_credit_cents',
    'daily_text_quota',
    'daily_image_quota',
    'daily_video_quota',
    'rate_limit_per_min',
    'features',
    'seller_ai_access',
    'buyer_ai_access',
  ];
  const safe = {};
  for (const k of allowedKeys) {
    if (updates[k] !== undefined) safe[k] = updates[k];
  }
  safe.updated_by = String(actorId);
  const doc = await AIProviderConfig.findOneAndUpdate(
    { key: 'global' },
    { $set: safe },
    { upsert: true, new: true, runValidators: true }
  ).lean();
  return doc;
}

// Exposes ONLY boolean configuration flags and model names — NEVER exposes API keys
export async function getProviderStatuses() {
  const cfg = await getAIConfig();
  return {
    config: cfg,
    providers: {
      gemini: {
        name: 'Google Gemini',
        configured: !!process.env.GEMINI_API_KEY,
        capabilities: ['text', 'reasoning', 'multimodal', 'code', 'translation', 'image_env', 'video_env'],
        default_model: process.env.GEMINI_MODEL || 'gemini-helium',
        image_model_configured: !!(process.env.GEMINI_API_KEY && process.env.GEMINI_IMAGE_MODEL),
        video_model_configured: !!(process.env.GEMINI_API_KEY && process.env.GEMINI_VIDEO_MODEL),
        required_env: ['GEMINI_API_KEY'],
      },
      openai: {
        name: 'OpenAI',
        configured: !!process.env.OPENAI_API_KEY,
        capabilities: ['text', 'reasoning', 'image', 'code', 'translation'],
        default_model: process.env.OPENAI_MODEL || 'gpt-4.1-mini',
        image_model: process.env.OPENAI_IMAGE_MODEL || 'gpt-image-2.5-flare',
        required_env: ['OPENAI_API_KEY'],
      },
      anthropic: {
        name: 'Anthropic Claude',
        configured: !!process.env.ANTHROPIC_API_KEY,
        capabilities: ['text', 'reasoning', 'code', 'translation'],
        default_model: process.env.ANTHROPIC_MODEL || 'claude-sonnet-4-20250514',
        required_env: ['ANTHROPIC_API_KEY'],
      },
      ollama: {
        name: 'Local Ollama',
        configured: !!process.env.OLLAMA_MODEL,
        capabilities: ['text', 'code', 'translation'],
        default_model: process.env.OLLAMA_MODEL || '',
        required_env: ['OLLAMA_BASE_URL', 'OLLAMA_MODEL'],
      },
      runway: {
        name: 'Runway Video',
        configured: !!process.env.RUNWAY_API_KEY,
        capabilities: ['video'],
        required_env: ['RUNWAY_API_KEY'],
      },
    },
    text_ready:
      !!process.env.GEMINI_API_KEY ||
      !!process.env.OPENAI_API_KEY ||
      !!process.env.ANTHROPIC_API_KEY ||
      !!process.env.OLLAMA_MODEL,
    external_text_health:
      (process.env.GEMINI_API_KEY && isProviderHealthy('gemini')) ||
      (process.env.OPENAI_API_KEY && isProviderHealthy('openai')) ||
      (process.env.ANTHROPIC_API_KEY && isProviderHealthy('anthropic')) ||
      (process.env.OLLAMA_MODEL && isProviderHealthy('ollama'))
        ? 'ready'
        : (process.env.GEMINI_API_KEY || process.env.OPENAI_API_KEY || process.env.ANTHROPIC_API_KEY)
          ? 'invalid_key'
          : 'not_configured',
    image_ready:
      !!process.env.OPENAI_API_KEY ||
      !!(process.env.GEMINI_API_KEY && process.env.GEMINI_IMAGE_MODEL),
    video_ready:
      !!process.env.RUNWAY_API_KEY ||
      !!(process.env.GEMINI_API_KEY && process.env.GEMINI_VIDEO_MODEL),
  };
}

function selectTextProviderChain(cfg) {
  const available = {
    gemini: !!process.env.GEMINI_API_KEY && isProviderHealthy('gemini'),
    openai: !!process.env.OPENAI_API_KEY && isProviderHealthy('openai'),
    anthropic: !!process.env.ANTHROPIC_API_KEY && isProviderHealthy('anthropic'),
    ollama: !!process.env.OLLAMA_MODEL && isProviderHealthy('ollama'),
  };
  const primary = cfg.active_text_provider;
  const order = cfg.fallback_enabled
    ? [primary, 'gemini', 'openai', 'anthropic', 'ollama']
    : [primary];
  return [...new Set(order)].filter((p) => available[p]);
}

async function callGeminiText({ prompt, systemInstruction, model, jsonSchema, attachments = [] }) {
  const ai = getGeminiClient(false);
  const selectedModel = model || process.env.GEMINI_MODEL || 'gemini-helium';
  let input;
  if (attachments.length > 0) {
    const blocks = [];
    for (const att of attachments.slice(0, 5)) {
      if (att.data && att.mime_type) {
        if (att.mime_type.startsWith('image/')) {
          blocks.push({ type: 'image', mime_type: att.mime_type, data: att.data });
        } else if (att.mime_type === 'application/pdf') {
          blocks.push({ type: 'document', mime_type: 'application/pdf', data: att.data });
        } else if (att.mime_type.startsWith('audio/')) {
          blocks.push({ type: 'audio', mime_type: att.mime_type, data: att.data });
        }
      }
    }
    blocks.push({ type: 'text', text: String(prompt) });
    input = blocks;
  } else {
    input = String(prompt);
  }
  const params = {
    model: selectedModel,
    input,
    system_instruction: systemInstruction,
    store: false,
  };
  if (jsonSchema) {
    params.response_format = {
      type: 'text',
      mime_type: 'application/json',
      schema: jsonSchema,
    };
  }
  const interaction = await ai.interactions.create(params);
  const text = interaction.output_text || '';
  if (!text) throw new ApiError('Gemini returned an empty response', 502);
  return { text, model: selectedModel, provider: 'gemini', interactionId: interaction.id };
}

async function callOpenAIText({ prompt, systemInstruction, model, jsonSchema }) {
  if (!process.env.OPENAI_API_KEY) throw new ApiError('OPENAI_API_KEY is not configured', 503);
  const selectedModel = model || process.env.OPENAI_MODEL || 'gpt-4.1-mini';
  const body = {
    model: selectedModel,
    store: false,
    max_output_tokens: 2400,
    instructions: systemInstruction,
    input: String(prompt).slice(0, 80000),
  };
  if (jsonSchema) {
    body.text = {
      format: { type: 'json_schema', name: 'freelancehub_ai', strict: true, schema: jsonSchema },
    };
  }
  const res = await fetch('https://api.openai.com/v1/responses', {
    method: 'POST',
    signal: AbortSignal.timeout(60000),
    headers: {
      Authorization: `Bearer ${process.env.OPENAI_API_KEY}`,
      'Content-Type': 'application/json',
    },
    body: JSON.stringify(body),
  });
  if (!res.ok) throw new ApiError(`OpenAI rejected the request (${res.status})`, 502);
  const data = await res.json();
  const text = (data.output || [])
    .flatMap((x) => x.content || [])
    .filter((x) => x.type === 'output_text')
    .map((x) => x.text)
    .join('');
  if (!text) throw new ApiError('OpenAI returned an empty response', 502);
  return { text, model: selectedModel, provider: 'openai' };
}

async function callAnthropicText({ prompt, systemInstruction, model }) {
  if (!process.env.ANTHROPIC_API_KEY) throw new ApiError('ANTHROPIC_API_KEY is not configured', 503);
  const selectedModel = model || process.env.ANTHROPIC_MODEL || 'claude-sonnet-4-20250514';
  const res = await fetch('https://api.anthropic.com/v1/messages', {
    method: 'POST',
    signal: AbortSignal.timeout(60000),
    headers: {
      'x-api-key': process.env.ANTHROPIC_API_KEY,
      'anthropic-version': '2023-06-01',
      'Content-Type': 'application/json',
    },
    body: JSON.stringify({
      model: selectedModel,
      max_tokens: 2400,
      system: systemInstruction,
      messages: [{ role: 'user', content: String(prompt).slice(0, 80000) }],
    }),
  });
  if (!res.ok) throw new ApiError(`Anthropic rejected the request (${res.status})`, 502);
  const data = await res.json();
  const text = (data.content || [])
    .filter((c) => c.type === 'text')
    .map((c) => c.text)
    .join('\n');
  if (!text) throw new ApiError('Anthropic returned an empty response', 502);
  return { text, model: selectedModel, provider: 'anthropic' };
}

async function callOllamaText({ prompt, systemInstruction, jsonSchema }) {
  if (!process.env.OLLAMA_MODEL) throw new ApiError('OLLAMA_MODEL is not configured', 503);
  const body = {
    model: process.env.OLLAMA_MODEL,
    stream: false,
    messages: [
      { role: 'system', content: systemInstruction },
      { role: 'user', content: String(prompt).slice(0, 70000) },
    ],
    options: { num_predict: 2000, temperature: 0.2 },
  };
  if (jsonSchema) body.format = jsonSchema;
  let res;
  try {
    res = await fetch(ollamaEndpoint(), {
      method: 'POST',
      redirect: 'error',
      signal: AbortSignal.timeout(90000),
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(body),
    });
  } catch {
    throw new ApiError('Local Ollama AI is unavailable. Start Ollama and load the configured model.', 503);
  }
  if (!res.ok) throw new ApiError('Local Ollama rejected the request', 502);
  const data = await res.json();
  const text = data?.message?.content || '';
  if (!text) throw new ApiError('Ollama returned an empty response', 502);
  return { text, model: process.env.OLLAMA_MODEL, provider: 'ollama' };
}

export async function generateAIText({
  userId,
  task = 'chat',
  prompt,
  systemInstruction,
  jsonSchema = null,
  preferredProvider = null,
  preferredModel = null,
  attachments = [],
  strictValidate = false,
}) {
  const started = Date.now();
  const cfg = await getAIConfig();
  let chain = selectTextProviderChain(cfg);
  if (preferredProvider && ['gemini', 'openai', 'anthropic', 'ollama'].includes(preferredProvider)) {
    const hasKey =
      (preferredProvider === 'gemini' && process.env.GEMINI_API_KEY) ||
      (preferredProvider === 'openai' && process.env.OPENAI_API_KEY) ||
      (preferredProvider === 'anthropic' && process.env.ANTHROPIC_API_KEY) ||
      (preferredProvider === 'ollama' && process.env.OLLAMA_MODEL);
    if (hasKey) chain = [preferredProvider, ...chain.filter((p) => p !== preferredProvider)];
  }
  if (!chain.length) {
    throw new ApiError(
      'No AI text provider is configured on the server. Set GEMINI_API_KEY, OPENAI_API_KEY, ANTHROPIC_API_KEY, or OLLAMA_MODEL in environment secrets.',
      503
    );
  }
  let lastError;
  for (const provider of chain) {
    try {
      let out;
      const modelOverride =
        preferredModel || (provider === cfg.active_text_provider && isProviderKeyPresent(provider) ? cfg.text_model : undefined);
      if (provider === 'gemini') {
        const safeGeminiModel = modelOverride && /gemini/i.test(modelOverride) ? modelOverride : undefined;
        out = await callGeminiText({ prompt, systemInstruction, model: safeGeminiModel, jsonSchema, attachments });
      } else if (provider === 'openai') {
        out = await callOpenAIText({ prompt, systemInstruction, model: modelOverride, jsonSchema });
      } else if (provider === 'anthropic') {
        out = await callAnthropicText({ prompt, systemInstruction, model: modelOverride });
      } else {
        out = await callOllamaText({ prompt, systemInstruction, jsonSchema });
      }
      let parsed = null;
      if (jsonSchema) {
        const cleaned = out.text.trim().replace(/^```json\s*/i, '').replace(/```\s*$/, '').trim();
        parsed = JSON.parse(cleaned);
        if (strictValidate) validateAIResult(parsed, jsonSchema);
      }
      await recordAIUsage({
        user_id: userId,
        provider: out.provider,
        model: out.model,
        task,
        status: 'success',
        duration_ms: Date.now() - started,
      });
      return { ...out, json: parsed };
    } catch (err) {
      lastError = err;
      let detail = err?.message || 'AI provider error';
      let rawBody = '';
      try {
        rawBody = typeof err?.body === 'string'
          ? err.body
          : err?.data$
            ? JSON.stringify(err.data$)
            : err?.error
              ? JSON.stringify(err.error)
              : '';
        if (rawBody) {
          detail = `${detail} | body=${rawBody.replace(/(AIza[0-9A-Za-z_-]{10,}|sk-[0-9A-Za-z_-]{10,})/g, '[REDACTED]').slice(0, 600)}`;
        }
      } catch {
        // ignore serialization issues
      }
      if (/API_KEY_INVALID|API key not valid|invalid_api_key|Incorrect API key/i.test(`${rawBody} ${detail}`)) {
        providerInvalidUntil.set(provider, Date.now() + INVALID_KEY_COOLDOWN_MS);
      }
      await logAIError({
        source: 'ai',
        severity: 'medium',
        path: `provider:${provider}:${task}`,
        status_code: err?.status || err?.statusCode || 502,
        message: detail,
        user_id: userId,
      });
    }
  }
  await recordAIUsage({
    user_id: userId,
    provider: chain[0],
    task,
    status: 'failed',
    duration_ms: Date.now() - started,
  });
  throw lastError?.status
    ? lastError
    : new ApiError('All configured AI providers failed. Please retry shortly.', 502);
}

export async function generateAIImage({ userId, prompt, size = '1024x1024', linkedGigId = null, requestKey = null }) {
  const started = Date.now();
  const cfg = await getAIConfig();
  const cleanPrompt = String(prompt || '').trim().slice(0, 3000);
  if (!cleanPrompt) throw new ApiError('Image prompt is required', 400);

  const asset = await AIGeneratedAsset.create({
    user_id: String(userId),
    request_key: requestKey || undefined,
    kind: 'image',
    provider: cfg.active_image_provider,
    model: cfg.image_model || process.env.OPENAI_IMAGE_MODEL || process.env.GEMINI_IMAGE_MODEL || '',
    prompt: cleanPrompt,
    status: 'processing',
    linked_gig_id: linkedGigId || undefined,
    disclosure: 'AI-generated sample — not verified client work',
  });

  try {
    let bytes;
    let mime = 'image/png';
    let providerUsed;
    let modelUsed;

    if (cfg.active_image_provider === 'gemini' && process.env.GEMINI_API_KEY && process.env.GEMINI_IMAGE_MODEL) {
      const ai = getGeminiClient(false);
      modelUsed = cfg.image_model || process.env.GEMINI_IMAGE_MODEL;
      providerUsed = 'gemini';
      const interaction = await ai.interactions.create({
        model: modelUsed,
        input: cleanPrompt,
        response_format: { type: 'image' },
        store: false,
      });
      const outImg = interaction.output_image;
      if (!outImg?.data) throw new ApiError('Gemini image provider returned no image data', 502);
      bytes = Buffer.from(outImg.data, 'base64');
      mime = outImg.mime_type || 'image/png';
    } else if (process.env.OPENAI_API_KEY) {
      providerUsed = 'openai';
      modelUsed = process.env.OPENAI_IMAGE_MODEL || 'gpt-image-2.5-flare';
      const response = await fetch('https://api.openai.com/v1/images/generations', {
        method: 'POST',
        signal: AbortSignal.timeout(180000),
        headers: {
          Authorization: `Bearer ${process.env.OPENAI_API_KEY}`,
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({
          model: modelUsed,
          prompt: cleanPrompt,
          n: 1,
          size,
          output_format: 'png',
          safety_identifier: 'platform-user-' + userId,
        }),
      });
      if (!response.ok) throw new ApiError(`Image provider rejected the request (${response.status})`, 502);
      const data = await response.json();
      const encoded = data.data?.[0]?.b64_json;
      if (typeof encoded !== 'string' || encoded.length > 20000000) {
        throw new ApiError('Invalid generated image payload', 502);
      }
      bytes = Buffer.from(encoded, 'base64');
    } else {
      throw new ApiError(
        'Image generation is not configured on this server. Set OPENAI_API_KEY (or GEMINI_API_KEY + GEMINI_IMAGE_MODEL) in environment secrets.',
        503
      );
    }

    await reserveUpload(userId, bytes.length);
    await fs.mkdir(UPLOADS_DIR, { recursive: true });
    const ext = mime.includes('jpeg') ? '.jpg' : mime.includes('webp') ? '.webp' : '.png';
    const name = `${randomUUID()}${ext}`;
    await fs.writeFile(path.join(UPLOADS_DIR, name), bytes, { flag: 'wx' });
    const fileUrl = `/uploads/${name}`;
    await Asset.create({ user_id: userId, file_url: fileUrl, size_bytes: bytes.length, mime, generated: true });
    asset.status = 'completed';
    asset.provider = providerUsed;
    asset.model = modelUsed;
    asset.file_url = fileUrl;
    asset.mime_type = mime;
    asset.size_bytes = bytes.length;
    await asset.save();
    await recordAIUsage({
      user_id: userId,
      provider: providerUsed,
      model: modelUsed,
      task: 'image',
      status: 'success',
      duration_ms: Date.now() - started,
    });
    return { id: String(asset._id), file_url: fileUrl, provider: providerUsed, model: modelUsed, generated: true, disclosure: asset.disclosure };
  } catch (err) {
    asset.status = 'failed';
    asset.error = err.message;
    await asset.save();
    await recordAIUsage({
      user_id: userId,
      provider: cfg.active_image_provider,
      task: 'image',
      status: 'failed',
      duration_ms: Date.now() - started,
    });
    throw err.status ? err : new ApiError('Image generation failed; no credits were charged', 502);
  }
}

export async function generateAIVideo({ userId, prompt, imageUrl = null, requestKey = null }) {
  const cfg = await getAIConfig();
  const cleanPrompt = String(prompt || '').trim().slice(0, 3000);
  if (!cleanPrompt) throw new ApiError('Video prompt is required', 400);

  // Real provider check — NEVER fake video generation with static images!
  if (cfg.active_video_provider === 'gemini' && process.env.GEMINI_API_KEY && process.env.GEMINI_VIDEO_MODEL) {
    const asset = await AIGeneratedAsset.create({
      user_id: String(userId),
      request_key: requestKey || undefined,
      kind: 'video',
      provider: 'gemini',
      model: process.env.GEMINI_VIDEO_MODEL,
      prompt: cleanPrompt,
      status: 'processing',
      disclosure: 'AI-generated video — not verified client work',
    });
    try {
      const mediaAi = getGeminiClient(true);
      const interaction = await mediaAi.interactions.create({
        model: process.env.GEMINI_VIDEO_MODEL,
        input: cleanPrompt,
        response_format: { type: 'video' },
        store: false,
      });
      const outVideo = interaction.output_video;
      if (!outVideo?.data && !outVideo?.uri) {
        throw new ApiError('Video provider returned no video output', 502);
      }
      if (outVideo.data) {
        const bytes = Buffer.from(outVideo.data, 'base64');
        await reserveUpload(userId, bytes.length);
        await fs.mkdir(UPLOADS_DIR, { recursive: true });
        const name = `${randomUUID()}.mp4`;
        await fs.writeFile(path.join(UPLOADS_DIR, name), bytes, { flag: 'wx' });
        const fileUrl = `/uploads/${name}`;
        asset.status = 'completed';
        asset.file_url = fileUrl;
        asset.mime_type = outVideo.mime_type || 'video/mp4';
        asset.size_bytes = bytes.length;
        await asset.save();
        await recordAIUsage({ user_id: userId, provider: 'gemini', model: process.env.GEMINI_VIDEO_MODEL, task: 'video', status: 'success' });
        return { id: String(asset._id), file_url: fileUrl, status: 'completed', provider: 'gemini' };
      }
      asset.status = 'completed';
      asset.file_url = outVideo.uri;
      asset.mime_type = outVideo.mime_type || 'video/mp4';
      await asset.save();
      return { id: String(asset._id), file_url: outVideo.uri, status: 'completed', provider: 'gemini' };
    } catch (err) {
      asset.status = 'failed';
      asset.error = err.message;
      await asset.save();
      await recordAIUsage({ user_id: userId, provider: 'gemini', model: process.env.GEMINI_VIDEO_MODEL, task: 'video', status: 'failed' });
      throw err.status ? err : new ApiError('Video generation failed; no credits were charged', 502);
    }
  }

  if (process.env.RUNWAY_API_KEY) {
    const asset = await AIGeneratedAsset.create({
      user_id: String(userId),
      request_key: requestKey || undefined,
      kind: 'video',
      provider: 'runway',
      model: process.env.RUNWAY_MODEL || 'gen3a_turbo',
      prompt: cleanPrompt,
      status: 'processing',
      disclosure: 'AI-generated video — not verified client work',
    });
    try {
      const payload = imageUrl
        ? { promptText: cleanPrompt, promptImage: imageUrl, model: process.env.RUNWAY_MODEL || 'gen3a_turbo' }
        : { promptText: cleanPrompt, model: process.env.RUNWAY_MODEL || 'gen3a_turbo' };
      const res = await fetch('https://api.dev.runwayml.com/v1/image_to_video', {
        method: 'POST',
        signal: AbortSignal.timeout(60000),
        headers: {
          Authorization: `Bearer ${process.env.RUNWAY_API_KEY}`,
          'X-Runway-Version': '2024-11-06',
          'Content-Type': 'application/json',
        },
        body: JSON.stringify(payload),
      });
      if (!res.ok) throw new ApiError(`Runway rejected the request (${res.status})`, 502);
      const data = await res.json();
      asset.provider_job_id = data.id;
      await asset.save();
      return { id: String(asset._id), provider_job_id: data.id, status: 'processing', provider: 'runway' };
    } catch (err) {
      asset.status = 'failed';
      asset.error = err.message;
      await asset.save();
      throw err.status ? err : new ApiError('Video provider request failed', 502);
    }
  }

  throw new ApiError(
    'Real video generation requires a configured video provider. Set GEMINI_API_KEY + GEMINI_VIDEO_MODEL (e.g. gemini-omni-1.2-flash) or RUNWAY_API_KEY in server environment secrets. FreelanceHub never fakes videos with static images.',
    503
  );
}
