import { describe, expect, it } from 'vitest';
import { getPartnerApiUrl } from './config';

describe('Partner App config', () => {
  it('defaults to localhost:4000', () => {
    expect(getPartnerApiUrl({})).toBe('http://localhost:4000');
  });

  it('uses EXPO_PUBLIC_API_URL when configured', () => {
    expect(getPartnerApiUrl({ EXPO_PUBLIC_API_URL: 'http://10.0.2.2:4000' })).toBe(
      'http://10.0.2.2:4000',
    );
  });
});
