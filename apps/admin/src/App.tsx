import {
  AdminLoginResponse,
  ApiClientError,
  createApiClient,
  HealthResponse,
  ParisevaApiClient,
} from '@pariseva/shared';
import { useCallback, useEffect, useRef, useState } from 'react';
import {
  AdminSession,
  clearAuthSession,
  isTokenExpiringSoon,
  loadAuthSession,
  saveAuthSession,
} from './auth';
import { AdminIcon, getAdminNavIconName } from './components/AdminIcon';
import { HealthIndicator } from './components/HealthIndicator';
import { ToastContainer, ToastHandler, ToastItem, ToastType } from './components/ToastContainer';
import {
  ADMIN_NAV_SECTIONS,
  AdminNavId,
  canAccessNavItem,
  formatRoleLabel,
  getNavItemById,
  getVisibleNavItems,
  shouldUseDrawerNav,
} from './navigation';
import { AdminUsersPage } from './pages/AdminUsersPage';
import { AreasCatalogPage } from './pages/AreasCatalogPage';
import { AuditLogsPage } from './pages/AuditLogsPage';
import { BookingsDispatchPage } from './pages/BookingsDispatchPage';
import { DashboardReportsPage } from './pages/DashboardReportsPage';
import { FinancePayoutsPage } from './pages/FinancePayoutsPage';
import { LoginPage } from './pages/LoginPage';
import { OverviewPage } from './pages/OverviewPage';
import { ProvidersKycPage } from './pages/ProvidersKycPage';
import { SettingsPage } from './pages/SettingsPage';
import { TicketsRatingsPage } from './pages/TicketsRatingsPage';

const DEFAULT_API_URL = import.meta.env.VITE_API_URL || 'http://localhost:4000';

export function App({ apiUrl = DEFAULT_API_URL }: { apiUrl?: string }) {
  const [health, setHealth] = useState<HealthResponse | null>(null);
  const [healthError, setHealthError] = useState<string | null>(null);
  const [healthLoading, setHealthLoading] = useState(true);

  const [session, setSession] = useState<AdminSession | null>(() => loadAuthSession());
  const sessionRef = useRef<AdminSession | null>(session);
  const refreshPromiseRef = useRef<Promise<AdminSession> | null>(null);

  const [activeNav, setActiveNav] = useState<AdminNavId>('overview');
  const [mobileNavOpen, setMobileNavOpen] = useState(false);
  const [sessionNotice, setSessionNotice] = useState<string | null>(null);
  const [loggingOut, setLoggingOut] = useState(false);
  const [toasts, setToasts] = useState<ToastItem[]>([]);
  const toastSeqRef = useRef(0);

  const dismissToast = useCallback((id: string) => {
    setToasts((prev) => prev.filter((item) => item.id !== id));
  }, []);

  const showToast: ToastHandler = useCallback((type: ToastType, message: string) => {
    toastSeqRef.current += 1;
    const id = `toast-${toastSeqRef.current}`;
    setToasts((prev) => [...prev, { id, type, message }]);
  }, []);

  useEffect(() => {
    if (!mobileNavOpen) {
      return;
    }
    const previousOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';

    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        setMobileNavOpen(false);
      }
    };
    const handleResize = () => {
      if (!shouldUseDrawerNav(window.innerWidth)) {
        setMobileNavOpen(false);
      }
    };

    window.addEventListener('keydown', handleKeyDown);
    window.addEventListener('resize', handleResize);
    return () => {
      document.body.style.overflow = previousOverflow;
      window.removeEventListener('keydown', handleKeyDown);
      window.removeEventListener('resize', handleResize);
    };
  }, [mobileNavOpen]);

  const updateSession = useCallback((nextSession: AdminSession | null) => {
    sessionRef.current = nextSession;
    setSession(nextSession);
    if (nextSession) {
      saveAuthSession(nextSession);
    } else {
      clearAuthSession();
    }
  }, []);

  const expireSession = useCallback(
    (message = 'Your session has expired. Please sign in again.') => {
      updateSession(null);
      setActiveNav('overview');
      setMobileNavOpen(false);
      setSessionNotice(message);
    },
    [updateSession],
  );

  const checkHealth = useCallback(async () => {
    setHealthLoading(true);
    setHealthError(null);
    try {
      const client = createApiClient(apiUrl);
      const data = await client.getHealth();
      setHealth(data);
    } catch (err) {
      setHealth(null);
      setHealthError(err instanceof Error ? err.message : 'Unable to reach backend');
    } finally {
      setHealthLoading(false);
    }
  }, [apiUrl]);

  useEffect(() => {
    void checkHealth();
  }, [checkHealth]);

  const makeAuthedClient = useCallback(
    (accessToken: string): ParisevaApiClient =>
      createApiClient(apiUrl, {
        getHeaders: () => ({
          Authorization: `Bearer ${accessToken}`,
        }),
      }),
    [apiUrl],
  );

  const refreshSession = useCallback(async (): Promise<AdminSession> => {
    if (refreshPromiseRef.current) {
      return refreshPromiseRef.current;
    }

    const promise = (async () => {
      const current = sessionRef.current;
      if (!current) {
        throw new Error('No active session');
      }
      const client = createApiClient(apiUrl);
      const tokens = await client.refreshTokens({ refreshToken: current.refreshToken });
      const updated: AdminSession = {
        ...current,
        accessToken: tokens.accessToken,
        refreshToken: tokens.refreshToken,
      };
      updateSession(updated);
      return updated;
    })().finally(() => {
      refreshPromiseRef.current = null;
    });

    refreshPromiseRef.current = promise;
    return promise;
  }, [apiUrl, updateSession]);

  const runAuthenticated = useCallback(
    async <T,>(operation: (client: ParisevaApiClient) => Promise<T>): Promise<T> => {
      let current = sessionRef.current;
      if (!current) {
        throw new Error('Not authenticated');
      }

      if (isTokenExpiringSoon(current.accessToken)) {
        try {
          current = await refreshSession();
        } catch (err) {
          if (err instanceof ApiClientError && err.status === 401) {
            expireSession();
          }
          throw err;
        }
      }

      try {
        return await operation(makeAuthedClient(current.accessToken));
      } catch (err) {
        if (err instanceof ApiClientError && err.status === 403 && err.code === 'USER_SUSPENDED') {
          expireSession('Your administrator account has been suspended.');
          throw err;
        }

        if (err instanceof ApiClientError && err.status === 401) {
          try {
            const refreshed = await refreshSession();
            return await operation(makeAuthedClient(refreshed.accessToken));
          } catch (refreshErr) {
            if (refreshErr instanceof ApiClientError && refreshErr.status === 401) {
              expireSession();
            }
            throw refreshErr;
          }
        }

        throw err;
      }
    },
    [expireSession, makeAuthedClient, refreshSession],
  );

  useEffect(() => {
    if (!sessionRef.current) {
      return;
    }

    let cancelled = false;
    void runAuthenticated((client) => client.getMe())
      .then((me) => {
        if (cancelled || !sessionRef.current) return;
        updateSession({
          ...sessionRef.current,
          user: me.user,
          adminRoles: me.adminRoles ?? sessionRef.current.adminRoles,
        });
      })
      .catch(() => {
        // 401/403 handled inside runAuthenticated; ignore transient network errors on startup sync.
      });

    return () => {
      cancelled = true;
    };
  }, [runAuthenticated, updateSession]);

  const handleLoginSuccess = (response: AdminLoginResponse) => {
    setSessionNotice(null);
    setActiveNav('overview');
    updateSession({
      accessToken: response.accessToken,
      refreshToken: response.refreshToken,
      user: response.user,
      adminRoles: response.adminRoles,
    });
  };

  const handleLogout = async () => {
    const current = sessionRef.current;
    setLoggingOut(true);
    try {
      if (current) {
        const client = createApiClient(apiUrl);
        await client.logout({ refreshToken: current.refreshToken });
      }
    } catch {
      // Clear local session even if server token was already revoked or unreachable.
    } finally {
      setLoggingOut(false);
      setSessionNotice(null);
      setActiveNav('overview');
      setMobileNavOpen(false);
      updateSession(null);
    }
  };

  const handleSelectNav = useCallback((navId: AdminNavId) => {
    setActiveNav(navId);
    setMobileNavOpen(false);
  }, []);

  if (!session) {
    return (
      <>
        <ToastContainer toasts={toasts} onDismiss={dismissToast} />
        <LoginPage
          apiUrl={apiUrl}
          health={health}
          healthError={healthError}
          healthLoading={healthLoading}
          onRefreshHealth={() => void checkHealth()}
          sessionNotice={sessionNotice}
          onLoginSuccess={handleLoginSuccess}
        />
      </>
    );
  }

  const visibleNavItems = getVisibleNavItems(session.adminRoles);
  const currentNavId: AdminNavId = canAccessNavItem(session.adminRoles, activeNav)
    ? activeNav
    : 'overview';
  const currentNavItem = getNavItemById(currentNavId);

  return (
    <>
      <ToastContainer toasts={toasts} onDismiss={dismissToast} />
      <div className="app-shell">
        {mobileNavOpen && (
          <div
            className="sidebar-backdrop"
            aria-hidden="true"
            onClick={() => setMobileNavOpen(false)}
          />
        )}

        <aside
          id="admin-sidebar"
          className={`sidebar${mobileNavOpen ? ' open' : ''}`}
          aria-label="Admin navigation"
          aria-modal={mobileNavOpen || undefined}
        >
          <div className="sidebar-brand">
            <div className="sidebar-brand-row">
              <div className="sidebar-brand-lockup">
                <span className="sidebar-brand-mark">
                  <AdminIcon name="hdr-category" size={18} color="#FFFFFF" />
                </span>
                <div>
                  <span className="badge">Admin Console</span>
                  <h1>Pariseva</h1>
                </div>
              </div>
              <button
                type="button"
                className="sidebar-close-btn"
                aria-label="Close navigation menu"
                onClick={() => setMobileNavOpen(false)}
              >
                ×
              </button>
            </div>
          </div>

          <nav className="sidebar-nav">
            {ADMIN_NAV_SECTIONS.map((section) => {
              const sectionItems = visibleNavItems.filter((item) => item.section === section.id);
              if (sectionItems.length === 0) {
                return null;
              }
              return (
                <div key={section.id} className="nav-section">
                  <div className="nav-section-label">{section.label}</div>
                  <ul className="nav-list">
                    {sectionItems.map((item) => (
                      <li key={item.id}>
                        <button
                          type="button"
                          className={`nav-item ${currentNavId === item.id ? 'active' : ''}`}
                          onClick={() => handleSelectNav(item.id)}
                        >
                          <span className="nav-item-label">
                            <AdminIcon
                              name={getAdminNavIconName(item.id)}
                              size={17}
                              color={currentNavId === item.id ? '#FFFFFF' : '#A4ACB6'}
                            />
                            <span>{item.label}</span>
                          </span>
                        </button>
                      </li>
                    ))}
                  </ul>
                </div>
              );
            })}
          </nav>
        </aside>

        <div className="main-area">
          <header className="topbar">
            <div className="topbar-left">
              <button
                type="button"
                className="mobile-menu-btn"
                aria-label="Toggle navigation menu"
                aria-expanded={mobileNavOpen}
                aria-controls="admin-sidebar"
                onClick={() => setMobileNavOpen((prev) => !prev)}
              >
                <svg
                  width="16"
                  height="16"
                  viewBox="0 0 16 16"
                  fill="none"
                  aria-hidden="true"
                  className="hamburger-icon"
                >
                  <path
                    d="M2 4h12M2 8h12M2 12h12"
                    stroke="currentColor"
                    strokeWidth="1.75"
                    strokeLinecap="round"
                  />
                </svg>
                <span>Menu</span>
              </button>
              <div className="topbar-title">
                <h2>{currentNavItem.label}</h2>
                <p className="muted">{currentNavItem.description}</p>
              </div>
            </div>

            <div className="topbar-actions">
              <HealthIndicator
                health={health}
                error={healthError}
                loading={healthLoading}
                onRefresh={() => void checkHealth()}
                variant="pill"
              />

              <div className="user-summary" data-testid="topbar-user">
                <span className="user-email">{session.user.email}</span>
                <div className="badge-row">
                  {session.adminRoles.map((role) => (
                    <span key={role} className={`role-badge role-${role}`}>
                      {formatRoleLabel(role)}
                    </span>
                  ))}
                </div>
              </div>

              <button
                type="button"
                className="btn-secondary btn-sm"
                onClick={() => void handleLogout()}
                disabled={loggingOut}
              >
                {loggingOut ? 'Logging out...' : 'Log out'}
              </button>
            </div>
          </header>

          <main className="content">
            {currentNavId === 'overview' && (
              <OverviewPage
                session={session}
                health={health}
                healthError={healthError}
                healthLoading={healthLoading}
                onRefreshHealth={() => void checkHealth()}
                onNavigate={handleSelectNav}
              />
            )}

            {currentNavId === 'dashboard' && (
              <DashboardReportsPage runAuthenticated={runAuthenticated} />
            )}

            {(currentNavId === 'areas' || currentNavId === 'catalog') && (
              <AreasCatalogPage
                initialTab={currentNavId}
                runAuthenticated={runAuthenticated}
                onToast={showToast}
              />
            )}

            {currentNavId === 'providers' && (
              <ProvidersKycPage
                apiUrl={apiUrl}
                runAuthenticated={runAuthenticated}
                onToast={showToast}
              />
            )}

            {(currentNavId === 'bookings' ||
              currentNavId === 'dispatch' ||
              currentNavId === 'sos') && (
              <BookingsDispatchPage initialTab={currentNavId} runAuthenticated={runAuthenticated} />
            )}

            {currentNavId === 'finance' && (
              <FinancePayoutsPage runAuthenticated={runAuthenticated} />
            )}

            {(currentNavId === 'tickets' || currentNavId === 'ratings') && (
              <TicketsRatingsPage initialTab={currentNavId} runAuthenticated={runAuthenticated} />
            )}

            {currentNavId === 'admin-users' && (
              <AdminUsersPage currentUserId={session.user.id} runAuthenticated={runAuthenticated} />
            )}

            {currentNavId === 'audit-logs' && <AuditLogsPage runAuthenticated={runAuthenticated} />}

            {currentNavId === 'settings' && <SettingsPage runAuthenticated={runAuthenticated} />}
          </main>
        </div>
      </div>
    </>
  );
}
