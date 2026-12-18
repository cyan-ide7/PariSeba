import { LanguageCode } from '@pariseva/shared';

export interface LanguageOption {
  code: LanguageCode;
  label: string;
  nativeLabel: string;
  shortLabel: string;
}

export const LANGUAGE_OPTIONS: readonly LanguageOption[] = [
  { code: 'en', label: 'English', nativeLabel: 'English', shortLabel: 'EN' },
  { code: 'hi', label: 'Hindi', nativeLabel: 'हिन्दी', shortLabel: 'हि' },
  { code: 'bn', label: 'Bengali', nativeLabel: 'বাংলা', shortLabel: 'বাং' },
] as const;

export interface PartnerTranslations {
  appBadge: string;
  appTitle: string;
  appSubtitle: string;
  healthLabel: string;
  footerHealthPrefix: string;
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
  editPhoneButton: string;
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

  // Navigation Tabs & KYC Banner
  tabJobs: string;
  tabServices: string;
  tabSchedule: string;
  tabEarnings: string;
  tabProfile: string;
  headerKycBadge: string;
  headerOnlineBadge: string;
  headerOfflineBadge: string;
  headerPartnerDefaultName: string;
  headerProTierLabel: string;
  headerActiveLockTag: string;
  kycBadgeShort: string;
  kycBannerTitle: string;
  kycBannerSubtitle: string;
  openKycButton: string;
  backToDashboardButton: string;
  refreshButton: string;
  loadingLabel: string;
  updatingLabel: string;

  // My Services & Pricing Customizer
  servicesTitle: string;
  servicesSubtitle: string;
  servicesActiveCountLabel: string;
  servicesTotalCatalogLabel: string;
  servicesCategoriesCountLabel: string;
  servicesCategoryCountTemplate: string;
  servicesAllCategoriesLabel: string;
  servicesSaveButton: string;
  servicesSavingButton: string;
  servicesSavedMessage: string;
  servicesEmptyTitle: string;
  servicesEmptySubtitle: string;
  servicesOpenKycButton: string;
  servicesOfferToggleLabel: string;
  servicesOfferActiveLabel: string;
  servicesOfferInactiveLabel: string;
  servicesPriceLabel: string;
  servicesPricePlaceholder: string;
  servicesDurationLabel: string;
  servicesDurationPlaceholder: string;
  servicesNotesLabel: string;
  servicesNotesPlaceholder: string;
  servicesDefaultDurationTemplate: string;
  servicesBoundsBothTemplate: string;
  servicesBoundsMinTemplate: string;
  servicesBoundsMaxTemplate: string;
  servicesInvalidPriceError: string;
  servicesPriceBelowMinError: string;
  servicesPriceAboveMaxError: string;
  servicesInvalidDurationError: string;
  servicesNotesTooLongError: string;
  servicesValidationBanner: string;
  servicesUnsavedHint: string;
  servicesSetupBannerTitle: string;
  servicesSetupBannerSubtitle: string;
  servicesSetupBannerButton: string;
  servicesProfileCardButton: string;
  jobsNoServicesEmptyTitle: string;
  jobsNoServicesEmptySubtitle: string;
  jobsNoOffersEmptyTitle: string;
  jobsNoOffersEmptySubtitle: string;
  scheduleEmptyTitle: string;
  ticketsEmptyTitle: string;
  kycServicesNudgeTitle: string;
  kycServicesNudgeSubtitle: string;

  // Step 3: KYC Onboarding
  kycTitle: string;
  kycSubtitle: string;
  kycWizardStepTemplate: string;
  kycStep1Title: string;
  kycStep1Subtitle: string;
  kycStep2Title: string;
  kycStep2Subtitle: string;
  kycStep3Title: string;
  kycStep3Subtitle: string;
  kycStep4Title: string;
  kycStep4Subtitle: string;
  kycBackButton: string;
  kycContinueButton: string;
  kycSavingButton: string;
  kycStepSavedMessage: string;
  kycAreasTitle: string;
  kycAreaSearchPlaceholder: string;
  kycPincodePlaceholder: string;
  kycCheckPincodeButton: string;
  kycCheckingPincodeButton: string;
  kycPincodeNotServiceable: string;
  kycInvalidPincodeError: string;
  kycAreaAddedTemplate: string;
  kycSelectedAreasLabel: string;
  kycNoAreasSelected: string;
  kycNoMatchingAreas: string;
  kycPincodesLabel: string;
  kycSelectAreaError: string;
  kycSelectCategoryError: string;
  kycCategoriesTitle: string;
  kycBankTitle: string;
  kycBankTrustNote: string;
  kycBankKeepExistingHint: string;
  kycBankExistingLabel: string;
  kycAccountHolderLabel: string;
  kycAccountHolderPlaceholder: string;
  kycAccountNumberLabel: string;
  kycAccountNumberPlaceholder: string;
  kycIfscLabel: string;
  kycIfscPlaceholder: string;
  kycUpiLabel: string;
  kycUpiPlaceholder: string;
  kycSavePrefsButton: string;
  kycPrefsSavedMessage: string;
  kycSelectAreaAndCategoryError: string;
  kycInvalidBankError: string;
  kycDocsTitle: string;
  kycDocsProgressTemplate: string;
  kycPhotoTip: string;
  kycDocAadhaar: string;
  kycDocPan: string;
  kycDocAddressProof: string;
  kycDocBankProof: string;
  kycDocNumberPlaceholder: string;
  kycDocUploadButton: string;
  kycDocUploadingButton: string;
  kycDocUploadedMessage: string;
  kycDocNotUploaded: string;
  kycDocStatusPending: string;
  kycDocStatusApproved: string;
  kycDocStatusRejected: string;
  kycRejectionReasonLabel: string;
  kycSubmitTitle: string;
  kycSubmitTerms: string;
  kycSubmitButton: string;
  kycSubmittingButton: string;
  kycSubmittedMessage: string;
  kycMissingDocsError: string;
  kycTermsRequiredError: string;
  kycReviewTitle: string;
  kycReviewSubmittedSubtitle: string;
  kycReviewUnderReviewSubtitle: string;
  kycReviewApprovedSubtitle: string;
  kycReviewRejectedTitle: string;
  kycReviewRejectedSubtitle: string;
  kycResubmitDocButton: string;
  kycResubmitApplicationButton: string;
  kycEditDetailsButton: string;

  // Steps 5-6: Jobs, Execution & Offline Queue
  jobsTitle: string;
  jobsSubtitle: string;
  onlineLabel: string;
  offlineLabel: string;
  goOnlineButton: string;
  goOfflineButton: string;
  nowOnlineMessage: string;
  nowOfflineMessage: string;
  onlineLockedNotice: string;
  onlineLockedError: string;
  offlineQueueBannerTemplate: string;
  syncQueueButton: string;
  syncingQueueButton: string;
  queueSyncedMessageTemplate: string;
  queueSyncPartialError: string;
  queuedOfflineMessage: string;
  nearbyJobsTitle: string;
  noNearbyJobs: string;
  activeAssignedJobsTitle: string;
  acceptJobButton: string;
  declineJobButton: string;
  openJobButton: string;
  jobAcceptedMessage: string;
  jobDeclinedMessage: string;
  distanceAwayTemplate: string;
  distancePendingLabel: string;
  earningLabel: string;
  platformFeeLabel: string;
  netPayoutLabel: string;
  bookingTotalLabel: string;
  activeJobTitle: string;
  activeJobCloseButton: string;
  callCustomerButton: string;
  navigateButton: string;
  noCustomerPhoneError: string;
  statusStepperTitle: string;
  jobStatusRequested: string;
  jobStatusConfirmed: string;
  jobStatusAssigned: string;
  jobStatusOnTheWay: string;
  jobStatusArrived: string;
  jobStatusInProgress: string;
  jobStatusCompleted: string;
  jobStatusCancelled: string;
  actionMarkOnTheWay: string;
  actionMarkArrived: string;
  actionStartJob: string;
  actionCompleteJob: string;
  startOtpLabel: string;
  endOtpLabel: string;
  jobOtpPlaceholder: string;
  jobOtpRequiredError: string;
  invalidJobOtpError: string;
  jobStatusUpdatedMessage: string;
  checklistTitle: string;
  checklistItemTools: string;
  checklistItemSafety: string;
  checklistItemWorkArea: string;
  checklistItemTested: string;
  photosTitle: string;
  beforePhotosLabel: string;
  afterPhotosLabel: string;
  uploadBeforePhotoButton: string;
  uploadAfterPhotoButton: string;
  photoAttachedMessage: string;
  locationPingTitle: string;
  locationSharingActive: string;
  locationSharingPaused: string;
  sendLocationButton: string;
  sendingLocationButton: string;
  autoPingToggleLabel: string;
  locationSentMessage: string;
  extrasTitle: string;
  rateCardLabel: string;
  extraTitleLabel: string;
  extraTitlePlaceholder: string;
  extraQtyLabel: string;
  extraPriceLabel: string;
  addExtraButton: string;
  extraAddedMessage: string;
  invalidExtraError: string;
  paymentTitle: string;
  paymentCash: string;
  paymentUpi: string;
  paymentAmountLabel: string;
  recordPaymentButton: string;
  paymentRecordedMessage: string;
  invalidPaymentError: string;
  sosTitle: string;
  sosNotePlaceholder: string;
  triggerSosButton: string;
  sosTriggeredTemplate: string;

  // Step 5: Schedule
  scheduleTitle: string;
  scheduleSubtitle: string;
  noScheduledJobs: string;
  manageJobButton: string;

  // Steps 7-8: Earnings & Support Tickets
  earningsTitle: string;
  earningsSubtitle: string;
  completedJobsLabel: string;
  totalEarnedLabel: string;
  commissionDeductedLabel: string;
  cashHeldLabel: string;
  netPayableLabel: string;
  owesPlatformLabel: string;
  ticketsTitle: string;
  ticketsSubtitle: string;
  createTicketTitle: string;
  ticketSubjectLabel: string;
  ticketSubjectPlaceholder: string;
  ticketMessageLabel: string;
  ticketMessagePlaceholder: string;
  ticketPriorityLabel: string;
  ticketPriorityLow: string;
  ticketPriorityNormal: string;
  ticketPriorityHigh: string;
  ticketPriorityUrgent: string;
  ticketBookingIdLabel: string;
  ticketBookingIdPlaceholder: string;
  createTicketButton: string;
  ticketCreatedMessage: string;
  invalidTicketError: string;
  noTickets: string;
  ticketReplyPlaceholder: string;
  sendReplyButton: string;
  replySentMessage: string;
}

export const TRANSLATIONS: Record<LanguageCode, PartnerTranslations> = {
  en: {
    appBadge: 'Pariseva Partner',
    appTitle: 'Pariseva Partner',
    appSubtitle: 'Weekly payouts · Flexible hours · Nearby jobs',
    healthLabel: 'Backend Health',
    footerHealthPrefix: 'Service status',
    refreshHealth: 'Refresh',
    loadingSession: 'Loading your partner session...',
    chooseLanguageTitle: 'Choose your preferred language',
    chooseLanguageSubtitle: 'You can change this anytime from your partner profile.',
    continueButton: 'Continue',
    languageLabel: 'Language',
    loginTitle: 'Partner Sign In',
    loginSubtitle: 'Sign in or register with your 10-digit Indian mobile number.',
    phoneLabel: 'Mobile Number',
    phonePlaceholder: '9876543210 or +919876543210',
    termsConsent:
      'I agree to the Pariseva Partner Terms of Service, commission policy, and privacy terms.',
    sendOtpButton: 'Send OTP',
    sendingOtpButton: 'Sending OTP...',
    otpSentBanner: 'Enter the 6-digit OTP sent to {{phone}}',
    otpLabel: '6-Digit OTP',
    otpPlaceholder: '••••••',
    verifyOtpButton: 'Verify & Continue',
    verifyingOtpButton: 'Verifying...',
    resendOtpButton: 'Resend OTP',
    resendCooldownTemplate: 'Resend OTP in {{seconds}}s',
    changePhoneButton: 'Edit number',
    editPhoneButton: 'Edit number',
    invalidPhoneError:
      'Enter a valid 10-digit Indian mobile number (e.g. 9876543210 or +919876543210).',
    termsRequiredError: 'Please accept the partner terms & commission consent to continue.',
    invalidOtpError: 'Enter a valid 6-digit OTP code.',
    profileTitle: 'Partner Profile',
    profileSubtitle: 'Manage your partner account details and language preference.',
    phoneFieldLabel: 'Mobile Number',
    onboardingStatusLabel: 'Onboarding Status',
    onboardingStatusDraft: 'Draft — Onboarding incomplete',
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

    tabJobs: 'Jobs',
    tabServices: 'My Services',
    tabSchedule: 'Schedule',
    tabEarnings: 'Earnings',
    tabProfile: 'Profile',
    headerKycBadge: 'KYC Pending',
    headerOnlineBadge: 'Online',
    headerOfflineBadge: 'Offline',
    headerPartnerDefaultName: 'Pariseva Pro',
    headerProTierLabel: 'Pro Partner',
    headerActiveLockTag: 'Locked',
    kycBadgeShort: 'KYC',
    kycBannerTitle: 'Partner KYC Onboarding',
    kycBannerSubtitle: 'Complete areas, bank details, and 4 KYC documents to receive jobs.',
    openKycButton: 'Open KYC & Onboarding',
    backToDashboardButton: 'Back to Dashboard',
    refreshButton: 'Refresh',
    loadingLabel: 'Loading...',
    updatingLabel: 'Updating...',

    servicesTitle: 'My Services & Pricing',
    servicesSubtitle:
      'Choose which Admin-defined services you offer and set your ₹ price, duration, and highlights.',
    servicesActiveCountLabel: 'Active Services',
    servicesTotalCatalogLabel: 'Available in Categories',
    servicesCategoriesCountLabel: 'Skill Categories',
    servicesCategoryCountTemplate: '{{active}} of {{total}} active',
    servicesAllCategoriesLabel: 'All Categories',
    servicesSaveButton: 'Save Service Catalog',
    servicesSavingButton: 'Saving Catalog...',
    servicesSavedMessage: 'Service catalog and custom pricing saved.',
    servicesEmptyTitle: 'No services unlocked yet',
    servicesEmptySubtitle:
      'Select your skill categories in KYC & Onboarding to configure your services and pricing.',
    servicesOpenKycButton: 'Select Skill Categories',
    servicesOfferToggleLabel: 'Offer this service',
    servicesOfferActiveLabel: 'Offering',
    servicesOfferInactiveLabel: 'Paused',
    servicesPriceLabel: 'My Price (₹)',
    servicesPricePlaceholder: 'e.g. 499',
    servicesDurationLabel: 'Duration (mins)',
    servicesDurationPlaceholder: 'e.g. 60',
    servicesNotesLabel: "Custom Highlights / What's Included",
    servicesNotesPlaceholder: 'e.g. Includes foam jet wash & 30-day warranty',
    servicesDefaultDurationTemplate: 'Standard: {{mins}} mins',
    servicesBoundsBothTemplate: 'Admin range: {{min}} – {{max}}',
    servicesBoundsMinTemplate: 'Min {{min}}',
    servicesBoundsMaxTemplate: 'Max {{max}}',
    servicesInvalidPriceError: 'Enter a valid non-negative price in ₹.',
    servicesPriceBelowMinError: 'Price must be at least {{min}}.',
    servicesPriceAboveMaxError: 'Price must not exceed {{max}}.',
    servicesInvalidDurationError: 'Duration must be between 1 and 480 minutes.',
    servicesNotesTooLongError: 'Highlights must be 500 characters or less.',
    servicesValidationBanner:
      'Please fix the highlighted pricing or duration fields before saving.',
    servicesUnsavedHint: 'Unsaved edits',
    servicesSetupBannerTitle: 'Set Your Service Prices',
    servicesSetupBannerSubtitle:
      'Enable services in My Services and set your ₹ pricing so customers can book you.',
    servicesSetupBannerButton: 'Set Up My Services',
    servicesProfileCardButton: 'Manage My Services & Pricing',
    jobsNoServicesEmptyTitle: 'No services priced yet',
    jobsNoServicesEmptySubtitle:
      'Enable and price at least one service in My Services to start receiving matched job offers.',
    jobsNoOffersEmptyTitle: 'No nearby job offers right now',
    jobsNoOffersEmptySubtitle:
      'Stay online to receive live job alerts in your selected localities, or tap Refresh.',
    scheduleEmptyTitle: 'Your schedule is clear',
    ticketsEmptyTitle: 'No support tickets yet',
    kycServicesNudgeTitle: 'Next: Customize Your Services & Pricing',
    kycServicesNudgeSubtitle:
      'You have selected skill categories. Configure your ₹ prices and inclusions in My Services.',

    kycTitle: 'Partner Onboarding',
    kycSubtitle: 'Complete 4 quick steps to start receiving nearby jobs.',
    kycWizardStepTemplate: 'Step {{current}} of {{total}}',
    kycStep1Title: 'Personal Details & Skills',
    kycStep1Subtitle: 'Tell us your name and choose the services you offer.',
    kycStep2Title: 'Work Areas',
    kycStep2Subtitle: 'Select the cities, towns, or villages where you want to work.',
    kycStep3Title: 'Payout Bank & UPI',
    kycStep3Subtitle: 'Add your bank account details for weekly payouts.',
    kycStep4Title: 'KYC Documents & Terms',
    kycStep4Subtitle: 'Upload clear photos of your 4 documents to verify your profile.',
    kycBackButton: 'Back',
    kycContinueButton: 'Continue',
    kycSavingButton: 'Saving...',
    kycStepSavedMessage: 'Progress saved. Continue to next step.',
    kycAreasTitle: 'Work Areas',
    kycAreaSearchPlaceholder: 'Search area name or 6-digit pincode',
    kycPincodePlaceholder: 'Search area or enter 6-digit pincode (e.g. 700001)',
    kycCheckPincodeButton: 'Check Pincode',
    kycCheckingPincodeButton: 'Checking...',
    kycPincodeNotServiceable: 'This pincode is not currently serviceable.',
    kycInvalidPincodeError: 'Enter a valid 6-digit pincode.',
    kycAreaAddedTemplate: 'Added service area: {{name}}',
    kycSelectedAreasLabel: 'Selected Work Areas',
    kycNoAreasSelected: 'No work areas selected yet. Tap an area card below to select.',
    kycNoMatchingAreas: 'No matching service areas found. Try checking a 6-digit pincode.',
    kycPincodesLabel: 'Pincodes',
    kycSelectAreaError: 'Select at least 1 work area to continue.',
    kycSelectCategoryError: 'Select at least 1 skill category to continue.',
    kycCategoriesTitle: 'Skill Categories',
    kycBankTitle: 'Payout Bank & UPI',
    kycBankTrustNote: 'Used for weekly bank payouts. Your account details are encrypted.',
    kycBankKeepExistingHint: 'Leave account number blank to keep your saved bank account.',
    kycBankExistingLabel: 'Saved account',
    kycAccountHolderLabel: 'Account Holder Name',
    kycAccountHolderPlaceholder: 'Name as per bank passbook',
    kycAccountNumberLabel: 'Bank Account Number',
    kycAccountNumberPlaceholder: 'Enter 6–24 digit account number',
    kycIfscLabel: 'IFSC Code',
    kycIfscPlaceholder: 'e.g. SBIN0001234',
    kycUpiLabel: 'UPI ID (Optional)',
    kycUpiPlaceholder: 'e.g. partner@upi',
    kycSavePrefsButton: 'Save & Continue',
    kycPrefsSavedMessage: 'Service preferences and bank details saved.',
    kycSelectAreaAndCategoryError: 'Select at least 1 service area and 1 category.',
    kycInvalidBankError: 'Enter valid account holder, account number (6–24 chars), and IFSC code.',
    kycDocsTitle: 'KYC Documents (All 4 Required)',
    kycDocsProgressTemplate: '{{uploaded}} of {{total}} uploaded',
    kycPhotoTip: 'Photo tip: Use good lighting and keep all 4 corners and text clearly readable.',
    kycDocAadhaar: 'Aadhaar Card',
    kycDocPan: 'PAN Card',
    kycDocAddressProof: 'Address Proof',
    kycDocBankProof: 'Bank Proof (Passbook / Cancelled Cheque)',
    kycDocNumberPlaceholder: 'Document number (optional, min 4 chars)',
    kycDocUploadButton: 'Upload File / Photo',
    kycDocUploadingButton: 'Uploading...',
    kycDocUploadedMessage: 'KYC document uploaded.',
    kycDocNotUploaded: 'Not uploaded',
    kycDocStatusPending: 'Pending Review',
    kycDocStatusApproved: 'Approved',
    kycDocStatusRejected: 'Rejected',
    kycRejectionReasonLabel: 'Rejection Reason',
    kycSubmitTitle: 'Submit Application',
    kycSubmitTerms: 'I confirm all uploaded KYC documents are genuine and accept Partner Terms.',
    kycSubmitButton: 'Submit Application',
    kycSubmittingButton: 'Submitting...',
    kycSubmittedMessage: 'Application submitted! Verification is now under review.',
    kycMissingDocsError: 'Please upload all 4 KYC documents before submitting.',
    kycTermsRequiredError: 'Please confirm the partner terms checkbox before submitting.',
    kycReviewTitle: 'Application Under Review',
    kycReviewSubmittedSubtitle:
      'Your application has been submitted and is waiting for verification.',
    kycReviewUnderReviewSubtitle:
      'Our verification team is reviewing your documents. You will be notified once approved.',
    kycReviewApprovedSubtitle:
      'Your KYC is approved! Your partner account is being activated shortly.',
    kycReviewRejectedTitle: 'Action Required',
    kycReviewRejectedSubtitle:
      'Please re-upload the rejected document(s) highlighted below and resubmit your application.',
    kycResubmitDocButton: 'Upload New Document',
    kycResubmitApplicationButton: 'Resubmit Application',
    kycEditDetailsButton: 'Edit Details',

    jobsTitle: 'Jobs & Execution',
    jobsSubtitle: 'Toggle availability, accept nearby jobs, and manage active work.',
    onlineLabel: 'Online — Receiving Jobs',
    offlineLabel: 'Offline',
    goOnlineButton: 'Go Online',
    goOfflineButton: 'Go Offline',
    nowOnlineMessage: 'You are now online and visible for nearby jobs.',
    nowOfflineMessage: 'You are now offline.',
    onlineLockedNotice: 'Online status locked until your active job is completed.',
    onlineLockedError: 'Cannot go offline while you have an active job in progress.',
    offlineQueueBannerTemplate: '{{count}} job status update(s) queued offline.',
    syncQueueButton: 'Sync Offline Queue',
    syncingQueueButton: 'Syncing...',
    queueSyncedMessageTemplate: 'Synced {{count}} queued update(s).',
    queueSyncPartialError: 'Some offline updates could not sync yet. They remain queued.',
    queuedOfflineMessage: 'Network unavailable — status update saved to offline queue.',
    nearbyJobsTitle: 'Nearby Job Offers',
    noNearbyJobs: 'No nearby job offers right now. Stay online and tap Refresh.',
    activeAssignedJobsTitle: 'My Active Jobs',
    acceptJobButton: 'Accept Job',
    declineJobButton: 'Decline',
    openJobButton: 'Execute Job',
    jobAcceptedMessage: 'Job accepted! Ready for execution.',
    jobDeclinedMessage: 'Job offer declined.',
    distanceAwayTemplate: '{{km}} km away',
    distancePendingLabel: 'Distance pending',
    earningLabel: 'Your Earning',
    platformFeeLabel: 'Platform Fee / Commission',
    netPayoutLabel: 'Your Net Payout',
    bookingTotalLabel: 'Customer Total',
    activeJobTitle: 'Active Job Execution',
    activeJobCloseButton: 'Close Panel',
    callCustomerButton: 'Call Customer',
    navigateButton: 'Navigate',
    noCustomerPhoneError: 'Customer phone number is not present in this booking snapshot.',
    statusStepperTitle: 'Job Progress Stepper',
    jobStatusRequested: 'Requested',
    jobStatusConfirmed: 'Confirmed',
    jobStatusAssigned: 'Assigned',
    jobStatusOnTheWay: 'On the Way',
    jobStatusArrived: 'Arrived',
    jobStatusInProgress: 'In Progress',
    jobStatusCompleted: 'Completed',
    jobStatusCancelled: 'Cancelled',
    actionMarkOnTheWay: 'Mark On the Way',
    actionMarkArrived: 'Mark Arrived',
    actionStartJob: 'Verify Start OTP & Start Job',
    actionCompleteJob: 'Verify End OTP & Complete Job',
    startOtpLabel: 'Customer Start OTP',
    endOtpLabel: 'Customer End OTP',
    jobOtpPlaceholder: 'Enter 4–6 digit OTP',
    jobOtpRequiredError: 'Enter the customer OTP to proceed.',
    invalidJobOtpError: 'Job OTP must be 4 to 6 digits.',
    jobStatusUpdatedMessage: 'Job status updated.',
    checklistTitle: 'Service Quality Checklist',
    checklistItemTools: 'Verified required tools & spare parts',
    checklistItemSafety: 'Followed safety & hygiene protocol',
    checklistItemWorkArea: 'Cleaned work area after service',
    checklistItemTested: 'Tested appliance / service with customer',
    photosTitle: 'Before & After Work Photos',
    beforePhotosLabel: 'Before Photos',
    afterPhotosLabel: 'After Photos',
    uploadBeforePhotoButton: '+ Before Photo',
    uploadAfterPhotoButton: '+ After Photo',
    photoAttachedMessage: 'Photo uploaded and attached.',
    locationPingTitle: 'Live Location Sharing',
    locationSharingActive: 'Live location sharing active',
    locationSharingPaused: 'Location sharing paused',
    sendLocationButton: 'Share current location',
    sendingLocationButton: 'Sharing location...',
    autoPingToggleLabel: 'Auto-share while on the way',
    locationSentMessage: 'Current location shared.',
    extrasTitle: 'Rate-Card Extras',
    rateCardLabel: 'Quick-pick from Rate Card',
    extraTitleLabel: 'Extra Item Title',
    extraTitlePlaceholder: 'e.g. Extra copper pipe (1m)',
    extraQtyLabel: 'Qty',
    extraPriceLabel: 'Unit Price (₹)',
    addExtraButton: 'Add Extra Work',
    extraAddedMessage: 'Extra work request sent to customer for approval.',
    invalidExtraError: 'Enter valid extra title, quantity (>= 1), and price (>= 0).',
    paymentTitle: 'Collect Cash / UPI Payment',
    paymentCash: 'Cash',
    paymentUpi: 'UPI',
    paymentAmountLabel: 'Amount Collected (₹)',
    recordPaymentButton: 'Record Payment',
    paymentRecordedMessage: 'Payment recorded successfully.',
    invalidPaymentError: 'Enter a valid non-negative payment amount.',
    sosTitle: 'Emergency Safety (SOS)',
    sosNotePlaceholder: 'Optional emergency note...',
    triggerSosButton: 'Trigger SOS Alert',
    sosTriggeredTemplate: 'SOS Alert #{{id}} created ({{status}}). Support notified.',

    scheduleTitle: 'Upcoming Schedule',
    scheduleSubtitle: 'All accepted and active bookings assigned to you.',
    noScheduledJobs: 'No upcoming scheduled jobs yet.',
    manageJobButton: 'Open in Jobs',

    earningsTitle: 'Earnings & Cash Ledger',
    earningsSubtitle: 'Track completed jobs, commission, cash held, and net payout.',
    completedJobsLabel: 'Completed Jobs',
    totalEarnedLabel: 'Total Earned',
    commissionDeductedLabel: 'Platform Commission',
    cashHeldLabel: 'Cash Held by You',
    netPayableLabel: 'Net Payable to You',
    owesPlatformLabel: 'You Owe Pariseva',
    ticketsTitle: 'Support Tickets',
    ticketsSubtitle: 'Raise an issue or follow up with Pariseva Partner Support.',
    createTicketTitle: 'Raise Support Ticket',
    ticketSubjectLabel: 'Subject',
    ticketSubjectPlaceholder: 'e.g. Payout query or customer issue',
    ticketMessageLabel: 'Message',
    ticketMessagePlaceholder: 'Describe your issue in detail...',
    ticketPriorityLabel: 'Priority',
    ticketPriorityLow: 'Low',
    ticketPriorityNormal: 'Normal',
    ticketPriorityHigh: 'High',
    ticketPriorityUrgent: 'Urgent',
    ticketBookingIdLabel: 'Booking ID (Optional)',
    ticketBookingIdPlaceholder: 'Paste booking UUID if applicable',
    createTicketButton: 'Submit Ticket',
    ticketCreatedMessage: 'Support ticket created.',
    invalidTicketError: 'Subject and message must each be at least 3 characters.',
    noTickets: 'You have no support tickets yet.',
    ticketReplyPlaceholder: 'Write a reply...',
    sendReplyButton: 'Send Reply',
    replySentMessage: 'Reply sent.',
  },
  hi: {
    appBadge: 'Pariseva Partner',
    appTitle: 'Pariseva Partner',
    appSubtitle: 'साप्ताहिक भुगतान · लचीला समय · नजदीकी काम',
    healthLabel: 'बैकएंड स्थिति',
    footerHealthPrefix: 'सेवा स्थिति',
    refreshHealth: 'रीफ़्रेश',
    loadingSession: 'आपका पार्टनर सत्र लोड हो रहा है...',
    chooseLanguageTitle: 'अपनी पसंदीदा भाषा चुनें',
    chooseLanguageSubtitle: 'आप इसे अपनी पार्टनर प्रोफ़ाइल से कभी भी बदल सकते हैं।',
    continueButton: 'आगे बढ़ें',
    languageLabel: 'भाषा',
    loginTitle: 'पार्टनर साइन इन',
    loginSubtitle: 'अपने 10-अंकीय भारतीय मोबाइल नंबर से साइन इन या रजिस्टर करें।',
    phoneLabel: 'मोबाइल नंबर',
    phonePlaceholder: '9876543210 या +919876543210',
    termsConsent: 'मैं Pariseva पार्टनर सेवा की शर्तों, कमीशन नीति और गोपनीयता शर्तों से सहमत हूँ।',
    sendOtpButton: 'OTP भेजें',
    sendingOtpButton: 'OTP भेजा जा रहा है...',
    otpSentBanner: '{{phone}} पर भेजा गया 6-अंकीय OTP दर्ज करें',
    otpLabel: '6-अंकीय OTP',
    otpPlaceholder: '••••••',
    verifyOtpButton: 'सत्यापित करें और आगे बढ़ें',
    verifyingOtpButton: 'सत्यापन हो रहा है...',
    resendOtpButton: 'OTP पुनः भेजें',
    resendCooldownTemplate: '{{seconds}} सेकंड में OTP पुनः भेजें',
    changePhoneButton: 'नंबर बदलें',
    editPhoneButton: 'नंबर बदलें',
    invalidPhoneError: 'मान्य 10-अंकीय भारतीय मोबाइल नंबर दर्ज करें (जैसे 9876543210 या +919876543210)।',
    termsRequiredError: 'आगे बढ़ने के लिए कृपया पार्टनर शर्तों और कमीशन सहमति को स्वीकार करें।',
    invalidOtpError: 'मान्य 6-अंकीय OTP दर्ज करें।',
    profileTitle: 'पार्टनर प्रोफ़ाइल',
    profileSubtitle: 'अपने पार्टनर खाते का विवरण और भाषा प्राथमिकता प्रबंधित करें।',
    phoneFieldLabel: 'मोबाइल नंबर',
    onboardingStatusLabel: 'ऑनबोर्डिंग स्थिति',
    onboardingStatusDraft: 'ड्राफ्ट — ऑनबोर्डिंग अधूरी है',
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

    tabJobs: 'काम',
    tabServices: 'मेरी सेवाएँ',
    tabSchedule: 'शेड्यूल',
    tabEarnings: 'कमाई',
    tabProfile: 'प्रोफ़ाइल',
    headerKycBadge: 'KYC लंबित',
    headerOnlineBadge: 'ऑनलाइन',
    headerOfflineBadge: 'ऑफ़लाइन',
    headerPartnerDefaultName: 'Pariseva प्रो',
    headerProTierLabel: 'प्रो पार्टनर',
    headerActiveLockTag: 'लॉक',
    kycBadgeShort: 'KYC',
    kycBannerTitle: 'पार्टनर KYC ऑनबोर्डिंग',
    kycBannerSubtitle: 'काम पाने के लिए क्षेत्र, बैंक विवरण और 4 KYC दस्तावेज़ पूरा करें।',
    openKycButton: 'KYC व ऑनबोर्डिंग खोलें',
    backToDashboardButton: 'डैशबोर्ड पर लौटें',
    refreshButton: 'रीफ़्रेश',
    loadingLabel: 'लोड हो रहा है...',
    updatingLabel: 'अपडेट हो रहा है...',

    servicesTitle: 'मेरी सेवाएँ और मूल्य',
    servicesSubtitle: 'एडमिन द्वारा निर्धारित सेवाओं को चुनें और अपना ₹ मूल्य, अवधि और विशेषताएँ जोड़ें।',
    servicesActiveCountLabel: 'सक्रिय सेवाएँ',
    servicesTotalCatalogLabel: 'श्रेणियों में उपलब्ध',
    servicesCategoriesCountLabel: 'कौशल श्रेणियाँ',
    servicesCategoryCountTemplate: '{{total}} में से {{active}} सक्रिय',
    servicesAllCategoriesLabel: 'सभी श्रेणियाँ',
    servicesSaveButton: 'सेवा कैटलॉग सहेजें',
    servicesSavingButton: 'सहेजा जा रहा है...',
    servicesSavedMessage: 'सेवा कैटलॉग और कस्टम मूल्य सहेजे गए।',
    servicesEmptyTitle: 'अभी कोई सेवा उपलब्ध नहीं है',
    servicesEmptySubtitle: 'सेवाएँ और मूल्य सेट करने के लिए पहले KYC ऑनबोर्डिंग में कौशल श्रेणियाँ चुनें।',
    servicesOpenKycButton: 'कौशल श्रेणियाँ चुनें',
    servicesOfferToggleLabel: 'यह सेवा प्रदान करें',
    servicesOfferActiveLabel: 'सक्रिय',
    servicesOfferInactiveLabel: 'रुकी हुई',
    servicesPriceLabel: 'मेरा मूल्य (₹)',
    servicesPricePlaceholder: 'जैसे 499',
    servicesDurationLabel: 'अवधि (मिनट)',
    servicesDurationPlaceholder: 'जैसे 60',
    servicesNotesLabel: 'विशेषताएँ / क्या शामिल है',
    servicesNotesPlaceholder: 'जैसे फ़ोम जेट वॉश और 30-दिन की वारंटी शामिल',
    servicesDefaultDurationTemplate: 'मानक: {{mins}} मिनट',
    servicesBoundsBothTemplate: 'एडमिन सीमा: {{min}} – {{max}}',
    servicesBoundsMinTemplate: 'न्यूनतम {{min}}',
    servicesBoundsMaxTemplate: 'अधिकतम {{max}}',
    servicesInvalidPriceError: '₹ में मान्य गैर-ऋणात्मक मूल्य दर्ज करें।',
    servicesPriceBelowMinError: 'मूल्य कम से कम {{min}} होना चाहिए।',
    servicesPriceAboveMaxError: 'मूल्य {{max}} से अधिक नहीं हो सकता।',
    servicesInvalidDurationError: 'अवधि 1 से 480 मिनट के बीच होनी चाहिए।',
    servicesNotesTooLongError: 'विवरण 500 अक्षरों या उससे कम होना चाहिए।',
    servicesValidationBanner: 'सहेजने से पहले कृपया हाइलाइट किए गए मूल्य या अवधि त्रुटियों को सुधारें।',
    servicesUnsavedHint: 'सहेजे नहीं गए बदलाव',
    servicesSetupBannerTitle: 'अपनी सेवाओं का मूल्य सेट करें',
    servicesSetupBannerSubtitle:
      'ग्राहकों से सीधी बुकिंग पाने के लिए मेरी सेवाएँ में सेवाएँ सक्षम करें और ₹ मूल्य तय करें।',
    servicesSetupBannerButton: 'मेरी सेवाएँ सेट करें',
    servicesProfileCardButton: 'मेरी सेवाएँ और मूल्य प्रबंधित करें',
    jobsNoServicesEmptyTitle: 'अभी कोई सेवा मूल्य सेट नहीं है',
    jobsNoServicesEmptySubtitle: 'नजदीकी काम के ऑफ़र पाने के लिए मेरी सेवाएँ में कम से कम एक सेवा सक्षम करें।',
    jobsNoOffersEmptyTitle: 'अभी कोई नजदीकी काम उपलब्ध नहीं है',
    jobsNoOffersEmptySubtitle: 'अपने चुने हुए क्षेत्रों में काम पाने के लिए ऑनलाइन रहें या रीफ़्रेश करें।',
    scheduleEmptyTitle: 'आपका शेड्यूल खाली है',
    ticketsEmptyTitle: 'अभी कोई सहायता टिकट नहीं है',
    kycServicesNudgeTitle: 'अगला कदम: अपनी सेवाएँ और मूल्य सेट करें',
    kycServicesNudgeSubtitle: 'आपने कौशल श्रेणियाँ चुन ली हैं। मेरी सेवाएँ में अपना ₹ मूल्य और विवरण जोड़ें।',

    kycTitle: 'पार्टनर ऑनबोर्डिंग',
    kycSubtitle: 'नजदीकी काम पाने के लिए 4 आसान चरण पूरे करें।',
    kycWizardStepTemplate: 'चरण {{current}} / {{total}}',
    kycStep1Title: 'व्यक्तिगत विवरण और कौशल',
    kycStep1Subtitle: 'अपना नाम दर्ज करें और अपनी सेवा श्रेणियाँ चुनें।',
    kycStep2Title: 'कार्य क्षेत्र',
    kycStep2Subtitle: 'वे शहर, कस्बे या गाँव चुनें जहाँ आप काम करना चाहते हैं।',
    kycStep3Title: 'बैंक और UPI विवरण',
    kycStep3Subtitle: 'साप्ताहिक भुगतान के लिए अपना बैंक खाता जोड़ें।',
    kycStep4Title: 'KYC दस्तावेज़ और शर्तें',
    kycStep4Subtitle: 'सत्यापन के लिए अपने 4 दस्तावेज़ों की स्पष्ट फ़ोटो अपलोड करें।',
    kycBackButton: 'पीछे',
    kycContinueButton: 'आगे बढ़ें',
    kycSavingButton: 'सहेजा जा रहा है...',
    kycStepSavedMessage: 'प्रगति सहेजी गई। अगले चरण पर बढ़ें।',
    kycAreasTitle: 'कार्य क्षेत्र',
    kycAreaSearchPlaceholder: 'क्षेत्र का नाम या 6-अंकीय पिनकोड खोजें',
    kycPincodePlaceholder: 'क्षेत्र खोजें या 6-अंकीय पिनकोड दर्ज करें (जैसे 700001)',
    kycCheckPincodeButton: 'पिनकोड जाँचें',
    kycCheckingPincodeButton: 'जाँच हो रही है...',
    kycPincodeNotServiceable: 'यह पिनकोड वर्तमान में सेवा योग्य नहीं है।',
    kycInvalidPincodeError: 'मान्य 6-अंकीय पिनकोड दर्ज करें।',
    kycAreaAddedTemplate: 'सेवा क्षेत्र जोड़ा गया: {{name}}',
    kycSelectedAreasLabel: 'चयनित कार्य क्षेत्र',
    kycNoAreasSelected: 'अभी कोई कार्य क्षेत्र चयनित नहीं है। चुनने के लिए नीचे क्षेत्र कार्ड पर टैप करें।',
    kycNoMatchingAreas: 'कोई मिलता-जुलता क्षेत्र नहीं मिला। 6-अंकीय पिनकोड जाँचकर देखें।',
    kycPincodesLabel: 'पिनकोड',
    kycSelectAreaError: 'आगे बढ़ने के लिए कम से कम 1 कार्य क्षेत्र चुनें।',
    kycSelectCategoryError: 'आगे बढ़ने के लिए कम से कम 1 कौशल श्रेणी चुनें।',
    kycCategoriesTitle: 'कौशल श्रेणियाँ',
    kycBankTitle: 'बैंक और UPI विवरण',
    kycBankTrustNote: 'साप्ताहिक बैंक भुगतान के लिए उपयोग किया जाता है। आपका विवरण सुरक्षित रहता है।',
    kycBankKeepExistingHint: 'सहेजे गए बैंक खाते को बनाए रखने के लिए खाता संख्या खाली छोड़ें।',
    kycBankExistingLabel: 'सहेजा गया खाता',
    kycAccountHolderLabel: 'खाताधारक का नाम',
    kycAccountHolderPlaceholder: 'बैंक पासबुक के अनुसार नाम',
    kycAccountNumberLabel: 'बैंक खाता संख्या',
    kycAccountNumberPlaceholder: '6–24 अंकों की खाता संख्या दर्ज करें',
    kycIfscLabel: 'IFSC कोड',
    kycIfscPlaceholder: 'जैसे SBIN0001234',
    kycUpiLabel: 'UPI ID (वैकल्पिक)',
    kycUpiPlaceholder: 'जैसे partner@upi',
    kycSavePrefsButton: 'सहेजें और आगे बढ़ें',
    kycPrefsSavedMessage: 'सेवा प्राथमिकताएँ और बैंक विवरण सहेजे गए।',
    kycSelectAreaAndCategoryError: 'कम से कम 1 सेवा क्षेत्र और 1 श्रेणी चुनें।',
    kycInvalidBankError: 'मान्य खाताधारक, खाता संख्या (6–24 अक्षर) और IFSC कोड दर्ज करें।',
    kycDocsTitle: 'KYC दस्तावेज़ (सभी 4 आवश्यक)',
    kycDocsProgressTemplate: '{{total}} में से {{uploaded}} अपलोड किए गए',
    kycPhotoTip: 'फ़ोटो सुझाव: अच्छी रोशनी रखें और सुनिश्चित करें कि चारों कोने व टेक्स्ट स्पष्ट दिखें।',
    kycDocAadhaar: 'आधार कार्ड',
    kycDocPan: 'पैन कार्ड',
    kycDocAddressProof: 'पता प्रमाण',
    kycDocBankProof: 'बैंक प्रमाण (पासबुक / रद्द चेक)',
    kycDocNumberPlaceholder: 'दस्तावेज़ संख्या (वैकल्पिक, न्यूनतम 4 अक्षर)',
    kycDocUploadButton: 'फ़ाइल / फ़ोटो अपलोड करें',
    kycDocUploadingButton: 'अपलोड हो रहा है...',
    kycDocUploadedMessage: 'KYC दस्तावेज़ अपलोड हो गया।',
    kycDocNotUploaded: 'अपलोड नहीं किया गया',
    kycDocStatusPending: 'समीक्षा लंबित',
    kycDocStatusApproved: 'स्वीकृत',
    kycDocStatusRejected: 'अस्वीकृत',
    kycRejectionReasonLabel: 'अस्वीकृति का कारण',
    kycSubmitTitle: 'आवेदन जमा करें',
    kycSubmitTerms: 'मैं पुष्टि करता हूँ कि सभी KYC दस्तावेज़ असली हैं और पार्टनर शर्तें स्वीकार करता हूँ।',
    kycSubmitButton: 'आवेदन जमा करें',
    kycSubmittingButton: 'जमा हो रहा है...',
    kycSubmittedMessage: 'आवेदन जमा हो गया! अब सत्यापन समीक्षाधीन है।',
    kycMissingDocsError: 'जमा करने से पहले कृपया सभी 4 KYC दस्तावेज़ अपलोड करें।',
    kycTermsRequiredError: 'जमा करने से पहले कृपया पार्टनर शर्तों पर सहमति दें।',
    kycReviewTitle: 'आवेदन समीक्षाधीन है',
    kycReviewSubmittedSubtitle: 'आपका आवेदन जमा हो गया है और सत्यापन की प्रतीक्षा में है।',
    kycReviewUnderReviewSubtitle:
      'हमारी सत्यापन टीम आपके दस्तावेज़ों की जाँच कर रही है। स्वीकृति मिलने पर आपको सूचित किया जाएगा।',
    kycReviewApprovedSubtitle: 'आपका KYC स्वीकृत हो गया है! आपका पार्टनर खाता जल्द सक्रिय होगा।',
    kycReviewRejectedTitle: 'कार्रवाई आवश्यक',
    kycReviewRejectedSubtitle:
      'कृपया नीचे दिखाए गए अस्वीकृत दस्तावेज़ को पुनः अपलोड करें और आवेदन दोबारा जमा करें।',
    kycResubmitDocButton: 'नया दस्तावेज़ अपलोड करें',
    kycResubmitApplicationButton: 'आवेदन पुनः जमा करें',
    kycEditDetailsButton: 'विवरण संपादित करें',

    jobsTitle: 'काम और निष्पादन',
    jobsSubtitle: 'उपलब्धता बदलें, नजदीकी काम स्वीकार करें और सक्रिय कार्य पूरा करें।',
    onlineLabel: 'ऑनलाइन — काम उपलब्ध',
    offlineLabel: 'ऑफ़लाइन',
    goOnlineButton: 'ऑनलाइन हों',
    goOfflineButton: 'ऑफ़लाइन हों',
    nowOnlineMessage: 'अब आप ऑनलाइन हैं और नजदीकी काम के लिए उपलब्ध हैं।',
    nowOfflineMessage: 'अब आप ऑफ़लाइन हैं।',
    onlineLockedNotice: 'आपका सक्रिय काम पूरा होने तक ऑनलाइन स्थिति लॉक है।',
    onlineLockedError: 'सक्रिय काम चलते समय आप ऑफ़लाइन नहीं हो सकते।',
    offlineQueueBannerTemplate: '{{count}} कार्य स्थिति अपडेट ऑफ़लाइन कतार में हैं।',
    syncQueueButton: 'ऑफ़लाइन कतार सिंक करें',
    syncingQueueButton: 'सिंक हो रहा है...',
    queueSyncedMessageTemplate: '{{count}} कतारबद्ध अपडेट सिंक हो गए।',
    queueSyncPartialError: 'कुछ ऑफ़लाइन अपडेट अभी सिंक नहीं हो सके। वे कतार में सुरक्षित हैं।',
    queuedOfflineMessage: 'नेटवर्क अनुपलब्ध — स्थिति अपडेट ऑफ़लाइन कतार में सहेजा गया।',
    nearbyJobsTitle: 'नजदीकी काम के ऑफ़र',
    noNearbyJobs: 'अभी कोई नजदीकी काम नहीं है। ऑनलाइन रहें और रीफ़्रेश करें।',
    activeAssignedJobsTitle: 'मेरे सक्रिय काम',
    acceptJobButton: 'स्वीकार करें',
    declineJobButton: 'अस्वीकार करें',
    openJobButton: 'काम खोलें',
    jobAcceptedMessage: 'काम स्वीकार किया गया!',
    jobDeclinedMessage: 'काम का ऑफ़र अस्वीकार किया गया।',
    distanceAwayTemplate: '{{km}} किमी दूर',
    distancePendingLabel: 'दूरी उपलब्ध नहीं',
    earningLabel: 'आपकी कमाई',
    platformFeeLabel: 'प्लेटफ़ॉर्म शुल्क / कमीशन',
    netPayoutLabel: 'आपकी शुद्ध कमाई',
    bookingTotalLabel: 'कुल राशि',
    activeJobTitle: 'सक्रिय काम निष्पादन',
    activeJobCloseButton: 'बंद करें',
    callCustomerButton: 'ग्राहक को कॉल करें',
    navigateButton: 'नेविगेट करें',
    noCustomerPhoneError: 'इस बुकिंग विवरण में ग्राहक का फोन नंबर उपलब्ध नहीं है।',
    statusStepperTitle: 'कार्य प्रगति चरण',
    jobStatusRequested: 'अनुरोधित',
    jobStatusConfirmed: 'पुष्ट',
    jobStatusAssigned: 'आवंटित',
    jobStatusOnTheWay: 'रास्ते में',
    jobStatusArrived: 'पहुँच गए',
    jobStatusInProgress: 'कार्य जारी',
    jobStatusCompleted: 'पूर्ण',
    jobStatusCancelled: 'रद्द',
    actionMarkOnTheWay: 'रास्ते में चिह्नित करें',
    actionMarkArrived: 'पहुँच गए चिह्नित करें',
    actionStartJob: 'प्रारंभ OTP सत्यापित करें और शुरू करें',
    actionCompleteJob: 'समाप्ति OTP सत्यापित करें और पूर्ण करें',
    startOtpLabel: 'ग्राहक प्रारंभ OTP',
    endOtpLabel: 'ग्राहक समाप्ति OTP',
    jobOtpPlaceholder: '4–6 अंकों का OTP दर्ज करें',
    jobOtpRequiredError: 'आगे बढ़ने के लिए ग्राहक का OTP दर्ज करें।',
    invalidJobOtpError: 'कार्य OTP 4 से 6 अंकों का होना चाहिए।',
    jobStatusUpdatedMessage: 'कार्य स्थिति अपडेट हो गई।',
    checklistTitle: 'सेवा गुणवत्ता चेकलिस्ट',
    checklistItemTools: 'आवश्यक उपकरण और पुर्जे जाँचे गए',
    checklistItemSafety: 'सुरक्षा और स्वच्छता नियमों का पालन किया',
    checklistItemWorkArea: 'सेवा के बाद कार्य क्षेत्र साफ किया',
    checklistItemTested: 'ग्राहक के साथ उपकरण/सेवा का परीक्षण किया',
    photosTitle: 'कार्य से पहले और बाद की फ़ोटो',
    beforePhotosLabel: 'पहले की फ़ोटो',
    afterPhotosLabel: 'बाद की फ़ोटो',
    uploadBeforePhotoButton: '+ पहले की फ़ोटो',
    uploadAfterPhotoButton: '+ बाद की फ़ोटो',
    photoAttachedMessage: 'फ़ोटो अपलोड और संलग्न हो गई।',
    locationPingTitle: 'लाइव लोकेशन साझा करना',
    locationSharingActive: 'लाइव लोकेशन साझा करना सक्रिय है',
    locationSharingPaused: 'लोकेशन साझा करना रुका हुआ है',
    sendLocationButton: 'वर्तमान लोकेशन साझा करें',
    sendingLocationButton: 'लोकेशन साझा हो रही है...',
    autoPingToggleLabel: 'रास्ते में होने पर ऑटो-साझा करें',
    locationSentMessage: 'वर्तमान लोकेशन साझा की गई।',
    extrasTitle: 'रेट-कार्ड अतिरिक्त कार्य',
    rateCardLabel: 'रेट कार्ड से चुनें',
    extraTitleLabel: 'अतिरिक्त कार्य शीर्षक',
    extraTitlePlaceholder: 'जैसे अतिरिक्त कॉपर पाइप (1m)',
    extraQtyLabel: 'मात्रा',
    extraPriceLabel: 'इकाई मूल्य (₹)',
    addExtraButton: 'अतिरिक्त कार्य जोड़ें',
    extraAddedMessage: 'अतिरिक्त कार्य अनुमोदन के लिए ग्राहक को भेजा गया।',
    invalidExtraError: 'मान्य शीर्षक, मात्रा (>= 1) और मूल्य (>= 0) दर्ज करें।',
    paymentTitle: 'नकद / UPI भुगतान दर्ज करें',
    paymentCash: 'नकद',
    paymentUpi: 'UPI',
    paymentAmountLabel: 'प्राप्त राशि (₹)',
    recordPaymentButton: 'भुगतान दर्ज करें',
    paymentRecordedMessage: 'भुगतान सफलतापूर्वक दर्ज हो गया।',
    invalidPaymentError: 'मान्य भुगतान राशि दर्ज करें।',
    sosTitle: 'आपातकालीन सुरक्षा (SOS)',
    sosNotePlaceholder: 'वैकल्पिक आपातकालीन नोट...',
    triggerSosButton: 'SOS अलर्ट भेजें',
    sosTriggeredTemplate: 'SOS अलर्ट #{{id}} बनाया गया ({{status}})। सहायता टीम को सूचित किया गया।',

    scheduleTitle: 'आगामी शेड्यूल',
    scheduleSubtitle: 'आपको आवंटित सभी स्वीकृत और सक्रिय बुकिंग।',
    noScheduledJobs: 'अभी कोई आगामी निर्धारित काम नहीं है।',
    manageJobButton: 'काम खोलें',

    earningsTitle: 'कमाई और नकद खाता',
    earningsSubtitle: 'पूर्ण किए गए काम, कमीशन, नकद राशि और शुद्ध भुगतान देखें।',
    completedJobsLabel: 'पूर्ण काम',
    totalEarnedLabel: 'कुल कमाई',
    commissionDeductedLabel: 'प्लेटफ़ॉर्म कमीशन',
    cashHeldLabel: 'आपके पास नकद',
    netPayableLabel: 'आपको देय शुद्ध राशि',
    owesPlatformLabel: 'Pariseva को देय राशि',
    ticketsTitle: 'सहायता टिकट',
    ticketsSubtitle: 'समस्या दर्ज करें या Pariseva पार्टनर सहायता से संवाद करें।',
    createTicketTitle: 'नया सहायता टिकट बनाएँ',
    ticketSubjectLabel: 'विषय',
    ticketSubjectPlaceholder: 'जैसे भुगतान संबंधी प्रश्न या ग्राहक समस्या',
    ticketMessageLabel: 'संदेश',
    ticketMessagePlaceholder: 'अपनी समस्या विस्तार से लिखें...',
    ticketPriorityLabel: 'प्राथमिकता',
    ticketPriorityLow: 'कम',
    ticketPriorityNormal: 'सामान्य',
    ticketPriorityHigh: 'उच्च',
    ticketPriorityUrgent: 'अत्यावश्यक',
    ticketBookingIdLabel: 'बुकिंग ID (वैकल्पिक)',
    ticketBookingIdPlaceholder: 'यदि लागू हो तो बुकिंग UUID दर्ज करें',
    createTicketButton: 'टिकट सबमिट करें',
    ticketCreatedMessage: 'सहायता टिकट बनाया गया।',
    invalidTicketError: 'विषय और संदेश कम से कम 3 अक्षरों के होने चाहिए।',
    noTickets: 'अभी कोई सहायता टिकट नहीं है।',
    ticketReplyPlaceholder: 'जवाब लिखें...',
    sendReplyButton: 'जवाब भेजें',
    replySentMessage: 'जवाब भेजा गया।',
  },
  bn: {
    appBadge: 'Pariseva Partner',
    appTitle: 'Pariseva Partner',
    appSubtitle: 'সাপ্তাহিক পেমেন্ট · নমনীয় সময় · কাছাকাছি কাজ',
    healthLabel: 'ব্যাকএন্ড অবস্থা',
    footerHealthPrefix: 'পরিষেবার অবস্থা',
    refreshHealth: 'রিফ্রেশ',
    loadingSession: 'আপনার পার্টনার সেশন লোড হচ্ছে...',
    chooseLanguageTitle: 'আপনার পছন্দের ভাষা বেছে নিন',
    chooseLanguageSubtitle: 'আপনি আপনার পার্টনার প্রোফাইল থেকে যেকোনো সময় এটি পরিবর্তন করতে পারেন।',
    continueButton: 'এগিয়ে যান',
    languageLabel: 'ভাষা',
    loginTitle: 'পার্টনার সাইন ইন',
    loginSubtitle: 'আপনার ১০-অঙ্কের ভারতীয় মোবাইল নম্বর দিয়ে সাইন ইন বা নিবন্ধন করুন।',
    phoneLabel: 'মোবাইল নম্বর',
    phonePlaceholder: '9876543210 অথবা +919876543210',
    termsConsent: 'আমি Pariseva পার্টনার পরিষেবার শর্তাবলী, কমিশন নীতি এবং গোপনীয়তার শর্তে সম্মত।',
    sendOtpButton: 'OTP পাঠান',
    sendingOtpButton: 'OTP পাঠানো হচ্ছে...',
    otpSentBanner: '{{phone}} নম্বরে পাঠানো ৬-অঙ্কের OTP লিখুন',
    otpLabel: '৬-অঙ্কের OTP',
    otpPlaceholder: '••••••',
    verifyOtpButton: 'যাচাই করুন ও এগিয়ে যান',
    verifyingOtpButton: 'যাচাই করা হচ্ছে...',
    resendOtpButton: 'পুনরায় OTP পাঠান',
    resendCooldownTemplate: '{{seconds}} সেকেন্ড পর পুনরায় OTP পাঠান',
    changePhoneButton: 'নম্বর পরিবর্তন করুন',
    editPhoneButton: 'নম্বর পরিবর্তন করুন',
    invalidPhoneError: 'সঠিক ১০-অঙ্কের ভারতীয় মোবাইল নম্বর দিন (যেমন 9876543210 বা +919876543210)।',
    termsRequiredError: 'এগিয়ে যেতে অনুগ্রহ করে পার্টনার শর্তাবলী ও কমিশন সম্মতি গ্রহণ করুন।',
    invalidOtpError: 'সঠিক ৬-অঙ্কের OTP কোড লিখুন।',
    profileTitle: 'পার্টনার প্রোফাইল',
    profileSubtitle: 'আপনার পার্টনার অ্যাকাউন্টের তথ্য এবং ভাষার পছন্দ পরিচালনা করুন।',
    phoneFieldLabel: 'মোবাইল নম্বর',
    onboardingStatusLabel: 'অনবোর্ডিং অবস্থা',
    onboardingStatusDraft: 'খসড়া — অনবোর্ডিং অসম্পূর্ণ',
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

    tabJobs: 'কাজ',
    tabServices: 'আমার পরিষেবা',
    tabSchedule: 'সময়সূচি',
    tabEarnings: 'আয়',
    tabProfile: 'প্রোফাইল',
    headerKycBadge: 'KYC বাকি',
    headerOnlineBadge: 'অনলাইন',
    headerOfflineBadge: 'অফলাইন',
    headerPartnerDefaultName: 'Pariseva প্রো',
    headerProTierLabel: 'প্রো পার্টনার',
    headerActiveLockTag: 'লকড',
    kycBadgeShort: 'KYC',
    kycBannerTitle: 'পার্টনার KYC অনবোর্ডিং',
    kycBannerSubtitle: 'কাজ পেতে এলাকা, ব্যাংক তথ্য এবং ৪টি KYC নথি সম্পূর্ণ করুন।',
    openKycButton: 'KYC ও অনবোর্ডিং খুলুন',
    backToDashboardButton: 'ড্যাশবোর্ডে ফিরুন',
    refreshButton: 'রিফ্রেশ',
    loadingLabel: 'লোড হচ্ছে...',
    updatingLabel: 'আপডেট হচ্ছে...',

    servicesTitle: 'আমার পরিষেবা ও মূল্য',
    servicesSubtitle:
      'অ্যাডমিন-নির্ধারিত পরিষেবাগুলো চালু করুন এবং আপনার ₹ মূল্য, সময় ও বিবরণ নির্ধারণ করুন।',
    servicesActiveCountLabel: 'সক্রিয় পরিষেবা',
    servicesTotalCatalogLabel: 'বিভাগে উপলব্ধ',
    servicesCategoriesCountLabel: 'দক্ষতা বিভাগ',
    servicesCategoryCountTemplate: '{{total}}টির মধ্যে {{active}}টি সক্রিয়',
    servicesAllCategoriesLabel: 'সব বিভাগ',
    servicesSaveButton: 'পরিষেবা ক্যাটালগ সংরক্ষণ করুন',
    servicesSavingButton: 'সংরক্ষণ হচ্ছে...',
    servicesSavedMessage: 'পরিষেবা ক্যাটালগ ও কাস্টম মূল্য সংরক্ষিত হয়েছে।',
    servicesEmptyTitle: 'এখনও কোনো পরিষেবা উপলব্ধ নয়',
    servicesEmptySubtitle:
      'পরিষেবা ও মূল্য নির্ধারণ করতে আগে KYC অনবোর্ডিং-এ আপনার দক্ষতা বিভাগ বেছে নিন।',
    servicesOpenKycButton: 'দক্ষতা বিভাগ বেছে নিন',
    servicesOfferToggleLabel: 'এই পরিষেবা প্রদান করুন',
    servicesOfferActiveLabel: 'সক্রিয়',
    servicesOfferInactiveLabel: 'বিরতিতে',
    servicesPriceLabel: 'আমার মূল্য (₹)',
    servicesPricePlaceholder: 'যেমন 499',
    servicesDurationLabel: 'সময়কাল (মিনিট)',
    servicesDurationPlaceholder: 'যেমন 60',
    servicesNotesLabel: 'বিশেষ বৈশিষ্ট্য / যা অন্তর্ভুক্ত',
    servicesNotesPlaceholder: 'যেমন ফোম জেট ওয়াশ ও ৩০ দিনের ওয়ারেন্টি অন্তর্ভুক্ত',
    servicesDefaultDurationTemplate: 'মানক: {{mins}} মিনিট',
    servicesBoundsBothTemplate: 'অ্যাডমিন সীমা: {{min}} – {{max}}',
    servicesBoundsMinTemplate: 'সর্বনিম্ন {{min}}',
    servicesBoundsMaxTemplate: 'সর্বোচ্চ {{max}}',
    servicesInvalidPriceError: '₹-এ সঠিক অ-ঋণাত্মক মূল্য লিখুন।',
    servicesPriceBelowMinError: 'মূল্য কমপক্ষে {{min}} হতে হবে।',
    servicesPriceAboveMaxError: 'মূল্য {{max}} এর বেশি হতে পারবে না।',
    servicesInvalidDurationError: 'সময়কাল ১ থেকে ৪৮০ মিনিটের মধ্যে হতে হবে।',
    servicesNotesTooLongError: 'বিবরণ ৫০০ অক্ষর বা তার কম হতে হবে।',
    servicesValidationBanner: 'সংরক্ষণ করার আগে অনুগ্রহ করে চিহ্নিত মূল্য বা সময়কালের ত্রুটি ঠিক করুন।',
    servicesUnsavedHint: 'অসংরক্ষিত পরিবর্তন',
    servicesSetupBannerTitle: 'আপনার পরিষেবার মূল্য নির্ধারণ করুন',
    servicesSetupBannerSubtitle:
      'গ্রাহকদের কাছ থেকে বুকিং পেতে আমার পরিষেবা-তে পরিষেবা চালু করে ₹ মূল্য সেট করুন।',
    servicesSetupBannerButton: 'আমার পরিষেবা সেট করুন',
    servicesProfileCardButton: 'আমার পরিষেবা ও মূল্য পরিচালনা করুন',
    jobsNoServicesEmptyTitle: 'এখনও কোনো পরিষেবার মূল্য নির্ধারিত হয়নি',
    jobsNoServicesEmptySubtitle:
      'কাজের অফার পেতে আমার পরিষেবা-তে কমপক্ষে একটি পরিষেবা চালু ও মূল্য নির্ধারণ করুন।',
    jobsNoOffersEmptyTitle: 'এই মুহূর্তে কাছাকাছি কোনো কাজ নেই',
    jobsNoOffersEmptySubtitle: 'আপনার এলাকায় কাজের সতর্কতা পেতে অনলাইন থাকুন অথবা রিফ্রেশ করুন।',
    scheduleEmptyTitle: 'আপনার সময়সূচি ফাঁকা',
    ticketsEmptyTitle: 'এখনও কোনো সাপোর্ট টিকিট নেই',
    kycServicesNudgeTitle: 'পরবর্তী ধাপ: আপনার পরিষেবা ও মূল্য সেট করুন',
    kycServicesNudgeSubtitle:
      'আপনি দক্ষতা বিভাগ নির্বাচন করেছেন। আমার পরিষেবা-তে ₹ মূল্য ও বিবরণ যোগ করুন।',

    kycTitle: 'পার্টনার অনবোর্ডিং',
    kycSubtitle: 'কাছাকাছি কাজ পেতে ৪টি সহজ ধাপ সম্পন্ন করুন।',
    kycWizardStepTemplate: 'ধাপ {{current}} / {{total}}',
    kycStep1Title: 'ব্যক্তিগত তথ্য ও দক্ষতা',
    kycStep1Subtitle: 'আপনার পুরো নাম লিখুন এবং আপনার পরিষেবা বিভাগ বেছে নিন।',
    kycStep2Title: 'কাজের এলাকা',
    kycStep2Subtitle: 'যে শহর, নগর বা গ্রামে কাজ করতে চান তা নির্বাচন করুন।',
    kycStep3Title: 'ব্যাংক ও UPI তথ্য',
    kycStep3Subtitle: 'সাপ্তাহিক পেমেন্টের জন্য আপনার ব্যাংক অ্যাকাউন্ট যোগ করুন।',
    kycStep4Title: 'KYC নথি ও শর্তাবলী',
    kycStep4Subtitle: 'যাচাইয়ের জন্য আপনার ৪টি নথির স্পষ্ট ছবি আপলোড করুন।',
    kycBackButton: 'পেছনে',
    kycContinueButton: 'এগিয়ে যান',
    kycSavingButton: 'সংরক্ষণ হচ্ছে...',
    kycStepSavedMessage: 'অগ্রগতি সংরক্ষিত হয়েছে। পরবর্তী ধাপে যান।',
    kycAreasTitle: 'কাজের এলাকা',
    kycAreaSearchPlaceholder: 'এলাকার নাম বা ৬-অঙ্কের পিনকোড খুঁজুন',
    kycPincodePlaceholder: 'এলাকা খুঁজুন বা ৬-অঙ্কের পিনকোড লিখুন (যেমন 700001)',
    kycCheckPincodeButton: 'পিনকোড যাচাই',
    kycCheckingPincodeButton: 'যাচাই হচ্ছে...',
    kycPincodeNotServiceable: 'এই পিনকোডে বর্তমানে পরিষেবা উপলব্ধ নয়।',
    kycInvalidPincodeError: 'সঠিক ৬-অঙ্কের পিনকোড লিখুন।',
    kycAreaAddedTemplate: 'পরিষেবা এলাকা যোগ হয়েছে: {{name}}',
    kycSelectedAreasLabel: 'নির্বাচিত কাজের এলাকা',
    kycNoAreasSelected: 'এখনও কোনো কাজের এলাকা নির্বাচিত হয়নি। বেছে নিতে নিচের কার্ডে ট্যাপ করুন।',
    kycNoMatchingAreas: 'মিলে যাওয়া কোনো এলাকা পাওয়া যায়নি। ৬-অঙ্কের পিনকোড যাচাই করে দেখুন।',
    kycPincodesLabel: 'পিনকোড',
    kycSelectAreaError: 'এগিয়ে যেতে কমপক্ষে ১টি কাজের এলাকা নির্বাচন করুন।',
    kycSelectCategoryError: 'এগিয়ে যেতে কমপক্ষে ১টি দক্ষতা বিভাগ নির্বাচন করুন।',
    kycCategoriesTitle: 'দক্ষতা বিভাগ',
    kycBankTitle: 'ব্যাংক ও UPI তথ্য',
    kycBankTrustNote: 'সাপ্তাহিক ব্যাংক পেমেন্টের জন্য ব্যবহৃত হয়। আপনার তথ্য এনক্রিপ্ট করা থাকে।',
    kycBankKeepExistingHint: 'সংরক্ষিত ব্যাংক অ্যাকাউন্ট রাখতে অ্যাকাউন্ট নম্বর খালি রাখুন।',
    kycBankExistingLabel: 'সংরক্ষিত অ্যাকাউন্ট',
    kycAccountHolderLabel: 'অ্যাকাউন্টধারীর নাম',
    kycAccountHolderPlaceholder: 'ব্যাংক পাসবুক অনুযায়ী নাম',
    kycAccountNumberLabel: 'ব্যাংক অ্যাকাউন্ট নম্বর',
    kycAccountNumberPlaceholder: '৬–২৪ অঙ্কের অ্যাকাউন্ট নম্বর লিখুন',
    kycIfscLabel: 'IFSC কোড',
    kycIfscPlaceholder: 'যেমন SBIN0001234',
    kycUpiLabel: 'UPI ID (ঐচ্ছিক)',
    kycUpiPlaceholder: 'যেমন partner@upi',
    kycSavePrefsButton: 'সংরক্ষণ ও এগিয়ে যান',
    kycPrefsSavedMessage: 'পরিষেবা পছন্দ ও ব্যাংক তথ্য সংরক্ষিত হয়েছে।',
    kycSelectAreaAndCategoryError: 'কমপক্ষে ১টি পরিষেবা এলাকা এবং ১টি বিভাগ নির্বাচন করুন।',
    kycInvalidBankError: 'সঠিক অ্যাকাউন্টধারী, অ্যাকাউন্ট নম্বর (৬–২৪ অক্ষর) এবং IFSC কোড দিন।',
    kycDocsTitle: 'KYC নথি (সব ৪টি আবশ্যিক)',
    kycDocsProgressTemplate: '{{total}}টির মধ্যে {{uploaded}}টি আপলোড হয়েছে',
    kycPhotoTip: 'ছবির টিপস: ভালো আলো ব্যবহার করুন এবং ৪টি কোণ ও লেখা স্পষ্ট রাখুন।',
    kycDocAadhaar: 'আধার কার্ড',
    kycDocPan: 'প্যান কার্ড',
    kycDocAddressProof: 'ঠিকানার প্রমাণ',
    kycDocBankProof: 'ব্যাংকের প্রমাণ (পাসবুক / বাতিল চেক)',
    kycDocNumberPlaceholder: 'নথি নম্বর (ঐচ্ছিক, ন্যূনতম ৪ অক্ষর)',
    kycDocUploadButton: 'ফাইল / ছবি আপলোড করুন',
    kycDocUploadingButton: 'আপলোড হচ্ছে...',
    kycDocUploadedMessage: 'KYC নথি আপলোড হয়েছে।',
    kycDocNotUploaded: 'আপলোড করা হয়নি',
    kycDocStatusPending: 'পর্যালোচনা বাকি',
    kycDocStatusApproved: 'অনুমোদিত',
    kycDocStatusRejected: 'প্রত্যাখ্যাত',
    kycRejectionReasonLabel: 'প্রত্যাখ্যানের কারণ',
    kycSubmitTitle: 'আবেদন জমা দিন',
    kycSubmitTerms: 'আমি নিশ্চিত করছি যে সব KYC নথি আসল এবং পার্টনার শর্তাবলী মেনে নিচ্ছি।',
    kycSubmitButton: 'আবেদন জমা দিন',
    kycSubmittingButton: 'জমা হচ্ছে...',
    kycSubmittedMessage: 'আবেদন জমা হয়েছে! এখন যাচাই পর্যালোচনাধীন।',
    kycMissingDocsError: 'জমা দেওয়ার আগে অনুগ্রহ করে সব ৪টি KYC নথি আপলোড করুন।',
    kycTermsRequiredError: 'জমা দেওয়ার আগে অনুগ্রহ করে পার্টনার শর্তে সম্মত হন।',
    kycReviewTitle: 'আবেদন পর্যালোচনাধীন',
    kycReviewSubmittedSubtitle: 'আপনার আবেদন জমা দেওয়া হয়েছে এবং যাচাইয়ের অপেক্ষায় রয়েছে।',
    kycReviewUnderReviewSubtitle:
      'আমাদের যাচাই দল আপনার নথি পর্যালোচনা করছে। অনুমোদিত হলে আপনাকে জানানো হবে।',
    kycReviewApprovedSubtitle: 'আপনার KYC অনুমোদিত হয়েছে! আপনার পার্টনার অ্যাকাউন্ট শীঘ্রই সক্রিয় হবে।',
    kycReviewRejectedTitle: 'পদক্ষেপ প্রয়োজন',
    kycReviewRejectedSubtitle:
      'অনুগ্রহ করে নিচে চিহ্নিত প্রত্যাখ্যাত নথিগুলো পুনরায় আপলোড করুন এবং আবেদন আবার জমা দিন।',
    kycResubmitDocButton: 'নতুন নথি আপলোড করুন',
    kycResubmitApplicationButton: 'আবেদন পুনরায় জমা দিন',
    kycEditDetailsButton: 'তথ্য সম্পাদনা করুন',

    jobsTitle: 'কাজ ও সম্পাদন',
    jobsSubtitle: 'উপলব্ধতা পরিবর্তন করুন, কাছাকাছি কাজ নিন এবং সক্রিয় কাজ সম্পন্ন করুন।',
    onlineLabel: 'অনলাইন — কাজ পাচ্ছেন',
    offlineLabel: 'অফলাইন',
    goOnlineButton: 'অনলাইন হন',
    goOfflineButton: 'অফলাইন হন',
    nowOnlineMessage: 'আপনি এখন অনলাইন এবং কাছাকাছি কাজের জন্য উপলব্ধ।',
    nowOfflineMessage: 'আপনি এখন অফলাইন।',
    onlineLockedNotice: 'আপনার সক্রিয় কাজ সম্পন্ন না হওয়া পর্যন্ত অনলাইন অবস্থা লক থাকবে।',
    onlineLockedError: 'সক্রিয় কাজ চলার সময় আপনি অফলাইন হতে পারবেন না।',
    offlineQueueBannerTemplate: '{{count}}টি কাজের স্ট্যাটাস আপডেট অফলাইন সারিতে রয়েছে।',
    syncQueueButton: 'অফলাইন সারি সিঙ্ক করুন',
    syncingQueueButton: 'সিঙ্ক হচ্ছে...',
    queueSyncedMessageTemplate: '{{count}}টি সারিবদ্ধ আপডেট সিঙ্ক হয়েছে।',
    queueSyncPartialError: 'কিছু অফলাইন আপডেট এখনও সিঙ্ক হয়নি। সেগুলো সারিতে সংরক্ষিত আছে।',
    queuedOfflineMessage: 'নেটওয়ার্ক নেই — স্ট্যাটাস আপডেট অফলাইন সারিতে সংরক্ষিত হয়েছে।',
    nearbyJobsTitle: 'কাছাকাছি কাজের অফার',
    noNearbyJobs: 'এই মুহূর্তে কাছাকাছি কোনো কাজ নেই। অনলাইন থাকুন ও রিফ্রেশ করুন।',
    activeAssignedJobsTitle: 'আমার সক্রিয় কাজ',
    acceptJobButton: 'গ্রহণ করুন',
    declineJobButton: 'প্রত্যাখ্যান করুন',
    openJobButton: 'কাজ খুলুন',
    jobAcceptedMessage: 'কাজ গৃহীত হয়েছে!',
    jobDeclinedMessage: 'কাজের অফার প্রত্যাখ্যান করা হয়েছে।',
    distanceAwayTemplate: '{{km}} কিমি দূরে',
    distancePendingLabel: 'দূরত্ব নির্ধারিত নয়',
    earningLabel: 'আপনার আয়',
    platformFeeLabel: 'প্ল্যাটফর্ম ফি / কমিশন',
    netPayoutLabel: 'আপনার নিট আয়',
    bookingTotalLabel: 'মোট বিল',
    activeJobTitle: 'সক্রিয় কাজ সম্পাদন',
    activeJobCloseButton: 'বন্ধ করুন',
    callCustomerButton: 'গ্রাহককে কল করুন',
    navigateButton: 'নেভিগেট করুন',
    noCustomerPhoneError: 'এই বুকিং স্ন্যাপশটে গ্রাহকের ফোন নম্বর নেই।',
    statusStepperTitle: 'কাজের অগ্রগতি ধাপ',
    jobStatusRequested: 'অনুরোধকৃত',
    jobStatusConfirmed: 'নিশ্চিত',
    jobStatusAssigned: 'নির্ধারিত',
    jobStatusOnTheWay: 'পথে আছেন',
    jobStatusArrived: 'পৌঁছেছেন',
    jobStatusInProgress: 'চলমান',
    jobStatusCompleted: 'সম্পন্ন',
    jobStatusCancelled: 'বাতিল',
    actionMarkOnTheWay: 'পথে আছেন চিহ্নিত করুন',
    actionMarkArrived: 'পৌঁছেছেন চিহ্নিত করুন',
    actionStartJob: 'শুরুর OTP যাচাই ও কাজ শুরু',
    actionCompleteJob: 'শেষের OTP যাচাই ও কাজ সম্পন্ন',
    startOtpLabel: 'গ্রাহকের শুরুর OTP',
    endOtpLabel: 'গ্রাহকের শেষের OTP',
    jobOtpPlaceholder: '৪–৬ অঙ্কের OTP লিখুন',
    jobOtpRequiredError: 'এগিয়ে যেতে গ্রাহকের OTP লিখুন।',
    invalidJobOtpError: 'কাজের OTP ৪ থেকে ৬ অঙ্কের হতে হবে।',
    jobStatusUpdatedMessage: 'কাজের অবস্থা আপডেট হয়েছে।',
    checklistTitle: 'পরিষেবা মান চেকলিস্ট',
    checklistItemTools: 'প্রয়োজনীয় যন্ত্রপাতি ও অংশ যাচাই করা হয়েছে',
    checklistItemSafety: 'সুরক্ষা ও পরিচ্ছন্নতা বিধি মানা হয়েছে',
    checklistItemWorkArea: 'কাজের পর কাজের জায়গা পরিষ্কার করা হয়েছে',
    checklistItemTested: 'গ্রাহকের সাথে যন্ত্র/পরিষেবা পরীক্ষা করা হয়েছে',
    photosTitle: 'কাজের আগে ও পরের ছবি',
    beforePhotosLabel: 'আগের ছবি',
    afterPhotosLabel: 'পরের ছবি',
    uploadBeforePhotoButton: '+ আগের ছবি',
    uploadAfterPhotoButton: '+ পরের ছবি',
    photoAttachedMessage: 'ছবি আপলোড ও সংযুক্ত হয়েছে।',
    locationPingTitle: 'লাইভ লোকেশন শেয়ারিং',
    locationSharingActive: 'লাইভ লোকেশন শেয়ারিং সক্রিয়',
    locationSharingPaused: 'লোকেশন শেয়ারিং বিরতিতে আছে',
    sendLocationButton: 'বর্তমান লোকেশন শেয়ার করুন',
    sendingLocationButton: 'লোকেশন শেয়ার হচ্ছে...',
    autoPingToggleLabel: 'পথে থাকলে অটো-শেয়ার করুন',
    locationSentMessage: 'বর্তমান লোকেশন শেয়ার করা হয়েছে।',
    extrasTitle: 'রেট-কার্ড অতিরিক্ত কাজ',
    rateCardLabel: 'রেট কার্ড থেকে বাছুন',
    extraTitleLabel: 'অতিরিক্ত কাজের নাম',
    extraTitlePlaceholder: 'যেমন অতিরিক্ত কপার পাইপ (1m)',
    extraQtyLabel: 'পরিমাণ',
    extraPriceLabel: 'একক মূল্য (₹)',
    addExtraButton: 'অতিরিক্ত কাজ যোগ করুন',
    extraAddedMessage: 'অনুমোদনের জন্য অতিরিক্ত কাজ গ্রাহকের কাছে পাঠানো হয়েছে।',
    invalidExtraError: 'সঠিক নাম, পরিমাণ (>= 1) এবং মূল্য (>= 0) লিখুন।',
    paymentTitle: 'নগদ / UPI পেমেন্ট নথিভুক্ত করুন',
    paymentCash: 'নগদ',
    paymentUpi: 'UPI',
    paymentAmountLabel: 'সংগৃহীত পরিমাণ (₹)',
    recordPaymentButton: 'পেমেন্ট নথিভুক্ত করুন',
    paymentRecordedMessage: 'পেমেন্ট সফলভাবে নথিভুক্ত হয়েছে।',
    invalidPaymentError: 'সঠিক অ-ঋণাত্মক পেমেন্ট পরিমাণ লিখুন।',
    sosTitle: 'জরুরি সুরক্ষা (SOS)',
    sosNotePlaceholder: 'ঐচ্ছিক জরুরি নোট...',
    triggerSosButton: 'SOS সতর্কতা পাঠান',
    sosTriggeredTemplate: 'SOS সতর্কতা #{{id}} তৈরি হয়েছে ({{status}})। সাপোর্ট জানানো হয়েছে।',

    scheduleTitle: 'আসন্ন সময়সূচি',
    scheduleSubtitle: 'আপনার গৃহীত এবং সক্রিয় বুকিংসমূহ।',
    noScheduledJobs: 'এখনও কোনো নির্ধারিত কাজ নেই।',
    manageJobButton: 'কাজে খুলুন',

    earningsTitle: 'আয় ও নগদ হিসাব',
    earningsSubtitle: 'সম্পন্ন কাজ, কমিশন, হাতে থাকা নগদ এবং নিট প্রাপ্য দেখুন।',
    completedJobsLabel: 'সম্পন্ন কাজ',
    totalEarnedLabel: 'মোট আয়',
    commissionDeductedLabel: 'প্ল্যাটফর্ম কমিশন',
    cashHeldLabel: 'আপনার হাতে নগদ',
    netPayableLabel: 'আপনাকে প্রদেয় নিট',
    owesPlatformLabel: 'Pariseva-কে দেয়',
    ticketsTitle: 'সাপোর্ট টিকিট',
    ticketsSubtitle: 'সমস্যা জানান বা Pariseva পার্টনার সাপোর্টের সাথে যোগাযোগ করুন।',
    createTicketTitle: 'নতুন সাপোর্ট টিকিট খুলুন',
    ticketSubjectLabel: 'বিষয়',
    ticketSubjectPlaceholder: 'যেমন পেমেন্ট প্রশ্ন বা গ্রাহক সমস্যা',
    ticketMessageLabel: 'বার্তা',
    ticketMessagePlaceholder: 'আপনার সমস্যা বিস্তারিত লিখুন...',
    ticketPriorityLabel: 'অগ্রাধিকার',
    ticketPriorityLow: 'নিম্ন',
    ticketPriorityNormal: 'সাধারণ',
    ticketPriorityHigh: 'উচ্চ',
    ticketPriorityUrgent: 'জরুরি',
    ticketBookingIdLabel: 'বুকিং ID (ঐচ্ছিক)',
    ticketBookingIdPlaceholder: 'প্রযোজ্য হলে বুকিং UUID দিন',
    createTicketButton: 'টিকিট জমা দিন',
    ticketCreatedMessage: 'সাপোর্ট টিকিট তৈরি হয়েছে।',
    invalidTicketError: 'বিষয় এবং বার্তা প্রতিটি কমপক্ষে ৩ অক্ষরের হতে হবে।',
    noTickets: 'এখনও কোনো সাপোর্ট টিকিট নেই।',
    ticketReplyPlaceholder: 'উত্তর লিখুন...',
    sendReplyButton: 'উত্তর পাঠান',
    replySentMessage: 'উত্তর পাঠানো হয়েছে।',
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
