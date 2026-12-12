import {
  ApiClientError,
  AuthTokensResponse,
  createApiClient,
  formatHealthStatus,
  HealthResponse,
  LanguageCode,
  MeResponse,
  UpdateMeBody,
} from '@pariseva/shared';
import { StatusBar } from 'expo-status-bar';
import { useCallback, useEffect, useRef, useState } from 'react';
import {
  ActivityIndicator,
  Pressable,
  SafeAreaView,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native';
import { getPartnerApiUrl } from './src/config';
import {
  executeWithTokenRefresh,
  extractErrorMessage,
  getOnboardingStatusKey,
  validateAndBuildProfileUpdate,
  validateOtpInput,
  validatePhoneInput,
} from './src/helpers';
import { formatTemplate, getTranslations, LANGUAGE_OPTIONS } from './src/i18n';
import {
  clearStoredTokens,
  getStoredLanguage,
  getStoredTokens,
  saveStoredLanguage,
  saveStoredTokens,
} from './src/storage';

type ScreenName = 'language' | 'login' | 'profile';

function createAuthedClient(accessToken?: string) {
  const baseUrl = getPartnerApiUrl();
  if (!accessToken) {
    return createApiClient(baseUrl);
  }
  return createApiClient(baseUrl, {
    getHeaders: () => ({ Authorization: `Bearer ${accessToken}` }),
  });
}

export default function App() {
  const [screen, setScreen] = useState<ScreenName>('language');
  const [booting, setBooting] = useState(true);

  const [health, setHealth] = useState<HealthResponse | null>(null);
  const [healthError, setHealthError] = useState<string | null>(null);
  const [checkingHealth, setCheckingHealth] = useState(true);

  const [language, setLanguage] = useState<LanguageCode>('en');
  const [pendingLanguage, setPendingLanguage] = useState<LanguageCode>('en');

  const [tokens, setTokens] = useState<AuthTokensResponse | null>(null);
  const tokensRef = useRef<AuthTokensResponse | null>(null);
  const inFlightRefreshRef = useRef<Promise<AuthTokensResponse> | null>(null);

  const [me, setMe] = useState<MeResponse | null>(null);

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

  // Feedback banners
  const [errorBanner, setErrorBanner] = useState<string | null>(null);
  const [successBanner, setSuccessBanner] = useState<string | null>(null);

  const t = getTranslations(language);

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
    setOtpSent(false);
    setOtpInput('');
    setCooldownSeconds(0);
    setSuccessBanner(null);
    setErrorBanner(message ?? null);
    setScreen('login');
  }, []);

  const runAuthenticated = useCallback(
    async <T,>(operation: (accessToken: string) => Promise<T>): Promise<T> => {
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
        operation,
      });
    },
    [language, persistTokens, refreshTokensWithLock, resetToLoggedOut],
  );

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
        setPendingLanguage(storedLang);
      }

      if (!storedTokens) {
        setScreen(storedLang ? 'login' : 'language');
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
        setPendingLanguage(resolvedLang);
        syncProfileFields(mePayload);
        setMe(mePayload);
        setScreen('profile');
      } catch (err) {
        if (cancelled) return;
        const activeLang = storedLang ?? 'en';
        const fallbackTranslations = getTranslations(activeLang);
        const msg =
          err instanceof ApiClientError && err.status === 401
            ? fallbackTranslations.sessionExpiredError
            : extractErrorMessage(err, fallbackTranslations.genericError);
        setErrorBanner(msg);
        setScreen(storedLang ? 'login' : 'language');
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
  }, [persistTokens, refreshTokensWithLock, syncProfileFields]);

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
    async (nextLang: LanguageCode, navigateAfter: boolean) => {
      setSavingLanguage(true);
      setErrorBanner(null);
      setSuccessBanner(null);
      try {
        await saveStoredLanguage(nextLang);
        setLanguage(nextLang);
        setPendingLanguage(nextLang);

        if (tokensRef.current) {
          const updatedMe = await runAuthenticated((accessToken) =>
            createAuthedClient(accessToken).updateMe({ preferredLanguage: nextLang }),
          );
          setMe(updatedMe);
          syncProfileFields(updatedMe);
        }

        if (navigateAfter) {
          setScreen(tokensRef.current ? 'profile' : 'login');
        }
      } catch (err) {
        const nextTranslations = getTranslations(nextLang);
        setErrorBanner(extractErrorMessage(err, nextTranslations.genericError));
      } finally {
        setSavingLanguage(false);
      }
    },
    [runAuthenticated, syncProfileFields],
  );

  const handleSendOtp = useCallback(async () => {
    setErrorBanner(null);
    setSuccessBanner(null);

    if (!termsAccepted) {
      setErrorBanner(t.termsRequiredError);
      return;
    }

    const phoneResult = validatePhoneInput(phoneInput);
    if (!phoneResult.ok) {
      setErrorBanner(t[phoneResult.errorKey]);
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
      setErrorBanner(extractErrorMessage(err, t.genericError));
    } finally {
      setSubmittingAuth(false);
    }
  }, [phoneInput, t, termsAccepted]);

  const handleResendOtp = useCallback(async () => {
    if (!normalizedPhone || cooldownSeconds > 0) {
      return;
    }

    setErrorBanner(null);
    setSubmittingAuth(true);
    try {
      const response = await createAuthedClient().requestOtp({
        phone: normalizedPhone,
        role: 'provider',
      });
      setCooldownSeconds(response.resendCooldownSeconds);
    } catch (err) {
      setErrorBanner(extractErrorMessage(err, t.genericError));
    } finally {
      setSubmittingAuth(false);
    }
  }, [cooldownSeconds, normalizedPhone, t.genericError]);

  const handleVerifyOtp = useCallback(async () => {
    if (!normalizedPhone) {
      return;
    }

    setErrorBanner(null);
    setSuccessBanner(null);

    const otpResult = validateOtpInput(otpInput);
    if (!otpResult.ok) {
      setErrorBanner(t[otpResult.errorKey]);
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
      setScreen('profile');
    } catch (err) {
      setErrorBanner(extractErrorMessage(err, t.genericError));
    } finally {
      setSubmittingAuth(false);
    }
  }, [language, normalizedPhone, otpInput, persistTokens, syncProfileFields, t, termsAccepted]);

  const handleSaveProfile = useCallback(async () => {
    setErrorBanner(null);
    setSuccessBanner(null);

    const validation = validateAndBuildProfileUpdate(fullNameInput, emailInput);
    if (!validation.ok) {
      setErrorBanner(t[validation.errorKey]);
      return;
    }

    setSavingProfile(true);
    try {
      const updated = await runAuthenticated((accessToken) =>
        createAuthedClient(accessToken).updateMe(validation.value),
      );
      setMe(updated);
      syncProfileFields(updated);
      setSuccessBanner(t.profileSavedMessage);
    } catch (err) {
      setErrorBanner(extractErrorMessage(err, t.genericError));
    } finally {
      setSavingProfile(false);
    }
  }, [emailInput, fullNameInput, runAuthenticated, syncProfileFields, t]);

  const handleLogout = useCallback(async () => {
    setLoggingOut(true);
    setErrorBanner(null);
    setSuccessBanner(null);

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
  }, [resetToLoggedOut]);

  const healthStatusText = formatHealthStatus(health, healthError);
  const onboardingStatus = me?.providerProfile?.onboardingStatus ?? 'draft';
  const onboardingBadgeText = t[getOnboardingStatusKey(onboardingStatus)];

  return (
    <SafeAreaView style={styles.container}>
      <StatusBar style="dark" />
      <ScrollView contentContainerStyle={styles.scrollContent} keyboardShouldPersistTaps="handled">
        <View style={styles.card}>
          {/* Partner-Branded Header + Backend Health Pill */}
          <View style={styles.headerRow}>
            <View style={styles.headerTextGroup}>
              <Text style={styles.badge}>{t.appBadge}</Text>
              <Text style={styles.title}>{t.appTitle}</Text>
              <Text style={styles.subtitle}>{t.appSubtitle}</Text>
            </View>
            <Pressable
              style={[
                styles.healthPill,
                healthError
                  ? styles.healthPillError
                  : health?.status === 'ok'
                    ? styles.healthPillOk
                    : styles.healthPillChecking,
              ]}
              onPress={() => void checkHealth()}
              disabled={checkingHealth}
              accessibilityRole="button"
              accessibilityLabel={`${t.healthLabel}: ${healthStatusText}`}
            >
              <Text style={styles.healthPillLabel}>{t.healthLabel}</Text>
              <Text style={styles.healthPillValue} testID="health-status">
                {healthStatusText}
              </Text>
            </Pressable>
          </View>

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

          {!booting && screen === 'language' ? (
            <View style={styles.section}>
              <Text style={styles.sectionTitle}>{t.chooseLanguageTitle}</Text>
              <Text style={styles.sectionSubtitle}>{t.chooseLanguageSubtitle}</Text>

              <View style={styles.languageList}>
                {LANGUAGE_OPTIONS.map((option) => {
                  const selected = pendingLanguage === option.code;
                  return (
                    <Pressable
                      key={option.code}
                      style={[styles.languageCard, selected && styles.languageCardSelected]}
                      onPress={() => setPendingLanguage(option.code)}
                      testID={`lang-option-${option.code}`}
                    >
                      <View>
                        <Text
                          style={[styles.languageNative, selected && styles.languageNativeSelected]}
                        >
                          {option.nativeLabel}
                        </Text>
                        <Text style={styles.languageSub}>{option.label}</Text>
                      </View>
                      <View style={[styles.radioOuter, selected && styles.radioOuterSelected]}>
                        {selected ? <View style={styles.radioInner} /> : null}
                      </View>
                    </Pressable>
                  );
                })}
              </View>

              <Pressable
                style={[styles.primaryButton, savingLanguage && styles.buttonDisabled]}
                onPress={() => void applyLanguageSelection(pendingLanguage, true)}
                disabled={savingLanguage}
                testID="language-continue-button"
              >
                <Text style={styles.primaryButtonText}>{t.continueButton}</Text>
              </Pressable>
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
                    <View style={[styles.checkboxBox, termsAccepted && styles.checkboxBoxChecked]}>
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

                  <Pressable
                    style={styles.linkButton}
                    onPress={() => {
                      setPendingLanguage(language);
                      setErrorBanner(null);
                      setScreen('language');
                    }}
                  >
                    <Text style={styles.linkButtonText}>
                      {t.languageLabel}:{' '}
                      {LANGUAGE_OPTIONS.find((opt) => opt.code === language)?.nativeLabel}
                    </Text>
                  </Pressable>
                </View>
              ) : (
                <View>
                  <View style={styles.infoBox}>
                    <Text style={styles.infoText}>
                      {formatTemplate(t.otpSentBanner, { phone: normalizedPhone ?? '' })}
                    </Text>
                  </View>

                  <Text style={styles.fieldLabel}>{t.otpLabel}</Text>
                  <TextInput
                    style={styles.input}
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

                    <Pressable
                      style={styles.linkButton}
                      onPress={() => {
                        setOtpSent(false);
                        setOtpInput('');
                        setCooldownSeconds(0);
                        setErrorBanner(null);
                      }}
                      disabled={submittingAuth}
                    >
                      <Text style={styles.linkButtonText}>{t.changePhoneButton}</Text>
                    </Pressable>
                  </View>
                </View>
              )}
            </View>
          ) : null}

          {!booting && screen === 'profile' && me && tokens ? (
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

              <Text style={styles.fieldLabel}>{t.fullNameLabel}</Text>
              <TextInput
                style={styles.input}
                value={fullNameInput}
                onChangeText={setFullNameInput}
                placeholder={t.fullNamePlaceholder}
                placeholderTextColor="#94a3b8"
                editable={!savingProfile && !loggingOut}
                testID="fullname-input"
              />

              <Text style={styles.fieldLabel}>{t.emailLabel}</Text>
              <TextInput
                style={styles.input}
                value={emailInput}
                onChangeText={setEmailInput}
                placeholder={t.emailPlaceholder}
                placeholderTextColor="#94a3b8"
                keyboardType="email-address"
                autoCapitalize="none"
                editable={!savingProfile && !loggingOut}
                testID="email-input"
              />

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
                  <Pressable
                    onPress={() => {
                      setPendingLanguage(language);
                      setErrorBanner(null);
                      setSuccessBanner(null);
                      setScreen('language');
                    }}
                    disabled={savingLanguage}
                  >
                    <Text style={styles.linkButtonText}>{t.changeLanguageButton}</Text>
                  </Pressable>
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
                            void applyLanguageSelection(option.code, false);
                          }
                        }}
                        disabled={savingLanguage}
                        testID={`profile-lang-${option.code}`}
                      >
                        <Text
                          style={[styles.languagePillText, active && styles.languagePillTextActive]}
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
      </ScrollView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: '#f8fafc',
  },
  scrollContent: {
    flexGrow: 1,
    alignItems: 'center',
    justifyContent: 'center',
    padding: 20,
  },
  card: {
    width: '100%',
    maxWidth: 460,
    backgroundColor: '#ffffff',
    borderRadius: 16,
    padding: 24,
    borderWidth: 1,
    borderColor: '#e2e8f0',
  },
  headerRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'flex-start',
    gap: 12,
    marginBottom: 18,
  },
  headerTextGroup: {
    flex: 1,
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
    marginBottom: 8,
  },
  title: {
    fontSize: 22,
    fontWeight: '700',
    color: '#0f172a',
    marginBottom: 4,
  },
  subtitle: {
    fontSize: 13,
    color: '#475569',
  },
  healthPill: {
    paddingHorizontal: 10,
    paddingVertical: 8,
    borderRadius: 10,
    borderWidth: 1,
    alignItems: 'flex-end',
    minWidth: 94,
  },
  healthPillOk: {
    backgroundColor: '#ecfdf5',
    borderColor: '#a7f3d0',
  },
  healthPillError: {
    backgroundColor: '#fef2f2',
    borderColor: '#fecaca',
  },
  healthPillChecking: {
    backgroundColor: '#f1f5f9',
    borderColor: '#cbd5e1',
  },
  healthPillLabel: {
    fontSize: 10,
    fontWeight: '600',
    color: '#475569',
    textTransform: 'uppercase',
  },
  healthPillValue: {
    fontSize: 13,
    fontWeight: '700',
    color: '#0f172a',
    marginTop: 2,
  },
  loadingContainer: {
    paddingVertical: 32,
    alignItems: 'center',
    gap: 12,
  },
  loadingText: {
    fontSize: 14,
    color: '#475569',
  },
  section: {
    marginTop: 4,
  },
  sectionTitle: {
    fontSize: 18,
    fontWeight: '700',
    color: '#0f172a',
    marginBottom: 4,
  },
  sectionSubtitle: {
    fontSize: 13,
    color: '#64748b',
    marginBottom: 16,
  },
  errorBox: {
    backgroundColor: '#fef2f2',
    borderWidth: 1,
    borderColor: '#fecaca',
    borderRadius: 10,
    padding: 12,
    marginBottom: 14,
  },
  errorText: {
    color: '#b91c1c',
    fontSize: 13,
    fontWeight: '500',
  },
  successBox: {
    backgroundColor: '#ecfdf5',
    borderWidth: 1,
    borderColor: '#a7f3d0',
    borderRadius: 10,
    padding: 12,
    marginBottom: 14,
  },
  successText: {
    color: '#047857',
    fontSize: 13,
    fontWeight: '500',
  },
  infoBox: {
    backgroundColor: '#f5f3ff',
    borderWidth: 1,
    borderColor: '#ddd6fe',
    borderRadius: 10,
    padding: 12,
    marginBottom: 14,
  },
  infoText: {
    color: '#5b21b6',
    fontSize: 13,
    fontWeight: '500',
  },
  languageList: {
    gap: 10,
    marginBottom: 18,
  },
  languageCard: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    padding: 14,
    borderRadius: 12,
    borderWidth: 1,
    borderColor: '#e2e8f0',
    backgroundColor: '#ffffff',
  },
  languageCardSelected: {
    borderColor: '#5b21b6',
    backgroundColor: '#f5f3ff',
  },
  languageNative: {
    fontSize: 16,
    fontWeight: '600',
    color: '#0f172a',
  },
  languageNativeSelected: {
    color: '#5b21b6',
  },
  languageSub: {
    fontSize: 12,
    color: '#64748b',
    marginTop: 2,
  },
  radioOuter: {
    width: 20,
    height: 20,
    borderRadius: 10,
    borderWidth: 2,
    borderColor: '#cbd5e1',
    alignItems: 'center',
    justifyContent: 'center',
  },
  radioOuterSelected: {
    borderColor: '#5b21b6',
  },
  radioInner: {
    width: 10,
    height: 10,
    borderRadius: 5,
    backgroundColor: '#5b21b6',
  },
  fieldLabel: {
    fontSize: 13,
    fontWeight: '600',
    color: '#334155',
    marginBottom: 6,
  },
  input: {
    borderWidth: 1,
    borderColor: '#cbd5e1',
    borderRadius: 10,
    paddingHorizontal: 14,
    paddingVertical: 11,
    fontSize: 15,
    color: '#0f172a',
    backgroundColor: '#ffffff',
    marginBottom: 14,
  },
  checkboxRow: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: 10,
    marginBottom: 18,
  },
  checkboxBox: {
    width: 20,
    height: 20,
    borderRadius: 5,
    borderWidth: 1.5,
    borderColor: '#94a3b8',
    alignItems: 'center',
    justifyContent: 'center',
    marginTop: 2,
    backgroundColor: '#ffffff',
  },
  checkboxBoxChecked: {
    backgroundColor: '#5b21b6',
    borderColor: '#5b21b6',
  },
  checkboxTick: {
    color: '#ffffff',
    fontSize: 12,
    fontWeight: '700',
  },
  checkboxLabel: {
    flex: 1,
    fontSize: 13,
    color: '#475569',
    lineHeight: 18,
  },
  primaryButton: {
    backgroundColor: '#5b21b6',
    paddingVertical: 13,
    paddingHorizontal: 16,
    borderRadius: 10,
    alignItems: 'center',
  },
  primaryButtonText: {
    color: '#ffffff',
    fontSize: 15,
    fontWeight: '600',
  },
  secondaryActionsRow: {
    marginTop: 12,
    gap: 8,
  },
  secondaryButton: {
    backgroundColor: '#f1f5f9',
    paddingVertical: 11,
    paddingHorizontal: 14,
    borderRadius: 10,
    alignItems: 'center',
    borderWidth: 1,
    borderColor: '#cbd5e1',
  },
  secondaryButtonText: {
    color: '#0f172a',
    fontSize: 14,
    fontWeight: '600',
  },
  linkButton: {
    alignItems: 'center',
    paddingVertical: 8,
    marginTop: 4,
  },
  linkButtonText: {
    color: '#5b21b6',
    fontSize: 13,
    fontWeight: '600',
  },
  buttonDisabled: {
    opacity: 0.55,
  },
  metaCard: {
    backgroundColor: '#f8fafc',
    borderRadius: 12,
    borderWidth: 1,
    borderColor: '#e2e8f0',
    padding: 14,
    marginBottom: 16,
  },
  metaRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    gap: 10,
  },
  metaDivider: {
    height: 1,
    backgroundColor: '#e2e8f0',
    marginVertical: 10,
  },
  metaLabel: {
    fontSize: 13,
    color: '#64748b',
    fontWeight: '500',
  },
  metaValue: {
    fontSize: 14,
    color: '#0f172a',
    fontWeight: '600',
  },
  onboardingBadge: {
    backgroundColor: '#fef3c7',
    borderWidth: 1,
    borderColor: '#fde68a',
    paddingHorizontal: 10,
    paddingVertical: 4,
    borderRadius: 999,
  },
  onboardingBadgeText: {
    fontSize: 12,
    fontWeight: '600',
    color: '#92400e',
  },
  languageSwitcherSection: {
    marginTop: 18,
    paddingTop: 16,
    borderTopWidth: 1,
    borderTopColor: '#e2e8f0',
  },
  languageSwitcherHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: 8,
  },
  languagePillRow: {
    flexDirection: 'row',
    gap: 8,
  },
  languagePill: {
    flex: 1,
    paddingVertical: 9,
    borderRadius: 8,
    borderWidth: 1,
    borderColor: '#cbd5e1',
    alignItems: 'center',
    backgroundColor: '#ffffff',
  },
  languagePillActive: {
    borderColor: '#5b21b6',
    backgroundColor: '#f5f3ff',
  },
  languagePillText: {
    fontSize: 13,
    fontWeight: '600',
    color: '#334155',
  },
  languagePillTextActive: {
    color: '#5b21b6',
  },
  logoutButton: {
    marginTop: 18,
    backgroundColor: '#fef2f2',
    borderWidth: 1,
    borderColor: '#fecaca',
    paddingVertical: 12,
    borderRadius: 10,
    alignItems: 'center',
  },
  logoutButtonText: {
    color: '#b91c1c',
    fontSize: 14,
    fontWeight: '600',
  },
});
