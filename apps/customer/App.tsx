import {
  AuthTokensResponse,
  Gender,
  HealthResponse,
  LanguageCode,
  MeResponse,
  ParisevaApiClient,
} from '@pariseva/shared';
import { StatusBar } from 'expo-status-bar';
import { useCallback, useEffect, useRef, useState } from 'react';
import {
  ActivityIndicator,
  KeyboardAvoidingView,
  Platform,
  SafeAreaView,
  ScrollView,
  StyleSheet,
  Text,
  View,
} from 'react-native';
import { getCustomerApiUrl } from './src/config';
import {
  buildProfileUpdatePayload,
  CustomerScreen,
  executeWithAuthRefresh,
  extractErrorMessage,
  getDisplayName,
  normalizeAndValidatePhone,
  resolveInitialScreen,
  SessionExpiredError,
  validateOtpCode,
} from './src/helpers';
import { getTranslations } from './src/i18n';
import {
  clearStoredTokens,
  getStoredLanguage,
  getStoredTokens,
  saveStoredLanguage,
  saveStoredTokens,
} from './src/storage';
import { LanguageChoiceView, OtpLoginView, ProfileHomeView, TopBar } from './src/views';

export default function App() {
  const apiUrl = getCustomerApiUrl();
  const [booting, setBooting] = useState(true);
  const [screen, setScreen] = useState<CustomerScreen>('language');
  const [language, setLanguage] = useState<LanguageCode>('en');
  const [pendingLanguage, setPendingLanguage] = useState<LanguageCode>('en');

  const [tokens, setTokens] = useState<AuthTokensResponse | null>(null);
  const tokensRef = useRef<AuthTokensResponse | null>(null);
  const [me, setMe] = useState<MeResponse | null>(null);

  const [health, setHealth] = useState<HealthResponse | null>(null);
  const [healthError, setHealthError] = useState<string | null>(null);

  const [phoneInput, setPhoneInput] = useState('');
  const [normalizedPhone, setNormalizedPhone] = useState<string | null>(null);
  const [termsAccepted, setTermsAccepted] = useState(false);
  const [otpInput, setOtpInput] = useState('');
  const [otpSent, setOtpSent] = useState(false);
  const [cooldownSeconds, setCooldownSeconds] = useState(0);
  const [authBusy, setAuthBusy] = useState(false);
  const [authError, setAuthError] = useState<string | null>(null);

  const [fullName, setFullName] = useState('');
  const [email, setEmail] = useState('');
  const [gender, setGender] = useState<Gender | null>(null);
  const [languageBusy, setLanguageBusy] = useState(false);
  const [languageError, setLanguageError] = useState<string | null>(null);
  const [profileBusy, setProfileBusy] = useState(false);
  const [logoutBusy, setLogoutBusy] = useState(false);
  const [profileError, setProfileError] = useState<string | null>(null);
  const [profileSuccess, setProfileSuccess] = useState<string | null>(null);

  const activeLanguage = screen === 'language' ? pendingLanguage : language;
  const t = getTranslations(activeLanguage);

  const updateTokens = useCallback((nextTokens: AuthTokensResponse | null) => {
    tokensRef.current = nextTokens;
    setTokens(nextTokens);
  }, []);

  const applyMeToForm = useCallback((nextMe: MeResponse) => {
    setMe(nextMe);
    setFullName(nextMe.customerProfile?.fullName ?? '');
    setEmail(nextMe.customerProfile?.email ?? '');
    setGender(nextMe.customerProfile?.gender ?? null);
  }, []);

  const createClient = useCallback(
    (accessToken?: string) =>
      new ParisevaApiClient(
        apiUrl,
        accessToken
          ? { getHeaders: () => ({ Authorization: `Bearer ${accessToken}` }) }
          : undefined,
      ),
    [apiUrl],
  );

  const checkHealth = useCallback(async () => {
    setHealthError(null);
    try {
      const result = await createClient().getHealth();
      setHealth(result);
    } catch (err) {
      setHealth(null);
      setHealthError(err instanceof Error ? err.message : 'Unable to reach backend');
    }
  }, [createClient]);

  const handleSessionExpired = useCallback(async () => {
    await clearStoredTokens();
    updateTokens(null);
    setMe(null);
    setOtpSent(false);
    setOtpInput('');
    setAuthError(getTranslations(language).sessionExpiredError);
    setScreen('login');
  }, [language, updateTokens]);

  const runAuthed = useCallback(
    async <T,>(
      operation: (client: ParisevaApiClient) => Promise<T>,
      explicitTokens?: AuthTokensResponse,
    ): Promise<T> => {
      const activeTokens = explicitTokens ?? tokensRef.current;
      if (!activeTokens) {
        await handleSessionExpired();
        throw new SessionExpiredError();
      }
      return executeWithAuthRefresh(
        {
          createClient,
          tokens: activeTokens,
          onTokensRefreshed: async (nextTokens) => {
            await saveStoredTokens(nextTokens);
            updateTokens(nextTokens);
          },
          onSessionExpired: handleSessionExpired,
        },
        operation,
      );
    },
    [createClient, handleSessionExpired, updateTokens],
  );

  useEffect(() => {
    let mounted = true;

    async function bootstrap() {
      void checkHealth();
      const [savedLanguage, savedTokens] = await Promise.all([
        getStoredLanguage(),
        getStoredTokens(),
      ]);
      if (!mounted) {
        return;
      }

      if (savedLanguage) {
        setLanguage(savedLanguage);
        setPendingLanguage(savedLanguage);
      }

      let authenticated = false;
      if (savedTokens) {
        updateTokens(savedTokens);
        try {
          const meResponse = await executeWithAuthRefresh(
            {
              createClient,
              tokens: savedTokens,
              onTokensRefreshed: async (nextTokens) => {
                await saveStoredTokens(nextTokens);
                if (mounted) {
                  updateTokens(nextTokens);
                }
              },
              onSessionExpired: async () => {
                await clearStoredTokens();
                if (mounted) {
                  updateTokens(null);
                  setMe(null);
                }
              },
            },
            (client) => client.getMe(),
          );
          if (mounted) {
            applyMeToForm(meResponse);
            authenticated = true;
          }
        } catch {
          await clearStoredTokens();
          if (mounted) {
            updateTokens(null);
            setMe(null);
          }
        }
      }

      if (mounted) {
        setScreen(resolveInitialScreen(Boolean(savedLanguage), authenticated));
        setBooting(false);
      }
    }

    void bootstrap();
    return () => {
      mounted = false;
    };
  }, [applyMeToForm, checkHealth, createClient, updateTokens]);

  useEffect(() => {
    if (cooldownSeconds <= 0) {
      return;
    }
    const timer = setInterval(() => {
      setCooldownSeconds((prev) => (prev > 1 ? prev - 1 : 0));
    }, 1000);
    return () => clearInterval(timer);
  }, [cooldownSeconds]);

  const handleConfirmLanguage = useCallback(async () => {
    setLanguageError(null);
    setLanguageBusy(true);
    try {
      await saveStoredLanguage(pendingLanguage);
      setLanguage(pendingLanguage);

      if (tokensRef.current) {
        const updatedMe = await runAuthed((client) =>
          client.updateMe({ preferredLanguage: pendingLanguage }),
        );
        applyMeToForm(updatedMe);
        setScreen('profile');
      } else {
        setScreen('login');
      }
    } catch (err) {
      if (!(err instanceof SessionExpiredError)) {
        setLanguageError(extractErrorMessage(err, getTranslations(pendingLanguage).genericError));
      }
    } finally {
      setLanguageBusy(false);
    }
  }, [applyMeToForm, pendingLanguage, runAuthed]);

  const handleRequestOtp = useCallback(async () => {
    setAuthError(null);
    if (!termsAccepted) {
      setAuthError(t.termsRequiredError);
      return;
    }
    const phoneCheck = normalizeAndValidatePhone(phoneInput);
    if (!phoneCheck.ok) {
      setAuthError(t.invalidPhoneError);
      return;
    }

    setAuthBusy(true);
    try {
      const response = await createClient().requestOtp({
        phone: phoneCheck.phone,
        role: 'customer',
      });
      setNormalizedPhone(phoneCheck.phone);
      setOtpSent(true);
      setOtpInput('');
      setCooldownSeconds(response.resendCooldownSeconds);
    } catch (err) {
      setAuthError(extractErrorMessage(err, t.genericError));
    } finally {
      setAuthBusy(false);
    }
  }, [createClient, phoneInput, t, termsAccepted]);

  const handleVerifyOtp = useCallback(async () => {
    setAuthError(null);
    const targetPhone = normalizedPhone ?? phoneInput;
    const phoneCheck = normalizeAndValidatePhone(targetPhone);
    if (!phoneCheck.ok) {
      setAuthError(t.invalidPhoneError);
      return;
    }
    const otpCheck = validateOtpCode(otpInput);
    if (!otpCheck.ok) {
      setAuthError(t.invalidOtpError);
      return;
    }

    setAuthBusy(true);
    try {
      const verifyResult = await createClient().verifyOtp({
        phone: phoneCheck.phone,
        otp: otpCheck.otp,
        role: 'customer',
        preferredLanguage: language,
      });

      const nextTokens: AuthTokensResponse = {
        accessToken: verifyResult.accessToken,
        refreshToken: verifyResult.refreshToken,
      };
      await saveStoredTokens(nextTokens);
      updateTokens(nextTokens);

      let nextMe: MeResponse;
      try {
        nextMe = await runAuthed(
          (client) => client.updateMe({ acceptTerms: true, preferredLanguage: language }),
          nextTokens,
        );
      } catch {
        nextMe = await runAuthed((client) => client.getMe(), nextTokens);
      }

      applyMeToForm(nextMe);
      setOtpSent(false);
      setOtpInput('');
      setCooldownSeconds(0);
      setProfileError(null);
      setProfileSuccess(null);
      setScreen('profile');
    } catch (err) {
      if (!(err instanceof SessionExpiredError)) {
        setAuthError(extractErrorMessage(err, t.genericError));
      }
    } finally {
      setAuthBusy(false);
    }
  }, [
    applyMeToForm,
    createClient,
    language,
    normalizedPhone,
    otpInput,
    phoneInput,
    runAuthed,
    t,
    updateTokens,
  ]);

  const handleQuickSwitchLanguage = useCallback(
    async (nextLanguage: LanguageCode) => {
      setProfileError(null);
      setProfileSuccess(null);
      setLanguage(nextLanguage);
      setPendingLanguage(nextLanguage);
      await saveStoredLanguage(nextLanguage);

      if (!tokensRef.current) {
        return;
      }

      setProfileBusy(true);
      try {
        const updatedMe = await runAuthed((client) =>
          client.updateMe({ preferredLanguage: nextLanguage }),
        );
        applyMeToForm(updatedMe);
        setProfileSuccess(getTranslations(nextLanguage).profileSavedSuccess);
      } catch (err) {
        if (!(err instanceof SessionExpiredError)) {
          setProfileError(extractErrorMessage(err, getTranslations(nextLanguage).genericError));
        }
      } finally {
        setProfileBusy(false);
      }
    },
    [applyMeToForm, runAuthed],
  );

  const handleSaveProfile = useCallback(async () => {
    setProfileError(null);
    setProfileSuccess(null);
    const payload = buildProfileUpdatePayload({
      fullName,
      email,
      gender,
      preferredLanguage: language,
    });

    if (!payload.ok) {
      setProfileError(payload.field === 'fullName' ? t.fullNameRequiredError : t.invalidEmailError);
      return;
    }

    setProfileBusy(true);
    try {
      const updatedMe = await runAuthed((client) => client.updateMe(payload.body));
      applyMeToForm(updatedMe);
      setProfileSuccess(t.profileSavedSuccess);
    } catch (err) {
      if (!(err instanceof SessionExpiredError)) {
        setProfileError(extractErrorMessage(err, t.genericError));
      }
    } finally {
      setProfileBusy(false);
    }
  }, [applyMeToForm, email, fullName, gender, language, runAuthed, t]);

  const handleLogout = useCallback(async () => {
    setProfileError(null);
    setProfileSuccess(null);
    setLogoutBusy(true);
    try {
      if (tokensRef.current?.refreshToken) {
        await createClient().logout({ refreshToken: tokensRef.current.refreshToken });
      }
    } catch {
      // Clear local session regardless of network or already-revoked token errors.
    } finally {
      await clearStoredTokens();
      updateTokens(null);
      setMe(null);
      setFullName('');
      setEmail('');
      setGender(null);
      setOtpSent(false);
      setOtpInput('');
      setAuthError(null);
      setLogoutBusy(false);
      setScreen('login');
    }
  }, [createClient, updateTokens]);

  const openLanguagePicker = useCallback(() => {
    setPendingLanguage(language);
    setLanguageError(null);
    setScreen('language');
  }, [language]);

  const displayName = getDisplayName(
    me?.customerProfile?.fullName ?? fullName,
    me?.user.phone,
    t.greetingFallback,
  );

  return (
    <SafeAreaView style={styles.safeArea}>
      <StatusBar style="dark" />
      <KeyboardAvoidingView
        style={styles.flex}
        behavior={Platform.OS === 'ios' ? 'padding' : undefined}
      >
        <ScrollView
          contentContainerStyle={styles.scrollContent}
          keyboardShouldPersistTaps="handled"
        >
          <TopBar
            t={t}
            health={health}
            healthError={healthError}
            onRefreshHealth={() => void checkHealth()}
            showChangeLanguage={!booting && screen !== 'language'}
            onOpenLanguagePicker={openLanguagePicker}
          />

          {booting ? (
            <View style={styles.bootCard}>
              <ActivityIndicator size="large" color="#0f172a" />
              <Text style={styles.bootText}>{t.loadingSession}</Text>
            </View>
          ) : screen === 'language' ? (
            <LanguageChoiceView
              t={t}
              selectedLanguage={pendingLanguage}
              busy={languageBusy}
              error={languageError}
              onSelectLanguage={setPendingLanguage}
              onConfirm={() => void handleConfirmLanguage()}
            />
          ) : screen === 'profile' && tokens ? (
            <ProfileHomeView
              t={t}
              displayName={displayName}
              phone={me?.user.phone ?? ''}
              fullName={fullName}
              email={email}
              gender={gender}
              language={language}
              savingProfile={profileBusy}
              loggingOut={logoutBusy}
              error={profileError}
              success={profileSuccess}
              onChangeFullName={setFullName}
              onChangeEmail={setEmail}
              onSelectGender={setGender}
              onQuickSwitchLanguage={(nextLang) => void handleQuickSwitchLanguage(nextLang)}
              onSaveProfile={() => void handleSaveProfile()}
              onLogout={() => void handleLogout()}
            />
          ) : (
            <OtpLoginView
              t={t}
              phoneInput={phoneInput}
              normalizedPhone={normalizedPhone}
              termsAccepted={termsAccepted}
              otpInput={otpInput}
              otpSent={otpSent}
              cooldownSeconds={cooldownSeconds}
              busy={authBusy}
              error={authError}
              onChangePhoneInput={setPhoneInput}
              onToggleTerms={() => setTermsAccepted((prev) => !prev)}
              onChangeOtpInput={setOtpInput}
              onRequestOtp={() => void handleRequestOtp()}
              onVerifyOtp={() => void handleVerifyOtp()}
              onEditPhone={() => {
                setOtpSent(false);
                setOtpInput('');
                setAuthError(null);
              }}
            />
          )}
        </ScrollView>
      </KeyboardAvoidingView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safeArea: {
    flex: 1,
    backgroundColor: '#f8fafc',
  },
  flex: {
    flex: 1,
  },
  scrollContent: {
    flexGrow: 1,
    alignItems: 'center',
    justifyContent: 'center',
    padding: 20,
  },
  bootCard: {
    width: '100%',
    maxWidth: 440,
    backgroundColor: '#ffffff',
    borderRadius: 14,
    padding: 28,
    borderWidth: 1,
    borderColor: '#e2e8f0',
    alignItems: 'center',
    gap: 12,
  },
  bootText: {
    fontSize: 14,
    color: '#475569',
  },
});
