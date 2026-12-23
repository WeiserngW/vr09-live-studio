export interface AiChatMessage {
  role: 'user' | 'assistant';
  text: string;
  mode?: 'online' | 'offline';
  provider?: string;
}

export interface AiStudioContext {
  activeMode: 'registration' | 'multilayer';
  presetName: string;
  layerCount: number;
  globalTranspose: number;
}

export interface AiChatResult {
  reply: string;
  mode: 'online' | 'offline';
  provider: string;
}

const OFFLINE_TOPICS: ReadonlyArray<{
  keywords: string[];
  reply: string;
}> = [
  {
    keywords: ['drawbar', 'organ', 'b3', 'jazz', 'rock', 'gospel', 'ออร์แกน', 'ดรอว์บาร์', 'ร็อก', 'แจ๊ส'],
    reply:
      'สูตร Drawbar ยอดนิยมสำหรับ Roland VR-09 (9 แท่ง: 16\' 5⅓\' 8\' 4\' 2⅔\' 2\' 1⅗\' 1⅓\' 1\'):\n' +
      '• Jazz Warm (Jimmy Smith): 888000000 + Perc 3rd Fast Soft + V3\n' +
      '• Classic Rock / Deep Purple: 888866668 + Overdrive 50–70% + Rotary Fast\n' +
      '• Gospel / Full Organ: 888888888 + C3 + Rotary Slow→Fast\n' +
      '• Ballad / Flute: 808000008 หรือ 848000000 + Rotary Slow\n' +
      'ลองกดปุ่ม Preset ด้านบนแถบ Drawbars ในหน้า Quick Play หรือ Deep Edit → Organ ได้เลยครับ',
  },
  {
    keywords: ['layer', 'split', 'mode 2', 'midi', 'local', 'double', 'ซ้อน', 'ผสม', 'เบิ้ล', 'แยกคีย์'],
    reply:
      'วิธีตั้งค่าผสมเกิน 2 เสียง (Multi-Layer) บน Roland VR-09:\n' +
      '1. ตั้งค่าบนเครื่อง VR-09: MENU → MIDI → MIDI In Mode = Mode 2\n' +
      '   (Ch 4 = Upper, Ch 3 = Lower, Ch 1 = Piano Dual, Ch 2 = Pedal, Ch 5–10/12/14/15 = GM2)\n' +
      '2. เมื่อเลือก Preset แบบ Multi-Layer แอปจะส่ง Local Control = OFF ให้อัตโนมัติเพื่อกันโน้ตเบิ้ล\n' +
      '3. ในแท็บ Multi-Layer สามารถกด + Add Layer (ได้ถึง 8 ชั้น) แล้วใช้ปุ่ม Learn Low / Learn High แตะคีย์บน VR-09 เพื่อแบ่ง Split Zone ได้ทันทีครับ',
  },
  {
    keywords: ['polyphony', 'voice', 'cut', 'steal', 'sustain', 'โพลีโฟนี', 'เสียงหาย', 'เสียงตัด', 'ตัดเสียง'],
    reply:
      'วิธีซ้อนหลาย Layer โดยไม่ให้ Polyphony (128 voices) ตัดเสียงเปียโนหลัก:\n' +
      '• ตั้ง Piano/Lead เป็น Priority = High (Router จะไม่แตะเสียงชั้นนี้เด็ดขาด)\n' +
      '• ตั้ง Pad/Strings เป็น Priority = Background และปิด Sustain (CC 64) บนชั้น Pad/Bass\n' +
      '• เปิด Gentle Polyphony Guard Soft Ceiling (แนะนำ 84) — จะปล่อยเฉพาะโน้ตเก่าที่นิ้วปล่อยไปแล้วบนชั้น Background\n' +
      '• ใช้โหมด Lowest Note กับชั้น Bass และ Highest Note กับชั้น Strings เพื่อใช้เพียง 1 voice ครับ',
  },
  {
    keywords: ['synth', 'partial', 'cutoff', 'filter', 'pad', 'lead', 'ซินธ์', 'ฟิลเตอร์', 'แพด'],
    reply:
      'เทคนิคปั้นเสียง VA Synth (3 Partials) ในแท็บ Deep Edit → VA Synth:\n' +
      '• Warm Worship Pad: เลือก Saw/SuperSaw + ลด Cutoff ลง ~45–65, เพิ่ม Attack ~55–75 และ Release ~75–90 + Reverb ~55\n' +
      '• Punchy Analog Brass: Saw 2 Partials + Cutoff ~70 + Filter Env Depth ~75 + Attack เร็ว (0–15)\n' +
      '• สลับ Upper / Lower ได้ที่หัวแท็บ Deep Edit และกด Sync (RQ1) เมื่อต้องการดึงค่าจากเครื่องครับ',
  },
  {
    keywords: ['swell', 'expression', 'pedal', 'fader', 'เฟดเดอร์', 'เหยียบ'],
    reply:
      'การใช้ Per-Layer Fader และ Master Swell ตอนเล่นสด:\n' +
      '• ในหน้า Quick Play ลาก Fader แต่ละ Layer ขึ้น/ลง (CC 7) เพื่อบาลานซ์เสียงสดๆ ได้ทันที\n' +
      '• เปิดสวิตช์ Swell เฉพาะชั้น Pad/Strings ในหน้า Multi-Layer แล้วเลื่อนแถบ Master Swell (หรือเหยียบ Expression Pedal CC 11) เพื่อดันเสียง Pad ขึ้นตอนเข้าท่อนฮุคโดยที่ Piano ยังดังคงที่ครับ',
  },
];

export function getOfflineAdvisorReply(message: string, context?: AiStudioContext): string {
  const normalized = message.toLowerCase();
  for (const topic of OFFLINE_TOPICS) {
    if (topic.keywords.some((kw) => normalized.includes(kw))) {
      return topic.reply;
    }
  }

  const stateHint = context
    ? `\n\nสถานะปัจจุบัน: โหมด ${context.activeMode === 'multilayer' ? 'Multi-Layer' : 'Registration'} • "${context.presetName || 'Custom'}" (${context.layerCount} layers, Transpose ${context.globalTranspose >= 0 ? `+${context.globalTranspose}` : context.globalTranspose})`
    : '';

  return (
    'โหมด Offline VR-09 Advisor พร้อมช่วยเรื่อง:\n' +
    '• สูตร Drawbars (Jazz / Rock / Gospel / Ballad)\n' +
    '• การตั้งค่า Multi-Layer เกิน 2 เสียง (MIDI In Mode 2 + Local Control)\n' +
    '• การคุม Polyphony ไม่ให้เสียงเปียโนหลักหาย\n' +
    '• แนวทางปรับ VA Synth 3-Partial และ Master Swell\n' +
    'ลองถามคำค้นสั้นๆ เช่น "สูตร drawbar rock", "ตั้งค่า multi-layer", หรือ "กัน polyphony ตัดเสียง" ได้เลยครับ' +
    stateHint
  );
}

/**
 * Calls POST ./api/ai-chat (works on Netlify Functions and Cloudflare Pages Functions).
 * On static hosts (GitHub Pages), file:// single-file HTML, offline mode, or missing API keys,
 * seamlessly falls back to the built-in offline VR-09 Advisor without throwing an error.
 */
export async function sendAiChatMessage(params: {
  message: string;
  history?: AiChatMessage[];
  context?: AiStudioContext;
  fetchImpl?: typeof fetch;
}): Promise<AiChatResult> {
  const { message, history = [], context, fetchImpl = globalThis.fetch } = params;

  const canAttemptNetwork =
    typeof fetchImpl === 'function' &&
    (typeof window === 'undefined' || window.location.protocol !== 'file:');

  if (canAttemptNetwork) {
    try {
      const response = await fetchImpl('./api/ai-chat', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          message,
          history: history.slice(-8).map((m) => ({ role: m.role, text: m.text })),
          context,
        }),
      });

      if (response.ok) {
        const data = (await response.json().catch(() => null)) as {
          reply?: string;
          provider?: string;
        } | null;
        if (data && typeof data.reply === 'string' && data.reply.trim()) {
          return {
            reply: data.reply.trim(),
            mode: 'online',
            provider: data.provider || 'api',
          };
        }
      }
    } catch {
      // Network offline or static host — fall through cleanly to Offline Advisor.
    }
  }

  return {
    reply: getOfflineAdvisorReply(message, context),
    mode: 'offline',
    provider: 'offline-advisor',
  };
}
