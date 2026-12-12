import {
  formatHealthStatus,
  Gender,
  GenderSchema,
  HealthResponse,
  LanguageCode,
} from '@pariseva/shared';
import { ActivityIndicator, Pressable, StyleSheet, Text, TextInput, View } from 'react-native';
import { formatCooldown } from './helpers';
import { CustomerTranslations, SUPPORTED_LANGUAGES } from './i18n';

interface TopBarProps {
  t: CustomerTranslations;
  health: HealthResponse | null;
  healthError: string | null;
  onRefreshHealth: () => void;
  showChangeLanguage: boolean;
  onOpenLanguagePicker: () => void;
}

export function TopBar({
  t,
  health,
  healthError,
  onRefreshHealth,
  showChangeLanguage,
  onOpenLanguagePicker,
}: TopBarProps) {
  const statusText = formatHealthStatus(health, healthError);
  const pillStyle =
    statusText === 'OK'
      ? styles.healthOk
      : statusText === 'ERROR' || statusText === 'DEGRADED'
        ? styles.healthError
        : styles.healthChecking;

  return (
    <View style={styles.topBar}>
      <View style={styles.brandGroup}>
        <Text style={styles.brandTitle}>{t.appName}</Text>
        <Pressable style={[styles.healthPill, pillStyle]} onPress={onRefreshHealth}>
          <Text style={styles.healthPillLabel}>{t.backendHealth}: </Text>
          <Text style={styles.healthPillValue} testID="health-status">
            {statusText}
          </Text>
        </Pressable>
      </View>
      {showChangeLanguage ? (
        <Pressable
          style={styles.linkButton}
          onPress={onOpenLanguagePicker}
          testID="change-language-button"
        >
          <Text style={styles.linkButtonText}>{t.changeLanguage}</Text>
        </Pressable>
      ) : null}
    </View>
  );
}

interface LanguageChoiceViewProps {
  t: CustomerTranslations;
  selectedLanguage: LanguageCode;
  busy: boolean;
  error: string | null;
  onSelectLanguage: (language: LanguageCode) => void;
  onConfirm: () => void;
}

export function LanguageChoiceView({
  t,
  selectedLanguage,
  busy,
  error,
  onSelectLanguage,
  onConfirm,
}: LanguageChoiceViewProps) {
  return (
    <View style={styles.card}>
      <Text style={styles.badge}>{t.stepBadge}</Text>
      <Text style={styles.title}>{t.languageTitle}</Text>
      <Text style={styles.subtitle}>{t.languageSubtitle}</Text>

      <View style={styles.optionList}>
        {SUPPORTED_LANGUAGES.map((option) => {
          const isSelected = option.code === selectedLanguage;
          return (
            <Pressable
              key={option.code}
              style={[styles.languageOption, isSelected && styles.languageOptionSelected]}
              onPress={() => onSelectLanguage(option.code)}
              testID={`language-option-${option.code}`}
            >
              <View>
                <Text style={styles.languageNative}>{option.nativeLabel}</Text>
                <Text style={styles.languageEnglish}>{option.englishLabel}</Text>
              </View>
              <View style={[styles.radioCircle, isSelected && styles.radioCircleSelected]}>
                {isSelected ? <View style={styles.radioDot} /> : null}
              </View>
            </Pressable>
          );
        })}
      </View>

      {error ? <Text style={styles.errorBanner}>{error}</Text> : null}

      <Pressable
        style={[styles.primaryButton, busy && styles.buttonDisabled]}
        onPress={onConfirm}
        disabled={busy}
        testID="language-continue-button"
      >
        <Text style={styles.primaryButtonText}>{busy ? t.languageSaving : t.languageContinue}</Text>
      </Pressable>
    </View>
  );
}

interface OtpLoginViewProps {
  t: CustomerTranslations;
  phoneInput: string;
  normalizedPhone: string | null;
  termsAccepted: boolean;
  otpInput: string;
  otpSent: boolean;
  cooldownSeconds: number;
  busy: boolean;
  error: string | null;
  onChangePhoneInput: (value: string) => void;
  onToggleTerms: () => void;
  onChangeOtpInput: (value: string) => void;
  onRequestOtp: () => void;
  onVerifyOtp: () => void;
  onEditPhone: () => void;
}

export function OtpLoginView({
  t,
  phoneInput,
  normalizedPhone,
  termsAccepted,
  otpInput,
  otpSent,
  cooldownSeconds,
  busy,
  error,
  onChangePhoneInput,
  onToggleTerms,
  onChangeOtpInput,
  onRequestOtp,
  onVerifyOtp,
  onEditPhone,
}: OtpLoginViewProps) {
  return (
    <View style={styles.card}>
      <Text style={styles.badge}>{t.stepBadge}</Text>
      <Text style={styles.title}>{t.loginTitle}</Text>
      <Text style={styles.subtitle}>{t.loginSubtitle}</Text>

      <Text style={styles.fieldLabel}>{t.phoneLabel}</Text>
      <TextInput
        style={[styles.input, otpSent && styles.inputReadOnly]}
        value={phoneInput}
        onChangeText={onChangePhoneInput}
        placeholder={t.phonePlaceholder}
        placeholderTextColor="#94a3b8"
        keyboardType="phone-pad"
        editable={!otpSent && !busy}
        autoCapitalize="none"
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
          {error ? <Text style={styles.errorBanner}>{error}</Text> : null}
          <Pressable
            style={[styles.primaryButton, busy && styles.buttonDisabled]}
            onPress={onRequestOtp}
            disabled={busy}
            testID="send-otp-button"
          >
            {busy ? (
              <ActivityIndicator color="#ffffff" />
            ) : (
              <Text style={styles.primaryButtonText}>{t.sendOtp}</Text>
            )}
          </Pressable>
        </>
      ) : (
        <View style={styles.otpSection}>
          <View style={styles.otpHeaderRow}>
            <Text style={styles.metaText}>
              {t.otpSentTo} {normalizedPhone ?? phoneInput}
            </Text>
            <Pressable onPress={onEditPhone} disabled={busy}>
              <Text style={styles.inlineLink}>{t.changePhone}</Text>
            </Pressable>
          </View>

          <View style={styles.devNoteBox}>
            <Text style={styles.devNoteText}>{t.devOtpHint}</Text>
          </View>

          <Text style={styles.fieldLabel}>{t.otpLabel}</Text>
          <TextInput
            style={styles.input}
            value={otpInput}
            onChangeText={onChangeOtpInput}
            placeholder={t.otpPlaceholder}
            placeholderTextColor="#94a3b8"
            keyboardType="number-pad"
            maxLength={6}
            editable={!busy}
            testID="otp-input"
          />

          {error ? <Text style={styles.errorBanner}>{error}</Text> : null}

          <Pressable
            style={[styles.primaryButton, busy && styles.buttonDisabled]}
            onPress={onVerifyOtp}
            disabled={busy}
            testID="verify-otp-button"
          >
            {busy ? (
              <ActivityIndicator color="#ffffff" />
            ) : (
              <Text style={styles.primaryButtonText}>{t.verifyContinue}</Text>
            )}
          </Pressable>

          <View style={styles.resendRow}>
            {cooldownSeconds > 0 ? (
              <Text style={styles.metaText}>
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
  error: string | null;
  success: string | null;
  onChangeFullName: (value: string) => void;
  onChangeEmail: (value: string) => void;
  onSelectGender: (value: Gender | null) => void;
  onQuickSwitchLanguage: (language: LanguageCode) => void;
  onSaveProfile: () => void;
  onLogout: () => void;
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
  error,
  success,
  onChangeFullName,
  onChangeEmail,
  onSelectGender,
  onQuickSwitchLanguage,
  onSaveProfile,
  onLogout,
}: ProfileHomeViewProps) {
  const busy = savingProfile || loggingOut;

  return (
    <View style={styles.card}>
      <Text style={styles.badge}>{t.profileBadge}</Text>
      <Text style={styles.title}>
        {t.greetingPrefix}, {displayName}!
      </Text>
      <Text style={styles.subtitle}>{t.appTagline}</Text>

      <View style={styles.readOnlyField}>
        <Text style={styles.fieldLabel}>{t.phoneFieldLabel}</Text>
        <Text style={styles.readOnlyValue}>{phone || '—'}</Text>
      </View>

      <Text style={styles.fieldLabel}>{t.fullNameLabel}</Text>
      <TextInput
        style={styles.input}
        value={fullName}
        onChangeText={onChangeFullName}
        placeholder={t.fullNamePlaceholder}
        placeholderTextColor="#94a3b8"
        editable={!busy}
        testID="profile-fullname-input"
      />

      <Text style={styles.fieldLabel}>{t.emailLabel}</Text>
      <TextInput
        style={styles.input}
        value={email}
        onChangeText={onChangeEmail}
        placeholder={t.emailPlaceholder}
        placeholderTextColor="#94a3b8"
        keyboardType="email-address"
        autoCapitalize="none"
        editable={!busy}
        testID="profile-email-input"
      />

      <Text style={styles.fieldLabel}>{t.genderLabel}</Text>
      <View style={styles.chipRow}>
        {GenderSchema.options.map((option) => {
          const active = gender === option;
          return (
            <Pressable
              key={option}
              style={[styles.chip, active && styles.chipActive]}
              onPress={() => onSelectGender(active ? null : option)}
              disabled={busy}
              testID={`gender-option-${option}`}
            >
              <Text style={[styles.chipText, active && styles.chipTextActive]}>
                {t.genderOptions[option]}
              </Text>
            </Pressable>
          );
        })}
      </View>

      <Text style={styles.fieldLabel}>{t.preferredLanguageLabel}</Text>
      <View style={styles.chipRow}>
        {SUPPORTED_LANGUAGES.map((option) => {
          const active = language === option.code;
          return (
            <Pressable
              key={option.code}
              style={[styles.chip, active && styles.chipActive]}
              onPress={() => onQuickSwitchLanguage(option.code)}
              disabled={busy}
              testID={`profile-language-${option.code}`}
            >
              <Text style={[styles.chipText, active && styles.chipTextActive]}>
                {option.nativeLabel}
              </Text>
            </Pressable>
          );
        })}
      </View>

      {error ? <Text style={styles.errorBanner}>{error}</Text> : null}
      {success ? <Text style={styles.successBanner}>{success}</Text> : null}

      <Pressable
        style={[styles.primaryButton, busy && styles.buttonDisabled]}
        onPress={onSaveProfile}
        disabled={busy}
        testID="save-profile-button"
      >
        <Text style={styles.primaryButtonText}>
          {savingProfile ? t.savingProfile : t.saveProfile}
        </Text>
      </Pressable>

      <Pressable
        style={[styles.secondaryButton, busy && styles.buttonDisabled]}
        onPress={onLogout}
        disabled={busy}
        testID="logout-button"
      >
        <Text style={styles.secondaryButtonText}>{loggingOut ? t.loggingOut : t.logout}</Text>
      </Pressable>
    </View>
  );
}

const styles = StyleSheet.create({
  topBar: {
    width: '100%',
    maxWidth: 440,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: 14,
    gap: 8,
  },
  brandGroup: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    flexWrap: 'wrap',
  },
  brandTitle: {
    fontSize: 20,
    fontWeight: '700',
    color: '#0f172a',
  },
  healthPill: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 10,
    paddingVertical: 4,
    borderRadius: 999,
    borderWidth: 1,
  },
  healthOk: {
    backgroundColor: '#ecfdf5',
    borderColor: '#a7f3d0',
  },
  healthError: {
    backgroundColor: '#fef2f2',
    borderColor: '#fecaca',
  },
  healthChecking: {
    backgroundColor: '#f1f5f9',
    borderColor: '#cbd5e1',
  },
  healthPillLabel: {
    fontSize: 11,
    color: '#475569',
    fontWeight: '600',
  },
  healthPillValue: {
    fontSize: 11,
    color: '#0f172a',
    fontWeight: '700',
  },
  linkButton: {
    paddingHorizontal: 10,
    paddingVertical: 6,
    borderRadius: 8,
    backgroundColor: '#e2e8f0',
  },
  linkButtonText: {
    fontSize: 12,
    fontWeight: '600',
    color: '#0f172a',
  },
  card: {
    width: '100%',
    maxWidth: 440,
    backgroundColor: '#ffffff',
    borderRadius: 14,
    padding: 22,
    borderWidth: 1,
    borderColor: '#e2e8f0',
  },
  badge: {
    alignSelf: 'flex-start',
    backgroundColor: '#e0f2fe',
    color: '#0369a1',
    fontSize: 12,
    fontWeight: '600',
    paddingHorizontal: 10,
    paddingVertical: 4,
    borderRadius: 999,
    marginBottom: 12,
  },
  title: {
    fontSize: 22,
    fontWeight: '700',
    color: '#0f172a',
    marginBottom: 6,
  },
  subtitle: {
    fontSize: 14,
    color: '#475569',
    marginBottom: 18,
  },
  optionList: {
    gap: 10,
    marginBottom: 18,
  },
  languageOption: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    padding: 14,
    borderRadius: 10,
    borderWidth: 1,
    borderColor: '#cbd5e1',
    backgroundColor: '#f8fafc',
  },
  languageOptionSelected: {
    borderColor: '#0369a1',
    backgroundColor: '#f0f9ff',
  },
  languageNative: {
    fontSize: 16,
    fontWeight: '700',
    color: '#0f172a',
  },
  languageEnglish: {
    fontSize: 12,
    color: '#475569',
    marginTop: 2,
  },
  radioCircle: {
    width: 20,
    height: 20,
    borderRadius: 10,
    borderWidth: 2,
    borderColor: '#94a3b8',
    alignItems: 'center',
    justifyContent: 'center',
  },
  radioCircleSelected: {
    borderColor: '#0369a1',
  },
  radioDot: {
    width: 10,
    height: 10,
    borderRadius: 5,
    backgroundColor: '#0369a1',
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
    borderRadius: 8,
    paddingHorizontal: 12,
    paddingVertical: 10,
    fontSize: 15,
    color: '#0f172a',
    backgroundColor: '#ffffff',
    marginBottom: 14,
  },
  inputReadOnly: {
    backgroundColor: '#f1f5f9',
    color: '#475569',
  },
  readOnlyField: {
    backgroundColor: '#f8fafc',
    borderRadius: 8,
    borderWidth: 1,
    borderColor: '#e2e8f0',
    padding: 12,
    marginBottom: 14,
  },
  readOnlyValue: {
    fontSize: 15,
    fontWeight: '600',
    color: '#0f172a',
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
    borderColor: '#64748b',
    alignItems: 'center',
    justifyContent: 'center',
    marginTop: 2,
    backgroundColor: '#ffffff',
  },
  checkboxBoxChecked: {
    backgroundColor: '#0f172a',
    borderColor: '#0f172a',
  },
  checkboxTick: {
    color: '#ffffff',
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
    backgroundColor: '#fefce8',
    borderWidth: 1,
    borderColor: '#fde047',
    borderRadius: 8,
    padding: 10,
    marginBottom: 14,
  },
  devNoteText: {
    fontSize: 12,
    color: '#854d0e',
  },
  metaText: {
    fontSize: 13,
    color: '#475569',
  },
  inlineLink: {
    fontSize: 13,
    fontWeight: '600',
    color: '#0369a1',
  },
  resendRow: {
    marginTop: 14,
    alignItems: 'center',
  },
  chipRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 8,
    marginBottom: 16,
  },
  chip: {
    paddingHorizontal: 12,
    paddingVertical: 7,
    borderRadius: 999,
    borderWidth: 1,
    borderColor: '#cbd5e1',
    backgroundColor: '#f8fafc',
  },
  chipActive: {
    backgroundColor: '#0f172a',
    borderColor: '#0f172a',
  },
  chipText: {
    fontSize: 13,
    fontWeight: '500',
    color: '#334155',
  },
  chipTextActive: {
    color: '#ffffff',
  },
  errorBanner: {
    backgroundColor: '#fef2f2',
    borderWidth: 1,
    borderColor: '#fecaca',
    color: '#991b1b',
    fontSize: 13,
    padding: 10,
    borderRadius: 8,
    marginBottom: 14,
  },
  successBanner: {
    backgroundColor: '#ecfdf5',
    borderWidth: 1,
    borderColor: '#a7f3d0',
    color: '#065f46',
    fontSize: 13,
    padding: 10,
    borderRadius: 8,
    marginBottom: 14,
  },
  primaryButton: {
    backgroundColor: '#0f172a',
    paddingVertical: 13,
    paddingHorizontal: 16,
    borderRadius: 8,
    alignItems: 'center',
  },
  primaryButtonText: {
    color: '#ffffff',
    fontSize: 15,
    fontWeight: '600',
  },
  secondaryButton: {
    marginTop: 10,
    backgroundColor: '#ffffff',
    borderWidth: 1,
    borderColor: '#cbd5e1',
    paddingVertical: 12,
    paddingHorizontal: 16,
    borderRadius: 8,
    alignItems: 'center',
  },
  secondaryButtonText: {
    color: '#991b1b',
    fontSize: 14,
    fontWeight: '600',
  },
  buttonDisabled: {
    opacity: 0.6,
  },
});
