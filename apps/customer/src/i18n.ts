import {
  AddressLabel,
  BookingExtra,
  BookingStatus,
  Gender,
  LanguageCode,
  TicketPriority,
  TicketStatus,
} from '@pariseva/shared';

export interface LanguageOption {
  code: LanguageCode;
  shortLabel: string;
  nativeLabel: string;
  englishLabel: string;
}

export const SUPPORTED_LANGUAGES: readonly LanguageOption[] = [
  { code: 'en', shortLabel: 'EN', nativeLabel: 'English', englishLabel: 'English' },
  { code: 'hi', shortLabel: 'हि', nativeLabel: 'हिन्दी', englishLabel: 'Hindi' },
  { code: 'bn', shortLabel: 'বাং', nativeLabel: 'বাংলা', englishLabel: 'Bengali' },
];

export interface CustomerTranslations {
  appName: string;
  appTagline: string;
  stepBadge: string;
  backendHealth: string;
  footerHealthLabel: string;
  changeLanguage: string;
  languageTitle: string;
  languageSubtitle: string;
  languageContinue: string;
  languageSaving: string;
  welcomeTitle: string;
  welcomeSubtitle: string;
  welcomeContinue: string;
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

  // Navigation Tabs
  tabHome: string;
  tabCart: string;
  tabBookings: string;
  tabSupport: string;
  tabProfile: string;

  // Common actions
  loadingLabel: string;
  refreshLabel: string;
  backLabel: string;
  closeLabel: string;
  applyLabel: string;
  removeLabel: string;
  cancelLabel: string;
  submitLabel: string;

  // Home & Catalog (Step 2)
  homeTitle: string;
  pincodeLabel: string;
  pincodePlaceholder: string;
  checkPincode: string;
  checkingPincode: string;
  invalidPincodeError: string;
  serviceableIn: string;
  notServiceable: string;
  clearArea: string;
  featuredBanners: string;
  categoriesTitle: string;
  allCategories: string;
  searchPlaceholder: string;
  searchButton: string;
  clearSearch: string;
  servicesTitle: string;
  noServicesFound: string;
  durationMins: string;
  visitingCharge: string;
  areaPriceLabel: string;
  priceOnAreaCheck: string;
  viewDetails: string;
  inclusionsTitle: string;
  exclusionsTitle: string;
  faqsTitle: string;
  variantsTitle: string;
  addonsTitle: string;
  quantityLabel: string;
  priceSummaryTitle: string;
  baseAndOptions: string;
  gstLabel: string;
  totalLabel: string;
  addToCart: string;
  addedToCartToast: string;
  removedFromCartToast: string;
  bookNow: string;
  deliveringToPrefix: string;
  setLocationLabel: string;
  heroHeadline: string;
  heroSubtext: string;
  fromPricePrefix: string;
  addServiceButton: string;
  addedServiceButton: string;
  proAvailableSingular: string;
  proAvailablePlural: string;
  verifiedBadge: string;
  partnerHighlightsTitle: string;
  partnerCustomQuoteLabel: string;
  selectServicePrompt: string;
  selectBookingPrompt: string;

  // Cart & Confirmed Timeslot
  viewCartPickSlot: string;
  cartItemSingular: string;
  cartItemPlural: string;
  cartTitle: string;
  emptyCartTitle: string;
  emptyCartSubtitle: string;
  browseServicesButton: string;
  addAnotherService: string;
  confirmTimeslotButton: string;
  timeslotConfirmedLabel: string;
  changeLabel: string;
  proceedToCheckoutButton: string;
  confirmTimeslotFirstError: string;
  categoryMismatchTitle: string;
  categoryMismatchBody: string;
  replaceCartButton: string;
  keepCartButton: string;
  backToCart: string;
  bookingCreatedToast: string;
  areaPricePendingHint: string;
  selectedServicesLabel: string;

  // Checkout (Step 4)
  checkoutTitle: string;
  backToCatalog: string;
  savedAddressesTitle: string;
  addAddressButton: string;
  hideAddressForm: string;
  noAddressesYet: string;
  addressLabelTitle: string;
  addressLabels: Record<AddressLabel, string>;
  houseNoLabel: string;
  houseNoPlaceholder: string;
  streetLabel: string;
  streetPlaceholder: string;
  cityLabel: string;
  cityPlaceholder: string;
  landmarkLabel: string;
  landmarkPlaceholder: string;
  pincodeFieldLabel: string;
  pinpointOnMapMode: string;
  typeAddressMode: string;
  verifyOnMapButton: string;
  verifyingOnMap: string;
  verifiedOnMapLabel: string;
  addressNotFoundError: string;
  useCurrentLocation: string;
  locatingLabel: string;
  locationDetectedMsg: string;
  searchPlacePlaceholder: string;
  searchingPlaces: string;
  noPlacesFound: string;
  mapPickerHint: string;
  makeDefaultAddress: string;
  saveAddressButton: string;
  savingAddress: string;
  deleteAddress: string;
  addressRequiredError: string;
  invalidAddressError: string;
  slotDateTitle: string;
  availableSlotsTitle: string;
  noSlotsAvailable: string;
  slotsLeft: string;
  slotRequiredError: string;
  chooseProviderTitle: string;
  fastestAvailableProvider: string;
  fastestAvailableProviderDesc: string;
  noSpecificProvidersAvailable: string;
  providerFromPrefix: string;
  providerComingFromPrefix: string;
  providerKmAwaySuffix: string;
  providerJobsDoneSuffix: string;
  providerReliableSuffix: string;
  payAfterServiceNote: string;
  notesLabel: string;
  notesPlaceholder: string;
  subtotalLabel: string;
  discountLabel: string;
  placeBookingButton: string;
  placingBooking: string;

  // Bookings, Tracking, Extras, Payments, Invoice, Ratings, SOS (Steps 4–8)
  bookingsTitle: string;
  noBookingsYet: string;
  bookingCodeLabel: string;
  bookingStatusLabels: Record<BookingStatus, string>;
  backToBookings: string;
  bookingItemsTitle: string;
  statusHistoryTitle: string;
  assignedProviderTitle: string;
  callProvider: string;
  providerRatingLabel: string;
  providerTierLabel: string;
  otpsTitle: string;
  startOtpLabel: string;
  endOtpLabel: string;
  startOtpHelper: string;
  endOtpHelper: string;
  otpPendingNote: string;
  liveTrackingTitle: string;
  trackingConnected: string;
  trackingConnecting: string;
  trackingDisconnected: string;
  connectTracking: string;
  disconnectTracking: string;
  etaLabel: string;
  etaMinutesSuffix: string;
  partnerEtaPrefix: string;
  partnerEtaSuffix: string;
  mapDestinationLabel: string;
  mapPartnerLabel: string;
  waitingForLocation: string;
  extrasTitle: string;
  noExtrasYet: string;
  extraStatusLabels: Record<BookingExtra['status'], string>;
  approveExtra: string;
  rejectExtra: string;
  paymentTitle: string;
  confirmPaymentButton: string;
  confirmingPayment: string;
  paymentConfirmedBadge: string;
  viewInvoiceButton: string;
  loadingInvoice: string;
  invoiceTitle: string;
  invoiceNumberLabel: string;
  issuedAtLabel: string;
  gstBreakupLabel: string;
  cancelBookingButton: string;
  cancelReasonPlaceholder: string;
  confirmCancelButton: string;
  cancelReasonError: string;
  rescheduleBookingButton: string;
  confirmRescheduleButton: string;
  requestDifferentProviderButton: string;
  reassignReasonPlaceholder: string;
  reassignReasonError: string;
  confirmReassignButton: string;
  reassignSuccessToast: string;
  rateBookingTitle: string;
  serviceStarsLabel: string;
  providerStarsLabel: string;
  ratingCommentPlaceholder: string;
  submitRatingButton: string;
  submittingRating: string;
  ratingSubmittedSuccess: string;
  sosButton: string;
  sosNotePlaceholder: string;
  confirmSosButton: string;
  sosTriggeredSuccess: string;

  // Support & Notifications (Steps 3, 8)
  supportTitle: string;
  ticketsTab: string;
  notificationsTab: string;
  noNotificationsYet: string;
  markReadButton: string;
  readBadge: string;
  unreadBadge: string;
  newTicketTitle: string;
  ticketSubjectLabel: string;
  ticketSubjectPlaceholder: string;
  ticketMessageLabel: string;
  ticketMessagePlaceholder: string;
  ticketPriorityLabel: string;
  ticketPriorityLabels: Record<TicketPriority, string>;
  ticketBookingLabel: string;
  generalTicketOption: string;
  createTicketButton: string;
  creatingTicket: string;
  ticketValidationError: string;
  ticketsListTitle: string;
  noTicketsYet: string;
  ticketStatusLabels: Record<TicketStatus, string>;
  ticketMessagesTitle: string;
  replyPlaceholder: string;
  sendReplyButton: string;
  sendingReply: string;

  // Profile DPDP (Step 10)
  dpdpSectionTitle: string;
  dpdpSectionDesc: string;
  exportDataButton: string;
  exportingData: string;
  exportSuccessMsg: string;
  deleteAccountButton: string;
  deleteConfirmPrompt: string;
  confirmDeleteButton: string;
  deletingAccount: string;
  deleteSuccessMsg: string;
  requestStatusLabel: string;
}

export const translations: Record<LanguageCode, CustomerTranslations> = {
  en: {
    appName: 'Pariseva',
    appTagline: 'Book trusted local home services.',
    stepBadge: 'Customer App',
    backendHealth: 'API Health',
    footerHealthLabel: 'Service Status',
    changeLanguage: 'Change Language',
    languageTitle: 'Choose your language',
    languageSubtitle: 'Select your preferred language for Pariseva.',
    languageContinue: 'Continue',
    languageSaving: 'Saving...',
    welcomeTitle: 'Welcome to Pariseva!',
    welcomeSubtitle: 'What should we call you? Enter your full name to personalize your bookings.',
    welcomeContinue: 'Continue to Home',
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
    profileBadge: 'Account · Profile',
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

    tabHome: 'Home',
    tabCart: 'Cart',
    tabBookings: 'Bookings',
    tabSupport: 'Support',
    tabProfile: 'Profile',

    loadingLabel: 'Loading...',
    refreshLabel: 'Refresh',
    backLabel: 'Back',
    closeLabel: 'Close',
    applyLabel: 'Apply',
    removeLabel: 'Remove',
    cancelLabel: 'Cancel',
    submitLabel: 'Submit',

    homeTitle: 'Discover Local Services',
    pincodeLabel: 'Service Pincode',
    pincodePlaceholder: 'e.g. 700001',
    checkPincode: 'Check Area',
    checkingPincode: 'Checking...',
    invalidPincodeError: 'Enter a valid 6-digit pincode.',
    serviceableIn: 'Serving area:',
    notServiceable: 'Sorry, this pincode is not serviceable yet.',
    clearArea: 'All Areas',
    featuredBanners: 'Featured',
    categoriesTitle: 'Categories',
    allCategories: 'All',
    searchPlaceholder: 'Search AC repair, plumbing, cleaning...',
    searchButton: 'Search',
    clearSearch: 'Clear',
    servicesTitle: 'Available Services',
    noServicesFound: 'No matching services found.',
    durationMins: 'mins',
    visitingCharge: 'Visiting charge',
    areaPriceLabel: 'Price',
    priceOnAreaCheck: 'Select pincode for area price',
    viewDetails: 'View Details',
    inclusionsTitle: 'What is included',
    exclusionsTitle: 'What is excluded',
    faqsTitle: 'Frequently Asked Questions',
    variantsTitle: 'Choose Variant',
    addonsTitle: 'Add-ons',
    quantityLabel: 'Quantity',
    priceSummaryTitle: 'Estimated Price Breakdown',
    baseAndOptions: 'Service & options',
    gstLabel: 'GST',
    totalLabel: 'Total',
    addToCart: 'Add to Cart',
    addedToCartToast: 'Added to cart',
    removedFromCartToast: 'Removed from cart',
    bookNow: 'Book Now',
    deliveringToPrefix: 'Delivering to',
    setLocationLabel: 'Set Service Pincode',
    heroHeadline: 'Verified Local Pros • Pay After Service',
    heroSubtext:
      'Background-checked professionals with transparent partner pricing & live tracking.',
    fromPricePrefix: 'From',
    addServiceButton: 'Add Service',
    addedServiceButton: 'Added ✓',
    proAvailableSingular: 'pro nearby',
    proAvailablePlural: 'pros nearby',
    verifiedBadge: 'Verified',
    partnerHighlightsTitle: 'Partner Notes',
    partnerCustomQuoteLabel: 'Partner quote',
    selectServicePrompt: 'Select any service to inspect inclusions, variants & pricing.',
    selectBookingPrompt: 'Select a booking to view live tracking, OTPs, and invoice.',

    viewCartPickSlot: 'View Cart & Pick Timeslot',
    cartItemSingular: 'item',
    cartItemPlural: 'items',
    cartTitle: 'Your Service Cart',
    emptyCartTitle: 'Your cart is empty',
    emptyCartSubtitle: 'Browse local home services and add them to your cart to pick a timeslot.',
    browseServicesButton: 'Browse Services',
    addAnotherService: '+ Add another service',
    confirmTimeslotButton: 'Confirm Timeslot',
    timeslotConfirmedLabel: 'Timeslot Confirmed',
    changeLabel: 'Change',
    proceedToCheckoutButton: 'Proceed to Checkout',
    confirmTimeslotFirstError:
      'Please select an address, date, and time slot, then tap Confirm Timeslot.',
    categoryMismatchTitle: 'Replace cart items?',
    categoryMismatchBody:
      'A booking can include services from one category at a time. Replace your current cart with this service?',
    replaceCartButton: 'Replace Cart',
    keepCartButton: 'Keep Existing Cart',
    backToCart: 'Back to Cart',
    bookingCreatedToast: 'Booking placed successfully!',
    areaPricePendingHint: 'Select your address below to confirm area pricing.',
    selectedServicesLabel: 'Selected Services',

    checkoutTitle: 'Checkout & Schedule',
    backToCatalog: 'Back to Service',
    savedAddressesTitle: '1. Service Address',
    addAddressButton: '+ Add New Address',
    hideAddressForm: 'Hide Address Form',
    noAddressesYet: 'No saved addresses yet. Add one below.',
    addressLabelTitle: 'Label',
    addressLabels: {
      home: 'Home',
      work: 'Work',
      other: 'Other',
    },
    houseNoLabel: 'House / Flat No.',
    houseNoPlaceholder: 'Flat 4B, Lotus Residency',
    streetLabel: 'Street / Locality',
    streetPlaceholder: 'MG Road, Sector 5',
    cityLabel: 'City',
    cityPlaceholder: 'e.g. Kolkata',
    landmarkLabel: 'Landmark (optional)',
    landmarkPlaceholder: 'Near City Mall',
    pincodeFieldLabel: '6-digit Pincode',
    pinpointOnMapMode: 'Pinpoint on Map',
    typeAddressMode: 'Type Address',
    verifyOnMapButton: 'Verify on Map',
    verifyingOnMap: 'Verifying on map...',
    verifiedOnMapLabel: '✓ Verified on map',
    addressNotFoundError:
      'Address not found. Please check street, city, or pincode—or switch to Pinpoint on Map.',
    useCurrentLocation: 'Use Current Location',
    locatingLabel: 'Detecting location...',
    locationDetectedMsg: 'Location updated from GPS.',
    searchPlacePlaceholder: 'Search locality, street, or pincode...',
    searchingPlaces: 'Searching...',
    noPlacesFound: 'No matching places found. Drag the map pin instead.',
    mapPickerHint: 'Drag the map or tap to place the pin at your doorstep.',
    makeDefaultAddress: 'Set as default address',
    saveAddressButton: 'Save Address',
    savingAddress: 'Saving address...',
    deleteAddress: 'Delete',
    addressRequiredError: 'Please select or add a service address.',
    invalidAddressError:
      'Please enter house number, street, 6-digit pincode, and pin your location on the map.',
    slotDateTitle: '2. Select Date & Time Slot',
    availableSlotsTitle: 'Available Slots',
    noSlotsAvailable: 'No available slots for this date.',
    slotsLeft: 'left',
    slotRequiredError: 'Please pick an available time slot.',
    chooseProviderTitle: 'Choose Your Service Provider',
    fastestAvailableProvider: 'Fastest Available (Auto-Assign)',
    fastestAvailableProviderDesc:
      'Automatically matches you with the best available partner for your slot.',
    noSpecificProvidersAvailable:
      'No individual partners listed for this slot yet. Fastest Available will auto-assign the nearest verified partner.',
    providerFromPrefix: 'From',
    providerComingFromPrefix: 'Coming from',
    providerKmAwaySuffix: 'km away',
    providerJobsDoneSuffix: 'jobs done',
    providerReliableSuffix: 'reliable',
    payAfterServiceNote: 'Pay after service via Cash or UPI directly to your partner.',
    notesLabel: 'Special Notes (optional)',
    notesPlaceholder: 'Gate code, landmarks, or service instructions...',
    subtotalLabel: 'Subtotal',
    discountLabel: 'Coupon Discount',
    placeBookingButton: 'Place Booking',
    placingBooking: 'Placing booking...',

    bookingsTitle: 'My Bookings',
    noBookingsYet: 'You have no bookings yet.',
    bookingCodeLabel: 'Code',
    bookingStatusLabels: {
      requested: 'Requested',
      confirmed: 'Confirmed',
      assigned: 'Assigned',
      on_the_way: 'On the way',
      arrived: 'Arrived',
      in_progress: 'In progress',
      completed: 'Completed',
      cancelled: 'Cancelled',
    },
    backToBookings: 'Back to Bookings',
    bookingItemsTitle: 'Booked Services',
    statusHistoryTitle: 'Status Timeline',
    assignedProviderTitle: 'Assigned Partner',
    callProvider: 'Call Partner',
    providerRatingLabel: 'Rating',
    providerTierLabel: 'Tier',
    otpsTitle: 'Verification OTPs',
    startOtpLabel: 'Start Job OTP',
    endOtpLabel: 'End Job OTP',
    startOtpHelper: 'Share this Start OTP when your partner arrives',
    endOtpHelper: 'Share this End OTP only after checking the completed work',
    otpPendingNote: 'Your Start OTP will appear here once your partner is on the way or arrives.',
    liveTrackingTitle: 'Live Partner Tracking',
    trackingConnected: 'Live',
    trackingConnecting: 'Connecting...',
    trackingDisconnected: 'Disconnected',
    connectTracking: 'Connect Live Tracking',
    disconnectTracking: 'Disconnect',
    etaLabel: 'Estimated ETA',
    etaMinutesSuffix: 'mins',
    partnerEtaPrefix: 'Partner is ~',
    partnerEtaSuffix: 'mins away',
    mapDestinationLabel: 'Service Address',
    mapPartnerLabel: 'Partner',
    waitingForLocation: 'Waiting for partner live location...',
    extrasTitle: 'Extra Work Requests',
    noExtrasYet: 'No extra work items added.',
    extraStatusLabels: {
      pending: 'Pending Approval',
      approved: 'Approved',
      rejected: 'Rejected',
    },
    approveExtra: 'Approve',
    rejectExtra: 'Reject',
    paymentTitle: 'Payment & Invoice',
    confirmPaymentButton: 'Confirm Cash / UPI Payment',
    confirmingPayment: 'Confirming...',
    paymentConfirmedBadge: 'Payment Confirmed',
    viewInvoiceButton: 'View GST Invoice',
    loadingInvoice: 'Loading invoice...',
    invoiceTitle: 'Tax Invoice',
    invoiceNumberLabel: 'Invoice #',
    issuedAtLabel: 'Issued',
    gstBreakupLabel: 'GST Breakup',
    cancelBookingButton: 'Cancel Booking',
    cancelReasonPlaceholder: 'Reason for cancellation...',
    confirmCancelButton: 'Confirm Cancellation',
    cancelReasonError: 'Please provide a reason (at least 2 characters).',
    rescheduleBookingButton: 'Reschedule',
    confirmRescheduleButton: 'Confirm Reschedule',
    requestDifferentProviderButton: 'Request Different Provider',
    reassignReasonPlaceholder: 'Reason for requesting a different partner (optional)...',
    reassignReasonError: 'Please enter at least 2 characters or leave the reason blank.',
    confirmReassignButton: 'Confirm Different Provider',
    reassignSuccessToast: 'Reassignment requested. Finding another verified partner.',
    rateBookingTitle: 'Rate Your Experience',
    serviceStarsLabel: 'Service Quality',
    providerStarsLabel: 'Partner Rating',
    ratingCommentPlaceholder: 'Share feedback (optional)...',
    submitRatingButton: 'Submit Rating',
    submittingRating: 'Submitting...',
    ratingSubmittedSuccess: 'Thank you for your rating!',
    sosButton: 'SOS Emergency',
    sosNotePlaceholder: 'Optional emergency note...',
    confirmSosButton: 'Send SOS Alert Now',
    sosTriggeredSuccess: 'SOS Alert sent to operations team!',

    supportTitle: 'Support & Notifications',
    ticketsTab: 'Support Tickets',
    notificationsTab: 'Notifications',
    noNotificationsYet: 'No notifications yet.',
    markReadButton: 'Mark as read',
    readBadge: 'Read',
    unreadBadge: 'Unread',
    newTicketTitle: 'Raise a Support Ticket',
    ticketSubjectLabel: 'Subject',
    ticketSubjectPlaceholder: 'Brief summary of your issue',
    ticketMessageLabel: 'Message',
    ticketMessagePlaceholder: 'Describe what happened...',
    ticketPriorityLabel: 'Priority',
    ticketPriorityLabels: {
      low: 'Low',
      normal: 'Normal',
      high: 'High',
      urgent: 'Urgent',
    },
    ticketBookingLabel: 'Related Booking (optional)',
    generalTicketOption: 'General Inquiry',
    createTicketButton: 'Create Ticket',
    creatingTicket: 'Creating ticket...',
    ticketValidationError: 'Subject and message must each be at least 3 characters.',
    ticketsListTitle: 'Your Tickets',
    noTicketsYet: 'No support tickets yet.',
    ticketStatusLabels: {
      open: 'Open',
      in_progress: 'In Progress',
      resolved: 'Resolved',
      closed: 'Closed',
    },
    ticketMessagesTitle: 'Conversation',
    replyPlaceholder: 'Write a reply...',
    sendReplyButton: 'Send Reply',
    sendingReply: 'Sending...',

    dpdpSectionTitle: 'Privacy & Data Rights (DPDP)',
    dpdpSectionDesc: 'Request a copy of your personal data or schedule account deletion.',
    exportDataButton: 'Export My Data',
    exportingData: 'Requesting export...',
    exportSuccessMsg: 'Data export request submitted.',
    deleteAccountButton: 'Delete My Account',
    deleteConfirmPrompt:
      'This schedules permanent deletion of your account data. Are you sure you want to proceed?',
    confirmDeleteButton: 'Confirm Account Deletion',
    deletingAccount: 'Submitting deletion request...',
    deleteSuccessMsg: 'Account deletion request submitted.',
    requestStatusLabel: 'Status',
  },
  hi: {
    appName: 'Pariseva',
    appTagline: 'विश्वसनीय स्थानीय घरेलू सेवाएं बुक करें।',
    stepBadge: 'ग्राहक ऐप',
    backendHealth: 'API स्थिति',
    footerHealthLabel: 'सेवा स्थिति',
    changeLanguage: 'भाषा बदलें',
    languageTitle: 'अपनी भाषा चुनें',
    languageSubtitle: 'परिसवा के लिए अपनी पसंदीदा भाषा चुनें।',
    languageContinue: 'आगे बढ़ें',
    languageSaving: 'सहेजा जा रहा है...',
    welcomeTitle: 'परिसवा में आपका स्वागत है!',
    welcomeSubtitle: 'हम आपको किस नाम से बुलाएं? अपनी बुकिंग के लिए पूरा नाम दर्ज करें।',
    welcomeContinue: 'होम पर जाएं',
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
    profileBadge: 'खाता · प्रोफ़ाइल',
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

    tabHome: 'होम',
    tabCart: 'कार्ट',
    tabBookings: 'बुकिंग',
    tabSupport: 'सहायता',
    tabProfile: 'प्रोफ़ाइल',

    loadingLabel: 'लोड हो रहा है...',
    refreshLabel: 'रिफ्रेश',
    backLabel: 'वापस',
    closeLabel: 'बंद करें',
    applyLabel: 'लागू करें',
    removeLabel: 'हटाएं',
    cancelLabel: 'रद्द करें',
    submitLabel: 'सबमिट करें',

    homeTitle: 'स्थानीय सेवाएं खोजें',
    pincodeLabel: 'सेवा पिनकोड',
    pincodePlaceholder: 'जैसे 700001',
    checkPincode: 'क्षेत्र जांचें',
    checkingPincode: 'जांच हो रही है...',
    invalidPincodeError: 'मान्य 6 अंकों का पिनकोड दर्ज करें।',
    serviceableIn: 'सेवा क्षेत्र:',
    notServiceable: 'क्षमा करें, यह पिनकोड अभी सेवा योग्य नहीं है।',
    clearArea: 'सभी क्षेत्र',
    featuredBanners: 'विशेष ऑफ़र',
    categoriesTitle: 'श्रेणियां',
    allCategories: 'सभी',
    searchPlaceholder: 'AC रिपेयर, प्लंबिंग, सफ़ाई खोजें...',
    searchButton: 'खोजें',
    clearSearch: 'साफ़ करें',
    servicesTitle: 'उपलब्ध सेवाएं',
    noServicesFound: 'कोई मिलान सेवा नहीं मिली।',
    durationMins: 'मिनट',
    visitingCharge: 'विज़िटिंग शुल्क',
    areaPriceLabel: 'मूल्य',
    priceOnAreaCheck: 'मूल्य देखने के लिए पिनकोड चुनें',
    viewDetails: 'विवरण देखें',
    inclusionsTitle: 'क्या शामिल है',
    exclusionsTitle: 'क्या शामिल नहीं है',
    faqsTitle: 'अक्सर पूछे जाने वाले प्रश्न',
    variantsTitle: 'विकल्प चुनें',
    addonsTitle: 'अतिरिक्त सेवाएं',
    quantityLabel: 'मात्रा',
    priceSummaryTitle: 'अनुमानित मूल्य विवरण',
    baseAndOptions: 'सेवा और विकल्प',
    gstLabel: 'GST',
    totalLabel: 'कुल राशि',
    addToCart: 'कार्ट में जोड़ें',
    addedToCartToast: 'कार्ट में जोड़ा गया',
    removedFromCartToast: 'कार्ट से हटाया गया',
    bookNow: 'अभी बुक करें',
    deliveringToPrefix: 'सेवा क्षेत्र:',
    setLocationLabel: 'सेवा पिनकोड चुनें',
    heroHeadline: 'सत्यापित स्थानीय विशेषज्ञ • सेवा के बाद भुगतान',
    heroSubtext: 'सत्यापित प्रोफेशनल्स, पारदर्शी पार्टनर मूल्य और लाइव ट्रैकिंग।',
    fromPricePrefix: 'शुरुआती',
    addServiceButton: 'सेवा जोड़ें',
    addedServiceButton: 'जोड़ा गया ✓',
    proAvailableSingular: 'प्रो उपलब्ध',
    proAvailablePlural: 'प्रो उपलब्ध',
    verifiedBadge: 'सत्यापित',
    partnerHighlightsTitle: 'पार्टनर विशेष नोट्स',
    partnerCustomQuoteLabel: 'पार्टनर मूल्य',
    selectServicePrompt: 'विवरण, विकल्प और मूल्य देखने के लिए कोई सेवा चुनें।',
    selectBookingPrompt: 'लाइव ट्रैकिंग, OTP और चालान देखने के लिए एक बुकिंग चुनें।',

    viewCartPickSlot: 'कार्ट देखें और समय चुनें',
    cartItemSingular: 'सेवा',
    cartItemPlural: 'सेवाएं',
    cartTitle: 'आपका सेवा कार्ट',
    emptyCartTitle: 'आपका कार्ट खाली है',
    emptyCartSubtitle: 'स्थानीय घरेलू सेवाएं देखें और समय स्लॉट चुनने के लिए उन्हें कार्ट में जोड़ें।',
    browseServicesButton: 'सेवाएं देखें',
    addAnotherService: '+ एक और सेवा जोड़ें',
    confirmTimeslotButton: 'समय स्लॉट कन्फर्म करें',
    timeslotConfirmedLabel: 'समय स्लॉट पुष्ट',
    changeLabel: 'बदलें',
    proceedToCheckoutButton: 'चेकआउट पर जाएं',
    confirmTimeslotFirstError: 'कृपया पता, दिनांक और समय स्लॉट चुनें, फिर समय स्लॉट कन्फर्म करें।',
    categoryMismatchTitle: 'कार्ट की सेवाएं बदलें?',
    categoryMismatchBody:
      'एक बुकिंग में एक समय में एक ही श्रेणी की सेवाएं हो सकती हैं। क्या आप अपना वर्तमान कार्ट इस सेवा से बदलना चाहते हैं?',
    replaceCartButton: 'कार्ट बदलें',
    keepCartButton: 'मौजूदा कार्ट रखें',
    backToCart: 'कार्ट पर वापस',
    bookingCreatedToast: 'बुकिंग सफलतापूर्वक हो गई!',
    areaPricePendingHint: 'क्षेत्र मूल्य देखने के लिए नीचे अपना पता चुनें।',
    selectedServicesLabel: 'चयनित सेवाएं',

    checkoutTitle: 'चेकआउट और समय चुनें',
    backToCatalog: 'सेवा पर वापस जाएं',
    savedAddressesTitle: '1. सेवा पता',
    addAddressButton: '+ नया पता जोड़ें',
    hideAddressForm: 'फ़ॉर्म छुपाएं',
    noAddressesYet: 'अभी कोई सहेजा गया पता नहीं है। नीचे जोड़ें।',
    addressLabelTitle: 'लेबल',
    addressLabels: {
      home: 'घर',
      work: 'कार्यस्थल',
      other: 'अन्य',
    },
    houseNoLabel: 'मकान / फ्लैट नं.',
    houseNoPlaceholder: 'फ्लैट 4B, लोटस रेजीडेंसी',
    streetLabel: 'गली / मोहल्ला',
    streetPlaceholder: 'एमजी रोड, सेक्टर 5',
    cityLabel: 'शहर',
    cityPlaceholder: 'जैसे कोलकाता',
    landmarkLabel: 'लैंडमार्क (वैकल्पिक)',
    landmarkPlaceholder: 'सिटी मॉल के पास',
    pincodeFieldLabel: '6 अंकों का पिनकोड',
    pinpointOnMapMode: 'मानचित्र पर चुनें',
    typeAddressMode: 'पता टाइप करें',
    verifyOnMapButton: 'मानचित्र पर सत्यापित करें',
    verifyingOnMap: 'मानचित्र पर सत्यापित हो रहा है...',
    verifiedOnMapLabel: '✓ मानचित्र पर सत्यापित',
    addressNotFoundError: 'पता नहीं मिला। कृपया गली, शहर या पिनकोड जांचें—या मानचित्र पर चुनें पर स्विच करें।',
    useCurrentLocation: 'वर्तमान स्थान उपयोग करें',
    locatingLabel: 'स्थान खोजा जा रहा है...',
    locationDetectedMsg: 'GPS से स्थान अपडेट हो गया।',
    searchPlacePlaceholder: 'इलाका, गली या पिनकोड खोजें...',
    searchingPlaces: 'खोजा जा रहा है...',
    noPlacesFound: 'कोई स्थान नहीं मिला। मानचित्र पिन को खिसकाएं।',
    mapPickerHint: 'अपने पते पर पिन रखने के लिए मानचित्र को खिसकाएं या टैप करें।',
    makeDefaultAddress: 'डिफ़ॉल्ट पता बनाएं',
    saveAddressButton: 'पता सहेजें',
    savingAddress: 'पता सहेजा जा रहा है...',
    deleteAddress: 'हटाएं',
    addressRequiredError: 'कृपया सेवा पता चुनें या जोड़ें।',
    invalidAddressError: 'कृपया मकान नं., गली, 6 अंकों का पिनकोड भरें और मानचित्र पर स्थान चुनें।',
    slotDateTitle: '2. दिनांक और समय स्लॉट चुनें',
    availableSlotsTitle: 'उपलब्ध स्लॉट',
    noSlotsAvailable: 'इस तारीख के लिए कोई स्लॉट उपलब्ध नहीं है।',
    slotsLeft: 'शेष',
    slotRequiredError: 'कृपया उपलब्ध समय स्लॉट चुनें।',
    chooseProviderTitle: 'अपना सेवा पार्टनर चुनें',
    fastestAvailableProvider: 'सबसे तेज़ उपलब्ध (ऑटो-असाइन)',
    fastestAvailableProviderDesc: 'आपके स्लॉट के लिए सर्वोत्तम उपलब्ध पार्टनर को स्वतः नियुक्त किया जाएगा।',
    noSpecificProvidersAvailable:
      'इस स्लॉट के लिए कोई विशिष्ट पार्टनर सूचीबद्ध नहीं है। ऑटो-असाइन निकटतम सत्यापित पार्टनर को नियुक्त करेगा।',
    providerFromPrefix: 'से',
    providerComingFromPrefix: 'आ रहे हैं:',
    providerKmAwaySuffix: 'किमी दूर',
    providerJobsDoneSuffix: 'कार्य पूर्ण',
    providerReliableSuffix: 'विश्वसनीय',
    payAfterServiceNote: 'सेवा पूर्ण होने के बाद सीधे पार्टनर को नकद या UPI से भुगतान करें।',
    notesLabel: 'विशेष निर्देश (वैकल्पिक)',
    notesPlaceholder: 'गेट कोड, लैंडमार्क या निर्देश...',
    subtotalLabel: 'उप-योग',
    discountLabel: 'कूपन छूट',
    placeBookingButton: 'बुकिंग कन्फर्म करें',
    placingBooking: 'बुकिंग हो रही है...',

    bookingsTitle: 'मेरी बुकिंग',
    noBookingsYet: 'अभी आपकी कोई बुकिंग नहीं है।',
    bookingCodeLabel: 'कोड',
    bookingStatusLabels: {
      requested: 'अनुरोधित',
      confirmed: 'पुष्ट',
      assigned: 'पार्टनर आवंटित',
      on_the_way: 'रास्ते में',
      arrived: 'पहुंच गए',
      in_progress: 'कार्य जारी',
      completed: 'पूर्ण',
      cancelled: 'रद्द',
    },
    backToBookings: 'बुकिंग सूची पर वापस',
    bookingItemsTitle: 'बुक की गई सेवाएं',
    statusHistoryTitle: 'स्थिति इतिहास',
    assignedProviderTitle: 'आवंटित पार्टनर',
    callProvider: 'कॉल करें',
    providerRatingLabel: 'रेटिंग',
    providerTierLabel: 'स्तर',
    otpsTitle: 'सत्यापन OTP',
    startOtpLabel: 'प्रारंभ OTP',
    endOtpLabel: 'समाप्ति OTP',
    startOtpHelper: 'पार्टनर के पहुंचने पर यह प्रारंभ OTP साझा करें',
    endOtpHelper: 'पूरा कार्य जांचने के बाद ही यह समाप्ति OTP साझा करें',
    otpPendingNote: 'पार्टनर के रास्ते में होने या पहुंचने पर आपका प्रारंभ OTP यहां दिखाई देगा।',
    liveTrackingTitle: 'लाइव पार्टनर ट्रैकिंग',
    trackingConnected: 'लाइव',
    trackingConnecting: 'कनेक्ट हो रहा है...',
    trackingDisconnected: 'डिस्कनेक्टेड',
    connectTracking: 'लाइव ट्रैकिंग जोड़ें',
    disconnectTracking: 'बंद करें',
    etaLabel: 'अनुमानित समय',
    etaMinutesSuffix: 'मिनट',
    partnerEtaPrefix: 'पार्टनर लगभग',
    partnerEtaSuffix: 'मिनट दूर हैं',
    mapDestinationLabel: 'सेवा पता',
    mapPartnerLabel: 'पार्टनर',
    waitingForLocation: 'पार्टनर की लाइव लोकेशन की प्रतीक्षा...',
    extrasTitle: 'अतिरिक्त कार्य अनुरोध',
    noExtrasYet: 'कोई अतिरिक्त कार्य नहीं जोड़ा गया।',
    extraStatusLabels: {
      pending: 'अनुमोदन लंबित',
      approved: 'स्वीकृत',
      rejected: 'अस्वीकृत',
    },
    approveExtra: 'स्वीकृत करें',
    rejectExtra: 'अस्वीकार करें',
    paymentTitle: 'भुगतान और चालान',
    confirmPaymentButton: 'नकद / UPI भुगतान की पुष्टि करें',
    confirmingPayment: 'पुष्टि हो रही है...',
    paymentConfirmedBadge: 'भुगतान पुष्ट',
    viewInvoiceButton: 'GST चालान देखें',
    loadingInvoice: 'चालान लोड हो रहा है...',
    invoiceTitle: 'टैक्स चालान',
    invoiceNumberLabel: 'चालान संख्या',
    issuedAtLabel: 'जारी तिथि',
    gstBreakupLabel: 'GST विवरण',
    cancelBookingButton: 'बुकिंग रद्द करें',
    cancelReasonPlaceholder: 'रद्द करने का कारण...',
    confirmCancelButton: 'रद्द करना कन्फर्म करें',
    cancelReasonError: 'कृपया कारण लिखें (कम से कम 2 अक्षर)।',
    rescheduleBookingButton: 'समय बदलें',
    confirmRescheduleButton: 'नया समय कन्फर्म करें',
    requestDifferentProviderButton: 'दूसरा पार्टनर मांगें',
    reassignReasonPlaceholder: 'दूसरा पार्टनर मांगने का कारण (वैकल्पिक)...',
    reassignReasonError: 'कृपया कम से कम 2 अक्षर लिखें या इसे खाली छोड़ दें।',
    confirmReassignButton: 'नया पार्टनर कन्फर्म करें',
    reassignSuccessToast: 'पुनः आवंटन अनुरोध भेजा गया। नया पार्टनर खोजा जा रहा है।',
    rateBookingTitle: 'अपना अनुभव रेट करें',
    serviceStarsLabel: 'सेवा गुणवत्ता',
    providerStarsLabel: 'पार्टनर रेटिंग',
    ratingCommentPlaceholder: 'अपनी प्रतिक्रिया लिखें (वैकल्पिक)...',
    submitRatingButton: 'रेटिंग सबमिट करें',
    submittingRating: 'सबमिट हो रहा है...',
    ratingSubmittedSuccess: 'आपकी रेटिंग के लिए धन्यवाद!',
    sosButton: 'SOS आपातकाल',
    sosNotePlaceholder: 'आपातकालीन नोट (वैकल्पिक)...',
    confirmSosButton: 'अभी SOS अलर्ट भेजें',
    sosTriggeredSuccess: 'ऑपरेशंस टीम को SOS अलर्ट भेज दिया गया है!',

    supportTitle: 'सहायता और सूचनाएं',
    ticketsTab: 'सहायता टिकट',
    notificationsTab: 'सूचनाएं',
    noNotificationsYet: 'अभी कोई सूचना नहीं है।',
    markReadButton: 'पठित चिह्नित करें',
    readBadge: 'पठित',
    unreadBadge: 'अपठित',
    newTicketTitle: 'नया सहायता टिकट बनाएं',
    ticketSubjectLabel: 'विषय',
    ticketSubjectPlaceholder: 'समस्या का संक्षिप्त विवरण',
    ticketMessageLabel: 'संदेश',
    ticketMessagePlaceholder: 'विस्तार से बताएं...',
    ticketPriorityLabel: 'प्राथमिकता',
    ticketPriorityLabels: {
      low: 'कम',
      normal: 'सामान्य',
      high: 'उच्च',
      urgent: 'अति आवश्यक',
    },
    ticketBookingLabel: 'संबंधित बुकिंग (वैकल्पिक)',
    generalTicketOption: 'सामान्य पूछताछ',
    createTicketButton: 'टिकट बनाएं',
    creatingTicket: 'टिकट बन रहा है...',
    ticketValidationError: 'विषय और संदेश कम से कम 3 अक्षरों के होने चाहिए।',
    ticketsListTitle: 'आपके टिकट',
    noTicketsYet: 'अभी कोई सहायता टिकट नहीं है।',
    ticketStatusLabels: {
      open: 'खुला',
      in_progress: 'प्रगति पर',
      resolved: 'हल किया गया',
      closed: 'बंद',
    },
    ticketMessagesTitle: 'बातचीत',
    replyPlaceholder: 'जवाब लिखें...',
    sendReplyButton: 'जवाब भेजें',
    sendingReply: 'भेजा जा रहा है...',

    dpdpSectionTitle: 'गोपनीयता और डेटा अधिकार (DPDP)',
    dpdpSectionDesc: 'अपने व्यक्तिगत डेटा की प्रति मांगें या खाता हटाने का अनुरोध करें।',
    exportDataButton: 'मेरा डेटा निर्यात करें',
    exportingData: 'अनुरोध भेजा जा रहा है...',
    exportSuccessMsg: 'डेटा निर्यात अनुरोध सबमिट हो गया।',
    deleteAccountButton: 'मेरा खाता हटाएं',
    deleteConfirmPrompt: 'यह आपके खाते का डेटा स्थायी रूप से हटाने का अनुरोध करेगा। क्या आप आगे बढ़ना चाहते हैं?',
    confirmDeleteButton: 'खाता हटाना कन्फर्म करें',
    deletingAccount: 'अनुरोध भेजा जा रहा है...',
    deleteSuccessMsg: 'खाता हटाने का अनुरोध सबमिट हो गया।',
    requestStatusLabel: 'स्थिति',
  },
  bn: {
    appName: 'Pariseva',
    appTagline: 'বিশ্বস্ত স্থানীয় হোম সার্ভিস বুক করুন।',
    stepBadge: 'গ্রাহক অ্যাপ',
    backendHealth: 'API অবস্থা',
    footerHealthLabel: 'পরিষেবা অবস্থা',
    changeLanguage: 'ভাষা পরিবর্তন করুন',
    languageTitle: 'আপনার ভাষা বেছে নিন',
    languageSubtitle: 'পরিষেবা ব্যবহারের জন্য আপনার পছন্দের ভাষা নির্বাচন করুন।',
    languageContinue: 'এগিয়ে যান',
    languageSaving: 'সংরক্ষণ হচ্ছে...',
    welcomeTitle: 'Pariseva-তে স্বাগতম!',
    welcomeSubtitle: 'আমরা আপনাকে কী নামে ডাকব? আপনার বুকিংয়ের জন্য পুরো নাম লিখুন।',
    welcomeContinue: 'হোমে যান',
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
    profileBadge: 'অ্যাকাউন্ট · প্রোফাইল',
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

    tabHome: 'হোম',
    tabCart: 'কার্ট',
    tabBookings: 'বুকিং',
    tabSupport: 'সহায়তা',
    tabProfile: 'প্রোফাইল',

    loadingLabel: 'লোড হচ্ছে...',
    refreshLabel: 'রিফ্রেশ',
    backLabel: 'পিছনে',
    closeLabel: 'বন্ধ করুন',
    applyLabel: 'প্রয়োগ করুন',
    removeLabel: 'সরান',
    cancelLabel: 'বাতিল',
    submitLabel: 'জমা দিন',

    homeTitle: 'স্থানীয় পরিষেবা খুঁজুন',
    pincodeLabel: 'পরিষেবা পিনকোড',
    pincodePlaceholder: 'যেমন 700001',
    checkPincode: 'এলাকা যাচাই',
    checkingPincode: 'যাচাই হচ্ছে...',
    invalidPincodeError: 'সঠিক ৬ সংখ্যার পিনকোড লিখুন।',
    serviceableIn: 'পরিষেবা এলাকা:',
    notServiceable: 'দুঃখিত, এই পিনকোডে এখনও পরিষেবা চালু হয়নি।',
    clearArea: 'সব এলাকা',
    featuredBanners: 'বিশেষ আকর্ষণ',
    categoriesTitle: 'বিভাগসমূহ',
    allCategories: 'সবগুলো',
    searchPlaceholder: 'AC মেরামত, প্লাম্বিং, পরিষ্কার খুঁজুন...',
    searchButton: 'খুঁজুন',
    clearSearch: 'মুছুন',
    servicesTitle: 'উপলব্ধ পরিষেবা',
    noServicesFound: 'কোনো পরিষেবা পাওয়া যায়নি।',
    durationMins: 'মিনিট',
    visitingCharge: 'ভিজিটিং চার্জ',
    areaPriceLabel: 'মূল্য',
    priceOnAreaCheck: 'দাম দেখতে পিনকোড দিন',
    viewDetails: 'বিস্তারিত দেখুন',
    inclusionsTitle: 'কী কী অন্তর্ভুক্ত',
    exclusionsTitle: 'কী কী অন্তর্ভুক্ত নয়',
    faqsTitle: 'সাধারণ জিজ্ঞাসা',
    variantsTitle: 'বিকল্প বেছে নিন',
    addonsTitle: 'অতিরিক্ত যোগ করুন',
    quantityLabel: 'পরিমাণ',
    priceSummaryTitle: 'আনুমানিক মূল্য বিবরণ',
    baseAndOptions: 'পরিষেবা ও বিকল্প',
    gstLabel: 'GST',
    totalLabel: 'মোট',
    addToCart: 'কার্টে যোগ করুন',
    addedToCartToast: 'কার্টে যোগ করা হয়েছে',
    removedFromCartToast: 'কার্ট থেকে সরানো হয়েছে',
    bookNow: 'এখনই বুক করুন',
    deliveringToPrefix: 'পরিষেবা এলাকা:',
    setLocationLabel: 'পরিষেবা পিনকোড দিন',
    heroHeadline: 'যাচাইকৃত স্থানীয় বিশেষজ্ঞ • কাজের পর পেমেন্ট',
    heroSubtext: 'যাচাইকৃত পেশাদার, স্বচ্ছ পার্টনার মূল্য এবং লাইভ ট্র্যাকিং।',
    fromPricePrefix: 'শুরু',
    addServiceButton: 'পরিষেবা যোগ করুন',
    addedServiceButton: 'যোগ করা হয়েছে ✓',
    proAvailableSingular: 'জন পার্টনার',
    proAvailablePlural: 'জন পার্টনার',
    verifiedBadge: 'যাচাইকৃত',
    partnerHighlightsTitle: 'পার্টনার নোট',
    partnerCustomQuoteLabel: 'পার্টনার মূল্য',
    selectServicePrompt: 'বিস্তারিত, বিকল্প ও মূল্য দেখতে একটি পরিষেবা নির্বাচন করুন।',
    selectBookingPrompt: 'লাইভ ট্র্যাকিং, OTP ও ইনভয়েস দেখতে একটি বুকিং নির্বাচন করুন।',

    viewCartPickSlot: 'কার্ট দেখুন ও সময় বেছে নিন',
    cartItemSingular: 'টি পরিষেবা',
    cartItemPlural: 'টি পরিষেবা',
    cartTitle: 'আপনার পরিষেবা কার্ট',
    emptyCartTitle: 'আপনার কার্ট খালি',
    emptyCartSubtitle: 'স্থানীয় হোম সার্ভিস দেখুন এবং সময় স্লট বেছে নিতে কার্টে যোগ করুন।',
    browseServicesButton: 'পরিষেবা দেখুন',
    addAnotherService: '+ আরেকটি পরিষেবা যোগ করুন',
    confirmTimeslotButton: 'সময় স্লট নিশ্চিত করুন',
    timeslotConfirmedLabel: 'সময় স্লট নিশ্চিত হয়েছে',
    changeLabel: 'পরিবর্তন',
    proceedToCheckoutButton: 'চেকআউটে যান',
    confirmTimeslotFirstError: 'অনুগ্রহ করে ঠিকানা, তারিখ এবং সময় স্লট বেছে নিয়ে সময় স্লট নিশ্চিত করুন।',
    categoryMismatchTitle: 'কার্টের পরিষেবা পরিবর্তন করবেন?',
    categoryMismatchBody:
      'একটি বুকিংয়ে একবারে একটি বিভাগের পরিষেবা রাখা যায়। বর্তমান কার্টটি কি এই পরিষেবা দিয়ে প্রতিস্থাপন করবেন?',
    replaceCartButton: 'কার্ট পরিবর্তন করুন',
    keepCartButton: 'আগের কার্ট রাখুন',
    backToCart: 'কার্টে ফিরুন',
    bookingCreatedToast: 'বুকিং সফলভাবে সম্পন্ন হয়েছে!',
    areaPricePendingHint: 'এলাকার মূল্য দেখতে নিচে আপনার ঠিকানা নির্বাচন করুন।',
    selectedServicesLabel: 'নির্বাচিত পরিষেবা',

    checkoutTitle: 'চেকআউট ও সময় নির্বাচন',
    backToCatalog: 'পরিষেবায় ফিরুন',
    savedAddressesTitle: '১. পরিষেবার ঠিকানা',
    addAddressButton: '+ নতুন ঠিকানা যোগ করুন',
    hideAddressForm: 'ফর্ম লুকান',
    noAddressesYet: 'এখনও কোনো ঠিকানা সংরক্ষিত নেই। নিচে যোগ করুন।',
    addressLabelTitle: 'ধরন',
    addressLabels: {
      home: 'বাড়ি',
      work: 'অফিস',
      other: 'অন্যান্য',
    },
    houseNoLabel: 'বাড়ি / ফ্ল্যাট নং',
    houseNoPlaceholder: 'ফ্ল্যাট 4B, লোটাস রেসিডেন্সি',
    streetLabel: 'রাস্তা / এলাকা',
    streetPlaceholder: 'এমজি রোড, সেক্টর ৫',
    cityLabel: 'শহর',
    cityPlaceholder: 'যেমন কলকাতা',
    landmarkLabel: 'ল্যান্ডমার্ক (ঐচ্ছিক)',
    landmarkPlaceholder: 'সিটি মলের কাছে',
    pincodeFieldLabel: '৬ সংখ্যার পিনকোড',
    pinpointOnMapMode: 'মানচিত্রে পিন করুন',
    typeAddressMode: 'ঠিকানা লিখুন',
    verifyOnMapButton: 'মানচিত্রে যাচাই করুন',
    verifyingOnMap: 'মানচিত্রে যাচাই হচ্ছে...',
    verifiedOnMapLabel: '✓ মানচিত্রে যাচাইকৃত',
    addressNotFoundError:
      'ঠিকানা পাওয়া যায়নি। অনুগ্রহ করে রাস্তা, শহর বা পিনকোড পরীক্ষা করুন—অথবা মানচিত্রে পিন করুন মোডে যান।',
    useCurrentLocation: 'বর্তমান অবস্থান ব্যবহার করুন',
    locatingLabel: 'অবস্থান খোঁজা হচ্ছে...',
    locationDetectedMsg: 'GPS থেকে অবস্থান আপডেট হয়েছে।',
    searchPlacePlaceholder: 'এলাকা, রাস্তা বা পিনকোড খুঁজুন...',
    searchingPlaces: 'খোঁজা হচ্ছে...',
    noPlacesFound: 'কোনো স্থান পাওয়া যায়নি। মানচিত্রের পিন সরিয়ে দেখুন।',
    mapPickerHint: 'আপনার ঠিকানায় পিন রাখতে মানচিত্রটি সরান বা ট্যাপ করুন।',
    makeDefaultAddress: 'ডিফল্ট ঠিকানা করুন',
    saveAddressButton: 'ঠিকানা সংরক্ষণ করুন',
    savingAddress: 'সংরক্ষণ হচ্ছে...',
    deleteAddress: 'মুছুন',
    addressRequiredError: 'অনুগ্রহ করে একটি ঠিকানা নির্বাচন বা যোগ করুন।',
    invalidAddressError: 'বাড়ি নং, রাস্তা, ৬ সংখ্যার পিনকোড লিখুন এবং মানচিত্রে অবস্থান নির্বাচন করুন।',
    slotDateTitle: '২. তারিখ ও সময় বেছে নিন',
    availableSlotsTitle: 'উপলব্ধ স্লট',
    noSlotsAvailable: 'এই তারিখে কোনো স্লট উপলব্ধ নেই।',
    slotsLeft: 'বাকি',
    slotRequiredError: 'অনুগ্রহ করে একটি সময় স্লট নির্বাচন করুন।',
    chooseProviderTitle: 'আপনার পরিষেবা পার্টনার বেছে নিন',
    fastestAvailableProvider: 'দ্রুততম উপলব্ধ (অটো-অ্যাসাইন)',
    fastestAvailableProviderDesc:
      'আপনার স্লটের জন্য সেরা উপলব্ধ পার্টনারকে স্বয়ংক্রিয়ভাবে নিযুক্ত করা হবে।',
    noSpecificProvidersAvailable:
      'এই স্লটের জন্য কোনো নির্দিষ্ট পার্টনার তালিকাভুক্ত নেই। অটো-অ্যাসাইন নিকটতম যাচাইকৃত পার্টনারকে নিযুক্ত করবে।',
    providerFromPrefix: 'থেকে',
    providerComingFromPrefix: 'আসছেন:',
    providerKmAwaySuffix: 'কিমি দূরে',
    providerJobsDoneSuffix: 'টি কাজ সম্পন্ন',
    providerReliableSuffix: 'নির্ভরযোগ্য',
    payAfterServiceNote: 'পরিষেবা সম্পন্ন হওয়ার পর সরাসরি পার্টনারকে নগদ বা UPI-তে পেমেন্ট করুন।',
    notesLabel: 'বিশেষ নির্দেশনা (ঐচ্ছিক)',
    notesPlaceholder: 'গেট কোড, ল্যান্ডমার্ক বা নির্দেশনা...',
    subtotalLabel: 'সাবটোটাল',
    discountLabel: 'কুপন ছাড়',
    placeBookingButton: 'বুকিং নিশ্চিত করুন',
    placingBooking: 'বুকিং হচ্ছে...',

    bookingsTitle: 'আমার বুকিং',
    noBookingsYet: 'এখনও কোনো বুকিং নেই।',
    bookingCodeLabel: 'কোড',
    bookingStatusLabels: {
      requested: 'অনুরোধকৃত',
      confirmed: 'নিশ্চিত',
      assigned: 'পার্টনার নির্ধারিত',
      on_the_way: 'পথে আছেন',
      arrived: 'পৌঁছেছেন',
      in_progress: 'কাজ চলছে',
      completed: 'সম্পন্ন',
      cancelled: 'বাতিল',
    },
    backToBookings: 'বুকিং তালিকায় ফিরুন',
    bookingItemsTitle: 'বুক করা পরিষেবা',
    statusHistoryTitle: 'স্ট্যাটাস টাইমলাইন',
    assignedProviderTitle: 'নির্ধারিত পার্টনার',
    callProvider: 'কল করুন',
    providerRatingLabel: 'রেটিং',
    providerTierLabel: 'স্তর',
    otpsTitle: 'যাচাইকরণ OTP',
    startOtpLabel: 'শুরু করার OTP',
    endOtpLabel: 'শেষ করার OTP',
    startOtpHelper: 'আপনার পার্টনার পৌঁছালে এই শুরু করার OTP শেয়ার করুন',
    endOtpHelper: 'সম্পন্ন কাজ পরীক্ষা করার পরেই কেবল এই শেষ করার OTP শেয়ার করুন',
    otpPendingNote: 'আপনার পার্টনার রওনা হলে বা পৌঁছালে এখানে আপনার শুরু করার OTP দেখা যাবে।',
    liveTrackingTitle: 'লাইভ পার্টনার ট্র্যাকিং',
    trackingConnected: 'লাইভ',
    trackingConnecting: 'সংযুক্ত হচ্ছে...',
    trackingDisconnected: 'বিচ্ছিন্ন',
    connectTracking: 'লাইভ ট্র্যাকিং চালু করুন',
    disconnectTracking: 'বন্ধ করুন',
    etaLabel: 'আনুমানিক সময়',
    etaMinutesSuffix: 'মিনিট',
    partnerEtaPrefix: 'পার্টনার প্রায়',
    partnerEtaSuffix: 'মিনিট দূরে আছেন',
    mapDestinationLabel: 'পরিষেবার ঠিকানা',
    mapPartnerLabel: 'পার্টনার',
    waitingForLocation: 'পার্টনারের লাইভ লোকেশনের অপেক্ষায়...',
    extrasTitle: 'অতিরিক্ত কাজের অনুরোধ',
    noExtrasYet: 'কোনো অতিরিক্ত কাজ যোগ করা হয়নি।',
    extraStatusLabels: {
      pending: 'অনুমোদনের অপেক্ষায়',
      approved: 'অনুমোদিত',
      rejected: 'প্রত্যাখ্যাত',
    },
    approveExtra: 'অনুমোদন করুন',
    rejectExtra: 'প্রত্যাখ্যান করুন',
    paymentTitle: 'পেমেন্ট ও ইনভয়েস',
    confirmPaymentButton: 'নগদ / UPI পেমেন্ট নিশ্চিত করুন',
    confirmingPayment: 'নিশ্চিত করা হচ্ছে...',
    paymentConfirmedBadge: 'পেমেন্ট নিশ্চিত হয়েছে',
    viewInvoiceButton: 'GST ইনভয়েস দেখুন',
    loadingInvoice: 'ইনভয়েস লোড হচ্ছে...',
    invoiceTitle: 'ট্যাক্স ইনভয়েস',
    invoiceNumberLabel: 'ইনভয়েস নং',
    issuedAtLabel: 'ইস্যু তারিখ',
    gstBreakupLabel: 'GST বিবরণ',
    cancelBookingButton: 'বুকিং বাতিল করুন',
    cancelReasonPlaceholder: 'বাতিল করার কারণ...',
    confirmCancelButton: 'বাতিল নিশ্চিত করুন',
    cancelReasonError: 'অনুগ্রহ করে কারণ লিখুন (কমপক্ষে ২ অক্ষর)।',
    rescheduleBookingButton: 'সময় পরিবর্তন',
    confirmRescheduleButton: 'নতুন সময় নিশ্চিত করুন',
    requestDifferentProviderButton: 'অন্য পার্টনার চান',
    reassignReasonPlaceholder: 'অন্য পার্টনার চাওয়ার কারণ (ঐচ্ছিক)...',
    reassignReasonError: 'অনুগ্রহ করে কমপক্ষে ২ অক্ষর লিখুন অথবা খালি রাখুন।',
    confirmReassignButton: 'নতুন পার্টনার নিশ্চিত করুন',
    reassignSuccessToast: 'নতুন পার্টনারের অনুরোধ পাঠানো হয়েছে। অন্য পার্টনার খোঁজা হচ্ছে।',
    rateBookingTitle: 'আপনার অভিজ্ঞতা রেট করুন',
    serviceStarsLabel: 'পরিষেবার মান',
    providerStarsLabel: 'পার্টনার রেটিং',
    ratingCommentPlaceholder: 'আপনার মতামত লিখুন (ঐচ্ছিক)...',
    submitRatingButton: 'রেটিং জমা দিন',
    submittingRating: 'জমা হচ্ছে...',
    ratingSubmittedSuccess: 'আপনার রেটিংয়ের জন্য ধন্যবাদ!',
    sosButton: 'SOS জরুরি সাহায্য',
    sosNotePlaceholder: 'জরুরি নোট (ঐচ্ছিক)...',
    confirmSosButton: 'এখনই SOS সতর্কতা পাঠান',
    sosTriggeredSuccess: 'অপারেশনস টিমে SOS সতর্কতা পাঠানো হয়েছে!',

    supportTitle: 'সহায়তা ও বিজ্ঞপ্তি',
    ticketsTab: 'সহায়তা টিকিট',
    notificationsTab: 'বিজ্ঞপ্তি',
    noNotificationsYet: 'এখনও কোনো বিজ্ঞপ্তি নেই।',
    markReadButton: 'পঠিত করুন',
    readBadge: 'পঠিত',
    unreadBadge: 'অপঠিত',
    newTicketTitle: 'নতুন সহায়তা টিকিট তৈরি করুন',
    ticketSubjectLabel: 'বিষয়',
    ticketSubjectPlaceholder: 'সমস্যার সংক্ষিপ্ত বিবরণ',
    ticketMessageLabel: 'বার্তা',
    ticketMessagePlaceholder: 'বিস্তারিত লিখুন...',
    ticketPriorityLabel: 'অগ্রাধিকার',
    ticketPriorityLabels: {
      low: 'কম',
      normal: 'সাধারণ',
      high: 'উচ্চ',
      urgent: 'জরুরি',
    },
    ticketBookingLabel: 'সংশ্লিষ্ট বুকিং (ঐচ্ছিক)',
    generalTicketOption: 'সাধারণ জিজ্ঞাসা',
    createTicketButton: 'টিকিট তৈরি করুন',
    creatingTicket: 'টিকিট তৈরি হচ্ছে...',
    ticketValidationError: 'বিষয় এবং বার্তা কমপক্ষে ৩ অক্ষরের হতে হবে।',
    ticketsListTitle: 'আপনার টিকিট',
    noTicketsYet: 'এখনও কোনো সহায়তা টিকিট নেই।',
    ticketStatusLabels: {
      open: 'খোলা',
      in_progress: 'চলমান',
      resolved: 'সমাধান হয়েছে',
      closed: 'বন্ধ',
    },
    ticketMessagesTitle: 'কথোপকথন',
    replyPlaceholder: 'উত্তর লিখুন...',
    sendReplyButton: 'উত্তর পাঠান',
    sendingReply: 'পাঠানো হচ্ছে...',

    dpdpSectionTitle: 'গোপনীয়তা ও ডেটা অধিকার (DPDP)',
    dpdpSectionDesc: 'আপনার ব্যক্তিগত ডেটার কপি অনুরোধ করুন অথবা অ্যাকাউন্ট মুছে ফেলার আবেদন করুন।',
    exportDataButton: 'আমার ডেটা এক্সপোর্ট করুন',
    exportingData: 'অনুরোধ পাঠানো হচ্ছে...',
    exportSuccessMsg: 'ডেটা এক্সপোর্ট অনুরোধ জমা হয়েছে।',
    deleteAccountButton: 'আমার অ্যাকাউন্ট মুছুন',
    deleteConfirmPrompt: 'এটি স্থায়ীভাবে আপনার অ্যাকাউন্ট ডেটা মুছে ফেলার আবেদন করবে। আপনি কি নিশ্চিত?',
    confirmDeleteButton: 'অ্যাকাউন্ট মুছে ফেলা নিশ্চিত করুন',
    deletingAccount: 'অনুরোধ পাঠানো হচ্ছে...',
    deleteSuccessMsg: 'অ্যাকাউন্ট মুছে ফেলার অনুরোধ জমা হয়েছে।',
    requestStatusLabel: 'অবস্থা',
  },
};

/**
 * Returns the localized translation dictionary for the given language code.
 */
export function getTranslations(language: LanguageCode): CustomerTranslations {
  return translations[language];
}
