import { Gender, LanguageCode } from '@pariseva/shared';

export interface LanguageOption {
  code: LanguageCode;
  nativeLabel: string;
  englishLabel: string;
}

export const SUPPORTED_LANGUAGES: readonly LanguageOption[] = [
  { code: 'en', nativeLabel: 'English', englishLabel: 'English' },
  { code: 'hi', nativeLabel: 'हिन्दी', englishLabel: 'Hindi' },
  { code: 'bn', nativeLabel: 'বাংলা', englishLabel: 'Bengali' },
];

export interface CustomerTranslations {
  appName: string;
  appTagline: string;
  stepBadge: string;
  backendHealth: string;
  changeLanguage: string;
  languageTitle: string;
  languageSubtitle: string;
  languageContinue: string;
  languageSaving: string;
  loginTitle: string;
  loginSubtitle: string;
  phoneLabel: string;
  phonePlaceholder: string;
  termsConsent: string;
  termsRequiredError: string;
  invalidPhoneError: string;
  sendOtp: string;
  sendingOtp: string;
  otpLabel: string;
  otpPlaceholder: string;
  otpSentTo: string;
  devOtpHint: string;
  verifyContinue: string;
  verifyingOtp: string;
  invalidOtpError: string;
  resendOtpIn: string;
  resendOtp: string;
  changePhone: string;
  profileBadge: string;
  greetingPrefix: string;
  greetingFallback: string;
  phoneFieldLabel: string;
  fullNameLabel: string;
  fullNamePlaceholder: string;
  emailLabel: string;
  emailPlaceholder: string;
  genderLabel: string;
  genderOptions: Record<Gender, string>;
  preferredLanguageLabel: string;
  saveProfile: string;
  savingProfile: string;
  profileSavedSuccess: string;
  fullNameRequiredError: string;
  invalidEmailError: string;
  logout: string;
  loggingOut: string;
  sessionExpiredError: string;
  genericError: string;
  loadingSession: string;
}

export const translations: Record<LanguageCode, CustomerTranslations> = {
  en: {
    appName: 'Pariseva',
    appTagline: 'Book trusted local home services.',
    stepBadge: 'Customer App · Step 1',
    backendHealth: 'API Health',
    changeLanguage: 'Change Language',
    languageTitle: 'Choose your language',
    languageSubtitle: 'Select your preferred language for Pariseva.',
    languageContinue: 'Continue',
    languageSaving: 'Saving...',
    loginTitle: 'Sign in with mobile OTP',
    loginSubtitle: 'Enter your 10-digit Indian mobile number to continue.',
    phoneLabel: 'Mobile Number',
    phonePlaceholder: '+91 9876543210',
    termsConsent:
      'I agree to the Pariseva Terms of Service and Privacy Policy (DPDP consent to process my account data).',
    termsRequiredError: 'Please accept the Terms & Privacy Policy before requesting an OTP.',
    invalidPhoneError:
      'Enter a valid 10-digit Indian mobile number (e.g. 9876543210 or +919876543210).',
    sendOtp: 'Send OTP',
    sendingOtp: 'Sending OTP...',
    otpLabel: '6-digit OTP',
    otpPlaceholder: '123456',
    otpSentTo: 'OTP sent to',
    devOtpHint: 'Dev mode: check the API server logs for your 6-digit OTP.',
    verifyContinue: 'Verify & Continue',
    verifyingOtp: 'Verifying...',
    invalidOtpError: 'Enter a valid 6-digit numeric OTP.',
    resendOtpIn: 'Resend OTP in',
    resendOtp: 'Resend OTP',
    changePhone: 'Edit mobile number',
    profileBadge: 'Home · Profile',
    greetingPrefix: 'Hello',
    greetingFallback: 'Customer',
    phoneFieldLabel: 'Registered Mobile',
    fullNameLabel: 'Full Name',
    fullNamePlaceholder: 'Enter your full name',
    emailLabel: 'Email (optional)',
    emailPlaceholder: 'you@example.com',
    genderLabel: 'Gender (optional)',
    genderOptions: {
      female: 'Female',
      male: 'Male',
      other: 'Other',
      prefer_not_to_say: 'Prefer not to say',
    },
    preferredLanguageLabel: 'Preferred Language',
    saveProfile: 'Save Profile',
    savingProfile: 'Saving...',
    profileSavedSuccess: 'Profile updated successfully.',
    fullNameRequiredError: 'Please enter your full name (up to 120 characters).',
    invalidEmailError: 'Enter a valid email address or leave it blank.',
    logout: 'Log out',
    loggingOut: 'Logging out...',
    sessionExpiredError: 'Your session expired. Please sign in again.',
    genericError: 'Something went wrong. Please try again.',
    loadingSession: 'Restoring your session...',
  },
  hi: {
    appName: 'Pariseva',
    appTagline: 'विश्वसनीय स्थानीय घरेलू सेवाएं बुक करें।',
    stepBadge: 'ग्राहक ऐप · चरण 1',
    backendHealth: 'API स्थिति',
    changeLanguage: 'भाषा बदलें',
    languageTitle: 'अपनी भाषा चुनें',
    languageSubtitle: 'परिसवा के लिए अपनी पसंदीदा भाषा चुनें।',
    languageContinue: 'आगे बढ़ें',
    languageSaving: 'सहेजा जा रहा है...',
    loginTitle: 'मोबाइल OTP से साइन इन करें',
    loginSubtitle: 'आगे बढ़ने के लिए अपना 10 अंकों का भारतीय मोबाइल नंबर दर्ज करें।',
    phoneLabel: 'मोबाइल नंबर',
    phonePlaceholder: '+91 9876543210',
    termsConsent:
      'मैं परिसवा की सेवा शर्तों और गोपनीयता नीति (खाता डेटा प्रोसेसिंग हेतु DPDP सहमति) से सहमत हूं।',
    termsRequiredError: 'OTP भेजने से पहले कृपया नियम और गोपनीयता नीति स्वीकार करें।',
    invalidPhoneError: 'मान्य 10 अंकों का भारतीय मोबाइल नंबर दर्ज करें (जैसे 9876543210)।',
    sendOtp: 'OTP भेजें',
    sendingOtp: 'OTP भेजा जा रहा है...',
    otpLabel: '6 अंकों का OTP',
    otpPlaceholder: '123456',
    otpSentTo: 'OTP भेजा गया:',
    devOtpHint: 'देव मोड: 6 अंकों के OTP के लिए API सर्वर लॉग देखें।',
    verifyContinue: 'सत्यापित करें और आगे बढ़ें',
    verifyingOtp: 'सत्यापित हो रहा है...',
    invalidOtpError: 'मान्य 6 अंकों का OTP दर्ज करें।',
    resendOtpIn: 'OTP पुनः भेजें:',
    resendOtp: 'OTP पुनः भेजें',
    changePhone: 'मोबाइल नंबर बदलें',
    profileBadge: 'होम · प्रोफ़ाइल',
    greetingPrefix: 'नमस्ते',
    greetingFallback: 'ग्राहक',
    phoneFieldLabel: 'पंजीकृत मोबाइल',
    fullNameLabel: 'पूरा नाम',
    fullNamePlaceholder: 'अपना पूरा नाम दर्ज करें',
    emailLabel: 'ईमेल (वैकल्पिक)',
    emailPlaceholder: 'you@example.com',
    genderLabel: 'लिंग (वैकल्पिक)',
    genderOptions: {
      female: 'महिला',
      male: 'पुरुष',
      other: 'अन्य',
      prefer_not_to_say: 'बताना नहीं चाहते',
    },
    preferredLanguageLabel: 'पसंदीदा भाषा',
    saveProfile: 'प्रोफ़ाइल सहेजें',
    savingProfile: 'सहेजा जा रहा है...',
    profileSavedSuccess: 'प्रोफ़ाइल सफलतापूर्वक अपडेट हो गई।',
    fullNameRequiredError: 'कृपया अपना पूरा नाम दर्ज करें (अधिकतम 120 अक्षर)।',
    invalidEmailError: 'मान्य ईमेल पता दर्ज करें या इसे खाली छोड़ दें।',
    logout: 'लॉग आउट',
    loggingOut: 'लॉग आउट हो रहा है...',
    sessionExpiredError: 'आपका सत्र समाप्त हो गया है। कृपया पुनः साइन इन करें।',
    genericError: 'कुछ गलत हो गया। कृपया पुनः प्रयास करें।',
    loadingSession: 'आपका सत्र लोड हो रहा है...',
  },
  bn: {
    appName: 'Pariseva',
    appTagline: 'বিশ্বস্ত স্থানীয় হোম সার্ভিস বুক করুন।',
    stepBadge: 'গ্রাহক অ্যাপ · ধাপ ১',
    backendHealth: 'API অবস্থা',
    changeLanguage: 'ভাষা পরিবর্তন করুন',
    languageTitle: 'আপনার ভাষা বেছে নিন',
    languageSubtitle: 'পরিষেবা ব্যবহারের জন্য আপনার পছন্দের ভাষা নির্বাচন করুন।',
    languageContinue: 'এগিয়ে যান',
    languageSaving: 'সংরক্ষণ হচ্ছে...',
    loginTitle: 'মোবাইল OTP দিয়ে সাইন ইন করুন',
    loginSubtitle: 'এগিয়ে যেতে আপনার ১০ সংখ্যার ভারতীয় মোবাইল নম্বর লিখুন।',
    phoneLabel: 'মোবাইল নম্বর',
    phonePlaceholder: '+91 9876543210',
    termsConsent:
      'আমি পরিষেবা-র শর্তাবলী এবং গোপনীয়তা নীতিতে (অ্যাকাউন্ট ডেটা প্রক্রিয়াকরণের জন্য DPDP সম্মতি) সম্মত।',
    termsRequiredError: 'OTP পাঠানোর আগে অনুগ্রহ করে শর্তাবলী ও গোপনীয়তা নীতি গ্রহণ করুন।',
    invalidPhoneError: 'সঠিক ১০ সংখ্যার ভারতীয় মোবাইল নম্বর লিখুন (যেমন 9876543210)।',
    sendOtp: 'OTP পাঠান',
    sendingOtp: 'OTP পাঠানো হচ্ছে...',
    otpLabel: '৬ সংখ্যার OTP',
    otpPlaceholder: '123456',
    otpSentTo: 'OTP পাঠানো হয়েছে:',
    devOtpHint: 'ডেভ মোড: ৬ সংখ্যার OTP-র জন্য API সার্ভার লগ দেখুন।',
    verifyContinue: 'যাচাই করুন ও এগিয়ে যান',
    verifyingOtp: 'যাচাই করা হচ্ছে...',
    invalidOtpError: 'সঠিক ৬ সংখ্যার OTP লিখুন।',
    resendOtpIn: 'আবার OTP পাঠান:',
    resendOtp: 'আবার OTP পাঠান',
    changePhone: 'মোবাইল নম্বর পরিবর্তন করুন',
    profileBadge: 'হোম · প্রোফাইল',
    greetingPrefix: 'নমস্কার',
    greetingFallback: 'গ্রাহক',
    phoneFieldLabel: 'নিবন্ধিত মোবাইল',
    fullNameLabel: 'পুরো নাম',
    fullNamePlaceholder: 'আপনার পুরো নাম লিখুন',
    emailLabel: 'ইমেল (ঐচ্ছিক)',
    emailPlaceholder: 'you@example.com',
    genderLabel: 'লিঙ্গ (ঐচ্ছিক)',
    genderOptions: {
      female: 'মহিলা',
      male: 'পুরুষ',
      other: 'অন্যান্য',
      prefer_not_to_say: 'বলতে চাই না',
    },
    preferredLanguageLabel: 'পছন্দের ভাষা',
    saveProfile: 'প্রোফাইল সংরক্ষণ করুন',
    savingProfile: 'সংরক্ষণ হচ্ছে...',
    profileSavedSuccess: 'প্রোফাইল সফলভাবে আপডেট হয়েছে।',
    fullNameRequiredError: 'অনুগ্রহ করে আপনার পুরো নাম লিখুন (সর্বোচ্চ ১২০ অক্ষর)।',
    invalidEmailError: 'সঠিক ইমেল ঠিকানা লিখুন অথবা খালি রাখুন।',
    logout: 'লগ আউট',
    loggingOut: 'লগ আউট হচ্ছে...',
    sessionExpiredError: 'আপনার সেশন শেষ হয়েছে। অনুগ্রহ করে আবার সাইন ইন করুন।',
    genericError: 'কিছু ভুল হয়েছে। অনুগ্রহ করে আবার চেষ্টা করুন।',
    loadingSession: 'আপনার সেশন পুনরুদ্ধার করা হচ্ছে...',
  },
};

/**
 * Returns the localized translation dictionary for the given language code.
 */
export function getTranslations(language: LanguageCode): CustomerTranslations {
  return translations[language];
}
