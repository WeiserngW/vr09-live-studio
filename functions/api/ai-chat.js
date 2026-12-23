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

export async function onRequestOptions() {
  return new Response(null, { status: 204 });
}

export async function onRequestPost(context) {
  const body = await context.request.json().catch(() => null);
  const message = typeof body?.message === 'string' ? body.message.trim() : '';
  if (!message) {
    return Response.json({ error: 'Missing message' }, { status: 400 });
  }

  const apiKey = (
    context.env?.USER_GEMINI_API_KEY ||
    context.env?.GEMINI_API_KEY ||
    ''
  ).trim();
  if (!apiKey) {
    return Response.json(
      { error: 'USER_GEMINI_API_KEY not configured', offlineFallback: true },
      { status: 503 },
    );
  }

  const model = (context.env?.GEMINI_MODEL || DEFAULT_MODEL).trim();
  const endpoint = `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(model)}:generateContent?key=${encodeURIComponent(apiKey)}`;

  try {
    const upstream = await fetch(endpoint, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        system_instruction: {
          parts: [{ text: VR09_SYSTEM_PROMPT }],
        },
        contents: buildContents(message, body?.history, body?.context),
        generationConfig: {
          maxOutputTokens: 600,
          temperature: 0.6,
        },
      }),
    });

    if (!upstream.ok) {
      return Response.json(
        { error: `Gemini API HTTP ${upstream.status}`, offlineFallback: true },
        { status: 502 },
      );
    }

    const data = await upstream.json();
    const reply = data?.candidates?.[0]?.content?.parts
      ?.map((p) => (typeof p?.text === 'string' ? p.text : ''))
      .join('')
      .trim();

    if (!reply) {
      return Response.json(
        { error: 'Empty model response', offlineFallback: true },
        { status: 502 },
      );
    }

    return Response.json({
      reply,
      mode: 'online',
      provider: 'cloudflare',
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
}
