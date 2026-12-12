import { createApiClient, formatHealthStatus, HealthResponse } from '@pariseva/shared';
import { StatusBar } from 'expo-status-bar';
import { useCallback, useEffect, useState } from 'react';
import { Pressable, SafeAreaView, StyleSheet, Text, View } from 'react-native';
import { getPartnerApiUrl } from './src/config';

export default function App() {
  const [health, setHealth] = useState<HealthResponse | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);

  const checkHealth = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const client = createApiClient(getPartnerApiUrl());
      const result = await client.getHealth();
      setHealth(result);
    } catch (err) {
      setHealth(null);
      setError(err instanceof Error ? err.message : 'Unable to reach backend');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void checkHealth();
  }, [checkHealth]);

  const statusText = formatHealthStatus(health, error);

  return (
    <SafeAreaView style={styles.container}>
      <StatusBar style="dark" />
      <View style={styles.card}>
        <Text style={styles.badge}>Partner App · Step 0</Text>
        <Text style={styles.title}>Pariseva Partner</Text>
        <Text style={styles.subtitle}>Accept jobs, track progress, and view earnings.</Text>

        <View
          style={[
            styles.statusBox,
            error ? styles.statusError : health?.status === 'ok' ? styles.statusOk : null,
          ]}
        >
          <Text style={styles.statusLabel}>Backend Health</Text>
          <Text style={styles.statusValue} testID="health-status">
            {statusText}
          </Text>
          {health ? (
            <Text style={styles.meta}>
              DB: {health.database} · v{health.version}
            </Text>
          ) : null}
          {error ? <Text style={styles.meta}>{error}</Text> : null}
        </View>

        <Pressable style={styles.button} onPress={() => void checkHealth()} disabled={loading}>
          <Text style={styles.buttonText}>{loading ? 'Checking...' : 'Refresh Health'}</Text>
        </Pressable>
      </View>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: '#f8fafc',
    alignItems: 'center',
    justifyContent: 'center',
    padding: 20,
  },
  card: {
    width: '100%',
    maxWidth: 420,
    backgroundColor: '#ffffff',
    borderRadius: 14,
    padding: 24,
    borderWidth: 1,
    borderColor: '#e2e8f0',
  },
  badge: {
    alignSelf: 'flex-start',
    backgroundColor: '#ede9fe',
    color: '#5b21b6',
    fontSize: 12,
    fontWeight: '600',
    paddingHorizontal: 10,
    paddingVertical: 4,
    borderRadius: 999,
    marginBottom: 12,
  },
  title: {
    fontSize: 24,
    fontWeight: '700',
    color: '#0f172a',
    marginBottom: 6,
  },
  subtitle: {
    fontSize: 14,
    color: '#475569',
    marginBottom: 20,
  },
  statusBox: {
    backgroundColor: '#f1f5f9',
    borderRadius: 10,
    padding: 16,
    marginBottom: 16,
  },
  statusOk: {
    backgroundColor: '#ecfdf5',
    borderWidth: 1,
    borderColor: '#a7f3d0',
  },
  statusError: {
    backgroundColor: '#fef2f2',
    borderWidth: 1,
    borderColor: '#fecaca',
  },
  statusLabel: {
    fontSize: 12,
    color: '#475569',
    textTransform: 'uppercase',
    marginBottom: 4,
  },
  statusValue: {
    fontSize: 20,
    fontWeight: '700',
    color: '#0f172a',
  },
  meta: {
    fontSize: 13,
    color: '#334155',
    marginTop: 6,
  },
  button: {
    backgroundColor: '#0f172a',
    paddingVertical: 12,
    paddingHorizontal: 16,
    borderRadius: 8,
    alignItems: 'center',
  },
  buttonText: {
    color: '#ffffff',
    fontSize: 14,
    fontWeight: '600',
  },
});
