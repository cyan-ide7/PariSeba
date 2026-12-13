import {
  ApiClientError,
  AuthTokensResponse,
  createApiClient,
  formatHealthStatus,
  HealthResponse,
  LanguageCode,
  MeResponse,
  ParisevaApiClient,
  ProviderStatusResponse,
  UpdateMeBody,
} from '@pariseva/shared';
import { StatusBar } from 'expo-status-bar';
import { useCallback, useEffect, useRef, useState } from 'react';
import {
  ActivityIndicator,
  Platform,
  Pressable,
  SafeAreaView,
  ScrollView,
  Text,
  TextInput,
  View,
} from 'react-native';
import { getPartnerApiUrl } from './src/config';
import {
  executeWithTokenRefresh,
  extractErrorMessage,
  getHeaderStatusBadgeMode,
  getOnboardingStatusKey,
  getProfileFieldFromErrorKey,
  hasActiveAcceptedJob,
  ProfileFieldError,
  shouldShowProfileKycBadge,
  TOAST_AUTO_DISMISS_MS,
  validateAndBuildProfileUpdate,
  validateOtpInput,
  validatePhoneInput,
} from './src/helpers';
import { formatTemplate, getTranslations, LANGUAGE_OPTIONS } from './src/i18n';
import { syncPushDeviceToken } from './src/push';
import { EarningsTicketsScreen } from './src/screens/EarningsTicketsScreen';
import { JobsFeedScreen } from './src/screens/JobsFeedScreen';
import { KycOnboardingScreen } from './src/screens/KycOnboardingScreen';
import { ScheduleScreen } from './src/screens/ScheduleScreen';
import {
  clearStoredTokens,
  getStoredLanguage,
  getStoredTokens,
  partnerOfflineQueueStorage,
  saveStoredLanguage,
  saveStoredTokens,
} from './src/storage';
import { partnerStyles as styles } from './src/styles';
import { PartnerTab, RunAuthenticatedFn } from './src/types';

type AuthScreenName = 'login' | 'main';

interface ToastState {
  id: number;
  type: 'success' | 'error';
  text: string;
}

interface InlineFeedbackState {
  type: 'success' | 'error';
  text: string;
}

function createAuthedClient(accessToken?: string): ParisevaApiClient {
  const baseUrl = getPartnerApiUrl();
  if (!accessToken) {
    return createApiClient(baseUrl);
  }
  return createApiClient(baseUrl, {
    getHeaders: () => ({ Authorization: `Bearer ${accessToken}` }),
  });
}

export default function App() {
  const [screen, setScreen] = useState<AuthScreenName>('login');
  const [activeTab, setActiveTab] = useState<PartnerTab>('jobs');
  const [showKycScreen, setShowKycScreen] = useState(false);
  const [booting, setBooting] = useState(true);

  const [health, setHealth] = useState<HealthResponse | null>(null);
  const [healthError, setHealthError] = useState<string | null>(null);
  const [checkingHealth, setCheckingHealth] = useState(true);

  const [language, setLanguage] = useState<LanguageCode>('en');

  const [tokens, setTokens] = useState<AuthTokensResponse | null>(null);
  const tokensRef = useRef<AuthTokensResponse | null>(null);
  const inFlightRefreshRef = useRef<Promise<AuthTokensResponse> | null>(null);

  const [me, setMe] = useState<MeResponse | null>(null);
  const [providerStatus, setProviderStatus] = useState<ProviderStatusResponse | null>(null);
  const [isOnline, setIsOnline] = useState(false);
  const [hasActiveJob, setHasActiveJob] = useState(false);
  const [selectedBookingId, setSelectedBookingId] = useState<string | null>(null);

  // OTP Login state
  const [phoneInput, setPhoneInput] = useState('');
  const [normalizedPhone, setNormalizedPhone] = useState<string | null>(null);
  const [termsAccepted, setTermsAccepted] = useState(false);
  const [otpInput, setOtpInput] = useState('');
  const [otpSent, setOtpSent] = useState(false);
  const [cooldownSeconds, setCooldownSeconds] = useState(0);
  const [submittingAuth, setSubmittingAuth] = useState(false);

  // Profile state
  const [fullNameInput, setFullNameInput] = useState('');
  const [emailInput, setEmailInput] = useState('');
  const [savingProfile, setSavingProfile] = useState(false);
  const [loggingOut, setLoggingOut] = useState(false);
  const [savingLanguage, setSavingLanguage] = useState(false);

  // Feedback banners & floating toast
  const [errorBanner, setErrorBanner] = useState<string | null>(null);
  const [successBanner, setSuccessBanner] = useState<string | null>(null);
  const [toast, setToast] = useState<ToastState | null>(null);
  const toastCounterRef = useRef(0);
  const [profileFeedback, setProfileFeedback] = useState<InlineFeedbackState | null>(null);
  const [profileFieldError, setProfileFieldError] = useState<ProfileFieldError>(null);

  const t = getTranslations(language);

  const showError = useCallback((message: string) => {
    setSuccessBanner(null);
    setErrorBanner(message);
    toastCounterRef.current += 1;
    setToast({ id: toastCounterRef.current, type: 'error', text: message });
  }, []);

  const showSuccess = useCallback((message: string) => {
    setErrorBanner(null);
    setSuccessBanner(message);
    toastCounterRef.current += 1;
    setToast({ id: toastCounterRef.current, type: 'success', text: message });
  }, []);

  const clearBanners = useCallback(() => {
    setErrorBanner(null);
    setSuccessBanner(null);
    setToast(null);
    setProfileFeedback(null);
    setProfileFieldError(null);
  }, []);

  useEffect(() => {
    if (!toast) {
      return;
    }
    const timer = setTimeout(() => {
      setToast((current) => (current?.id === toast.id ? null : current));
    }, TOAST_AUTO_DISMISS_MS);
    return () => clearTimeout(timer);
  }, [toast]);

  const syncProfileFields = useCallback((profileData: MeResponse) => {
    setFullNameInput(profileData.providerProfile?.fullName ?? '');
    setEmailInput(profileData.providerProfile?.email ?? '');
  }, []);

  const refreshTokensWithLock = useCallback(
    async (refreshToken: string): Promise<AuthTokensResponse> => {
      if (!inFlightRefreshRef.current) {
        const client = createAuthedClient();
        inFlightRefreshRef.current = client.refreshTokens({ refreshToken }).finally(() => {
          inFlightRefreshRef.current = null;
        });
      }
      return inFlightRefreshRef.current;
    },
    [],
  );

  const persistTokens = useCallback(async (nextTokens: AuthTokensResponse) => {
    tokensRef.current = nextTokens;
    setTokens(nextTokens);
    await saveStoredTokens(nextTokens);
  }, []);

  const resetToLoggedOut = useCallback(async (message?: string) => {
    await clearStoredTokens();
    tokensRef.current = null;
    setTokens(null);
    setMe(null);
    setProviderStatus(null);
    setIsOnline(false);
    setHasActiveJob(false);
    setShowKycScreen(false);
    setActiveTab('jobs');
    setOtpSent(false);
    setOtpInput('');
    setCooldownSeconds(0);
    setSuccessBanner(null);
    setErrorBanner(message ?? null);
    setToast(null);
    setProfileFeedback(null);
    setProfileFieldError(null);
    setScreen('login');
  }, []);

  const runAuthenticated = useCallback<RunAuthenticatedFn>(
    async <T,>(
      operation: (client: ParisevaApiClient, accessToken: string) => Promise<T>,
    ): Promise<T> => {
      const currentTokens = tokensRef.current;
      if (!currentTokens) {
        throw new Error(getTranslations(language).sessionExpiredError);
      }

      return executeWithTokenRefresh({
        tokens: currentTokens,
        refreshTokens: refreshTokensWithLock,
        onTokensRefreshed: persistTokens,
        onRefreshFailed: async () => {
          await resetToLoggedOut(getTranslations(language).sessionExpiredError);
        },
        operation: (accessToken) => operation(createAuthedClient(accessToken), accessToken),
      });
    },
    [language, persistTokens, refreshTokensWithLock, resetToLoggedOut],
  );

  const loadProviderStatusSafe = useCallback(async () => {
    try {
      const status = await runAuthenticated((client) => client.getProviderStatus());
      setProviderStatus(status);
      setIsOnline(status.isOnline);
      setShowKycScreen(status.onboardingStatus !== 'active');
      if (status.onboardingStatus === 'active') {
        try {
          const schedule = await runAuthenticated((client) => client.listProviderSchedule());
          setHasActiveJob(hasActiveAcceptedJob(schedule));
        } catch {
          // Non-fatal if schedule cannot be fetched during status bootstrap
        }
      } else {
        setHasActiveJob(false);
      }
    } catch {
      // Non-fatal if Step 3 backend endpoint is unavailable in minimal Step 1 mode
    }
  }, [runAuthenticated]);

  const checkHealth = useCallback(async () => {
    setCheckingHealth(true);
    setHealthError(null);
    try {
      const result = await createAuthedClient().getHealth();
      setHealth(result);
    } catch (err) {
      setHealth(null);
      setHealthError(err instanceof Error ? err.message : 'Unable to reach backend');
    } finally {
      setCheckingHealth(false);
    }
  }, []);

  useEffect(() => {
    void checkHealth();
  }, [checkHealth]);

  useEffect(() => {
    let cancelled = false;

    async function bootstrap() {
      const [storedLang, storedTokens] = await Promise.all([
        getStoredLanguage(),
        getStoredTokens(),
      ]);

      if (cancelled) return;

      if (storedLang) {
        setLanguage(storedLang);
      }

      if (!storedTokens) {
        setScreen('login');
        setBooting(false);
        return;
      }

      tokensRef.current = storedTokens;
      setTokens(storedTokens);

      try {
        const mePayload = await executeWithTokenRefresh({
          tokens: storedTokens,
          refreshTokens: refreshTokensWithLock,
          onTokensRefreshed: async (nextTokens) => {
            if (!cancelled) {
              await persistTokens(nextTokens);
            }
          },
          onRefreshFailed: async () => {
            await clearStoredTokens();
            if (!cancelled) {
              tokensRef.current = null;
              setTokens(null);
              setMe(null);
            }
          },
          operation: (accessToken) => createAuthedClient(accessToken).getMe(),
        });

        if (cancelled) return;

        const resolvedLang = storedLang ?? mePayload.user.preferredLanguage;
        if (!storedLang) {
          await saveStoredLanguage(resolvedLang);
        }

        setLanguage(resolvedLang);
        syncProfileFields(mePayload);
        setMe(mePayload);
        setShowKycScreen(mePayload.providerProfile?.onboardingStatus !== 'active');
        setScreen('main');
        void loadProviderStatusSafe();
      } catch (err) {
        if (cancelled) return;
        const activeLang = storedLang ?? 'en';
        const fallbackTranslations = getTranslations(activeLang);
        const msg =
          err instanceof ApiClientError && err.status === 401
            ? fallbackTranslations.sessionExpiredError
            : extractErrorMessage(err, fallbackTranslations.genericError);
        showError(msg);
        setScreen('login');
      } finally {
        if (!cancelled) {
          setBooting(false);
        }
      }
    }

    void bootstrap();

    return () => {
      cancelled = true;
    };
  }, [loadProviderStatusSafe, persistTokens, refreshTokensWithLock, showError, syncProfileFields]);

  const registeredPushUserRef = useRef<string | null>(null);
  useEffect(() => {
    const userId = me?.user.id;
    if (!userId) {
      registeredPushUserRef.current = null;
      return;
    }
    if (registeredPushUserRef.current === userId) {
      return;
    }
    registeredPushUserRef.current = userId;
    void runAuthenticated((client) => syncPushDeviceToken(client, { platformOs: Platform.OS }));
  }, [me?.user.id, runAuthenticated]);

  useEffect(() => {
    if (cooldownSeconds <= 0) {
      return;
    }
    const timer = setInterval(() => {
      setCooldownSeconds((prev) => (prev > 1 ? prev - 1 : 0));
    }, 1000);
    return () => clearInterval(timer);
  }, [cooldownSeconds]);

  const applyLanguageSelection = useCallback(
    async (nextLang: LanguageCode) => {
      setSavingLanguage(true);
      clearBanners();
      try {
        await saveStoredLanguage(nextLang);
        setLanguage(nextLang);

        if (tokensRef.current) {
          const updatedMe = await runAuthenticated((client) =>
            client.updateMe({ preferredLanguage: nextLang }),
          );
          setMe(updatedMe);
          syncProfileFields(updatedMe);
        }
      } catch (err) {
        const nextTranslations = getTranslations(nextLang);
        showError(extractErrorMessage(err, nextTranslations.genericError));
      } finally {
        setSavingLanguage(false);
      }
    },
    [clearBanners, runAuthenticated, showError, syncProfileFields],
  );

  const handleSendOtp = useCallback(async () => {
    clearBanners();

    if (!termsAccepted) {
      showError(t.termsRequiredError);
      return;
    }

    const phoneResult = validatePhoneInput(phoneInput);
    if (!phoneResult.ok) {
      showError(t[phoneResult.errorKey]);
      return;
    }

    setSubmittingAuth(true);
    try {
      const response = await createAuthedClient().requestOtp({
        phone: phoneResult.value,
        role: 'provider',
      });
      setNormalizedPhone(phoneResult.value);
      setOtpSent(true);
      setOtpInput('');
      setCooldownSeconds(response.resendCooldownSeconds);
    } catch (err) {
      showError(extractErrorMessage(err, t.genericError));
    } finally {
      setSubmittingAuth(false);
    }
  }, [clearBanners, phoneInput, showError, t, termsAccepted]);

  const handleResendOtp = useCallback(async () => {
    if (!normalizedPhone || cooldownSeconds > 0) {
      return;
    }

    clearBanners();
    setSubmittingAuth(true);
    try {
      const response = await createAuthedClient().requestOtp({
        phone: normalizedPhone,
        role: 'provider',
      });
      setCooldownSeconds(response.resendCooldownSeconds);
    } catch (err) {
      showError(extractErrorMessage(err, t.genericError));
    } finally {
      setSubmittingAuth(false);
    }
  }, [clearBanners, cooldownSeconds, normalizedPhone, showError, t.genericError]);

  const handleVerifyOtp = useCallback(async () => {
    if (!normalizedPhone) {
      return;
    }

    clearBanners();

    const otpResult = validateOtpInput(otpInput);
    if (!otpResult.ok) {
      showError(t[otpResult.errorKey]);
      return;
    }

    setSubmittingAuth(true);
    try {
      const verifyResponse = await createAuthedClient().verifyOtp({
        phone: normalizedPhone,
        otp: otpResult.value,
        role: 'provider',
        preferredLanguage: language,
      });

      const nextTokens: AuthTokensResponse = {
        accessToken: verifyResponse.accessToken,
        refreshToken: verifyResponse.refreshToken,
      };
      await persistTokens(nextTokens);

      const updatePayload: UpdateMeBody = {
        preferredLanguage: language,
        ...(termsAccepted ? { acceptTerms: true } : {}),
      };

      const authedClient = createAuthedClient(nextTokens.accessToken);
      let loadedMe: MeResponse;
      try {
        loadedMe = await authedClient.updateMe(updatePayload);
      } catch {
        loadedMe = await authedClient.getMe();
      }

      setMe(loadedMe);
      syncProfileFields(loadedMe);
      setOtpSent(false);
      setOtpInput('');
      setCooldownSeconds(0);
      setActiveTab('jobs');
      setShowKycScreen(loadedMe.providerProfile?.onboardingStatus !== 'active');
      setScreen('main');
      void loadProviderStatusSafe();
    } catch (err) {
      showError(extractErrorMessage(err, t.genericError));
    } finally {
      setSubmittingAuth(false);
    }
  }, [
    clearBanners,
    language,
    loadProviderStatusSafe,
    normalizedPhone,
    otpInput,
    persistTokens,
    showError,
    syncProfileFields,
    t,
    termsAccepted,
  ]);

  const handleSaveProfile = useCallback(async () => {
    clearBanners();

    const validation = validateAndBuildProfileUpdate(fullNameInput, emailInput);
    if (!validation.ok) {
      const message = t[validation.errorKey];
      setProfileFieldError(getProfileFieldFromErrorKey(validation.errorKey));
      setProfileFeedback({ type: 'error', text: message });
      showError(message);
      return;
    }

    setSavingProfile(true);
    try {
      const updated = await runAuthenticated((client) => client.updateMe(validation.value));
      setMe(updated);
      syncProfileFields(updated);
      setProfileFieldError(null);
      setProfileFeedback({ type: 'success', text: t.profileSavedMessage });
      showSuccess(t.profileSavedMessage);
    } catch (err) {
      const message = extractErrorMessage(err, t.genericError);
      setProfileFeedback({ type: 'error', text: message });
      showError(message);
    } finally {
      setSavingProfile(false);
    }
  }, [
    clearBanners,
    emailInput,
    fullNameInput,
    runAuthenticated,
    showError,
    showSuccess,
    syncProfileFields,
    t,
  ]);

  const handleLogout = useCallback(async () => {
    setLoggingOut(true);
    clearBanners();

    const currentTokens = tokensRef.current;
    try {
      if (currentTokens) {
        await createAuthedClient().logout({ refreshToken: currentTokens.refreshToken });
      }
    } catch {
      // Clear local session regardless of server logout failure
    } finally {
      await resetToLoggedOut();
      setLoggingOut(false);
    }
  }, [clearBanners, resetToLoggedOut]);

  const handleProviderStatusUpdated = useCallback((status: ProviderStatusResponse) => {
    setProviderStatus(status);
    setIsOnline(status.isOnline);
    setMe((prev) =>
      prev && prev.providerProfile
        ? {
            ...prev,
            providerProfile: {
              ...prev.providerProfile,
              fullName: status.fullName,
              onboardingStatus: status.onboardingStatus,
            },
          }
        : prev,
    );
  }, []);

  const healthStatusText = formatHealthStatus(health, healthError);
  const onboardingStatus =
    providerStatus?.onboardingStatus ?? me?.providerProfile?.onboardingStatus ?? 'draft';
  const onboardingBadgeText = t[getOnboardingStatusKey(onboardingStatus)];
  const headerBadgeMode = getHeaderStatusBadgeMode(onboardingStatus, isOnline);
  const showProfileKycDot = shouldShowProfileKycBadge(onboardingStatus);
  const isSignedIn = !booting && screen === 'main' && Boolean(me && tokens);

  const tabs: readonly { key: PartnerTab; label: string; icon: string }[] = [
    { key: 'jobs', label: t.tabJobs, icon: '🛠️' },
    { key: 'schedule', label: t.tabSchedule, icon: '📅' },
    { key: 'earnings', label: t.tabEarnings, icon: '₹' },
    { key: 'profile', label: t.tabProfile, icon: '👤' },
  ];

  return (
    <SafeAreaView style={styles.container}>
      <StatusBar style="dark" />
      <View style={styles.appShell}>
        {/* Sticky Top Header */}
        <View style={styles.stickyHeader} testID="partner-sticky-header">
          <View style={styles.headerTextGroup}>
            <Text style={styles.title}>{t.appTitle}</Text>
            <Text style={styles.subtitle}>{t.appSubtitle}</Text>
          </View>

          {!booting && screen === 'login' ? (
            <View style={styles.headerLangGroup} testID="login-language-pill">
              {LANGUAGE_OPTIONS.map((option) => {
                const active = language === option.code;
                return (
                  <Pressable
                    key={option.code}
                    style={[styles.headerLangPill, active && styles.headerLangPillActive]}
                    onPress={() => {
                      if (!active) {
                        void applyLanguageSelection(option.code);
                      }
                    }}
                    disabled={savingLanguage}
                    testID={`login-lang-${option.code}`}
                  >
                    <Text
                      style={[styles.headerLangPillText, active && styles.headerLangPillTextActive]}
                    >
                      {option.shortLabel}
                    </Text>
                  </Pressable>
                );
              })}
            </View>
          ) : null}

          {isSignedIn ? (
            <Pressable
              style={[
                styles.headerStatusPill,
                headerBadgeMode === 'kyc'
                  ? styles.headerStatusPillWarning
                  : headerBadgeMode === 'online'
                    ? styles.headerStatusPillOnline
                    : styles.headerStatusPillOffline,
              ]}
              onPress={() => {
                clearBanners();
                if (headerBadgeMode === 'kyc') {
                  setShowKycScreen(true);
                } else {
                  setShowKycScreen(false);
                  setActiveTab('jobs');
                }
              }}
              testID="header-status-badge"
            >
              <View
                style={[
                  styles.headerStatusDot,
                  headerBadgeMode === 'kyc'
                    ? styles.headerStatusDotWarning
                    : headerBadgeMode === 'online'
                      ? styles.headerStatusDotOnline
                      : styles.headerStatusDotOffline,
                ]}
              />
              <Text
                style={[
                  styles.headerStatusText,
                  headerBadgeMode === 'kyc'
                    ? styles.headerStatusTextWarning
                    : headerBadgeMode === 'online'
                      ? styles.headerStatusTextOnline
                      : styles.headerStatusTextOffline,
                ]}
              >
                {headerBadgeMode === 'kyc'
                  ? t.headerKycBadge
                  : headerBadgeMode === 'online'
                    ? hasActiveJob
                      ? `${t.headerOnlineBadge} 🔒`
                      : t.headerOnlineBadge
                    : t.headerOfflineBadge}
              </Text>
            </Pressable>
          ) : null}
        </View>

        <ScrollView
          style={styles.scrollView}
          contentContainerStyle={styles.scrollContent}
          keyboardShouldPersistTaps="handled"
        >
          <View style={styles.card}>
            {errorBanner ? (
              <View style={styles.errorBox}>
                <Text style={styles.errorText}>{errorBanner}</Text>
              </View>
            ) : null}

            {successBanner ? (
              <View style={styles.successBox}>
                <Text style={styles.successText}>{successBanner}</Text>
              </View>
            ) : null}

            {booting ? (
              <View style={styles.loadingContainer}>
                <ActivityIndicator size="large" color="#5b21b6" />
                <Text style={styles.loadingText}>{t.loadingSession}</Text>
              </View>
            ) : null}

            {!booting && screen === 'login' ? (
              <View style={styles.section}>
                <Text style={styles.sectionTitle}>{t.loginTitle}</Text>
                <Text style={styles.sectionSubtitle}>{t.loginSubtitle}</Text>

                {!otpSent ? (
                  <View>
                    <Text style={styles.fieldLabel}>{t.phoneLabel}</Text>
                    <TextInput
                      style={styles.input}
                      value={phoneInput}
                      onChangeText={setPhoneInput}
                      placeholder={t.phonePlaceholder}
                      placeholderTextColor="#94a3b8"
                      keyboardType="phone-pad"
                      autoCapitalize="none"
                      editable={!submittingAuth}
                      testID="phone-input"
                    />

                    <Pressable
                      style={styles.checkboxRow}
                      onPress={() => setTermsAccepted((prev) => !prev)}
                      disabled={submittingAuth}
                      testID="terms-checkbox"
                    >
                      <View
                        style={[styles.checkboxBox, termsAccepted && styles.checkboxBoxChecked]}
                      >
                        {termsAccepted ? <Text style={styles.checkboxTick}>✓</Text> : null}
                      </View>
                      <Text style={styles.checkboxLabel}>{t.termsConsent}</Text>
                    </Pressable>

                    <Pressable
                      style={[styles.primaryButton, submittingAuth && styles.buttonDisabled]}
                      onPress={() => void handleSendOtp()}
                      disabled={submittingAuth}
                      testID="send-otp-button"
                    >
                      <Text style={styles.primaryButtonText}>
                        {submittingAuth ? t.sendingOtpButton : t.sendOtpButton}
                      </Text>
                    </Pressable>
                  </View>
                ) : (
                  <View>
                    <View style={styles.infoBox}>
                      <View style={styles.otpBannerRow}>
                        <Text style={[styles.infoText, styles.flex1]}>
                          {formatTemplate(t.otpSentBanner, { phone: normalizedPhone ?? '' })}
                        </Text>
                        <Pressable
                          onPress={() => {
                            setOtpSent(false);
                            setOtpInput('');
                            setCooldownSeconds(0);
                            clearBanners();
                          }}
                          disabled={submittingAuth}
                          testID="edit-phone-button"
                        >
                          <Text style={styles.inlineLinkText}>{t.editPhoneButton}</Text>
                        </Pressable>
                      </View>
                    </View>

                    <Text style={styles.fieldLabel}>{t.otpLabel}</Text>
                    <TextInput
                      style={styles.otpInput}
                      value={otpInput}
                      onChangeText={setOtpInput}
                      placeholder={t.otpPlaceholder}
                      placeholderTextColor="#94a3b8"
                      keyboardType="number-pad"
                      maxLength={6}
                      editable={!submittingAuth}
                      testID="otp-input"
                    />

                    <Pressable
                      style={[styles.primaryButton, submittingAuth && styles.buttonDisabled]}
                      onPress={() => void handleVerifyOtp()}
                      disabled={submittingAuth}
                      testID="verify-otp-button"
                    >
                      <Text style={styles.primaryButtonText}>
                        {submittingAuth ? t.verifyingOtpButton : t.verifyOtpButton}
                      </Text>
                    </Pressable>

                    <View style={styles.secondaryActionsRow}>
                      <Pressable
                        style={[
                          styles.secondaryButton,
                          (cooldownSeconds > 0 || submittingAuth) && styles.buttonDisabled,
                        ]}
                        onPress={() => void handleResendOtp()}
                        disabled={cooldownSeconds > 0 || submittingAuth}
                        testID="resend-otp-button"
                      >
                        <Text style={styles.secondaryButtonText}>
                          {cooldownSeconds > 0
                            ? formatTemplate(t.resendCooldownTemplate, { seconds: cooldownSeconds })
                            : t.resendOtpButton}
                        </Text>
                      </Pressable>
                    </View>
                  </View>
                )}
              </View>
            ) : null}

            {!booting && screen === 'main' && me && tokens ? (
              <View>
                {/* Prominent KYC Callout if not yet active */}
                {onboardingStatus !== 'active' && !showKycScreen ? (
                  <View style={styles.warningBox} testID="kyc-onboarding-banner">
                    <Text style={styles.warningTitle}>
                      {t.kycBannerTitle} · {onboardingBadgeText}
                    </Text>
                    <Text style={styles.warningText}>{t.kycBannerSubtitle}</Text>
                    <Pressable
                      style={styles.primaryButton}
                      onPress={() => {
                        clearBanners();
                        setShowKycScreen(true);
                      }}
                      testID="banner-open-kyc-button"
                    >
                      <Text style={styles.primaryButtonText}>{t.openKycButton}</Text>
                    </Pressable>
                  </View>
                ) : null}

                {showKycScreen ? (
                  <KycOnboardingScreen
                    t={t}
                    runAuthenticated={runAuthenticated}
                    onError={showError}
                    onSuccess={showSuccess}
                    clearBanners={clearBanners}
                    providerStatus={providerStatus}
                    initialFullName={me.providerProfile?.fullName ?? ''}
                    onStatusUpdated={handleProviderStatusUpdated}
                    onProfileNameUpdated={(savedName) => {
                      setFullNameInput(savedName);
                      setMe((prev) =>
                        prev && prev.providerProfile
                          ? {
                              ...prev,
                              providerProfile: {
                                ...prev.providerProfile,
                                fullName: savedName,
                              },
                            }
                          : prev,
                      );
                    }}
                    onBack={() => setShowKycScreen(false)}
                  />
                ) : null}

                {!showKycScreen && activeTab === 'jobs' ? (
                  <JobsFeedScreen
                    t={t}
                    runAuthenticated={runAuthenticated}
                    onError={showError}
                    onSuccess={showSuccess}
                    clearBanners={clearBanners}
                    isOnline={isOnline}
                    onOnlineChanged={setIsOnline}
                    hasActiveJob={hasActiveJob}
                    onActiveJobLockChanged={setHasActiveJob}
                    queueStorage={partnerOfflineQueueStorage}
                    selectedBookingId={selectedBookingId}
                    onClearSelectedBooking={() => setSelectedBookingId(null)}
                  />
                ) : null}

                {!showKycScreen && activeTab === 'schedule' ? (
                  <ScheduleScreen
                    t={t}
                    runAuthenticated={runAuthenticated}
                    onError={showError}
                    onSuccess={showSuccess}
                    clearBanners={clearBanners}
                    onOpenJob={(bookingId) => {
                      setSelectedBookingId(bookingId);
                      setActiveTab('jobs');
                    }}
                  />
                ) : null}

                {!showKycScreen && activeTab === 'earnings' ? (
                  <EarningsTicketsScreen
                    t={t}
                    runAuthenticated={runAuthenticated}
                    onError={showError}
                    onSuccess={showSuccess}
                    clearBanners={clearBanners}
                  />
                ) : null}

                {!showKycScreen && activeTab === 'profile' ? (
                  <View style={styles.section}>
                    <Text style={styles.sectionTitle}>{t.profileTitle}</Text>
                    <Text style={styles.sectionSubtitle}>{t.profileSubtitle}</Text>

                    <View style={styles.metaCard}>
                      <View style={styles.metaRow}>
                        <Text style={styles.metaLabel}>{t.phoneFieldLabel}</Text>
                        <Text style={styles.metaValue}>{me.user.phone ?? '—'}</Text>
                      </View>
                      <View style={styles.metaDivider} />
                      <View style={styles.metaRow}>
                        <Text style={styles.metaLabel}>{t.onboardingStatusLabel}</Text>
                        <View style={styles.onboardingBadge}>
                          <Text style={styles.onboardingBadgeText} testID="onboarding-status-badge">
                            {onboardingBadgeText}
                          </Text>
                        </View>
                      </View>
                    </View>

                    <Pressable
                      style={[styles.secondaryButton, { marginBottom: 14 }]}
                      onPress={() => {
                        clearBanners();
                        setShowKycScreen(true);
                      }}
                      testID="profile-open-kyc-button"
                    >
                      <Text style={styles.secondaryButtonText}>{t.openKycButton}</Text>
                    </Pressable>

                    <Text style={styles.fieldLabel}>{t.fullNameLabel}</Text>
                    <TextInput
                      style={[styles.input, profileFieldError === 'fullName' && styles.inputError]}
                      value={fullNameInput}
                      onChangeText={(val) => {
                        setFullNameInput(val);
                        if (profileFieldError === 'fullName') {
                          setProfileFieldError(null);
                        }
                        setProfileFeedback(null);
                      }}
                      placeholder={t.fullNamePlaceholder}
                      placeholderTextColor="#94a3b8"
                      editable={!savingProfile && !loggingOut}
                      testID="fullname-input"
                    />

                    <Text style={styles.fieldLabel}>{t.emailLabel}</Text>
                    <TextInput
                      style={[styles.input, profileFieldError === 'email' && styles.inputError]}
                      value={emailInput}
                      onChangeText={(val) => {
                        setEmailInput(val);
                        if (profileFieldError === 'email') {
                          setProfileFieldError(null);
                        }
                        setProfileFeedback(null);
                      }}
                      placeholder={t.emailPlaceholder}
                      placeholderTextColor="#94a3b8"
                      keyboardType="email-address"
                      autoCapitalize="none"
                      editable={!savingProfile && !loggingOut}
                      testID="email-input"
                    />

                    {profileFeedback ? (
                      <View
                        style={
                          profileFeedback.type === 'error'
                            ? styles.inlineFeedbackError
                            : styles.inlineFeedbackSuccess
                        }
                        testID="profile-feedback-banner"
                      >
                        <Text
                          style={
                            profileFeedback.type === 'error' ? styles.errorText : styles.successText
                          }
                        >
                          {profileFeedback.text}
                        </Text>
                      </View>
                    ) : null}

                    <Pressable
                      style={[styles.primaryButton, savingProfile && styles.buttonDisabled]}
                      onPress={() => void handleSaveProfile()}
                      disabled={savingProfile || loggingOut}
                      testID="save-profile-button"
                    >
                      <Text style={styles.primaryButtonText}>
                        {savingProfile ? t.savingProfileButton : t.saveProfileButton}
                      </Text>
                    </Pressable>

                    <View style={styles.languageSwitcherSection}>
                      <View style={styles.languageSwitcherHeader}>
                        <Text style={styles.fieldLabel}>{t.languageLabel}</Text>
                      </View>

                      <View style={styles.languagePillRow}>
                        {LANGUAGE_OPTIONS.map((option) => {
                          const active = language === option.code;
                          return (
                            <Pressable
                              key={option.code}
                              style={[styles.languagePill, active && styles.languagePillActive]}
                              onPress={() => {
                                if (!active) {
                                  void applyLanguageSelection(option.code);
                                }
                              }}
                              disabled={savingLanguage}
                              testID={`profile-lang-${option.code}`}
                            >
                              <Text
                                style={[
                                  styles.languagePillText,
                                  active && styles.languagePillTextActive,
                                ]}
                              >
                                {option.nativeLabel}
                              </Text>
                            </Pressable>
                          );
                        })}
                      </View>
                    </View>

                    <Pressable
                      style={[styles.logoutButton, loggingOut && styles.buttonDisabled]}
                      onPress={() => void handleLogout()}
                      disabled={loggingOut || savingProfile}
                      testID="logout-button"
                    >
                      <Text style={styles.logoutButtonText}>
                        {loggingOut ? t.loggingOutButton : t.logoutButton}
                      </Text>
                    </Pressable>
                  </View>
                ) : null}
              </View>
            ) : null}

            {/* Subtle Footer Status Line */}
            <Pressable
              style={styles.footerHealthRow}
              onPress={() => void checkHealth()}
              disabled={checkingHealth}
              accessibilityRole="button"
              accessibilityLabel={`${t.healthLabel}: ${healthStatusText}`}
            >
              <View
                style={[
                  styles.footerHealthDot,
                  healthError
                    ? styles.footerHealthDotError
                    : health?.status === 'ok'
                      ? styles.footerHealthDotOk
                      : null,
                ]}
              />
              <Text style={styles.footerHealthText}>{t.footerHealthPrefix}:</Text>
              <Text style={styles.footerHealthValue} testID="health-status">
                {healthStatusText}
              </Text>
            </Pressable>
          </View>
        </ScrollView>

        {/* Floating ToastBanner pinned above sticky bottom bar */}
        {toast ? (
          <Pressable
            style={[
              styles.toastContainer,
              isSignedIn ? styles.toastAboveBottomBar : styles.toastBottomDefault,
              toast.type === 'error' ? styles.toastError : styles.toastSuccess,
            ]}
            onPress={() => setToast(null)}
            testID="toast-banner"
            accessibilityRole="alert"
          >
            <View style={styles.toastContentRow}>
              <Text
                style={[
                  styles.toastIcon,
                  toast.type === 'error' ? styles.toastTextError : styles.toastTextSuccess,
                ]}
              >
                {toast.type === 'error' ? '!' : '✓'}
              </Text>
              <Text
                style={[
                  styles.toastText,
                  toast.type === 'error' ? styles.toastTextError : styles.toastTextSuccess,
                ]}
              >
                {toast.text}
              </Text>
              <Text
                style={[
                  styles.toastDismissText,
                  toast.type === 'error' ? styles.toastTextError : styles.toastTextSuccess,
                ]}
              >
                ✕
              </Text>
            </View>
          </Pressable>
        ) : null}

        {/* Persistent Sticky Bottom 4-Tab Navigation Bar */}
        {isSignedIn ? (
          <View style={styles.bottomTabBar} testID="partner-tab-bar">
            {tabs.map((tab) => {
              const active = activeTab === tab.key && !showKycScreen;
              const isProfileWithKycBadge = tab.key === 'profile' && showProfileKycDot;
              return (
                <Pressable
                  key={tab.key}
                  style={[styles.bottomTabButton, active && styles.bottomTabButtonActive]}
                  onPress={() => {
                    clearBanners();
                    setShowKycScreen(false);
                    setActiveTab(tab.key);
                  }}
                  testID={`tab-${tab.key}`}
                >
                  <View style={styles.bottomTabLabelRow}>
                    <Text style={styles.bottomTabIcon}>{tab.icon}</Text>
                    {isProfileWithKycBadge ? (
                      <View
                        style={[
                          styles.bottomTabBadgeDot,
                          showKycScreen && styles.bottomTabBadgeDotActive,
                        ]}
                        testID="profile-kyc-badge-dot"
                      />
                    ) : null}
                  </View>
                  <Text
                    style={[styles.bottomTabText, active && styles.bottomTabTextActive]}
                    numberOfLines={1}
                  >
                    {tab.label}
                  </Text>
                  {isProfileWithKycBadge ? (
                    <Text style={styles.bottomTabSubBadge} numberOfLines={1}>
                      {t.kycBadgeShort}
                    </Text>
                  ) : null}
                </Pressable>
              );
            })}
          </View>
        ) : null}
      </View>
    </SafeAreaView>
  );
}
