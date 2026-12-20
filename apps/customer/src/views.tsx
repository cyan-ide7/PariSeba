import {
  DataRequest,
  formatHealthStatus,
  Gender,
  GenderSchema,
  HealthResponse,
  LanguageCode,
} from '@pariseva/shared';
import { useEffect, useState } from 'react';
import { Pressable, StyleSheet, Text, TextInput, View } from 'react-native';
import { ParisevaIcon, ParisevaIconName } from './components/ParisevaIcon';
import { ActionButton, SectionHeader, StatusPill } from './components/UiKit';
import { CustomerTab, formatCooldown, formatPaise, ToastMessage } from './helpers';
import { CustomerTranslations, SUPPORTED_LANGUAGES } from './i18n';
import { useResponsiveLayout } from './responsive';
import { CARD_SHADOW, COLORS, ELEVATED_SHADOW, sharedStyles } from './theme';

interface TopBarProps {
  t: CustomerTranslations;
  topInset?: number;
}

export function TopBar({ t, topInset = 0 }: TopBarProps) {
  const layout = useResponsiveLayout();
  return (
    <View style={[styles.topBarShell, { paddingTop: topInset + 10 }]}>
      <View
        style={[
          styles.topBar,
          { maxWidth: layout.contentMaxWidth, paddingHorizontal: layout.horizontalPadding },
        ]}
      >
        <View style={styles.brandRow}>
          <View style={styles.brandMark}>
            <ParisevaIcon name="hdr-category" size={20} />
          </View>
          <View style={styles.brandBlock}>
            <Text style={[styles.brandTitle, layout.isCompact && styles.brandTitleCompact]}>
              {t.appName}
            </Text>
            <Text style={styles.brandTagline} numberOfLines={2}>
              {t.appTagline}
            </Text>
          </View>
        </View>
        {!layout.isCompact ? (
          <View style={styles.topBarRightRow}>
            <StatusPill label={t.stepBadge} tone="accent" />
            <View style={styles.headerNotifChip}>
              <ParisevaIcon name="hdr-notification" size={18} color="#FFFFFF" />
            </View>
          </View>
        ) : (
          <View style={styles.headerNotifChip}>
            <ParisevaIcon name="hdr-notification" size={18} color="#FFFFFF" />
          </View>
        )}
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
    <Pressable
      style={({ pressed }) => [styles.footerHealth, pressed && styles.pressedFade]}
      onPress={onRefreshHealth}
    >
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
  bottomInset?: number;
  onSelectTab: (tab: CustomerTab) => void;
}

export function BottomTabBar({
  t,
  activeTab,
  cartItemCount = 0,
  bottomInset = 0,
  onSelectTab,
}: BottomTabBarProps) {
  const layout = useResponsiveLayout();
  const tabs: ReadonlyArray<{
    id: CustomerTab;
    label: string;
    icon: ParisevaIconName;
    activeIcon: ParisevaIconName;
    badge?: number;
  }> = [
    { id: 'home', label: t.tabHome, icon: 'nav-home-white', activeIcon: 'nav-home-active' },
    {
      id: 'cart',
      label: t.tabCart,
      icon: 'cust-cart-white',
      activeIcon: 'cust-cart-active',
      badge: cartItemCount > 0 ? cartItemCount : undefined,
    },
    {
      id: 'bookings',
      label: t.tabBookings,
      icon: 'nav-history-white',
      activeIcon: 'nav-history-active',
    },
    {
      id: 'support',
      label: t.tabSupport,
      icon: 'cust-support-white',
      activeIcon: 'cust-support-active',
    },
    {
      id: 'profile',
      label: t.tabProfile,
      icon: 'nav-profile-white',
      activeIcon: 'nav-profile-active',
    },
  ];

  // Reserve clear space above phone gesture bar / 3-button home navigation bar
  const reservedBottomPadding = Math.max(bottomInset, 14) + 6;

  return (
    <View
      style={[
        styles.tabBarWrapper,
        {
          paddingHorizontal: layout.isCompact ? 6 : 12,
          paddingBottom: reservedBottomPadding,
        },
      ]}
    >
      <View style={[styles.tabBar, { maxWidth: layout.contentMaxWidth }]}>
        {tabs.map((tab) => {
          const active = activeTab === tab.id;
          return (
            <Pressable
              key={tab.id}
              style={({ pressed }) => [
                styles.tabItem,
                layout.isCompact && styles.tabItemCompact,
                active && styles.tabItemActive,
                pressed && !active && styles.pressedFade,
              ]}
              onPress={() => onSelectTab(tab.id)}
              testID={`tab-${tab.id}`}
            >
              <View style={styles.tabIconWrap}>
                <ParisevaIcon name={active ? tab.activeIcon : tab.icon} size={20} />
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
              <Text
                style={[
                  styles.tabLabel,
                  layout.isCompact && styles.tabLabelCompact,
                  active && styles.tabLabelActive,
                ]}
                numberOfLines={2}
              >
                {tab.label}
              </Text>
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
  const layout = useResponsiveLayout();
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
        style={[styles.toastCard, containerTone, { maxWidth: layout.contentMaxWidth }]}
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

export interface InAppOtpNotice {
  phone: string;
  otp: string;
}

interface InAppOtpPopupProps {
  notice: InAppOtpNotice | null;
  onFillOtp: (otp: string) => void;
  onDismiss: () => void;
}

/**
 * Floating heads-up notification popup displaying the server's test OTP inside the app.
 */
export function InAppOtpPopup({ notice, onFillOtp, onDismiss }: InAppOtpPopupProps) {
  const layout = useResponsiveLayout();
  if (!notice) {
    return null;
  }

  return (
    <View style={styles.otpPopupOverlay} pointerEvents="box-none">
      <View
        style={[styles.otpPopupCard, { maxWidth: layout.contentMaxWidth }]}
        accessibilityRole="alert"
        testID="in-app-otp-popup"
      >
        <View style={styles.otpPopupMainRow}>
          <View style={styles.otpPopupIconBox}>
            <ParisevaIcon name="hdr-notification" size={18} color={COLORS.white} />
          </View>
          <View style={styles.otpPopupTextCol}>
            <Text style={styles.otpPopupTitle}>Test OTP Notification</Text>
            <Text style={styles.otpPopupBody}>
              OTP for {notice.phone}: <Text style={styles.otpPopupCode}>{notice.otp}</Text>
            </Text>
          </View>
          <Pressable
            style={({ pressed }) => [styles.otpPopupFillBtn, pressed && styles.pressedFade]}
            onPress={() => onFillOtp(notice.otp)}
            testID="in-app-otp-fill-button"
          >
            <Text style={styles.otpPopupFillText}>Fill OTP</Text>
          </Pressable>
          <Pressable
            onPress={onDismiss}
            hitSlop={8}
            style={styles.otpPopupCloseBtn}
            testID="in-app-otp-dismiss-button"
          >
            <Text style={styles.otpPopupCloseText}>✕</Text>
          </Pressable>
        </View>
      </View>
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
  const layout = useResponsiveLayout();
  const itemLabel = itemCount === 1 ? t.cartItemSingular : t.cartItemPlural;
  return (
    <View style={[styles.floatingCartWrapper, { paddingHorizontal: layout.horizontalPadding }]}>
      <Pressable
        style={({ pressed }) => [
          styles.floatingCartBar,
          { maxWidth: layout.contentMaxWidth },
          pressed && styles.pressedScale,
        ]}
        onPress={onOpenCart}
        testID="floating-cart-bar"
      >
        <View style={styles.floatingCartLeft}>
          <View style={styles.floatingCartInfoRow}>
            <View style={styles.floatingCartIconBox}>
              <ParisevaIcon name="cust-cart-white" size={18} />
            </View>
            <View style={styles.floatingCartTextCol}>
              <Text style={styles.floatingCartSummary}>
                {itemCount} {itemLabel} · {formatPaise(subtotalPaise)}
              </Text>
              <Text style={styles.floatingCartSub}>{t.payAfterServiceNote}</Text>
            </View>
          </View>
          <View style={styles.floatingCartCtaPill}>
            <Text style={styles.floatingCartAction}>{t.viewCartPickSlot} →</Text>
          </View>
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
  hideDevOtpHint?: boolean;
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
  hideDevOtpHint = false,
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
        <View style={[styles.loginHeaderText, styles.loginTitleRow]}>
          <View style={styles.loginShieldChip}>
            <ParisevaIcon name="ui-shield-otp" size={18} />
          </View>
          <Text style={[sharedStyles.title, styles.loginTitleNoMargin]}>{t.loginTitle}</Text>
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
          <ActionButton
            label={t.sendOtp}
            busyLabel={t.sendingOtp}
            busy={busy}
            onPress={onRequestOtp}
            variant="primary"
            testID="send-otp-button"
          />
        </>
      ) : (
        <View style={styles.otpSection}>
          <View style={styles.otpHeaderRow}>
            <Text style={[sharedStyles.metaText, styles.otpSentText]}>
              {t.otpSentTo} {normalizedPhone ?? phoneInput}
            </Text>
            <Pressable onPress={onEditPhone} disabled={busy} testID="edit-phone-button">
              <Text style={styles.inlineLink}>{t.changePhone}</Text>
            </Pressable>
          </View>

          {!hideDevOtpHint ? (
            <View style={styles.devNoteBox}>
              <Text style={styles.devNoteText}>{t.devOtpHint}</Text>
            </View>
          ) : null}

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

          <ActionButton
            label={t.verifyContinue}
            busyLabel={t.verifyingOtp}
            busy={busy}
            onPress={onVerifyOtp}
            variant="primary"
            testID="verify-otp-button"
          />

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

      <ActionButton
        label={t.welcomeContinue}
        busy={busy}
        onPress={onSubmit}
        variant="primary"
        testID="welcome-continue-button"
      />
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
  const layout = useResponsiveLayout();
  const busy = savingProfile || loggingOut || exportingData || deletingAccount;

  const accountSection = (
    <View
      style={[
        sharedStyles.card,
        { padding: layout.cardPadding },
        layout.isSplitPane && styles.splitPanePrimary,
      ]}
    >
      <SectionHeader title={`${t.greetingPrefix}, ${displayName}!`} subtitle={t.appTagline} />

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

      <ActionButton
        label={t.saveProfile}
        busyLabel={t.savingProfile}
        busy={savingProfile}
        disabled={busy}
        onPress={onSaveProfile}
        variant="primary"
        testID="save-profile-button"
      />

      <ActionButton
        label={t.logout}
        busyLabel={t.loggingOut}
        busy={loggingOut}
        disabled={busy}
        onPress={onLogout}
        variant="dangerOutline"
        style={styles.logoutSpacer}
        testID="logout-button"
      />
    </View>
  );

  const preferencesSection = (
    <View
      style={[
        sharedStyles.card,
        { padding: layout.cardPadding },
        layout.isSplitPane && styles.splitPaneSecondary,
      ]}
    >
      <SectionHeader title={t.changeLanguage} subtitle={t.preferredLanguageLabel} />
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
        <ActionButton
          label={t.exportDataButton}
          busyLabel={t.exportingData}
          busy={exportingData}
          disabled={busy}
          onPress={onRequestDataExport}
          variant="secondary"
          testID="dpdp-export-button"
        />

        {!confirmingDelete ? (
          <ActionButton
            label={t.deleteAccountButton}
            disabled={busy}
            onPress={() => setConfirmingDelete(true)}
            variant="dangerOutline"
            testID="dpdp-delete-button"
          />
        ) : (
          <View style={sharedStyles.warnBanner}>
            <Text style={styles.deletePromptText}>{t.deleteConfirmPrompt}</Text>
            <View style={sharedStyles.rowWrap}>
              <ActionButton
                label={t.confirmDeleteButton}
                busyLabel={t.deletingAccount}
                busy={deletingAccount}
                disabled={busy}
                compact
                variant="danger"
                onPress={() => {
                  setConfirmingDelete(false);
                  onRequestAccountDeletion();
                }}
                testID="dpdp-confirm-delete-button"
              />
              <ActionButton
                label={t.cancelLabel}
                disabled={busy}
                compact
                variant="secondary"
                onPress={() => setConfirmingDelete(false)}
              />
            </View>
          </View>
        )}
      </View>
    </View>
  );

  return (
    <View
      style={[
        styles.profileContainer,
        { maxWidth: layout.contentMaxWidth },
        layout.isSplitPane && styles.splitPaneRow,
      ]}
    >
      {accountSection}
      {preferencesSection}
    </View>
  );
}

const styles = StyleSheet.create({
  topBarShell: {
    width: '100%',
    backgroundColor: COLORS.primary,
    paddingBottom: 14,
    alignItems: 'center',
  },
  topBar: {
    width: '100%',
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 10,
  },
  topBarRightRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  headerNotifChip: {
    width: 36,
    height: 36,
    borderRadius: 12,
    backgroundColor: COLORS.primarySoft,
    alignItems: 'center',
    justifyContent: 'center',
  },
  brandRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    flex: 1,
    minWidth: 0,
  },
  brandMark: {
    width: 40,
    height: 40,
    borderRadius: 13,
    backgroundColor: COLORS.accent,
    alignItems: 'center',
    justifyContent: 'center',
    flexShrink: 0,
  },
  brandBlock: {
    flex: 1,
    minWidth: 0,
    gap: 1,
  },
  brandTitle: {
    fontSize: 21,
    fontWeight: '800',
    color: COLORS.white,
    letterSpacing: -0.4,
  },
  brandTitleCompact: {
    fontSize: 19,
  },
  brandTagline: {
    fontSize: 12,
    color: '#A4ACB6',
  },
  pressedFade: {
    opacity: 0.72,
  },
  pressedScale: {
    opacity: 0.94,
    transform: [{ scale: 0.99 }],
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
    backgroundColor: COLORS.primary,
    borderTopLeftRadius: 22,
    borderTopRightRadius: 22,
    borderTopWidth: 1,
    borderTopColor: COLORS.primarySoft,
    alignItems: 'center',
    paddingTop: 10,
    paddingBottom: 16,
    ...ELEVATED_SHADOW,
  },
  tabBar: {
    width: '100%',
    flexDirection: 'row',
    gap: 4,
  },
  tabItem: {
    flex: 1,
    minWidth: 0,
    minHeight: 48,
    paddingVertical: 6,
    paddingHorizontal: 3,
    borderRadius: 14,
    alignItems: 'center',
    justifyContent: 'center',
    gap: 3,
    backgroundColor: 'transparent',
  },
  tabItemCompact: {
    paddingVertical: 6,
    paddingHorizontal: 2,
  },
  tabItemActive: {
    backgroundColor: COLORS.primarySoft,
  },
  tabIconWrap: {
    position: 'relative',
    alignItems: 'center',
    justifyContent: 'center',
    width: 32,
    height: 24,
  },
  tabLabel: {
    fontSize: 11,
    lineHeight: 13,
    fontWeight: '600',
    color: '#A4ACB6',
    textAlign: 'center',
    maxWidth: '100%',
  },
  tabLabelCompact: {
    fontSize: 10,
    lineHeight: 12,
  },
  tabLabelActive: {
    color: COLORS.white,
    fontWeight: '700',
  },
  tabBadge: {
    position: 'absolute',
    top: -4,
    right: -6,
    minWidth: 16,
    height: 16,
    borderRadius: 8,
    backgroundColor: COLORS.accent,
    paddingHorizontal: 4,
    alignItems: 'center',
    justifyContent: 'center',
  },
  tabBadgeActive: {
    backgroundColor: COLORS.white,
  },
  tabBadgeText: {
    fontSize: 9,
    fontWeight: '800',
    color: COLORS.white,
  },
  tabBadgeTextActive: {
    color: COLORS.accentDark,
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
    borderRadius: 12,
    borderWidth: 1,
    paddingHorizontal: 14,
    paddingVertical: 12,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 10,
    ...ELEVATED_SHADOW,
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
    borderColor: '#FFD4BC',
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
    color: COLORS.accentDark,
  },
  otpPopupOverlay: {
    width: '100%',
    paddingTop: 10,
    paddingHorizontal: 14,
    paddingBottom: 2,
    alignItems: 'center',
  },
  otpPopupCard: {
    width: '100%',
    backgroundColor: COLORS.primary,
    borderRadius: 16,
    borderWidth: 1.5,
    borderColor: COLORS.accent,
    paddingHorizontal: 14,
    paddingVertical: 12,
    ...ELEVATED_SHADOW,
  },
  otpPopupMainRow: {
    flexDirection: 'row',
    alignItems: 'center',
    flexWrap: 'wrap',
    gap: 10,
  },
  otpPopupIconBox: {
    width: 34,
    height: 34,
    borderRadius: 10,
    backgroundColor: COLORS.accent,
    alignItems: 'center',
    justifyContent: 'center',
    flexShrink: 0,
  },
  otpPopupTextCol: {
    flex: 1,
    minWidth: 150,
  },
  otpPopupTitle: {
    fontSize: 12,
    fontWeight: '700',
    color: '#FFB188',
    textTransform: 'uppercase',
    letterSpacing: 0.4,
  },
  otpPopupBody: {
    fontSize: 13,
    color: COLORS.white,
    marginTop: 2,
  },
  otpPopupCode: {
    fontSize: 16,
    fontWeight: '800',
    color: COLORS.white,
    letterSpacing: 2,
  },
  otpPopupFillBtn: {
    backgroundColor: COLORS.accent,
    borderRadius: 10,
    paddingHorizontal: 12,
    paddingVertical: 8,
    flexShrink: 0,
  },
  otpPopupFillText: {
    fontSize: 12,
    fontWeight: '700',
    color: COLORS.white,
  },
  otpPopupCloseBtn: {
    padding: 4,
    flexShrink: 0,
  },
  otpPopupCloseText: {
    fontSize: 15,
    fontWeight: '700',
    color: '#A4ACB6',
  },
  floatingCartWrapper: {
    width: '100%',
    backgroundColor: COLORS.bg,
    paddingTop: 8,
    paddingBottom: 8,
    alignItems: 'center',
    borderTopWidth: 1,
    borderTopColor: COLORS.border,
  },
  floatingCartBar: {
    width: '100%',
    backgroundColor: COLORS.primary,
    borderRadius: 16,
    paddingVertical: 11,
    paddingHorizontal: 14,
    ...ELEVATED_SHADOW,
  },
  floatingCartLeft: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 10,
    flexWrap: 'wrap',
  },
  floatingCartInfoRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    flex: 1,
    minWidth: 160,
  },
  floatingCartTextCol: {
    flex: 1,
    minWidth: 0,
  },
  floatingCartIconBox: {
    width: 34,
    height: 34,
    borderRadius: 10,
    backgroundColor: COLORS.primarySoft,
    alignItems: 'center',
    justifyContent: 'center',
    flexShrink: 0,
  },
  floatingCartSummary: {
    color: COLORS.white,
    fontSize: 15,
    fontWeight: '800',
  },
  floatingCartSub: {
    color: '#A4ACB6',
    fontSize: 11,
    marginTop: 1,
  },
  floatingCartCtaPill: {
    backgroundColor: COLORS.accent,
    paddingHorizontal: 13,
    paddingVertical: 9,
    borderRadius: 11,
    flexShrink: 0,
  },
  floatingCartAction: {
    color: COLORS.white,
    fontSize: 12,
    fontWeight: '700',
  },
  authCard: {
    width: '100%',
    maxWidth: 440,
    backgroundColor: COLORS.surface,
    borderRadius: 20,
    padding: 22,
    borderWidth: 1,
    borderColor: COLORS.border,
    ...CARD_SHADOW,
  },
  loginTitleRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  loginShieldChip: {
    width: 32,
    height: 32,
    borderRadius: 10,
    backgroundColor: COLORS.accentSoft,
    alignItems: 'center',
    justifyContent: 'center',
  },
  loginTitleNoMargin: {
    marginBottom: 0,
    flex: 1,
    flexShrink: 1,
  },
  loginHeaderRow: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    justifyContent: 'space-between',
    flexWrap: 'wrap',
    gap: 10,
    marginBottom: 4,
  },
  loginHeaderText: {
    flex: 1,
    minWidth: 160,
  },
  langPillGroup: {
    flexDirection: 'row',
    backgroundColor: COLORS.surfaceAlt,
    borderRadius: 999,
    borderWidth: 1,
    borderColor: COLORS.border,
    padding: 2,
    flexShrink: 0,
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
    borderRadius: 10,
    borderWidth: 1,
    borderColor: COLORS.border,
    padding: 12,
    marginBottom: 12,
  },
  readOnlyValue: {
    fontSize: 15,
    fontWeight: '700',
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
    borderRadius: 5,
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
    flexWrap: 'wrap',
    marginBottom: 10,
    gap: 8,
  },
  otpSentText: {
    flex: 1,
    minWidth: 160,
  },
  devNoteBox: {
    backgroundColor: COLORS.warnBg,
    borderWidth: 1,
    borderColor: COLORS.warnBorder,
    borderRadius: 10,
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
    borderRadius: 12,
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
    fontWeight: '700',
    color: COLORS.accent,
  },
  resendRow: {
    marginTop: 14,
    alignItems: 'center',
  },
  profileContainer: {
    width: '100%',
    alignItems: 'center',
  },
  splitPaneRow: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: 16,
  },
  splitPanePrimary: {
    flex: 1.2,
  },
  splitPaneSecondary: {
    flex: 1,
  },
  logoutSpacer: {
    marginTop: 10,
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
