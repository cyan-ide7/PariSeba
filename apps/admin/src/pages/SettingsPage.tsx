import { ParisevaApiClient, PlatformSettings, PlatformSettingsSchema } from '@pariseva/shared';
import { FormEvent, useCallback, useEffect, useState } from 'react';
import { getErrorMessage } from '../utils/format';

interface SettingsPageProps {
  runAuthenticated: <T>(fn: (client: ParisevaApiClient) => Promise<T>) => Promise<T>;
}

export function SettingsPage({ runAuthenticated }: SettingsPageProps) {
  const [settings, setSettings] = useState<PlatformSettings | null>(null);
  const [cancellationFreeWindowMinutes, setCancellationFreeWindowMinutes] = useState('60');
  const [defaultCommissionBps, setDefaultCommissionBps] = useState('1500');
  const [silverMinJobs, setSilverMinJobs] = useState('25');
  const [silverMinRating, setSilverMinRating] = useState('4.2');
  const [goldMinJobs, setGoldMinJobs] = useState('100');
  const [goldMinRating, setGoldMinRating] = useState('4.6');

  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [successMessage, setSuccessMessage] = useState<string | null>(null);

  const applySettingsToForm = (data: PlatformSettings) => {
    setSettings(data);
    setCancellationFreeWindowMinutes(String(data.cancellationFreeWindowMinutes));
    setDefaultCommissionBps(String(data.defaultCommissionBps));
    setSilverMinJobs(String(data.silverMinJobs));
    setSilverMinRating(String(data.silverMinRating));
    setGoldMinJobs(String(data.goldMinJobs));
    setGoldMinRating(String(data.goldMinRating));
  };

  const loadSettings = useCallback(async () => {
    setLoading(true);
    setErrorMessage(null);
    try {
      const data = await runAuthenticated((client) => client.adminGetSettings());
      applySettingsToForm(data);
    } catch (err) {
      setErrorMessage(getErrorMessage(err, 'Failed to load platform settings.'));
    } finally {
      setLoading(false);
    }
  }, [runAuthenticated]);

  useEffect(() => {
    void loadSettings();
  }, [loadSettings]);

  const handleSave = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    setErrorMessage(null);
    setSuccessMessage(null);

    const parsed = PlatformSettingsSchema.safeParse({
      cancellationFreeWindowMinutes: Number(cancellationFreeWindowMinutes),
      defaultCommissionBps: Number(defaultCommissionBps),
      silverMinJobs: Number(silverMinJobs),
      silverMinRating: Number(silverMinRating),
      goldMinJobs: Number(goldMinJobs),
      goldMinRating: Number(goldMinRating),
    });

    if (!parsed.success) {
      setErrorMessage(parsed.error.issues[0]?.message ?? 'Check platform settings values.');
      return;
    }

    if (parsed.data.goldMinJobs < parsed.data.silverMinJobs) {
      setErrorMessage('Gold tier minimum jobs should be greater than or equal to Silver tier.');
      return;
    }

    setSaving(true);
    try {
      const updated = await runAuthenticated((client) => client.adminUpdateSettings(parsed.data));
      applySettingsToForm(updated);
      setSuccessMessage('Platform settings saved successfully.');
    } catch (err) {
      setErrorMessage(getErrorMessage(err, 'Failed to save platform settings.'));
    } finally {
      setSaving(false);
    }
  };

  const commissionPercent = (Number(defaultCommissionBps || 0) / 100).toFixed(2);

  return (
    <section className="panel">
      <div className="panel-header">
        <div>
          <h2>Platform Settings</h2>
          <p className="muted">
            Global operational policies for cancellation fees, default commission, and provider
            tiers.
          </p>
        </div>
        <button
          type="button"
          className="btn-secondary btn-sm"
          onClick={() => void loadSettings()}
          disabled={loading || saving}
        >
          {loading ? 'Loading...' : 'Reload'}
        </button>
      </div>

      {errorMessage && (
        <div className="alert error" role="alert">
          {errorMessage}
        </div>
      )}
      {successMessage && (
        <div className="alert success" role="status">
          {successMessage}
        </div>
      )}

      {loading && !settings ? (
        <p className="muted">Loading platform settings...</p>
      ) : (
        <form className="stack-form" onSubmit={(e) => void handleSave(e)} noValidate>
          <div className="form-row">
            <div className="field">
              <label htmlFor="settings-cancel-window">Cancellation Free Window (minutes)</label>
              <input
                id="settings-cancel-window"
                type="number"
                min={0}
                value={cancellationFreeWindowMinutes}
                onChange={(e) => setCancellationFreeWindowMinutes(e.target.value)}
                disabled={saving}
                required
              />
            </div>

            <div className="field">
              <label htmlFor="settings-commission-bps">
                Default Commission (bps · {commissionPercent}%)
              </label>
              <input
                id="settings-commission-bps"
                type="number"
                min={0}
                max={5000}
                value={defaultCommissionBps}
                onChange={(e) => setDefaultCommissionBps(e.target.value)}
                disabled={saving}
                required
              />
            </div>
          </div>

          <div className="form-row">
            <div className="field">
              <label htmlFor="settings-silver-jobs">Silver Tier Min Completed Jobs</label>
              <input
                id="settings-silver-jobs"
                type="number"
                min={0}
                value={silverMinJobs}
                onChange={(e) => setSilverMinJobs(e.target.value)}
                disabled={saving}
                required
              />
            </div>

            <div className="field">
              <label htmlFor="settings-silver-rating">Silver Tier Min Rating (1.0 - 5.0)</label>
              <input
                id="settings-silver-rating"
                type="number"
                min={1}
                max={5}
                step="0.1"
                value={silverMinRating}
                onChange={(e) => setSilverMinRating(e.target.value)}
                disabled={saving}
                required
              />
            </div>
          </div>

          <div className="form-row">
            <div className="field">
              <label htmlFor="settings-gold-jobs">Gold Tier Min Completed Jobs</label>
              <input
                id="settings-gold-jobs"
                type="number"
                min={0}
                value={goldMinJobs}
                onChange={(e) => setGoldMinJobs(e.target.value)}
                disabled={saving}
                required
              />
            </div>

            <div className="field">
              <label htmlFor="settings-gold-rating">Gold Tier Min Rating (1.0 - 5.0)</label>
              <input
                id="settings-gold-rating"
                type="number"
                min={1}
                max={5}
                step="0.1"
                value={goldMinRating}
                onChange={(e) => setGoldMinRating(e.target.value)}
                disabled={saving}
                required
              />
            </div>
          </div>

          <div className="form-actions">
            <button type="submit" className="btn-primary" disabled={saving}>
              {saving ? 'Saving...' : 'Save Settings'}
            </button>
          </div>
        </form>
      )}
    </section>
  );
}
