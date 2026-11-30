import { describe, expect, it } from 'vitest';
import { CONTENT_SECURITY_POLICY, cspString } from '../../src/pwa/csp';

describe('content security policy', () => {
  const text = cspString();

  it('allows no eval and no inline or foreign scripts', () => {
    expect(text).not.toContain('unsafe-eval');
    expect(CONTENT_SECURITY_POLICY['script-src']).toEqual(["'self'"]);
    expect(text).toContain("object-src 'none'");
  });

  it('limits frames to the YouTube embed hosts (nothing hidden elsewhere)', () => {
    expect(CONTENT_SECURITY_POLICY['frame-src']).toEqual([
      'https://www.youtube-nocookie.com',
      'https://www.youtube.com',
    ]);
  });

  it('lets webhooks reach any https server but never plain http or other schemes', () => {
    const sources = CONTENT_SECURITY_POLICY['connect-src'] ?? [];
    expect(sources).toContain('https:');
    expect(sources.some((s) => s === '*' || s.startsWith('http:') || s.startsWith('ws'))).toBe(
      false,
    );
  });

  it('allows local playback through blob URLs and nothing else for media', () => {
    expect(CONTENT_SECURITY_POLICY['media-src']).toEqual(["'self'", 'blob:']);
  });

  it('serialises every directive once, separated by semicolons', () => {
    const directives = text.split('; ').map((d) => d.split(' ')[0]);
    expect(new Set(directives).size).toBe(directives.length);
    expect(directives).toContain('default-src');
    expect(cspString({ 'default-src': ["'none'"] })).toBe("default-src 'none'");
  });
});
