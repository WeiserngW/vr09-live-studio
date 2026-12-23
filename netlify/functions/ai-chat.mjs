import process from 'node:process';
import { GoogleGenAI } from '@google/genai';

const VR09_SYSTEM_PROMPT = `You are the built-in AI Sound Assistant for Roland VR-09 Live Studio (a touch-first Web MIDI & Multi-Layer companion webapp for the Roland V-Combo VR-09).
Help the keyboardist concisely in the same language they ask (Thai or English):
- Roland VR-09 Drawbar registrations (9 bars: 16', 5 1/3', 8', 4', 2 2/3', 2', 1 3/5', 1 1/3', 1', values 0-8), Organ Percussion, Vibrato/Chorus, Rotary speaker tips.
- Multi-Layer MIDI In Mode 2 setups (Ch 4 Upper, Ch 3 Lower, Ch 1 Piano Dual, Ch 2 Pedal, Ch 11 Drum, Ch 5-10/12/14/15 GM2), Local Control OFF, splits, velocity gates, and Gentle Polyphony Guard settings.
- VA Synth 3-partial sound design (Cutoff, Resonance, ADSR, LFO) and live effects (Overdrive, MFX, Delay, Reverb).
Keep answers practical, stage-ready, and easy to read on an iPad/iPhone.`;

const DEFAULT_MODEL = 'gemini-2.5-flash';

function buildContents(message, history, context) {
  const contents = [];
  if (Array.isArray(history)) {
    for (const item of history.slice(-8)) {
      if (!item || typeof item.text !== 'string' || !item.text.trim()) continue;
      contents.push({
        role: item.role === 'assistant' ? 'model' : 'user',
        parts: [{ text: item.text.slice(0, 2000) }],
      });
    }
  }
  const contextLine =
    context && typeof context === 'object'
      ? `\n[Current VR-09 Studio State: mode=${context.activeMode || 'unknown'}, preset="${context.presetName || ''}", layers=${context.layerCount ?? 0}, transpose=${context.globalTranspose ?? 0}]`
      : '';
  contents.push({
    role: 'user',
    parts: [{ text: `${message.trim().slice(0, 2000)}${contextLine}` }],
  });
  return contents;
}

export default async (req) => {
  if (req.method === 'OPTIONS') {
    return new Response(null, { status: 204 });
  }
  if (req.method !== 'POST') {
    return Response.json({ error: 'Method not allowed' }, { status: 405 });
  }

  const body = await req.json().catch(() => null);
  const message = typeof body?.message === 'string' ? body.message.trim() : '';
  if (!message) {
    return Response.json({ error: 'Missing message' }, { status: 400 });
  }

  const userKey = process.env.USER_GEMINI_API_KEY?.trim();
  const hasGateway = Boolean(process.env.GEMINI_API_KEY || process.env.GOOGLE_GEMINI_BASE_URL);
  if (!userKey && !hasGateway) {
    return Response.json(
      { error: 'AI key or Netlify AI Gateway not configured', offlineFallback: true },
      { status: 503 },
    );
  }

  const model = process.env.GEMINI_MODEL?.trim() || DEFAULT_MODEL;

  try {
    // Prefer user-provided USER_GEMINI_API_KEY; otherwise use Netlify AI Gateway injected credentials.
    const ai = userKey ? new GoogleGenAI({ apiKey: userKey }) : new GoogleGenAI({});
    const response = await ai.models.generateContent({
      model,
      contents: buildContents(message, body?.history, body?.context),
      config: {
        systemInstruction: VR09_SYSTEM_PROMPT,
        maxOutputTokens: 600,
        temperature: 0.6,
      },
    });

    const reply = response.text?.trim();
    if (!reply) {
      return Response.json(
        { error: 'Empty model response', offlineFallback: true },
        { status: 502 },
      );
    }

    return Response.json({
      reply,
      mode: 'online',
      provider: userKey ? 'netlify-user-key' : 'netlify-ai-gateway',
      model,
    });
  } catch (err) {
    return Response.json(
      {
        error: err instanceof Error ? err.message : 'Gemini request failed',
        offlineFallback: true,
      },
      { status: 502 },
    );
  }
};

export const config = {
  path: '/api/ai-chat',
  method: 'POST',
};
