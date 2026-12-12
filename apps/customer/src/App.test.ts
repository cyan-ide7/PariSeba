import { describe, expect, it } from 'vitest';
import { getCustomerApiUrl } from './config';

describe('Customer App config', () => {
  it('defaults to localhost:4000', () => {
    expect(getCustomerApiUrl({})).toBe('http://localhost:4000');
  });

  it('uses EXPO_PUBLIC_API_URL when configured', () => {
    expect(getCustomerApiUrl({ EXPO_PUBLIC_API_URL: 'http://10.0.2.2:4000' })).toBe(
      'http://10.0.2.2:4000',
    );
  });
});
