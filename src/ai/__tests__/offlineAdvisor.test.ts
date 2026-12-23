import { describe, it, expect, vi } from 'vitest';
import { getOfflineAdvisorReply, sendAiChatMessage } from '../offlineAdvisor';

describe('offlineAdvisor & sendAiChatMessage', () => {
  it('returns online response when POST ./api/ai-chat succeeds', async () => {
    const mockFetch = vi.fn().mockResolvedValue({
      ok: true,
      json: async () => ({
        reply: 'Try 888000000 with Percussion 3rd Fast.',
        provider: 'cloudflare',
      }),
    }) as unknown as typeof fetch;

    const result = await sendAiChatMessage({
      message: 'Jazz organ drawbar?',
      fetchImpl: mockFetch,
    });

    expect(mockFetch).toHaveBeenCalledWith(
      './api/ai-chat',
      expect.objectContaining({ method: 'POST' }),
    );
    expect(result.mode).toBe('online');
    expect(result.provider).toBe('cloudflare');
    expect(result.reply).toContain('888000000');
  });

  it('falls back seamlessly to Offline Advisor on 404 (GitHub Pages static)', async () => {
    const mockFetch = vi.fn().mockResolvedValue({
      ok: false,
      status: 404,
    }) as unknown as typeof fetch;

    const result = await sendAiChatMessage({
      message: 'ขอสูตร drawbar rock หน่อย',
      fetchImpl: mockFetch,
    });

    expect(result.mode).toBe('offline');
    expect(result.provider).toBe('offline-advisor');
    expect(result.reply).toContain('888866668');
  });

  it('falls back seamlessly to Offline Advisor when network fetch throws', async () => {
    const mockFetch = vi.fn().mockRejectedValue(new TypeError('Failed to fetch')) as unknown as typeof fetch;

    const result = await sendAiChatMessage({
      message: 'กัน polyphony ตัดเสียงยังไง',
      fetchImpl: mockFetch,
    });

    expect(result.mode).toBe('offline');
    expect(result.reply).toContain('128 voices');
  });

  it('returns contextual offline guidance for general queries', () => {
    const reply = getOfflineAdvisorReply('สวัสดี', {
      activeMode: 'multilayer',
      presetName: 'Worship Piano+Pad',
      layerCount: 3,
      globalTranspose: 2,
    });

    expect(reply).toContain('Worship Piano+Pad');
    expect(reply).toContain('+2');
  });
});
