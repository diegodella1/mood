import { describe, it, expect } from 'vitest';
import { allowedOrigin } from './request-origin';

describe('browser origin validation', () => {
  it('accepts the actual host even when Next uses an internal localhost URL', () => {
    expect(allowedOrigin('http://127.0.0.1:3483', '127.0.0.1:3483', 'https://mood.diegodella.ar')).toBe(true);
    expect(allowedOrigin('https://mood.diegodella.ar', 'app:3000', 'https://mood.diegodella.ar')).toBe(true);
  });
  it('rejects foreign, malformed and null origins', () => {
    for (const origin of ['https://attacker.example', 'null', 'https://mood.diegodella.ar.attacker.example', 'https://mood.diegodella.ar/path']) {
      expect(allowedOrigin(origin, 'mood.diegodella.ar', 'https://mood.diegodella.ar')).toBe(false);
    }
  });
});
