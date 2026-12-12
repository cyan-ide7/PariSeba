import { LanguageCode } from '@pariseva/shared';

export interface LanguageOption {
  code: LanguageCode;
  label: string;
  nativeLabel: string;
}

export const LANGUAGE_OPTIONS: readonly LanguageOption[] = [
  { code: 'en', label: 'English', nativeLabel: 'English' },
  { code: 'hi', label: 'Hindi', nativeLabel: 'हिन्दी' },
  { code: 'bn', label: 'Bengali', nativeLabel: 'বাংলা' },
] as const;

export interface PartnerTranslations {
  appBadge: string;
  appTitle: string;
  appSubtitle: string;
  healthLabel: string;
  refreshHealth: string;
  loadingSession: string;
  chooseLanguageTitle: string;
  chooseLanguageSubtitle: string;
  continueButton: string;
  languageLabel: string;
  loginTitle: string;
  loginSubtitle: string;
  phoneLabel: string;
  phonePlaceholder: string;
  termsConsent: string;
  sendOtpButton: string;
  sendingOtpButton: string;
  otpSentBanner: string;
  otpLabel: string;
  otpPlaceholder: string;
  verifyOtpButton: string;
  verifyingOtpButton: string;
  resendOtpButton: string;
  resendCooldownTemplate: string;
  changePhoneButton: string;
  invalidPhoneError: string;
  termsRequiredError: string;
  invalidOtpError: string;
  profileTitle: string;
  profileSubtitle: string;
  phoneFieldLabel: string;
  onboardingStatusLabel: string;
  onboardingStatusDraft: string;
  onboardingStatusSubmitted: string;
  onboardingStatusUnderReview: string;
  onboardingStatusApproved: string;
  onboardingStatusRejected: string;
  onboardingStatusActive: string;
  onboardingStatusSuspended: string;
  fullNameLabel: string;
  fullNamePlaceholder: string;
  emailLabel: string;
  emailPlaceholder: string;
  saveProfileButton: string;
  savingProfileButton: string;
  profileSavedMessage: string;
  changeLanguageButton: string;
  logoutButton: string;
  loggingOutButton: string;
  invalidNameError: string;
  invalidEmailError: string;
  sessionExpiredError: string;
  genericError: string;
}

export const TRANSLATIONS: Record<LanguageCode, PartnerTranslations> = {
  en: {
    appBadge: 'Partner App · Step 1',
    appTitle: 'Pariseva Partner',
    appSubtitle: 'Accept jobs, track progress, and view earnings.',
    healthLabel: 'Backend Health',
    refreshHealth: 'Refresh',
    loadingSession: 'Loading your partner session...',
    chooseLanguageTitle: 'Choose your preferred language',
    chooseLanguageSubtitle: 'You can change this anytime from your partner profile.',
    continueButton: 'Continue',
    languageLabel: 'Language',
    loginTitle: 'Partner OTP Sign In',
    loginSubtitle: 'Sign in or register with your 10-digit Indian mobile number.',
    phoneLabel: 'Mobile Number',
    phonePlaceholder: '9876543210 or +919876543210',
    termsConsent:
      'I agree to the Pariseva Partner Terms of Service, commission policy, and privacy terms.',
    sendOtpButton: 'Send OTP',
    sendingOtpButton: 'Sending OTP...',
    otpSentBanner: 'Enter the 6-digit OTP sent to {{phone}}',
    otpLabel: '6-Digit OTP',
    otpPlaceholder: 'Enter 6-digit OTP',
    verifyOtpButton: 'Verify & Continue',
    verifyingOtpButton: 'Verifying...',
    resendOtpButton: 'Resend OTP',
    resendCooldownTemplate: 'Resend OTP in {{seconds}}s',
    changePhoneButton: 'Change mobile number',
    invalidPhoneError:
      'Enter a valid 10-digit Indian mobile number (e.g. 9876543210 or +919876543210).',
    termsRequiredError: 'Please accept the partner terms & commission consent to continue.',
    invalidOtpError: 'Enter a valid 6-digit OTP code.',
    profileTitle: 'Partner Profile',
    profileSubtitle: 'Manage your partner account details and language preference.',
    phoneFieldLabel: 'Mobile Number',
    onboardingStatusLabel: 'Onboarding Status',
    onboardingStatusDraft: 'Draft — KYC opens in Step 3',
    onboardingStatusSubmitted: 'Submitted — Verification pending',
    onboardingStatusUnderReview: 'Under Review',
    onboardingStatusApproved: 'Approved',
    onboardingStatusRejected: 'Rejected — Action required',
    onboardingStatusActive: 'Active Partner',
    onboardingStatusSuspended: 'Suspended',
    fullNameLabel: 'Full Name',
    fullNamePlaceholder: 'Enter your full name',
    emailLabel: 'Email Address (Optional)',
    emailPlaceholder: 'partner@example.com',
    saveProfileButton: 'Save Profile',
    savingProfileButton: 'Saving...',
    profileSavedMessage: 'Profile updated successfully.',
    changeLanguageButton: 'Language Picker',
    logoutButton: 'Log out',
    loggingOutButton: 'Logging out...',
    invalidNameError: 'Full name is required (up to 120 characters).',
    invalidEmailError: 'Enter a valid email address or leave it blank.',
    sessionExpiredError: 'Your session has expired. Please sign in again.',
    genericError: 'Something went wrong. Please try again.',
  },
  hi: {
    appBadge: 'पार्टनर ऐप · चरण 1',
    appTitle: 'Pariseva Partner',
    appSubtitle: 'काम स्वीकार करें, प्रगति देखें और कमाई ट्रैक करें।',
    healthLabel: 'बैकएंड स्थिति',
    refreshHealth: 'रीफ़्रेश',
    loadingSession: 'आपका पार्टनर सत्र लोड हो रहा है...',
    chooseLanguageTitle: 'अपनी पसंदीदा भाषा चुनें',
    chooseLanguageSubtitle: 'आप इसे अपनी पार्टनर प्रोफ़ाइल से कभी भी बदल सकते हैं।',
    continueButton: 'आगे बढ़ें',
    languageLabel: 'भाषा',
    loginTitle: 'पार्टनर OTP लॉगिन',
    loginSubtitle: 'अपने 10-अंकीय भारतीय मोबाइल नंबर से साइन इन या रजिस्टर करें।',
    phoneLabel: 'मोबाइल नंबर',
    phonePlaceholder: '9876543210 या +919876543210',
    termsConsent: 'मैं Pariseva पार्टनर सेवा की शर्तों, कमीशन नीति और गोपनीयता शर्तों से सहमत हूँ।',
    sendOtpButton: 'OTP भेजें',
    sendingOtpButton: 'OTP भेजा जा रहा है...',
    otpSentBanner: '{{phone}} पर भेजा गया 6-अंकीय OTP दर्ज करें',
    otpLabel: '6-अंकीय OTP',
    otpPlaceholder: '6-अंकीय OTP दर्ज करें',
    verifyOtpButton: 'सत्यापित करें और आगे बढ़ें',
    verifyingOtpButton: 'सत्यापन हो रहा है...',
    resendOtpButton: 'OTP पुनः भेजें',
    resendCooldownTemplate: '{{seconds}} सेकंड में OTP पुनः भेजें',
    changePhoneButton: 'मोबाइल नंबर बदलें',
    invalidPhoneError: 'मान्य 10-अंकीय भारतीय मोबाइल नंबर दर्ज करें (जैसे 9876543210 या +919876543210)।',
    termsRequiredError: 'आगे बढ़ने के लिए कृपया पार्टनर शर्तों और कमीशन सहमति को स्वीकार करें।',
    invalidOtpError: 'मान्य 6-अंकीय OTP दर्ज करें।',
    profileTitle: 'पार्टनर प्रोफ़ाइल',
    profileSubtitle: 'अपने पार्टनर खाते का विवरण और भाषा प्राथमिकता प्रबंधित करें।',
    phoneFieldLabel: 'मोबाइल नंबर',
    onboardingStatusLabel: 'ऑनबोर्डिंग स्थिति',
    onboardingStatusDraft: 'ड्राफ्ट — KYC चरण 3 में खुलेगा',
    onboardingStatusSubmitted: 'सबमिट किया गया — सत्यापन लंबित',
    onboardingStatusUnderReview: 'समीक्षाधीन',
    onboardingStatusApproved: 'स्वीकृत',
    onboardingStatusRejected: 'अस्वीकृत — कार्रवाई आवश्यक',
    onboardingStatusActive: 'सक्रिय पार्टनर',
    onboardingStatusSuspended: 'निलंबित',
    fullNameLabel: 'पूरा नाम',
    fullNamePlaceholder: 'अपना पूरा नाम दर्ज करें',
    emailLabel: 'ईमेल पता (वैकल्पिक)',
    emailPlaceholder: 'partner@example.com',
    saveProfileButton: 'प्रोफ़ाइल सहेजें',
    savingProfileButton: 'सहेजा जा रहा है...',
    profileSavedMessage: 'प्रोफ़ाइल सफलतापूर्वक अपडेट हो गई।',
    changeLanguageButton: 'भाषा चुनें',
    logoutButton: 'लॉग आउट',
    loggingOutButton: 'लॉग आउट हो रहा है...',
    invalidNameError: 'पूरा नाम आवश्यक है (अधिकतम 120 अक्षर)।',
    invalidEmailError: 'मान्य ईमेल पता दर्ज करें या खाली छोड़ दें।',
    sessionExpiredError: 'आपका सत्र समाप्त हो गया है। कृपया पुनः साइन इन करें।',
    genericError: 'कुछ गलत हो गया। कृपया पुनः प्रयास करें।',
  },
  bn: {
    appBadge: 'পার্টনার অ্যাপ · ধাপ ১',
    appTitle: 'Pariseva Partner',
    appSubtitle: 'কাজ গ্রহণ করুন, অগ্রগতি দেখুন এবং আয় ট্র্যাক করুন।',
    healthLabel: 'ব্যাকএন্ড অবস্থা',
    refreshHealth: 'রিফ্রেশ',
    loadingSession: 'আপনার পার্টনার সেশন লোড হচ্ছে...',
    chooseLanguageTitle: 'আপনার পছন্দের ভাষা বেছে নিন',
    chooseLanguageSubtitle: 'আপনি আপনার পার্টনার প্রোফাইল থেকে যেকোনো সময় এটি পরিবর্তন করতে পারেন।',
    continueButton: 'এগিয়ে যান',
    languageLabel: 'ভাষা',
    loginTitle: 'পার্টনার OTP সাইন ইন',
    loginSubtitle: 'আপনার ১০-অঙ্কের ভারতীয় মোবাইল নম্বর দিয়ে সাইন ইন বা নিবন্ধন করুন।',
    phoneLabel: 'মোবাইল নম্বর',
    phonePlaceholder: '9876543210 অথবা +919876543210',
    termsConsent: 'আমি Pariseva পার্টনার পরিষেবার শর্তাবলী, কমিশন নীতি এবং গোপনীয়তার শর্তে সম্মত।',
    sendOtpButton: 'OTP পাঠান',
    sendingOtpButton: 'OTP পাঠানো হচ্ছে...',
    otpSentBanner: '{{phone}} নম্বরে পাঠানো ৬-অঙ্কের OTP লিখুন',
    otpLabel: '৬-অঙ্কের OTP',
    otpPlaceholder: '৬-অঙ্কের OTP লিখুন',
    verifyOtpButton: 'যাচাই করুন ও এগিয়ে যান',
    verifyingOtpButton: 'যাচাই করা হচ্ছে...',
    resendOtpButton: 'পুনরায় OTP পাঠান',
    resendCooldownTemplate: '{{seconds}} সেকেন্ড পর পুনরায় OTP পাঠান',
    changePhoneButton: 'মোবাইল নম্বর পরিবর্তন করুন',
    invalidPhoneError: 'সঠিক ১০-অঙ্কের ভারতীয় মোবাইল নম্বর দিন (যেমন 9876543210 বা +919876543210)।',
    termsRequiredError: 'এগিয়ে যেতে অনুগ্রহ করে পার্টনার শর্তাবলী ও কমিশন সম্মতি গ্রহণ করুন।',
    invalidOtpError: 'সঠিক ৬-অঙ্কের OTP কোড লিখুন।',
    profileTitle: 'পার্টনার প্রোফাইল',
    profileSubtitle: 'আপনার পার্টনার অ্যাকাউন্টের তথ্য এবং ভাষার পছন্দ পরিচালনা করুন।',
    phoneFieldLabel: 'মোবাইল নম্বর',
    onboardingStatusLabel: 'অনবোর্ডিং অবস্থা',
    onboardingStatusDraft: 'খসড়া — ধাপ ৩-এ KYC শুরু হবে',
    onboardingStatusSubmitted: 'জমা দেওয়া হয়েছে — যাচাই বাকি',
    onboardingStatusUnderReview: 'পর্যালোচনাধীন',
    onboardingStatusApproved: 'অনুমোদিত',
    onboardingStatusRejected: 'প্রত্যাখ্যাত — পদক্ষেপ প্রয়োজন',
    onboardingStatusActive: 'সক্রিয় পার্টনার',
    onboardingStatusSuspended: 'স্থগিত',
    fullNameLabel: 'পুরো নাম',
    fullNamePlaceholder: 'আপনার পুরো নাম লিখুন',
    emailLabel: 'ইমেল ঠিকানা (ঐচ্ছিক)',
    emailPlaceholder: 'partner@example.com',
    saveProfileButton: 'প্রোফাইল সংরক্ষণ করুন',
    savingProfileButton: 'সংরক্ষণ হচ্ছে...',
    profileSavedMessage: 'প্রোফাইল সফলভাবে আপডেট হয়েছে।',
    changeLanguageButton: 'ভাষা নির্বাচন',
    logoutButton: 'লগ আউট',
    loggingOutButton: 'লগ আউট হচ্ছে...',
    invalidNameError: 'পুরো নাম আবশ্যক (সর্বোচ্চ ১২০ অক্ষর)।',
    invalidEmailError: 'সঠিক ইমেল ঠিকানা লিখুন অথবা খালি রাখুন।',
    sessionExpiredError: 'আপনার সেশন মেয়াদোত্তীর্ণ হয়েছে। অনুগ্রহ করে আবার সাইন ইন করুন।',
    genericError: 'কিছু ভুল হয়েছে। অনুগ্রহ করে আবার চেষ্টা করুন।',
  },
};

export type TranslationKey = keyof PartnerTranslations;

export function getTranslations(language: LanguageCode): PartnerTranslations {
  return TRANSLATIONS[language];
}

export function formatTemplate(template: string, params: Record<string, string | number>): string {
  return Object.entries(params).reduce(
    (acc, [key, value]) => acc.replaceAll(`{{${key}}}`, String(value)),
    template,
  );
}
