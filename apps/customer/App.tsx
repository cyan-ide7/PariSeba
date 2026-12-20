import {
  AuthTokensResponse,
  BookingDetail,
  DataRequest,
  Gender,
  HealthResponse,
  LanguageCode,
  MeResponse,
  ParisevaApiClient,
  ServiceDetail,
} from '@pariseva/shared';
import { StatusBar } from 'expo-status-bar';
import { useCallback, useEffect, useRef, useState } from 'react';
import {
  ActivityIndicator,
  KeyboardAvoidingView,
  Platform,
  ScrollView,
  StyleSheet,
  Text,
  View,
} from 'react-native';
import { SafeAreaProvider, useSafeAreaInsets } from 'react-native-safe-area-context';
import {
  addItemToCart,
  AddToCartInput,
  AddToCartResult,
  calculateCartSubtotalPaise,
  clearCartState,
  ConfirmedTimeslot,
  CustomerCartState,
  getCartItemCount,
  removeCartItem,
  removeServiceFromCart,
  replaceCartWithItem,
  setCartConfirmedSlot,
  updateCartItemsAreaPricing,
} from './src/cart';
import { getCustomerApiUrl } from './src/config';
import {
  confirmFirebasePhoneOtp,
  type FirebaseConfirmationHandle,
  isFirebaseOtpEnvEnabled,
  mapFirebaseAuthError,
  requestFirebasePhoneOtp,
} from './src/firebaseAuth';
import {
  buildProfileUpdatePayload,
  CustomerScreen,
  CustomerTab,
  executeWithAuthRefresh,
  extractErrorMessage,
  getDisplayName,
  getLocalizedName,
  needsWelcomeName,
  normalizeAndValidatePhone,
  resolveInitialScreen,
  resolvePostOtpScreen,
  SessionExpiredError,
  ShowToastFn,
  ToastMessage,
  validateOtpCode,
} from './src/helpers';
import { getTranslations } from './src/i18n';
import { showLocalOtpNotification, syncPushDeviceToken } from './src/push';
import { useResponsiveLayout } from './src/responsive';
import { BookingsScreen } from './src/screens/BookingsScreen';
import { CartScreen } from './src/screens/CartScreen';
import { CheckoutScreen } from './src/screens/CheckoutScreen';
import { HomeCatalogScreen } from './src/screens/HomeCatalogScreen';
import { SupportScreen } from './src/screens/SupportScreen';
import {
  clearStoredTokens,
  getStoredCart,
  getStoredLanguage,
  getStoredTokens,
  saveStoredCart,
  saveStoredLanguage,
  saveStoredTokens,
} from './src/storage';
import { COLORS } from './src/theme';
import {
  BottomTabBar,
  FloatingCartBar,
  FooterHealthBar,
  InAppOtpNotice,
  InAppOtpPopup,
  OtpLoginView,
  ProfileHomeView,
  ToastBanner,
  TopBar,
  WelcomeNameView,
} from './src/views';

function CustomerAppContent() {
  const insets = useSafeAreaInsets();
  const apiUrl = getCustomerApiUrl();
  const [booting, setBooting] = useState(true);
  const [screen, setScreen] = useState<CustomerScreen>('login');
  const [activeTab, setActiveTab] = useState<CustomerTab>('home');
  const [language, setLanguage] = useState<LanguageCode>('en');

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
  const [firebasePhoneEnabled, setFirebasePhoneEnabled] = useState<boolean>(() =>
    isFirebaseOtpEnvEnabled(),
  );
  const [inAppOtpNotice, setInAppOtpNotice] = useState<InAppOtpNotice | null>(null);
  const firebaseConfirmationRef = useRef<FirebaseConfirmationHandle | null>(null);

  const [welcomeName, setWelcomeName] = useState('');
  const [welcomeBusy, setWelcomeBusy] = useState(false);
  const [welcomeError, setWelcomeError] = useState<string | null>(null);

  const [fullName, setFullName] = useState('');
  const [email, setEmail] = useState('');
  const [gender, setGender] = useState<Gender | null>(null);
  const [profileBusy, setProfileBusy] = useState(false);
  const [logoutBusy, setLogoutBusy] = useState(false);
  const [profileError, setProfileError] = useState<string | null>(null);
  const [profileSuccess, setProfileSuccess] = useState<string | null>(null);

  const [exportingData, setExportingData] = useState(false);
  const [deletingAccount, setDeletingAccount] = useState(false);
  const [dataRequestResult, setDataRequestResult] = useState<DataRequest | null>(null);
  const [dpdpError, setDpdpError] = useState<string | null>(null);

  const [cart, setCart] = useState<CustomerCartState>(clearCartState);
  const [checkoutOpen, setCheckoutOpen] = useState(false);
  const [initialBookingId, setInitialBookingId] = useState<string | null>(null);
  const [toast, setToast] = useState<ToastMessage | null>(null);
  const toastIdRef = useRef(0);

  const t = getTranslations(language);
  const layout = useResponsiveLayout();

  const showToast = useCallback<ShowToastFn>((type, text) => {
    const nextId = ++toastIdRef.current;
    setToast({ id: nextId, type, text });
  }, []);

  const dismissToast = useCallback(() => {
    setToast(null);
  }, []);

  const updateCart = useCallback((nextCart: CustomerCartState) => {
    setCart(nextCart);
    void saveStoredCart(nextCart);
  }, []);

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
      const client = createClient();
      const [result, authConfig] = await Promise.all([
        client.getHealth(),
        client.getAuthConfig().catch(() => null),
      ]);
      setHealth(result);
      if (authConfig) {
        setFirebasePhoneEnabled(authConfig.firebasePhoneAuthEnabled);
      }
    } catch (err) {
      setHealth(null);
      setHealthError(err instanceof Error ? err.message : 'Unable to reach backend');
    }
  }, [createClient]);

  const handleSessionExpired = useCallback(async () => {
    await clearStoredTokens();
    updateTokens(null);
    setMe(null);
    setCheckoutOpen(false);
    setInitialBookingId(null);
    setOtpSent(false);
    setOtpInput('');
    setWelcomeName('');
    setWelcomeError(null);
    const expiredMsg = getTranslations(language).sessionExpiredError;
    setAuthError(expiredMsg);
    showToast('error', expiredMsg);
    setScreen('login');
  }, [language, showToast, updateTokens]);

  const refreshPromiseRef = useRef<Promise<AuthTokensResponse> | null>(null);

  const refreshTokensWithLock = useCallback(
    async (refreshToken: string): Promise<AuthTokensResponse> => {
      if (!refreshPromiseRef.current) {
        refreshPromiseRef.current = createClient()
          .refreshTokens({ refreshToken })
          .finally(() => {
            refreshPromiseRef.current = null;
          });
      }
      return refreshPromiseRef.current;
    },
    [createClient],
  );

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
          refreshTokens: refreshTokensWithLock,
          onTokensRefreshed: async (nextTokens) => {
            await saveStoredTokens(nextTokens);
            updateTokens(nextTokens);
          },
          onSessionExpired: handleSessionExpired,
        },
        operation,
      );
    },
    [createClient, handleSessionExpired, refreshTokensWithLock, updateTokens],
  );

  useEffect(() => {
    let mounted = true;

    async function bootstrap() {
      void checkHealth();
      const [savedLanguage, savedTokens, savedCart] = await Promise.all([
        getStoredLanguage(),
        getStoredTokens(),
        getStoredCart(),
      ]);
      if (!mounted) {
        return;
      }

      if (savedLanguage) {
        setLanguage(savedLanguage);
      }
      setCart(savedCart);

      let authenticated = false;
      let needsWelcome = false;
      if (savedTokens) {
        updateTokens(savedTokens);
        try {
          const meResponse = await executeWithAuthRefresh(
            {
              createClient,
              tokens: savedTokens,
              refreshTokens: refreshTokensWithLock,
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
            needsWelcome = needsWelcomeName(meResponse.customerProfile?.fullName);
            if (needsWelcome) {
              setWelcomeName('');
            }
          }
        } catch (err) {
          if (err instanceof SessionExpiredError) {
            await clearStoredTokens();
            if (mounted) {
              updateTokens(null);
              setMe(null);
            }
          } else if (mounted) {
            showToast(
              'error',
              extractErrorMessage(err, getTranslations(savedLanguage ?? 'en').genericError),
            );
          }
        }
      }

      if (mounted) {
        setScreen(resolveInitialScreen(authenticated, needsWelcome));
        setBooting(false);
      }
    }

    void bootstrap();
    return () => {
      mounted = false;
    };
  }, [applyMeToForm, checkHealth, createClient, refreshTokensWithLock, showToast, updateTokens]);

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
    void runAuthed((client) => syncPushDeviceToken(client, { platformOs: Platform.OS }));
  }, [me?.user.id, runAuthed]);

  useEffect(() => {
    if (cooldownSeconds <= 0) {
      return;
    }
    const timer = setInterval(() => {
      setCooldownSeconds((prev) => (prev > 1 ? prev - 1 : 0));
    }, 1000);
    return () => clearInterval(timer);
  }, [cooldownSeconds]);

  const handleSelectLoginLanguage = useCallback(async (nextLanguage: LanguageCode) => {
    setLanguage(nextLanguage);
    await saveStoredLanguage(nextLanguage);
  }, []);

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
      if (firebasePhoneEnabled) {
        const confirmation = await requestFirebasePhoneOtp(phoneCheck.phone, {
          platformOs: Platform.OS,
        });
        firebaseConfirmationRef.current = confirmation;
        setNormalizedPhone(phoneCheck.phone);
        setOtpSent(true);
        setOtpInput('');
        setCooldownSeconds(30);
      } else {
        const response = await createClient().requestOtp({
          phone: phoneCheck.phone,
          role: 'customer',
        });
        firebaseConfirmationRef.current = null;
        setNormalizedPhone(phoneCheck.phone);
        setOtpSent(true);
        setOtpInput('');
        setCooldownSeconds(response.resendCooldownSeconds);
        if (response.testOtp) {
          setInAppOtpNotice({ phone: phoneCheck.phone, otp: response.testOtp });
          void showLocalOtpNotification(phoneCheck.phone, response.testOtp, {
            platformOs: Platform.OS,
          });
        } else {
          setInAppOtpNotice(null);
        }
      }
    } catch (err) {
      setAuthError(
        firebasePhoneEnabled
          ? mapFirebaseAuthError(err, t.genericError)
          : extractErrorMessage(err, t.genericError),
      );
    } finally {
      setAuthBusy(false);
    }
  }, [createClient, firebasePhoneEnabled, phoneInput, t, termsAccepted]);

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
      let verifyResult;
      if (firebasePhoneEnabled) {
        const confirmation = firebaseConfirmationRef.current;
        if (!confirmation) {
          throw new Error('Please request a new Firebase OTP first.');
        }
        const idToken = await confirmFirebasePhoneOtp(confirmation, otpCheck.otp);
        verifyResult = await createClient().verifyFirebaseAuth({
          idToken,
          role: 'customer',
          preferredLanguage: language,
        });
        firebaseConfirmationRef.current = null;
      } else {
        verifyResult = await createClient().verifyOtp({
          phone: phoneCheck.phone,
          otp: otpCheck.otp,
          role: 'customer',
          preferredLanguage: language,
        });
      }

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
      setInAppOtpNotice(null);
      setCooldownSeconds(0);
      setProfileError(null);
      setProfileSuccess(null);
      setWelcomeError(null);

      const nextScreen = resolvePostOtpScreen(
        verifyResult.isNewUser,
        nextMe.customerProfile?.fullName,
      );
      if (nextScreen === 'welcome') {
        const currentName = nextMe.customerProfile?.fullName ?? '';
        setWelcomeName(needsWelcomeName(currentName) ? '' : currentName);
      } else {
        setActiveTab('home');
      }
      setScreen(nextScreen);
    } catch (err) {
      if (!(err instanceof SessionExpiredError)) {
        setAuthError(
          firebasePhoneEnabled
            ? mapFirebaseAuthError(err, extractErrorMessage(err, t.genericError))
            : extractErrorMessage(err, t.genericError),
        );
      }
    } finally {
      setAuthBusy(false);
    }
  }, [
    applyMeToForm,
    createClient,
    firebasePhoneEnabled,
    language,
    normalizedPhone,
    otpInput,
    phoneInput,
    runAuthed,
    t,
    updateTokens,
  ]);

  const handleSubmitWelcomeName = useCallback(async () => {
    setWelcomeError(null);
    const trimmed = welcomeName.trim();
    if (trimmed.length === 0 || trimmed.length > 120) {
      setWelcomeError(t.fullNameRequiredError);
      return;
    }

    setWelcomeBusy(true);
    try {
      const updatedMe = await runAuthed((client) =>
        client.updateMe({ fullName: trimmed, preferredLanguage: language }),
      );
      applyMeToForm(updatedMe);
      setActiveTab('home');
      setScreen('main');
    } catch (err) {
      if (!(err instanceof SessionExpiredError)) {
        setWelcomeError(extractErrorMessage(err, t.genericError));
      }
    } finally {
      setWelcomeBusy(false);
    }
  }, [applyMeToForm, language, runAuthed, t.fullNameRequiredError, t.genericError, welcomeName]);

  const handleQuickSwitchLanguage = useCallback(
    async (nextLanguage: LanguageCode) => {
      setProfileError(null);
      setProfileSuccess(null);
      setLanguage(nextLanguage);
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
        const successMsg = getTranslations(nextLanguage).profileSavedSuccess;
        setProfileSuccess(successMsg);
        showToast('success', successMsg);
      } catch (err) {
        if (!(err instanceof SessionExpiredError)) {
          const errorMsg = extractErrorMessage(err, getTranslations(nextLanguage).genericError);
          setProfileError(errorMsg);
          showToast('error', errorMsg);
        }
      } finally {
        setProfileBusy(false);
      }
    },
    [applyMeToForm, runAuthed, showToast],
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
      const validationMsg =
        payload.field === 'fullName' ? t.fullNameRequiredError : t.invalidEmailError;
      setProfileError(validationMsg);
      showToast('error', validationMsg);
      return;
    }

    setProfileBusy(true);
    try {
      const updatedMe = await runAuthed((client) => client.updateMe(payload.body));
      applyMeToForm(updatedMe);
      setProfileSuccess(t.profileSavedSuccess);
      showToast('success', t.profileSavedSuccess);
    } catch (err) {
      if (!(err instanceof SessionExpiredError)) {
        const errorMsg = extractErrorMessage(err, t.genericError);
        setProfileError(errorMsg);
        showToast('error', errorMsg);
      }
    } finally {
      setProfileBusy(false);
    }
  }, [applyMeToForm, email, fullName, gender, language, runAuthed, showToast, t]);

  const handleRequestDataExport = useCallback(async () => {
    setDpdpError(null);
    setDataRequestResult(null);
    setExportingData(true);
    try {
      const result = await runAuthed((client) => client.requestDataExport());
      setDataRequestResult(result);
      showToast('success', t.exportSuccessMsg);
    } catch (err) {
      if (!(err instanceof SessionExpiredError)) {
        const msg = extractErrorMessage(err, t.genericError);
        setDpdpError(msg);
        showToast('error', msg);
      }
    } finally {
      setExportingData(false);
    }
  }, [runAuthed, showToast, t.exportSuccessMsg, t.genericError]);

  const handleRequestAccountDeletion = useCallback(async () => {
    setDpdpError(null);
    setDataRequestResult(null);
    setDeletingAccount(true);
    try {
      const result = await runAuthed((client) => client.requestAccountDeletion());
      setDataRequestResult(result);
      showToast('success', t.deleteSuccessMsg);
    } catch (err) {
      if (!(err instanceof SessionExpiredError)) {
        const msg = extractErrorMessage(err, t.genericError);
        setDpdpError(msg);
        showToast('error', msg);
      }
    } finally {
      setDeletingAccount(false);
    }
  }, [runAuthed, showToast, t.deleteSuccessMsg, t.genericError]);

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
      updateCart(clearCartState());
      setMe(null);
      setFullName('');
      setEmail('');
      setGender(null);
      setWelcomeName('');
      setWelcomeError(null);
      setDataRequestResult(null);
      setDpdpError(null);
      setCheckoutOpen(false);
      setInitialBookingId(null);
      setOtpSent(false);
      setOtpInput('');
      setAuthError(null);
      setLogoutBusy(false);
      setScreen('login');
    }
  }, [createClient, updateCart, updateTokens]);

  const handleAddToCart = useCallback(
    (input: AddToCartInput): AddToCartResult => {
      const result = addItemToCart(cart, input);
      if (result.ok) {
        updateCart(result.cart);
        const serviceName = getLocalizedName(
          input.service.nameEn,
          input.service.nameLocal,
          language,
        );
        showToast('success', `${serviceName} · ${t.addedToCartToast}`);
      }
      return result;
    },
    [cart, language, showToast, t.addedToCartToast, updateCart],
  );

  const handleReplaceCart = useCallback(
    (input: AddToCartInput) => {
      const nextCart = replaceCartWithItem(input);
      updateCart(nextCart);
      const serviceName = getLocalizedName(input.service.nameEn, input.service.nameLocal, language);
      showToast('success', `${serviceName} · ${t.addedToCartToast}`);
    },
    [language, showToast, t.addedToCartToast, updateCart],
  );

  const handleRemoveCartItem = useCallback(
    (itemKey: string) => {
      updateCart(removeCartItem(cart, itemKey));
      showToast('info', t.removedFromCartToast);
    },
    [cart, showToast, t.removedFromCartToast, updateCart],
  );

  const handleRemoveServiceFromCart = useCallback(
    (serviceId: string) => {
      updateCart(removeServiceFromCart(cart, serviceId));
      showToast('info', t.removedFromCartToast);
    },
    [cart, showToast, t.removedFromCartToast, updateCart],
  );

  const handleRefreshCartAreaPricing = useCallback(
    (detailsByServiceId: ReadonlyMap<string, ServiceDetail>, areaId: string) => {
      updateCart(updateCartItemsAreaPricing(cart, detailsByServiceId, areaId));
    },
    [cart, updateCart],
  );

  const handleConfirmTimeslot = useCallback(
    (slot: ConfirmedTimeslot | null) => {
      updateCart(setCartConfirmedSlot(cart, slot));
    },
    [cart, updateCart],
  );

  const handleBookNow = useCallback(() => {
    setCheckoutOpen(false);
    setActiveTab('cart');
  }, []);

  const handleBookingCreated = useCallback(
    (booking: BookingDetail) => {
      updateCart(clearCartState());
      setCheckoutOpen(false);
      setInitialBookingId(booking.id);
      setActiveTab('bookings');
      showToast('success', `${t.bookingCreatedToast} (${booking.bookingCode})`);
    },
    [showToast, t.bookingCreatedToast, updateCart],
  );

  const handleSelectTab = useCallback((tab: CustomerTab) => {
    setCheckoutOpen(false);
    setActiveTab(tab);
  }, []);

  const displayName = getDisplayName(
    me?.customerProfile?.fullName ?? fullName,
    me?.user.phone,
    t.greetingFallback,
  );

  const isSignedInMain = !booting && screen === 'main' && Boolean(tokens);
  const cartItemCount = getCartItemCount(cart);
  const cartSubtotalPaise = calculateCartSubtotalPaise(cart);
  const showFloatingCartBar =
    isSignedInMain && !checkoutOpen && activeTab === 'home' && cart.items.length > 0;

  return (
    <View style={styles.safeArea}>
      <StatusBar style="light" />
      <TopBar t={t} topInset={Math.max(insets.top, Platform.OS === 'android' ? 24 : 8)} />
      <View style={styles.sheetBody}>
        <KeyboardAvoidingView
          style={styles.flex}
          behavior={Platform.OS === 'ios' ? 'padding' : undefined}
        >
          <ScrollView
            contentContainerStyle={[
              styles.scrollContent,
              {
                paddingHorizontal: layout.horizontalPadding,
                paddingBottom: isSignedInMain ? 24 : Math.max(insets.bottom, 16) + 12,
              },
              isSignedInMain ? styles.scrollMain : styles.scrollCentered,
            ]}
            keyboardShouldPersistTaps="handled"
          >
            {booting ? (
              <View style={styles.bootCard}>
                <ActivityIndicator size="large" color={COLORS.primary} />
                <Text style={styles.bootText}>{t.loadingSession}</Text>
              </View>
            ) : screen === 'welcome' && tokens ? (
              <WelcomeNameView
                t={t}
                fullName={welcomeName}
                busy={welcomeBusy}
                error={welcomeError}
                onChangeFullName={setWelcomeName}
                onSubmit={() => void handleSubmitWelcomeName()}
              />
            ) : isSignedInMain && tokens ? (
              checkoutOpen && cart.items.length > 0 ? (
                <CheckoutScreen
                  t={t}
                  language={language}
                  cart={cart}
                  runAuthed={(op) => runAuthed(op)}
                  onBack={() => {
                    setCheckoutOpen(false);
                    setActiveTab('cart');
                  }}
                  onRefreshAreaPricing={handleRefreshCartAreaPricing}
                  onBookingCreated={handleBookingCreated}
                  onShowToast={showToast}
                />
              ) : activeTab === 'home' ? (
                <HomeCatalogScreen
                  t={t}
                  language={language}
                  cart={cart}
                  runAuthed={(op) => runAuthed(op)}
                  onAddToCart={handleAddToCart}
                  onReplaceCart={handleReplaceCart}
                  onRemoveService={handleRemoveServiceFromCart}
                  onBookNow={handleBookNow}
                  onShowToast={showToast}
                />
              ) : activeTab === 'cart' ? (
                <CartScreen
                  t={t}
                  language={language}
                  cart={cart}
                  runAuthed={(op) => runAuthed(op)}
                  onRemoveItem={handleRemoveCartItem}
                  onAddMoreServices={() => handleSelectTab('home')}
                  onRefreshAreaPricing={handleRefreshCartAreaPricing}
                  onConfirmTimeslot={handleConfirmTimeslot}
                  onProceedToCheckout={() => setCheckoutOpen(true)}
                  onShowToast={showToast}
                />
              ) : activeTab === 'bookings' ? (
                <BookingsScreen
                  t={t}
                  apiUrl={apiUrl}
                  accessToken={tokens.accessToken}
                  initialBookingId={initialBookingId}
                  onClearInitialBookingId={() => setInitialBookingId(null)}
                  runAuthed={(op) => runAuthed(op)}
                  onShowToast={showToast}
                />
              ) : activeTab === 'support' ? (
                <SupportScreen t={t} runAuthed={(op) => runAuthed(op)} />
              ) : (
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
                  exportingData={exportingData}
                  deletingAccount={deletingAccount}
                  dataRequestResult={dataRequestResult}
                  dpdpError={dpdpError}
                  error={profileError}
                  success={profileSuccess}
                  onChangeFullName={setFullName}
                  onChangeEmail={setEmail}
                  onSelectGender={setGender}
                  onQuickSwitchLanguage={(nextLang) => void handleQuickSwitchLanguage(nextLang)}
                  onSaveProfile={() => void handleSaveProfile()}
                  onLogout={() => void handleLogout()}
                  onRequestDataExport={() => void handleRequestDataExport()}
                  onRequestAccountDeletion={() => void handleRequestAccountDeletion()}
                />
              )
            ) : (
              <OtpLoginView
                t={t}
                language={language}
                phoneInput={phoneInput}
                normalizedPhone={normalizedPhone}
                termsAccepted={termsAccepted}
                otpInput={otpInput}
                otpSent={otpSent}
                cooldownSeconds={cooldownSeconds}
                busy={authBusy}
                error={authError}
                hideDevOtpHint={firebasePhoneEnabled || Boolean(inAppOtpNotice)}
                onSelectLanguage={(nextLang) => void handleSelectLoginLanguage(nextLang)}
                onChangePhoneInput={setPhoneInput}
                onToggleTerms={() => setTermsAccepted((prev) => !prev)}
                onChangeOtpInput={setOtpInput}
                onRequestOtp={() => void handleRequestOtp()}
                onVerifyOtp={() => void handleVerifyOtp()}
                onEditPhone={() => {
                  firebaseConfirmationRef.current = null;
                  setInAppOtpNotice(null);
                  setOtpSent(false);
                  setOtpInput('');
                  setAuthError(null);
                }}
              />
            )}

            <FooterHealthBar
              t={t}
              health={health}
              healthError={healthError}
              onRefreshHealth={() => void checkHealth()}
            />
          </ScrollView>

          {showFloatingCartBar ? (
            <FloatingCartBar
              t={t}
              itemCount={cartItemCount}
              subtotalPaise={cartSubtotalPaise}
              onOpenCart={() => handleSelectTab('cart')}
            />
          ) : null}

          {isSignedInMain ? (
            <BottomTabBar
              t={t}
              activeTab={activeTab}
              cartItemCount={cartItemCount}
              bottomInset={Math.max(insets.bottom, Platform.OS === 'android' ? 14 : 12)}
              onSelectTab={handleSelectTab}
            />
          ) : null}

          <ToastBanner
            toast={toast}
            onDismiss={dismissToast}
            bottomOffset={
              (isSignedInMain ? (showFloatingCartBar ? 156 : 92) : 20) +
              Math.max(insets.bottom, Platform.OS === 'android' ? 14 : 12)
            }
          />
          <InAppOtpPopup
            notice={inAppOtpNotice}
            onFillOtp={(code) => {
              setOtpInput(code);
              setInAppOtpNotice(null);
            }}
            onDismiss={() => setInAppOtpNotice(null)}
          />
        </KeyboardAvoidingView>
      </View>
    </View>
  );
}

export default function App() {
  return (
    <SafeAreaProvider>
      <CustomerAppContent />
    </SafeAreaProvider>
  );
}

const styles = StyleSheet.create({
  safeArea: {
    flex: 1,
    backgroundColor: COLORS.primary,
  },
  sheetBody: {
    flex: 1,
    backgroundColor: COLORS.bg,
    borderTopLeftRadius: 24,
    borderTopRightRadius: 24,
    overflow: 'hidden',
  },
  flex: {
    flex: 1,
  },
  scrollContent: {
    flexGrow: 1,
    alignItems: 'center',
    padding: 16,
  },
  scrollCentered: {
    justifyContent: 'center',
  },
  scrollMain: {
    justifyContent: 'flex-start',
  },
  bootCard: {
    width: '100%',
    maxWidth: 440,
    backgroundColor: COLORS.surface,
    borderRadius: 14,
    padding: 28,
    borderWidth: 1,
    borderColor: COLORS.border,
    alignItems: 'center',
    gap: 12,
  },
  bootText: {
    fontSize: 14,
    color: COLORS.textSecondary,
  },
});
