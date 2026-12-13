import {
  AdminProviderSummary,
  Category,
  ParisevaApiClient,
  ProviderAdminActionBodySchema,
  ProviderOnboardingStatus,
  ProviderStatusResponse,
  ReviewProviderDocumentBodySchema,
  ServiceArea,
} from '@pariseva/shared';
import { FormEvent, Fragment, useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { ToastHandler } from '../components/ToastContainer';
import { formatDateTime, getErrorMessage } from '../utils/format';

interface ProvidersKycPageProps {
  apiUrl: string;
  runAuthenticated: <T>(fn: (client: ParisevaApiClient) => Promise<T>) => Promise<T>;
  onToast: ToastHandler;
}

interface DetailFeedback {
  type: 'success' | 'error';
  text: string;
}

const ONBOARDING_FILTERS: readonly ('all' | ProviderOnboardingStatus)[] = [
  'all',
  'submitted',
  'under_review',
  'approved',
  'rejected',
  'active',
  'suspended',
  'draft',
];

const REJECT_REASON_MIN_MESSAGE = 'Enter reason (3+ chars) before rejecting';

export function resolveSignedDocUrl(url: string, apiUrl: string): string {
  if (url.startsWith('/')) {
    return `${apiUrl.replace(/\/+$/, '')}${url}`;
  }
  return url;
}

export function getActivationReadiness(detail: ProviderStatusResponse): {
  ready: boolean;
  label: string;
} {
  const allDocsApproved =
    detail.documents.length > 0 && detail.documents.every((doc) => doc.status === 'approved');

  if (allDocsApproved) {
    return {
      ready: true,
      label: 'All documents approved — ready to activate',
    };
  }

  return {
    ready: false,
    label: 'Approve all uploaded documents before activating',
  };
}

export function ProvidersKycPage({ apiUrl, runAuthenticated, onToast }: ProvidersKycPageProps) {
  const [providers, setProviders] = useState<AdminProviderSummary[]>([]);
  const [areas, setAreas] = useState<ServiceArea[]>([]);
  const [categories, setCategories] = useState<Category[]>([]);

  const [statusFilter, setStatusFilter] = useState<'all' | ProviderOnboardingStatus>('all');
  const [search, setSearch] = useState('');

  const [loading, setLoading] = useState(true);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);

  const [selectedProviderId, setSelectedProviderId] = useState<string | null>(null);
  const [detail, setDetail] = useState<ProviderStatusResponse | null>(null);
  const [detailLoading, setDetailLoading] = useState(false);
  const [detailFeedback, setDetailFeedback] = useState<DetailFeedback | null>(null);

  const [rejectionReasons, setRejectionReasons] = useState<Record<string, string>>({});
  const [docRejectErrors, setDocRejectErrors] = useState<Record<string, string>>({});
  const [actionReason, setActionReason] = useState('');
  const [busyKey, setBusyKey] = useState<string | null>(null);
  const [signedUrlPreview, setSignedUrlPreview] = useState<{
    docId: string;
    url: string;
  } | null>(null);
  const [scrollToDetailTick, setScrollToDetailTick] = useState(0);

  const detailPanelRef = useRef<HTMLElement | null>(null);
  const reasonInputRefs = useRef<Record<string, HTMLInputElement | null>>({});
  const actionReasonInputRef = useRef<HTMLInputElement | null>(null);

  const loadProviders = useCallback(async () => {
    setLoading(true);
    setErrorMessage(null);
    try {
      const [providerRows, areaRows, categoryRows] = await Promise.all([
        runAuthenticated((client) =>
          client.adminListProviders(statusFilter === 'all' ? undefined : statusFilter),
        ),
        runAuthenticated((client) => client.adminListAreas()).catch(() => [] as ServiceArea[]),
        runAuthenticated((client) => client.listCategories()).catch(() => [] as Category[]),
      ]);
      setProviders(providerRows);
      setAreas(areaRows);
      setCategories(categoryRows);
    } catch (err) {
      const msg = getErrorMessage(err, 'Failed to load providers KYC queue.');
      setErrorMessage(msg);
      onToast('error', msg);
    } finally {
      setLoading(false);
    }
  }, [onToast, runAuthenticated, statusFilter]);

  useEffect(() => {
    void loadProviders();
  }, [loadProviders]);

  useEffect(() => {
    if (!selectedProviderId || scrollToDetailTick === 0) {
      return;
    }
    detailPanelRef.current?.scrollIntoView?.({ behavior: 'smooth', block: 'nearest' });
  }, [selectedProviderId, scrollToDetailTick]);

  const loadDetail = useCallback(
    async (providerId: string) => {
      setSelectedProviderId(providerId);
      setScrollToDetailTick((tick) => tick + 1);
      setDetailLoading(true);
      setSignedUrlPreview(null);
      setDetailFeedback(null);
      setDocRejectErrors({});
      try {
        const res = await runAuthenticated((client) => client.adminGetProvider(providerId));
        setDetail(res);
      } catch (err) {
        const msg = getErrorMessage(err, 'Failed to load provider details.');
        setDetailFeedback({ type: 'error', text: msg });
        onToast('error', msg);
      } finally {
        setDetailLoading(false);
      }
    },
    [onToast, runAuthenticated],
  );

  const areaNameById = useMemo(() => new Map(areas.map((area) => [area.id, area.name])), [areas]);
  const categoryNameById = useMemo(
    () => new Map(categories.map((cat) => [cat.id, cat.nameEn])),
    [categories],
  );

  const filteredProviders = useMemo(() => {
    const query = search.trim().toLowerCase();
    if (!query) return providers;
    return providers.filter(
      (p) =>
        p.fullName.toLowerCase().includes(query) ||
        (p.phone ?? '').toLowerCase().includes(query) ||
        p.userId.toLowerCase().includes(query),
    );
  }, [providers, search]);

  const clearDocRejectError = (docId: string) => {
    setDocRejectErrors((prev) => {
      if (!prev[docId]) return prev;
      const next = { ...prev };
      delete next[docId];
      return next;
    });
  };

  const handleReviewDocument = async (docId: string, decision: 'approved' | 'rejected') => {
    if (!detail) return;
    setDetailFeedback(null);

    const reasonText = (rejectionReasons[docId] ?? '').trim();
    if (decision === 'rejected' && reasonText.length < 3) {
      setDocRejectErrors((prev) => ({ ...prev, [docId]: REJECT_REASON_MIN_MESSAGE }));
      setDetailFeedback({ type: 'error', text: REJECT_REASON_MIN_MESSAGE });
      onToast('error', REJECT_REASON_MIN_MESSAGE);
      reasonInputRefs.current[docId]?.focus();
      return;
    }

    clearDocRejectError(docId);

    const parsed = ReviewProviderDocumentBodySchema.safeParse({
      decision,
      rejectionReason: decision === 'rejected' ? reasonText : undefined,
    });
    if (!parsed.success) {
      const msg = parsed.error.issues[0]?.message ?? 'Invalid document review input.';
      setDetailFeedback({ type: 'error', text: msg });
      onToast('error', msg);
      return;
    }

    setBusyKey(`doc-${docId}`);
    try {
      await runAuthenticated((client) =>
        client.adminReviewProviderDocument(detail.providerId, docId, parsed.data),
      );
      const [refreshedDetail] = await Promise.all([
        runAuthenticated((client) => client.adminGetProvider(detail.providerId)),
        loadProviders(),
      ]);
      setDetail(refreshedDetail);
      const msg = `Document marked as ${decision}. Status: ${refreshedDetail.onboardingStatus.replace(/_/g, ' ')}.`;
      setDetailFeedback({ type: 'success', text: msg });
      onToast('success', msg);
    } catch (err) {
      const msg = getErrorMessage(err, 'Failed to submit document review.');
      setDetailFeedback({ type: 'error', text: msg });
      onToast('error', msg);
    } finally {
      setBusyKey(null);
    }
  };

  const handleProviderStatusAction = async (action: 'activate' | 'suspend', event?: FormEvent) => {
    event?.preventDefault();
    if (!detail) return;
    setDetailFeedback(null);

    const parsed = ProviderAdminActionBodySchema.safeParse({
      reason: actionReason.trim() || undefined,
    });
    if (!parsed.success) {
      const msg = parsed.error.issues[0]?.message ?? 'Invalid action reason.';
      setDetailFeedback({ type: 'error', text: msg });
      onToast('error', msg);
      return;
    }

    if (action === 'suspend' && !parsed.data.reason) {
      const msg = 'Provide a reason before suspending a provider.';
      setDetailFeedback({ type: 'error', text: msg });
      onToast('error', msg);
      actionReasonInputRef.current?.focus();
      return;
    }

    setBusyKey(`provider-${action}`);
    try {
      const updated = await runAuthenticated((client) =>
        action === 'activate'
          ? client.adminActivateProvider(detail.providerId, parsed.data)
          : client.adminSuspendProvider(detail.providerId, parsed.data),
      );
      setDetail(updated);
      setActionReason('');
      const msg = `Provider ${updated.fullName} status updated to ${updated.onboardingStatus.replace(/_/g, ' ')}.`;
      setDetailFeedback({ type: 'success', text: msg });
      onToast('success', msg);
      await loadProviders();
    } catch (err) {
      const msg = getErrorMessage(err, `Failed to ${action} provider.`);
      setDetailFeedback({ type: 'error', text: msg });
      onToast('error', msg);
    } finally {
      setBusyKey(null);
    }
  };

  const handleOpenSignedDoc = async (docId: string, fileId: string) => {
    setBusyKey(`file-${docId}`);
    setDetailFeedback(null);
    try {
      const res = await runAuthenticated((client) =>
        client.request<{ url: string }>(`/v1/admin/files/${fileId}/signed-url`),
      );
      const resolvedUrl = resolveSignedDocUrl(res.url, apiUrl);
      setSignedUrlPreview({ docId, url: resolvedUrl });
      const msg = 'Signed document link ready.';
      setDetailFeedback({ type: 'success', text: msg });
      onToast('info', msg);
    } catch (err) {
      const msg = getErrorMessage(err, 'Unable to fetch signed document URL.');
      setDetailFeedback({ type: 'error', text: msg });
      onToast('error', msg);
    } finally {
      setBusyKey(null);
    }
  };

  const readiness = detail ? getActivationReadiness(detail) : null;

  const renderDetailFeedback = () =>
    detailFeedback ? (
      <div
        className={`alert ${detailFeedback.type} kyc-detail-alert`}
        role={detailFeedback.type === 'error' ? 'alert' : 'status'}
      >
        {detailFeedback.text}
      </div>
    ) : null;

  return (
    <div className="page-stack">
      <section className="panel">
        <div className="panel-header">
          <div>
            <h2>Provider Onboarding &amp; KYC Queue</h2>
            <p className="muted">
              {filteredProviders.length} {filteredProviders.length === 1 ? 'provider' : 'providers'}
            </p>
          </div>
          <button
            type="button"
            className="btn-secondary btn-sm"
            onClick={() => void loadProviders()}
            disabled={loading}
          >
            {loading ? 'Loading...' : 'Refresh'}
          </button>
        </div>

        {errorMessage && (
          <div className="alert error" role="alert">
            {errorMessage}
          </div>
        )}

        <div className="toolbar">
          <div className="field">
            <label htmlFor="provider-status-filter">Onboarding Status</label>
            <select
              id="provider-status-filter"
              value={statusFilter}
              onChange={(e) => setStatusFilter(e.target.value as 'all' | ProviderOnboardingStatus)}
            >
              {ONBOARDING_FILTERS.map((status) => (
                <option key={status} value={status}>
                  {status === 'all' ? 'All statuses' : status.replace(/_/g, ' ')}
                </option>
              ))}
            </select>
          </div>
          <div className="field">
            <label htmlFor="provider-search">Search Name, Phone, or ID</label>
            <input
              id="provider-search"
              type="text"
              placeholder="Search provider..."
              value={search}
              onChange={(e) => setSearch(e.target.value)}
            />
          </div>
        </div>

        {loading && providers.length === 0 ? (
          <p className="muted">Loading providers...</p>
        ) : filteredProviders.length === 0 ? (
          <p className="muted">No providers match the selected filter.</p>
        ) : (
          <div className="table-wrap">
            <table className="data-table">
              <thead>
                <tr>
                  <th>Provider</th>
                  <th>Phone</th>
                  <th>Status</th>
                  <th>Tier / Rating</th>
                  <th>Docs</th>
                  <th>Joined</th>
                  <th>Actions</th>
                </tr>
              </thead>
              <tbody>
                {filteredProviders.map((provider) => (
                  <tr
                    key={provider.userId}
                    className={selectedProviderId === provider.userId ? 'row-selected' : undefined}
                  >
                    <td>
                      <div className="target-cell">
                        <strong>{provider.fullName}</strong>
                        <span className="mono muted">{provider.userId}</span>
                      </div>
                    </td>
                    <td className="nowrap">{provider.phone ?? '—'}</td>
                    <td>
                      <span className={`status-pill status-${provider.onboardingStatus}`}>
                        {provider.onboardingStatus.replace(/_/g, ' ')}
                      </span>
                    </td>
                    <td className="nowrap">
                      <span className="role-badge">{provider.tier}</span> ·{' '}
                      {provider.avgRating.toFixed(1)}★ ({provider.completedJobs})
                    </td>
                    <td>{provider.documentsCount}</td>
                    <td className="nowrap muted">{formatDateTime(provider.createdAt)}</td>
                    <td>
                      <button
                        type="button"
                        className="btn-secondary btn-sm"
                        onClick={() => void loadDetail(provider.userId)}
                      >
                        Review KYC
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>

      {selectedProviderId && (
        <section id="kyc-detail-panel" ref={detailPanelRef} className="panel">
          <div className="panel-header">
            <div>
              <h3>{detail ? `KYC Review · ${detail.fullName}` : 'Loading Provider Detail...'}</h3>
              <p className="muted mono">{selectedProviderId}</p>
            </div>
            <button
              type="button"
              className="btn-ghost btn-sm"
              onClick={() => {
                setSelectedProviderId(null);
                setDetail(null);
                setDetailFeedback(null);
                setDocRejectErrors({});
              }}
            >
              Close
            </button>
          </div>

          {detailLoading || !detail ? (
            <>
              {renderDetailFeedback()}
              <p className="muted">Loading KYC profile and documents...</p>
            </>
          ) : (
            <div className="page-stack">
              <div className="overview-grid">
                <div className="info-tile">
                  <span className="info-label">Onboarding Status</span>
                  <span className={`status-pill status-${detail.onboardingStatus}`}>
                    {detail.onboardingStatus.replace(/_/g, ' ')}
                  </span>
                </div>
                <div className="info-tile">
                  <span className="info-label">Availability</span>
                  <span className="info-value">{detail.isOnline ? 'Online' : 'Offline'}</span>
                </div>
                <div className="info-tile">
                  <span className="info-label">Bank Account</span>
                  <span className="info-value">
                    {detail.bankAccount
                      ? `${detail.bankAccount.accountHolder} · ****${detail.bankAccount.accountLast4} (${detail.bankAccount.ifsc})`
                      : 'Not submitted'}
                  </span>
                </div>
                <div className="info-tile">
                  <span className="info-label">Service Areas &amp; Categories</span>
                  <span className="info-value">
                    {detail.areaIds.map((id) => areaNameById.get(id) ?? id).join(', ') || 'None'} ·{' '}
                    {detail.categoryIds.map((id) => categoryNameById.get(id) ?? id).join(', ') ||
                      'None'}
                  </span>
                </div>
              </div>

              <div>
                {renderDetailFeedback()}
                <h4>Submitted Documents</h4>
                {detail.documents.length === 0 ? (
                  <p className="muted">No KYC documents uploaded yet.</p>
                ) : (
                  <div className="table-wrap">
                    <table className="data-table">
                      <thead>
                        <tr>
                          <th>Document Type</th>
                          <th>Masked Number</th>
                          <th>Status</th>
                          <th>File</th>
                          <th>Review Decision</th>
                        </tr>
                      </thead>
                      <tbody>
                        {detail.documents.map((doc) => {
                          const rejectError = docRejectErrors[doc.id];
                          return (
                            <Fragment key={doc.id}>
                              <tr>
                                <td>
                                  <code className="action-code">{doc.docType}</code>
                                </td>
                                <td className="mono">{doc.maskedNumber ?? '—'}</td>
                                <td>
                                  <div className="target-cell">
                                    <span className={`status-pill status-${doc.status}`}>
                                      {doc.status}
                                    </span>
                                    {doc.rejectionReason && (
                                      <span className="muted">{doc.rejectionReason}</span>
                                    )}
                                  </div>
                                </td>
                                <td>
                                  <button
                                    type="button"
                                    className="btn-ghost btn-sm"
                                    disabled={busyKey === `file-${doc.id}`}
                                    onClick={() => void handleOpenSignedDoc(doc.id, doc.fileId)}
                                  >
                                    {busyKey === `file-${doc.id}`
                                      ? 'Fetching...'
                                      : 'View Signed Doc'}
                                  </button>
                                  {signedUrlPreview?.docId === doc.id && (
                                    <div className="meta">
                                      <a
                                        href={signedUrlPreview.url}
                                        target="_blank"
                                        rel="noreferrer"
                                      >
                                        Open document link
                                      </a>
                                    </div>
                                  )}
                                </td>
                                <td>
                                  <div className="inline-actions">
                                    <input
                                      ref={(el) => {
                                        reasonInputRefs.current[doc.id] = el;
                                      }}
                                      type="text"
                                      className={`input-compact${rejectError ? ' input-error' : ''}`}
                                      placeholder="Rejection reason..."
                                      aria-label={`Rejection reason for ${doc.docType}`}
                                      aria-invalid={Boolean(rejectError)}
                                      aria-describedby={
                                        rejectError ? `doc-reject-error-${doc.id}` : undefined
                                      }
                                      value={rejectionReasons[doc.id] ?? ''}
                                      onChange={(e) => {
                                        const nextVal = e.target.value;
                                        setRejectionReasons((prev) => ({
                                          ...prev,
                                          [doc.id]: nextVal,
                                        }));
                                        if (rejectError && nextVal.trim().length >= 3) {
                                          clearDocRejectError(doc.id);
                                        }
                                      }}
                                    />
                                    <button
                                      type="button"
                                      className="btn-secondary btn-sm"
                                      disabled={busyKey === `doc-${doc.id}`}
                                      onClick={() => void handleReviewDocument(doc.id, 'approved')}
                                    >
                                      Approve
                                    </button>
                                    <button
                                      type="button"
                                      className="btn-danger-outline btn-sm"
                                      disabled={busyKey === `doc-${doc.id}`}
                                      onClick={() => void handleReviewDocument(doc.id, 'rejected')}
                                    >
                                      Reject
                                    </button>
                                  </div>
                                </td>
                              </tr>
                              {rejectError && (
                                <tr className="doc-validation-row">
                                  <td colSpan={5}>
                                    <span
                                      id={`doc-reject-error-${doc.id}`}
                                      className="field-error"
                                      role="alert"
                                    >
                                      {rejectError}
                                    </span>
                                  </td>
                                </tr>
                              )}
                            </Fragment>
                          );
                        })}
                      </tbody>
                    </table>
                  </div>
                )}
              </div>

              <div className="kyc-action-section">
                {renderDetailFeedback()}
                <form
                  className="inline-actions-box"
                  onSubmit={(e) => void handleProviderStatusAction('activate', e)}
                >
                  <div className="field">
                    <label htmlFor="provider-action-reason">Activation / Suspension Reason</label>
                    <input
                      ref={actionReasonInputRef}
                      id="provider-action-reason"
                      type="text"
                      placeholder="Optional for activation, required for suspension"
                      value={actionReason}
                      onChange={(e) => setActionReason(e.target.value)}
                    />
                  </div>
                  <div className="inline-actions">
                    <button
                      type="submit"
                      className="btn-primary btn-sm"
                      disabled={busyKey !== null}
                    >
                      {busyKey === 'provider-activate' ? 'Activating...' : 'Activate Provider'}
                    </button>
                    {readiness && (
                      <span
                        className={`readiness-badge ${readiness.ready ? 'ready' : 'pending'}`}
                        data-testid="kyc-readiness-badge"
                      >
                        {readiness.label}
                      </span>
                    )}
                    <button
                      type="button"
                      className="btn-danger-outline btn-sm"
                      disabled={busyKey !== null}
                      onClick={() => void handleProviderStatusAction('suspend')}
                    >
                      {busyKey === 'provider-suspend' ? 'Suspending...' : 'Suspend Provider'}
                    </button>
                  </div>
                </form>
              </div>
            </div>
          )}
        </section>
      )}
    </div>
  );
}
