export function getCustomerApiUrl(env?: Record<string, string | undefined>): string {
  const configured = env ? env.EXPO_PUBLIC_API_URL : process.env.EXPO_PUBLIC_API_URL;
  return configured || 'http://localhost:4000';
}
