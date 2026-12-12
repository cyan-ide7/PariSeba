export function getCustomerApiUrl(env: Record<string, string | undefined> = process.env): string {
  return env.EXPO_PUBLIC_API_URL || 'http://localhost:4000';
}
