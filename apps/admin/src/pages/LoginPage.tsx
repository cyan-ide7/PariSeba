import {
  AdminLoginBodySchema,
  AdminLoginResponse,
  ApiClientError,
  createApiClient,
  HealthResponse,
} from '@pariseva/shared';
import { FormEvent, useState } from 'react';
import { AdminIcon } from '../components/AdminIcon';
import { HealthIndicator } from '../components/HealthIndicator';

interface LoginPageProps {
  apiUrl: string;
  health: HealthResponse | null;
  healthError: string | null;
  healthLoading: boolean;
  onRefreshHealth: () => void;
  sessionNotice: string | null;
  onLoginSuccess: (response: AdminLoginResponse) => void;
}

export function LoginPage({
  apiUrl,
  health,
  healthError,
  healthLoading,
  onRefreshHealth,
  sessionNotice,
  onLoginSuccess,
}: LoginPageProps) {
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);

  const handleSubmit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    setErrorMessage(null);

    const parsed = AdminLoginBodySchema.safeParse({ email, password });
    if (!parsed.success) {
      const issue = parsed.error.issues[0];
      const field = issue?.path[0];
      if (field === 'email') {
        setErrorMessage('Enter a valid admin email address.');
      } else if (field === 'password') {
        setErrorMessage('Password must be at least 8 characters.');
      } else {
        setErrorMessage(issue?.message ?? 'Check your email and password.');
      }
      return;
    }

    setSubmitting(true);
    try {
      const client = createApiClient(apiUrl);
      const response = await client.adminLogin(parsed.data);
      onLoginSuccess(response);
    } catch (err) {
      if (err instanceof ApiClientError) {
        setErrorMessage(err.message);
      } else {
        setErrorMessage(err instanceof Error ? err.message : 'Unable to sign in right now.');
      }
    } finally {
      setSubmitting(false);
    }
  };

  const activeBanner = errorMessage ?? sessionNotice;

  return (
    <div className="login-layout">
      <main className="card login-card">
        <div className="login-brand-row">
          <span className="login-brand-mark">
            <AdminIcon name="ui-shield-otp" size={20} color="#FD6B22" />
          </span>
          <span className="badge">Admin Portal · Step 1</span>
        </div>
        <h1>Pariseva Admin</h1>
        <p className="subtitle">
          Sign in with your administrator credentials to access role-permitted tools.
        </p>

        {activeBanner && (
          <div className="alert error" role="alert">
            {activeBanner}
          </div>
        )}

        <form className="login-form" onSubmit={(e) => void handleSubmit(e)} noValidate>
          <div className="field">
            <label htmlFor="admin-email">Email</label>
            <input
              id="admin-email"
              name="email"
              type="email"
              autoComplete="email"
              placeholder="admin@pariseva.in"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              disabled={submitting}
              required
            />
          </div>

          <div className="field">
            <label htmlFor="admin-password">Password</label>
            <input
              id="admin-password"
              name="password"
              type="password"
              autoComplete="current-password"
              placeholder="Minimum 8 characters"
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              disabled={submitting}
              required
            />
          </div>

          <button type="submit" className="btn-primary btn-full" disabled={submitting}>
            {submitting ? 'Signing in...' : 'Sign in'}
          </button>
        </form>

        <footer className="login-footer">
          <HealthIndicator
            health={health}
            error={healthError}
            loading={healthLoading}
            onRefresh={onRefreshHealth}
            variant="card"
          />
        </footer>
      </main>
    </div>
  );
}
