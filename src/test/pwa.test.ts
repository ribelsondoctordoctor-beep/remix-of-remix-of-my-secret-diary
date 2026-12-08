import { describe, expect, it } from 'vitest';
import { allowOfflineWorker } from '../lib/pwa';

describe('Offline installation safety', () => {
  it('never registers an offline worker inside a preview or iframe', () => {
    for (const host of ['id-preview--668cfd7a-bf7b-4ce7-a25d-49f6ef127049.lovable.app', 'preview-2--example.gpt-eng.com', 'project--example-dev.lovable.app', 'lovableproject.com', 'draft.beta.lovable.dev']) expect(allowOfflineWorker(host, true, false, '')).toBe(false);
    expect(allowOfflineWorker('diary.example.com', true, true, '')).toBe(false);
    expect(allowOfflineWorker('diary.example.com', false, false, '')).toBe(false);
  });
  it('allows installed production use but respects the offline kill switch', () => {
    expect(allowOfflineWorker('diary.example.com', true, false, '')).toBe(true);
    expect(allowOfflineWorker('diary.example.com', true, false, '?sw=off')).toBe(false);
    expect(allowOfflineWorker('preview-v2--shop.example.com', true, false, '')).toBe(true);
  });
});