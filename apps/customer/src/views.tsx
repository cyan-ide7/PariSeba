import {
  DataRequest,
  formatHealthStatus,
  Gender,
  GenderSchema,
  HealthResponse,
  LanguageCode,
} from '@pariseva/shared';
import { useEffect, useState } from 'react';
import { ActivityIndicator, Pressable, StyleSheet, Text, TextInput, View } from 'react-native';
import { CustomerTab, formatCooldown, formatPaise, ToastMessage } from './helpers';
import { CustomerTranslations, SUPPORTED_LANGUAGES } from './i18n';
import { COLORS, sharedStyles } from './theme';

interface TopBarProps {
  t: CustomerTranslations;
}

export function TopBar({ t }: TopBarProps) {
  return (
    <View style={styles.topBar}>
      <View style={styles.brandBlock}>
        <Text style={styles.brandTitle}>{t.appName}</Text>
        <Text style={styles.brandTagline}>{t.appTagline}</Text>
      </View>
    </View>
  );
}

interface FooterHealthBarProps {
  t: CustomerTranslations;
  health: HealthResponse | null;
  healthError: string | null;
  onRefreshHealth: () => void;
}

export function FooterHealthBar({ t, health, healthError, onRefreshHealth }: FooterHealthBarProps) {
  const statusText = formatHealthStatus(health, healthError);
  const dotStyle =
    statusText === 'OK'
      ? styles.healthDotOk
      : statusText === 'ERROR' || statusText === 'DEGRADED'
        ? styles.healthDotError
        : styles.healthDotChecking;

  return (
    <Pressable style={styles.footerHealth} onPress={onRefreshHealth}>
      <View style={[styles.healthDot, dotStyle]} />
      <Text style={styles.footerHealthText}>
        {t.footerHealthLabel}:{' '}
        <Text style={styles.footerHealthValue} testID="health-status">
          {statusText}
        </Text>
      </Text>
    </Pressable>
  );
}

interface BottomTabBarProps {
  t: CustomerTranslations;
  activeTab: CustomerTab;
  cartItemCount?: number;
  onSelectTab: (tab: CustomerTab) => void;
}

export function BottomTabBar({ t, activeTab, cartItemCount = 0, onSelectTab }: BottomTabBarProps) {
  const tabs: ReadonlyArray<{ id: CustomerTab; label: string; badge?: number }> = [
    { id: 'home', label: t.tabHome },
    { id: 'cart', label: t.tabCart, badge: cartItemCount > 0 ? cartItemCount : undefined },
    { id: 'bookings', label: t.tabBookings },
    { id: 'support', label: t.tabSupport },
    { id: 'profile', label: t.tabProfile },
  ];

  return (
    <View style={styles.tabBarWrapper}>
      <View style={styles.tabBar}>
        {tabs.map((tab) => {
          const active = activeTab === tab.id;
          return (
            <Pressable
              key={tab.id}
              style={[styles.tabItem, active && styles.tabItemActive]}
              onPress={() => onSelectTab(tab.id)}
              testID={`tab-${tab.id}`}
            >
              <View style={styles.tabContentRow}>
                <Text style={[styles.tabLabel, active && styles.tabLabelActive]} numberOfLines={1}>
                  {tab.label}
                </Text>
                {tab.badge !== undefined ? (
                  <View
                    style={[styles.tabBadge, active && styles.tabBadgeActive]}
                    testID="cart-tab-badge"
                  >
                    <Text style={[styles.tabBadgeText, active && styles.tabBadgeTextActive]}>
                      {tab.badge}
                    </Text>
                  </View>
                ) : null}
              </View>
            </Pressable>
          );
        })}
      </View>
    </View>
  );
}

interface ToastBannerProps {
  toast: ToastMessage | null;
  onDismiss: () => void;
  bottomOffset?: number;
}

export function ToastBanner({ toast, onDismiss, bottomOffset = 16 }: ToastBannerProps) {
  useEffect(() => {
    if (!toast) {
      return;
    }
    const timer = setTimeout(() => {
      onDismiss();
    }, 3500);
    return () => clearTimeout(timer);
  }, [onDismiss, toast]);

  if (!toast) {
    return null;
  }

  const containerTone =
    toast.type === 'error'
      ? styles.toastError
      : toast.type === 'success'
        ? styles.toastSuccess
        : styles.toastInfo;
  const textTone =
    toast.type === 'error'
      ? styles.toastTextError
      : toast.type === 'success'
        ? styles.toastTextSuccess
        : styles.toastTextInfo;

  return (
    <View style={[styles.toastOverlay, { bottom: bottomOffset }]} pointerEvents="box-none">
      <Pressable
        style={[styles.toastCard, containerTone]}
        onPress={onDismiss}
        accessibilityRole="alert"
        testID="toast-banner"
      >
        <Text style={[styles.toastText, textTone]}>{toast.text}</Text>
        <Text style={[styles.toastDismiss, textTone]}>✕</Text>
      </Pressable>
    </View>
  );
}

interface FloatingCartBarProps {
  t: CustomerTranslations;
  itemCount: number;
  subtotalPaise: number;
  onOpenCart: () => void;
}

export function FloatingCartBar({ t, itemCount, subtotalPaise, onOpenCart }: FloatingCartBarProps) {
  const itemLabel = itemCount === 1 ? t.cartItemSingular : t.cartItemPlural;
  return (
    <View style={styles.floatingCartWrapper}>
      <Pressable style={styles.floatingCartBar} onPress={onOpenCart} testID="floating-cart-bar">
        <View style={styles.floatingCartLeft}>
          <Text style={styles.floatingCartSummary}>
            {itemCount} {itemLabel} · {formatPaise(subtotalPaise)}
          </Text>
          <Text style={styles.floatingCartAction}>{t.viewCartPickSlot} →</Text>
        </View>
      </Pressable>
    </View>
  );
}

interface OtpLoginViewProps {
  t: CustomerTranslations;
  language: LanguageCode;
  phoneInput: string;
  normalizedPhone: string | null;
  termsAccepted: boolean;
  otpInput: string;
  otpSent: boolean;
  cooldownSeconds: number;
  busy: boolean;
  error: string | null;
  onSelectLanguage: (language: LanguageCode) => void;
  onChangePhoneInput: (value: string) => void;
  onToggleTerms: () => void;
  onChangeOtpInput: (value: string) => void;
  onRequestOtp: () => void;
  onVerifyOtp: () => void;
  onEditPhone: () => void;
}

export function OtpLoginView({
  t,
  language,
  phoneInput,
  normalizedPhone,
  termsAccepted,
  otpInput,
  otpSent,
  cooldownSeconds,
  busy,
  error,
  onSelectLanguage,
  onChangePhoneInput,
  onToggleTerms,
  onChangeOtpInput,
  onRequestOtp,
  onVerifyOtp,
  onEditPhone,
}: OtpLoginViewProps) {
  return (
    <View style={styles.authCard}>
      <View style={styles.loginHeaderRow}>
        <View style={styles.loginHeaderText}>
          <Text style={sharedStyles.title}>{t.loginTitle}</Text>
        </View>
        <View style={styles.langPillGroup} testID="login-language-switcher">
          {SUPPORTED_LANGUAGES.map((option) => {
            const active = option.code === language;
            return (
              <Pressable
                key={option.code}
                style={[styles.langPillItem, active && styles.langPillItemActive]}
                onPress={() => onSelectLanguage(option.code)}
                disabled={busy}
                testID={`login-lang-${option.code}`}
              >
                <Text style={[styles.langPillText, active && styles.langPillTextActive]}>
                  {option.shortLabel}
                </Text>
              </Pressable>
            );
          })}
        </View>
      </View>
      <Text style={sharedStyles.subtitle}>{t.loginSubtitle}</Text>

      <Text style={sharedStyles.fieldLabel}>{t.phoneLabel}</Text>
      <TextInput
        style={[sharedStyles.input, otpSent && styles.inputReadOnly]}
        value={phoneInput}
        onChangeText={onChangePhoneInput}
        placeholder={t.phonePlaceholder}
        placeholderTextColor={COLORS.placeholder}
        keyboardType="phone-pad"
        editable={!otpSent && !busy}
        autoCapitalize="none"
        returnKeyType="done"
        onSubmitEditing={otpSent ? undefined : onRequestOtp}
        testID="phone-input"
      />

      <Pressable
        style={styles.checkboxRow}
        onPress={otpSent || busy ? undefined : onToggleTerms}
        accessibilityRole="checkbox"
        accessibilityState={{ checked: termsAccepted }}
        testID="terms-checkbox"
      >
        <View style={[styles.checkboxBox, termsAccepted && styles.checkboxBoxChecked]}>
          {termsAccepted ? <Text style={styles.checkboxTick}>✓</Text> : null}
        </View>
        <Text style={styles.checkboxLabel}>{t.termsConsent}</Text>
      </Pressable>

      {!otpSent ? (
        <>
          {error ? <Text style={sharedStyles.errorBanner}>{error}</Text> : null}
          <Pressable
            style={[sharedStyles.primaryButton, busy && sharedStyles.buttonDisabled]}
            onPress={onRequestOtp}
            disabled={busy}
            testID="send-otp-button"
          >
            {busy ? (
              <ActivityIndicator color={COLORS.white} />
            ) : (
              <Text style={sharedStyles.primaryButtonText}>{t.sendOtp}</Text>
            )}
          </Pressable>
        </>
      ) : (
        <View style={styles.otpSection}>
          <View style={styles.otpHeaderRow}>
            <Text style={sharedStyles.metaText}>
              {t.otpSentTo} {normalizedPhone ?? phoneInput}
            </Text>
            <Pressable onPress={onEditPhone} disabled={busy} testID="edit-phone-button">
              <Text style={styles.inlineLink}>{t.changePhone}</Text>
            </Pressable>
          </View>

          <View style={styles.devNoteBox}>
            <Text style={styles.devNoteText}>{t.devOtpHint}</Text>
          </View>

          <Text style={sharedStyles.fieldLabel}>{t.otpLabel}</Text>
          <TextInput
            style={styles.otpCodeInput}
            value={otpInput}
            onChangeText={(val) => onChangeOtpInput(val.replace(/\D/g, '').slice(0, 6))}
            placeholder="• • • • • •"
            placeholderTextColor={COLORS.placeholder}
            keyboardType="number-pad"
            textContentType="oneTimeCode"
            autoComplete="one-time-code"
            maxLength={6}
            editable={!busy}
            autoFocus
            returnKeyType="done"
            onSubmitEditing={onVerifyOtp}
            testID="otp-input"
          />

          {error ? <Text style={sharedStyles.errorBanner}>{error}</Text> : null}

          <Pressable
            style={[sharedStyles.primaryButton, busy && sharedStyles.buttonDisabled]}
            onPress={onVerifyOtp}
            disabled={busy}
            testID="verify-otp-button"
          >
            {busy ? (
              <ActivityIndicator color={COLORS.white} />
            ) : (
              <Text style={sharedStyles.primaryButtonText}>{t.verifyContinue}</Text>
            )}
          </Pressable>

          <View style={styles.resendRow}>
            {cooldownSeconds > 0 ? (
              <Text style={sharedStyles.metaText} testID="otp-resend-countdown">
                {t.resendOtpIn} {formatCooldown(cooldownSeconds)}
              </Text>
            ) : (
              <Pressable onPress={onRequestOtp} disabled={busy} testID="resend-otp-button">
                <Text style={styles.inlineLink}>{t.resendOtp}</Text>
              </Pressable>
            )}
          </View>
        </View>
      )}
    </View>
  );
}

interface WelcomeNameViewProps {
  t: CustomerTranslations;
  fullName: string;
  busy: boolean;
  error: string | null;
  onChangeFullName: (value: string) => void;
  onSubmit: () => void;
}

export function WelcomeNameView({
  t,
  fullName,
  busy,
  error,
  onChangeFullName,
  onSubmit,
}: WelcomeNameViewProps) {
  return (
    <View style={styles.authCard} testID="welcome-name-card">
      <Text style={sharedStyles.title}>{t.welcomeTitle}</Text>
      <Text style={sharedStyles.subtitle}>{t.welcomeSubtitle}</Text>

      <Text style={sharedStyles.fieldLabel}>{t.fullNameLabel}</Text>
      <TextInput
        style={sharedStyles.input}
        value={fullName}
        onChangeText={onChangeFullName}
        placeholder={t.fullNamePlaceholder}
        placeholderTextColor={COLORS.placeholder}
        editable={!busy}
        autoFocus
        autoCapitalize="words"
        returnKeyType="done"
        onSubmitEditing={onSubmit}
        testID="welcome-fullname-input"
      />

      {error ? <Text style={sharedStyles.errorBanner}>{error}</Text> : null}

      <Pressable
        style={[sharedStyles.primaryButton, busy && sharedStyles.buttonDisabled]}
        onPress={onSubmit}
        disabled={busy}
        testID="welcome-continue-button"
      >
        {busy ? (
          <ActivityIndicator color={COLORS.white} />
        ) : (
          <Text style={sharedStyles.primaryButtonText}>{t.welcomeContinue}</Text>
        )}
      </Pressable>
    </View>
  );
}

interface ProfileHomeViewProps {
  t: CustomerTranslations;
  displayName: string;
  phone: string;
  fullName: string;
  email: string;
  gender: Gender | null;
  language: LanguageCode;
  savingProfile: boolean;
  loggingOut: boolean;
  exportingData: boolean;
  deletingAccount: boolean;
  dataRequestResult: DataRequest | null;
  dpdpError: string | null;
  error: string | null;
  success: string | null;
  onChangeFullName: (value: string) => void;
  onChangeEmail: (value: string) => void;
  onSelectGender: (value: Gender | null) => void;
  onQuickSwitchLanguage: (language: LanguageCode) => void;
  onSaveProfile: () => void;
  onLogout: () => void;
  onRequestDataExport: () => void;
  onRequestAccountDeletion: () => void;
}

export function ProfileHomeView({
  t,
  displayName,
  phone,
  fullName,
  email,
  gender,
  language,
  savingProfile,
  loggingOut,
  exportingData,
  deletingAccount,
  dataRequestResult,
  dpdpError,
  error,
  success,
  onChangeFullName,
  onChangeEmail,
  onSelectGender,
  onQuickSwitchLanguage,
  onSaveProfile,
  onLogout,
  onRequestDataExport,
  onRequestAccountDeletion,
}: ProfileHomeViewProps) {
  const [confirmingDelete, setConfirmingDelete] = useState(false);
  const busy = savingProfile || loggingOut || exportingData || deletingAccount;

  return (
    <View style={sharedStyles.card}>
      <Text style={sharedStyles.title}>
        {t.greetingPrefix}, {displayName}!
      </Text>
      <Text style={sharedStyles.subtitle}>{t.appTagline}</Text>

      <View style={styles.readOnlyField}>
        <Text style={sharedStyles.fieldLabel}>{t.phoneFieldLabel}</Text>
        <Text style={styles.readOnlyValue}>{phone || '—'}</Text>
      </View>

      <Text style={sharedStyles.fieldLabel}>{t.fullNameLabel}</Text>
      <TextInput
        style={sharedStyles.input}
        value={fullName}
        onChangeText={onChangeFullName}
        placeholder={t.fullNamePlaceholder}
        placeholderTextColor={COLORS.placeholder}
        editable={!busy}
        testID="profile-fullname-input"
      />

      <Text style={sharedStyles.fieldLabel}>{t.emailLabel}</Text>
      <TextInput
        style={sharedStyles.input}
        value={email}
        onChangeText={onChangeEmail}
        placeholder={t.emailPlaceholder}
        placeholderTextColor={COLORS.placeholder}
        keyboardType="email-address"
        autoCapitalize="none"
        editable={!busy}
        testID="profile-email-input"
      />

      <Text style={sharedStyles.fieldLabel}>{t.genderLabel}</Text>
      <View style={sharedStyles.chipRow}>
        {GenderSchema.options.map((option) => {
          const active = gender === option;
          return (
            <Pressable
              key={option}
              style={[sharedStyles.chip, active && sharedStyles.chipActive]}
              onPress={() => onSelectGender(active ? null : option)}
              disabled={busy}
              testID={`gender-option-${option}`}
            >
              <Text style={[sharedStyles.chipText, active && sharedStyles.chipTextActive]}>
                {t.genderOptions[option]}
              </Text>
            </Pressable>
          );
        })}
      </View>

      <Text style={sharedStyles.fieldLabel}>
        {t.changeLanguage} · {t.preferredLanguageLabel}
      </Text>
      <View style={sharedStyles.chipRow}>
        {SUPPORTED_LANGUAGES.map((option) => {
          const active = language === option.code;
          return (
            <Pressable
              key={option.code}
              style={[sharedStyles.chip, active && sharedStyles.chipActive]}
              onPress={() => onQuickSwitchLanguage(option.code)}
              disabled={busy}
              testID={`profile-language-${option.code}`}
            >
              <Text style={[sharedStyles.chipText, active && sharedStyles.chipTextActive]}>
                {option.nativeLabel}
              </Text>
            </Pressable>
          );
        })}
      </View>

      {error ? (
        <Text style={sharedStyles.errorBanner} testID="profile-error-banner">
          {error}
        </Text>
      ) : null}
      {success ? (
        <Text style={sharedStyles.successBanner} testID="profile-success-banner">
          {success}
        </Text>
      ) : null}

      <Pressable
        style={[sharedStyles.primaryButton, busy && sharedStyles.buttonDisabled]}
        onPress={onSaveProfile}
        disabled={busy}
        testID="save-profile-button"
      >
        {savingProfile ? (
          <View style={sharedStyles.rowWrap}>
            <ActivityIndicator size="small" color={COLORS.white} />
            <Text style={sharedStyles.primaryButtonText}>{t.savingProfile}</Text>
          </View>
        ) : (
          <Text style={sharedStyles.primaryButtonText}>{t.saveProfile}</Text>
        )}
      </Pressable>

      <Pressable
        style={[styles.logoutButton, busy && sharedStyles.buttonDisabled]}
        onPress={onLogout}
        disabled={busy}
        testID="logout-button"
      >
        <Text style={styles.logoutButtonText}>{loggingOut ? t.loggingOut : t.logout}</Text>
      </Pressable>

      <View style={sharedStyles.divider} />

      <Text style={sharedStyles.sectionTitle}>{t.dpdpSectionTitle}</Text>
      <Text style={[sharedStyles.metaText, styles.dpdpDesc]}>{t.dpdpSectionDesc}</Text>

      {dpdpError ? <Text style={sharedStyles.errorBanner}>{dpdpError}</Text> : null}
      {dataRequestResult ? (
        <View style={sharedStyles.successBanner}>
          <Text style={styles.dpdpResultText}>
            {dataRequestResult.requestType === 'export' ? t.exportSuccessMsg : t.deleteSuccessMsg}
          </Text>
          <Text style={sharedStyles.mutedText}>
            ID: {dataRequestResult.id} · {t.requestStatusLabel}: {dataRequestResult.status}
          </Text>
        </View>
      ) : null}

      <View style={styles.dpdpActions}>
        <Pressable
          style={[sharedStyles.secondaryButton, busy && sharedStyles.buttonDisabled]}
          onPress={onRequestDataExport}
          disabled={busy}
          testID="dpdp-export-button"
        >
          <Text style={sharedStyles.secondaryButtonText}>
            {exportingData ? t.exportingData : t.exportDataButton}
          </Text>
        </Pressable>

        {!confirmingDelete ? (
          <Pressable
            style={[sharedStyles.dangerOutlineButton, busy && sharedStyles.buttonDisabled]}
            onPress={() => setConfirmingDelete(true)}
            disabled={busy}
            testID="dpdp-delete-button"
          >
            <Text style={sharedStyles.dangerOutlineButtonText}>{t.deleteAccountButton}</Text>
          </Pressable>
        ) : (
          <View style={sharedStyles.warnBanner}>
            <Text style={styles.deletePromptText}>{t.deleteConfirmPrompt}</Text>
            <View style={sharedStyles.rowWrap}>
              <Pressable
                style={[sharedStyles.dangerButton, busy && sharedStyles.buttonDisabled]}
                onPress={() => {
                  setConfirmingDelete(false);
                  onRequestAccountDeletion();
                }}
                disabled={busy}
                testID="dpdp-confirm-delete-button"
              >
                <Text style={sharedStyles.primaryButtonText}>
                  {deletingAccount ? t.deletingAccount : t.confirmDeleteButton}
                </Text>
              </Pressable>
              <Pressable
                style={sharedStyles.secondaryButton}
                onPress={() => setConfirmingDelete(false)}
                disabled={busy}
              >
                <Text style={sharedStyles.secondaryButtonText}>{t.cancelLabel}</Text>
              </Pressable>
            </View>
          </View>
        )}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  topBar: {
    width: '100%',
    maxWidth: 680,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: 14,
  },
  brandBlock: {
    gap: 2,
  },
  brandTitle: {
    fontSize: 22,
    fontWeight: '800',
    color: COLORS.primary,
    letterSpacing: -0.3,
  },
  brandTagline: {
    fontSize: 13,
    color: COLORS.textSecondary,
  },
  footerHealth: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    paddingVertical: 10,
    paddingHorizontal: 12,
    marginTop: 4,
  },
  healthDot: {
    width: 7,
    height: 7,
    borderRadius: 4,
  },
  healthDotOk: {
    backgroundColor: COLORS.successText,
  },
  healthDotError: {
    backgroundColor: COLORS.danger,
  },
  healthDotChecking: {
    backgroundColor: COLORS.textMuted,
  },
  footerHealthText: {
    fontSize: 11,
    color: COLORS.textMuted,
  },
  footerHealthValue: {
    fontWeight: '600',
    color: COLORS.textSecondary,
  },
  tabBarWrapper: {
    width: '100%',
    backgroundColor: COLORS.surface,
    borderTopWidth: 1,
    borderTopColor: COLORS.border,
    alignItems: 'center',
    paddingVertical: 8,
    paddingHorizontal: 12,
  },
  tabBar: {
    width: '100%',
    maxWidth: 680,
    flexDirection: 'row',
    gap: 5,
  },
  tabItem: {
    flex: 1,
    paddingVertical: 9,
    paddingHorizontal: 4,
    borderRadius: 10,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: COLORS.bg,
  },
  tabItemActive: {
    backgroundColor: COLORS.primary,
  },
  tabContentRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 4,
  },
  tabLabel: {
    fontSize: 12,
    fontWeight: '600',
    color: COLORS.textSecondary,
  },
  tabLabelActive: {
    color: COLORS.white,
  },
  tabBadge: {
    minWidth: 18,
    height: 18,
    borderRadius: 9,
    backgroundColor: COLORS.accent,
    paddingHorizontal: 4,
    alignItems: 'center',
    justifyContent: 'center',
  },
  tabBadgeActive: {
    backgroundColor: COLORS.white,
  },
  tabBadgeText: {
    fontSize: 10,
    fontWeight: '700',
    color: COLORS.white,
  },
  tabBadgeTextActive: {
    color: COLORS.primary,
  },
  toastOverlay: {
    position: 'absolute',
    left: 16,
    right: 16,
    alignItems: 'center',
    zIndex: 50,
  },
  toastCard: {
    width: '100%',
    maxWidth: 680,
    borderRadius: 12,
    borderWidth: 1,
    paddingHorizontal: 14,
    paddingVertical: 12,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 10,
    shadowColor: '#0f172a',
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.12,
    shadowRadius: 10,
    elevation: 5,
  },
  toastSuccess: {
    backgroundColor: COLORS.successBg,
    borderColor: COLORS.successBorder,
  },
  toastError: {
    backgroundColor: COLORS.errorBg,
    borderColor: COLORS.errorBorder,
  },
  toastInfo: {
    backgroundColor: COLORS.accentSoft,
    borderColor: '#bae6fd',
  },
  toastText: {
    flex: 1,
    fontSize: 13,
    fontWeight: '600',
  },
  toastDismiss: {
    fontSize: 14,
    fontWeight: '700',
    paddingLeft: 4,
  },
  toastTextSuccess: {
    color: COLORS.successText,
  },
  toastTextError: {
    color: COLORS.errorText,
  },
  toastTextInfo: {
    color: COLORS.accent,
  },
  floatingCartWrapper: {
    width: '100%',
    backgroundColor: COLORS.bg,
    paddingHorizontal: 12,
    paddingTop: 6,
    paddingBottom: 6,
    alignItems: 'center',
    borderTopWidth: 1,
    borderTopColor: COLORS.border,
  },
  floatingCartBar: {
    width: '100%',
    maxWidth: 680,
    backgroundColor: COLORS.accent,
    borderRadius: 12,
    paddingVertical: 12,
    paddingHorizontal: 16,
  },
  floatingCartLeft: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 8,
    flexWrap: 'wrap',
  },
  floatingCartSummary: {
    color: COLORS.white,
    fontSize: 14,
    fontWeight: '700',
  },
  floatingCartAction: {
    color: COLORS.white,
    fontSize: 13,
    fontWeight: '600',
  },
  authCard: {
    width: '100%',
    maxWidth: 440,
    backgroundColor: COLORS.surface,
    borderRadius: 14,
    padding: 22,
    borderWidth: 1,
    borderColor: COLORS.border,
  },
  loginHeaderRow: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    justifyContent: 'space-between',
    gap: 10,
  },
  loginHeaderText: {
    flex: 1,
  },
  langPillGroup: {
    flexDirection: 'row',
    backgroundColor: COLORS.surfaceAlt,
    borderRadius: 999,
    borderWidth: 1,
    borderColor: COLORS.border,
    padding: 2,
  },
  langPillItem: {
    paddingHorizontal: 8,
    paddingVertical: 4,
    borderRadius: 999,
  },
  langPillItemActive: {
    backgroundColor: COLORS.primary,
  },
  langPillText: {
    fontSize: 11,
    fontWeight: '700',
    color: COLORS.textSecondary,
  },
  langPillTextActive: {
    color: COLORS.white,
  },
  inputReadOnly: {
    backgroundColor: COLORS.surfaceAlt,
    color: COLORS.textSecondary,
  },
  readOnlyField: {
    backgroundColor: COLORS.bg,
    borderRadius: 8,
    borderWidth: 1,
    borderColor: COLORS.border,
    padding: 12,
    marginBottom: 12,
  },
  readOnlyValue: {
    fontSize: 15,
    fontWeight: '600',
    color: COLORS.text,
  },
  checkboxRow: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: 10,
    marginBottom: 16,
  },
  checkboxBox: {
    width: 20,
    height: 20,
    borderRadius: 4,
    borderWidth: 1.5,
    borderColor: COLORS.textMuted,
    alignItems: 'center',
    justifyContent: 'center',
    marginTop: 2,
    backgroundColor: COLORS.surface,
  },
  checkboxBoxChecked: {
    backgroundColor: COLORS.primary,
    borderColor: COLORS.primary,
  },
  checkboxTick: {
    color: COLORS.white,
    fontSize: 13,
    fontWeight: '700',
  },
  checkboxLabel: {
    flex: 1,
    fontSize: 13,
    lineHeight: 18,
    color: '#334155',
  },
  otpSection: {
    marginTop: 4,
  },
  otpHeaderRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: 10,
    gap: 8,
  },
  devNoteBox: {
    backgroundColor: COLORS.warnBg,
    borderWidth: 1,
    borderColor: COLORS.warnBorder,
    borderRadius: 8,
    padding: 10,
    marginBottom: 14,
  },
  devNoteText: {
    fontSize: 12,
    color: COLORS.warnText,
  },
  otpCodeInput: {
    borderWidth: 1.5,
    borderColor: COLORS.accent,
    borderRadius: 10,
    paddingHorizontal: 14,
    paddingVertical: 14,
    fontSize: 26,
    fontWeight: '700',
    letterSpacing: 10,
    textAlign: 'center',
    color: COLORS.primary,
    backgroundColor: COLORS.accentSoft,
    marginBottom: 14,
  },
  inlineLink: {
    fontSize: 13,
    fontWeight: '600',
    color: COLORS.accent,
  },
  resendRow: {
    marginTop: 14,
    alignItems: 'center',
  },
  logoutButton: {
    marginTop: 10,
    backgroundColor: COLORS.surface,
    borderWidth: 1,
    borderColor: COLORS.borderStrong,
    paddingVertical: 12,
    paddingHorizontal: 16,
    borderRadius: 8,
    alignItems: 'center',
  },
  logoutButtonText: {
    color: COLORS.errorText,
    fontSize: 14,
    fontWeight: '600',
  },
  dpdpDesc: {
    marginBottom: 10,
  },
  dpdpResultText: {
    color: COLORS.successText,
    fontSize: 13,
    fontWeight: '600',
    marginBottom: 4,
  },
  dpdpActions: {
    gap: 10,
  },
  deletePromptText: {
    color: COLORS.warnText,
    fontSize: 13,
    marginBottom: 10,
  },
});
