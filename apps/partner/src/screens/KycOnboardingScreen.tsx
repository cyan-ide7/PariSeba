import {
  Category,
  ProviderBankAccountInput,
  ProviderDocStatus,
  ProviderDocType,
  ProviderDocument,
  ProviderStatusResponse,
  ServiceArea,
} from '@pariseva/shared';
import { useCallback, useEffect, useMemo, useState } from 'react';
import { Pressable, Text, TextInput, View } from 'react-native';
import { ActionButton, SkeletonCardList, StatusPill } from '../components/UiKit';
import { pickUploadFilePayload } from '../filePicker';
import {
  extractErrorMessage,
  filterActiveAreas,
  formatAreaDisplay,
  getKycUploadProgress,
  getMissingKycDocTypes,
  getOnboardingStatusKey,
  OnboardingWizardStep,
  REQUIRED_KYC_DOC_TYPES,
  shouldShowVerificationTracker,
  validateBankAccountInput,
  validateOnboardingStep1,
  validateOnboardingStep2,
  validatePincodeInput,
} from '../helpers';
import { formatTemplate, TranslationKey } from '../i18n';
import { useResponsiveLayout } from '../responsive';
import { partnerStyles as styles } from '../styles';
import { PartnerScreenBaseProps } from '../types';

export interface KycOnboardingScreenProps extends PartnerScreenBaseProps {
  providerStatus: ProviderStatusResponse | null;
  initialFullName?: string;
  onStatusUpdated: (status: ProviderStatusResponse) => void;
  onProfileNameUpdated?: (fullName: string) => void;
  onBack?: () => void;
  hasConfiguredServices?: boolean | null;
  onOpenServices?: () => void;
}

const DOC_LABEL_KEYS: Record<ProviderDocType, TranslationKey> = {
  aadhaar: 'kycDocAadhaar',
  pan: 'kycDocPan',
  address_proof: 'kycDocAddressProof',
  bank_proof: 'kycDocBankProof',
};

const DOC_STATUS_KEYS: Record<ProviderDocStatus, TranslationKey> = {
  pending: 'kycDocStatusPending',
  approved: 'kycDocStatusApproved',
  rejected: 'kycDocStatusRejected',
};

const WIZARD_STEPS: readonly OnboardingWizardStep[] = [1, 2, 3, 4] as const;

export function KycOnboardingScreen({
  t,
  runAuthenticated,
  onError,
  onSuccess,
  clearBanners,
  providerStatus,
  initialFullName = '',
  onStatusUpdated,
  onProfileNameUpdated,
  onBack,
  hasConfiguredServices,
  onOpenServices,
}: KycOnboardingScreenProps) {
  const layout = useResponsiveLayout();
  const [loading, setLoading] = useState(true);
  const [step, setStep] = useState<OnboardingWizardStep>(1);
  const [editingRejectedDetails, setEditingRejectedDetails] = useState(false);

  const [fullNameInput, setFullNameInput] = useState(
    initialFullName || providerStatus?.fullName || '',
  );
  const [categories, setCategories] = useState<Category[]>([]);
  const [activeAreas, setActiveAreas] = useState<ServiceArea[]>([]);
  const [discoveredAreas, setDiscoveredAreas] = useState<Record<string, ServiceArea>>({});
  const [selectedAreaIds, setSelectedAreaIds] = useState<string[]>(providerStatus?.areaIds ?? []);
  const [selectedCategoryIds, setSelectedCategoryIds] = useState<string[]>(
    providerStatus?.categoryIds ?? [],
  );

  const [areaSearchInput, setAreaSearchInput] = useState('');
  const [checkingPincode, setCheckingPincode] = useState(false);

  const [accountHolder, setAccountHolder] = useState(
    providerStatus?.bankAccount?.accountHolder ?? '',
  );
  const [accountNumber, setAccountNumber] = useState('');
  const [ifsc, setIfsc] = useState(providerStatus?.bankAccount?.ifsc ?? '');
  const [upiId, setUpiId] = useState('');
  const [bankValidationError, setBankValidationError] = useState<string | null>(null);
  const [savingStep, setSavingStep] = useState(false);

  const [docNumbers, setDocNumbers] = useState<Record<ProviderDocType, string>>({
    aadhaar: '',
    pan: '',
    address_proof: '',
    bank_proof: '',
  });
  const [uploadingDocType, setUploadingDocType] = useState<ProviderDocType | null>(null);

  const [acceptTerms, setAcceptTerms] = useState(false);
  const [submittingKyc, setSubmittingKyc] = useState(false);

  useEffect(() => {
    if (initialFullName && !fullNameInput.trim()) {
      setFullNameInput(initialFullName);
    }
  }, [fullNameInput, initialFullName]);

  const syncFromStatus = useCallback(
    (status: ProviderStatusResponse) => {
      onStatusUpdated(status);
      setSelectedAreaIds(status.areaIds);
      setSelectedCategoryIds(status.categoryIds);
      if (status.fullName) {
        setFullNameInput((prev) => (prev.trim().length > 0 ? prev : status.fullName));
      }
      if (status.bankAccount) {
        setAccountHolder((prev) => prev || status.bankAccount?.accountHolder || '');
        setIfsc((prev) => prev || status.bankAccount?.ifsc || '');
      }
    },
    [onStatusUpdated],
  );

  const loadData = useCallback(async () => {
    setLoading(true);
    try {
      const [status, cats, areas] = await runAuthenticated(async (client) =>
        Promise.all([
          client.getProviderStatus(),
          client.listCategories(),
          client.listActiveAreas(),
        ]),
      );
      syncFromStatus(status);
      setCategories(cats.filter((cat) => cat.isActive));
      const onlyActiveAreas = areas.filter((area) => area.isActive);
      setActiveAreas(onlyActiveAreas);
      setDiscoveredAreas((prev) => {
        const next = { ...prev };
        for (const area of onlyActiveAreas) {
          next[area.id] = area;
        }
        return next;
      });
    } catch (err) {
      onError(extractErrorMessage(err, t.genericError));
    } finally {
      setLoading(false);
    }
  }, [onError, runAuthenticated, syncFromStatus, t.genericError]);

  useEffect(() => {
    void loadData();
  }, [loadData]);

  const mergedAreas = useMemo(() => {
    const byId = new Map<string, ServiceArea>();
    for (const area of activeAreas) {
      byId.set(area.id, area);
    }
    for (const area of Object.values(discoveredAreas)) {
      byId.set(area.id, area);
    }
    return Array.from(byId.values());
  }, [activeAreas, discoveredAreas]);

  const visibleAreas = useMemo(
    () => filterActiveAreas(mergedAreas, areaSearchInput),
    [areaSearchInput, mergedAreas],
  );

  const handleCheckPincode = async () => {
    clearBanners();
    const check = validatePincodeInput(areaSearchInput);
    if (!check.ok) {
      onError(t[check.errorKey]);
      return;
    }

    setCheckingPincode(true);
    try {
      const result = await runAuthenticated((client) => client.checkArea(check.value));
      if (!result.serviceable || !result.area) {
        onError(t.kycPincodeNotServiceable);
        return;
      }
      const area = result.area;
      setDiscoveredAreas((prev) => ({ ...prev, [area.id]: area }));
      setSelectedAreaIds((prev) => (prev.includes(area.id) ? prev : [...prev, area.id]));
      setAreaSearchInput('');
      onSuccess(formatTemplate(t.kycAreaAddedTemplate, { name: area.name }));
    } catch (err) {
      onError(extractErrorMessage(err, t.genericError));
    } finally {
      setCheckingPincode(false);
    }
  };

  const toggleArea = (areaId: string) => {
    setSelectedAreaIds((prev) =>
      prev.includes(areaId) ? prev.filter((id) => id !== areaId) : [...prev, areaId],
    );
  };

  const toggleCategory = (categoryId: string) => {
    setSelectedCategoryIds((prev) =>
      prev.includes(categoryId) ? prev.filter((id) => id !== categoryId) : [...prev, categoryId],
    );
  };

  const handleStep1Continue = async () => {
    clearBanners();
    const check = validateOnboardingStep1(fullNameInput, selectedCategoryIds);
    if (!check.ok) {
      onError(t[check.errorKey]);
      return;
    }

    setSavingStep(true);
    try {
      const updatedMe = await runAuthenticated((client) =>
        client.updateMe({ fullName: check.value.fullName }),
      );
      const savedName = updatedMe.providerProfile?.fullName ?? check.value.fullName;
      setFullNameInput(savedName);
      onProfileNameUpdated?.(savedName);

      if (selectedAreaIds.length > 0) {
        const updatedStatus = await runAuthenticated((client) =>
          client.updateProviderPreferences({
            areaIds: selectedAreaIds,
            categoryIds: check.value.categoryIds,
          }),
        );
        syncFromStatus(updatedStatus);
      }

      setStep(2);
      onSuccess(t.kycStepSavedMessage);
    } catch (err) {
      onError(extractErrorMessage(err, t.genericError));
    } finally {
      setSavingStep(false);
    }
  };

  const handleStep2Continue = async () => {
    clearBanners();
    const areaCheck = validateOnboardingStep2(selectedAreaIds);
    if (!areaCheck.ok) {
      onError(t[areaCheck.errorKey]);
      return;
    }
    if (selectedCategoryIds.length === 0) {
      onError(t.kycSelectCategoryError);
      setStep(1);
      return;
    }

    setSavingStep(true);
    try {
      const updatedStatus = await runAuthenticated((client) =>
        client.updateProviderPreferences({
          areaIds: areaCheck.value,
          categoryIds: selectedCategoryIds,
        }),
      );
      syncFromStatus(updatedStatus);
      setStep(3);
      onSuccess(t.kycStepSavedMessage);
    } catch (err) {
      onError(extractErrorMessage(err, t.genericError));
    } finally {
      setSavingStep(false);
    }
  };

  const handleStep3Continue = async () => {
    clearBanners();
    setBankValidationError(null);

    if (selectedAreaIds.length === 0 || selectedCategoryIds.length === 0) {
      onError(t.kycSelectAreaAndCategoryError);
      return;
    }

    const requiresBankValidation =
      !providerStatus?.bankAccount || accountNumber.trim().length > 0 || upiId.trim().length > 0;

    let validatedBank: ProviderBankAccountInput | undefined;
    if (requiresBankValidation) {
      const bankCheck = validateBankAccountInput({
        accountHolder,
        accountNumber,
        ifsc,
        upiId,
      });
      if (!bankCheck.ok) {
        const msg = t[bankCheck.errorKey];
        setBankValidationError(msg);
        onError(msg);
        return;
      }
      validatedBank = bankCheck.value;
    }

    setSavingStep(true);
    try {
      const updatedStatus = await runAuthenticated((client) =>
        client.updateProviderPreferences({
          areaIds: selectedAreaIds,
          categoryIds: selectedCategoryIds,
          ...(validatedBank ? { bankAccount: validatedBank } : {}),
        }),
      );
      syncFromStatus(updatedStatus);
      setAccountNumber('');
      setUpiId('');
      setStep(4);
      onSuccess(t.kycPrefsSavedMessage);
    } catch (err) {
      onError(extractErrorMessage(err, t.genericError));
    } finally {
      setSavingStep(false);
    }
  };

  const handleUploadDoc = async (docType: ProviderDocType) => {
    clearBanners();
    setUploadingDocType(docType);
    try {
      const filePayload = await pickUploadFilePayload(`kyc-${docType}`, 'private');
      if (!filePayload) {
        setUploadingDocType(null);
        return;
      }

      const trimmedDocNumber = docNumbers[docType].trim();
      await runAuthenticated(async (client) => {
        const uploadedFile = await client.uploadFile(filePayload);
        await client.uploadProviderDocument({
          docType,
          fileId: uploadedFile.id,
          ...(trimmedDocNumber.length >= 4 ? { documentNumber: trimmedDocNumber } : {}),
        });
        const refreshed = await client.getProviderStatus();
        syncFromStatus(refreshed);
      });

      onSuccess(t.kycDocUploadedMessage);
    } catch (err) {
      onError(extractErrorMessage(err, t.genericError));
    } finally {
      setUploadingDocType(null);
    }
  };

  const handleSubmitKyc = async (skipTermsCheck = false) => {
    clearBanners();
    const docs = providerStatus?.documents ?? [];
    if (getMissingKycDocTypes(docs).length > 0) {
      onError(t.kycMissingDocsError);
      return;
    }
    if (!skipTermsCheck && !acceptTerms) {
      onError(t.kycTermsRequiredError);
      return;
    }

    setSubmittingKyc(true);
    try {
      const updated = await runAuthenticated((client) =>
        client.submitProviderKyc({ acceptPartnerTerms: true }),
      );
      syncFromStatus(updated);
      setEditingRejectedDetails(false);
      onSuccess(t.kycSubmittedMessage);
    } catch (err) {
      onError(extractErrorMessage(err, t.genericError));
    } finally {
      setSubmittingKyc(false);
    }
  };

  const documentsByType = new Map<ProviderDocType, ProviderDocument>();
  for (const doc of providerStatus?.documents ?? []) {
    documentsByType.set(doc.docType, doc);
  }

  const onboardingStatus = providerStatus?.onboardingStatus ?? 'draft';
  const docProgress = getKycUploadProgress(providerStatus?.documents ?? []);
  const showTracker = shouldShowVerificationTracker(onboardingStatus) && !editingRejectedDetails;

  const renderStatusBadge = () => (
    <StatusPill
      label={t[getOnboardingStatusKey(onboardingStatus)]}
      tone={
        onboardingStatus === 'active' || onboardingStatus === 'approved'
          ? 'success'
          : onboardingStatus === 'rejected' || onboardingStatus === 'suspended'
            ? 'danger'
            : 'warning'
      }
      compact
    />
  );

  const renderDocCard = (docType: ProviderDocType, allowUpload: boolean) => {
    const doc = documentsByType.get(docType);
    const uploading = uploadingDocType === docType;
    const isRejected = doc?.status === 'rejected';

    return (
      <View key={docType} style={styles.itemCard} testID={`kyc-doc-card-${docType}`}>
        <View style={styles.metaRow}>
          <Text style={[styles.metaValue, styles.flex1]}>{t[DOC_LABEL_KEYS[docType]]}</Text>
          <View
            style={[
              styles.onboardingBadge,
              doc?.status === 'approved'
                ? styles.statusBadgeApproved
                : isRejected
                  ? styles.statusBadgeRejected
                  : null,
            ]}
          >
            <Text
              style={[
                styles.onboardingBadgeText,
                doc?.status === 'approved'
                  ? styles.statusBadgeApprovedText
                  : isRejected
                    ? styles.statusBadgeRejectedText
                    : null,
              ]}
            >
              {doc ? t[DOC_STATUS_KEYS[doc.status]] : t.kycDocNotUploaded}
            </Text>
          </View>
        </View>

        {doc?.maskedNumber ? (
          <Text style={[styles.mutedText, { marginTop: 4 }]}>{doc.maskedNumber}</Text>
        ) : null}

        {isRejected && doc?.rejectionReason ? (
          <View style={[styles.errorBox, { marginTop: 8, marginBottom: 8 }]}>
            <Text style={styles.errorText}>
              {t.kycRejectionReasonLabel}: {doc.rejectionReason}
            </Text>
          </View>
        ) : null}

        {allowUpload ? (
          <View>
            <TextInput
              style={[styles.input, styles.inputCompact, { marginTop: 8 }]}
              value={docNumbers[docType]}
              onChangeText={(val) => setDocNumbers((prev) => ({ ...prev, [docType]: val }))}
              placeholder={t.kycDocNumberPlaceholder}
              placeholderTextColor="#94a3b8"
              editable={!uploading}
            />
            <Pressable
              style={[styles.secondaryButton, uploading && styles.buttonDisabled]}
              onPress={() => void handleUploadDoc(docType)}
              disabled={uploadingDocType !== null}
              testID={`kyc-upload-${docType}`}
            >
              <Text style={styles.secondaryButtonText}>
                {uploading
                  ? t.kycDocUploadingButton
                  : isRejected
                    ? t.kycResubmitDocButton
                    : t.kycDocUploadButton}
              </Text>
            </Pressable>
          </View>
        ) : null}
      </View>
    );
  };

  const renderVerificationTracker = () => {
    const isRejectedState = onboardingStatus === 'rejected' || docProgress.hasRejected;
    const trackerTitle = isRejectedState ? t.kycReviewRejectedTitle : t.kycReviewTitle;
    const trackerSubtitle = isRejectedState
      ? t.kycReviewRejectedSubtitle
      : onboardingStatus === 'approved'
        ? t.kycReviewApprovedSubtitle
        : onboardingStatus === 'submitted'
          ? t.kycReviewSubmittedSubtitle
          : t.kycReviewUnderReviewSubtitle;

    return (
      <View testID="kyc-verification-tracker">
        <View style={isRejectedState ? styles.warningBox : styles.infoBox}>
          <Text style={isRejectedState ? styles.warningTitle : styles.sectionTitle}>
            {trackerTitle}
          </Text>
          <Text style={isRejectedState ? styles.warningText : styles.infoText}>
            {trackerSubtitle}
          </Text>
        </View>

        <View style={styles.metaCard}>
          <View style={styles.metaRow}>
            <Text style={styles.metaLabel}>{t.onboardingStatusLabel}</Text>
            {renderStatusBadge()}
          </View>
        </View>

        {REQUIRED_KYC_DOC_TYPES.map((docType) => {
          const doc = documentsByType.get(docType);
          const canResubmitDoc = doc?.status === 'rejected' || (!doc && isRejectedState);
          return renderDocCard(docType, canResubmitDoc);
        })}

        <View style={styles.wizardFooterRow}>
          <Pressable
            style={[styles.secondaryButton, styles.flex1, loading && styles.buttonDisabled]}
            onPress={() => void loadData()}
            disabled={loading}
            testID="kyc-refresh-status-button"
          >
            <Text style={styles.secondaryButtonText}>
              {loading ? t.loadingLabel : t.refreshButton}
            </Text>
          </Pressable>

          {onboardingStatus === 'rejected' ? (
            <Pressable
              style={[styles.secondaryButton, styles.flex1]}
              onPress={() => {
                setEditingRejectedDetails(true);
                setStep(1);
              }}
              testID="kyc-edit-details-button"
            >
              <Text style={styles.secondaryButtonText}>{t.kycEditDetailsButton}</Text>
            </Pressable>
          ) : null}
        </View>

        {onboardingStatus === 'rejected' && docProgress.allUploaded && !docProgress.hasRejected ? (
          <Pressable
            style={[
              styles.successButton,
              { marginTop: 10 },
              submittingKyc && styles.buttonDisabled,
            ]}
            onPress={() => void handleSubmitKyc(true)}
            disabled={submittingKyc}
            testID="kyc-resubmit-application-button"
          >
            <Text style={styles.successButtonText}>
              {submittingKyc ? t.kycSubmittingButton : t.kycResubmitApplicationButton}
            </Text>
          </Pressable>
        ) : null}
      </View>
    );
  };

  return (
    <View style={styles.section}>
      <View style={styles.sectionHeaderRow}>
        <View style={styles.flex1}>
          <Text style={styles.sectionTitle}>{t.kycTitle}</Text>
          <Text style={styles.sectionSubtitle}>{t.kycSubtitle}</Text>
        </View>
        {onBack ? (
          <ActionButton
            label={t.backToDashboardButton}
            onPress={onBack}
            variant="secondary"
            size="sm"
            testID="kyc-back-button"
          />
        ) : null}
      </View>

      {loading ? (
        <SkeletonCardList count={3} compact={layout.compact} testID="kyc-skeleton" />
      ) : showTracker ? (
        <View>
          {renderVerificationTracker()}
          {selectedCategoryIds.length > 0 && hasConfiguredServices === false && onOpenServices ? (
            <View style={[styles.infoBox, { marginTop: 12 }]} testID="kyc-services-nudge">
              <Text style={[styles.metaValue, { color: '#5b21b6', marginBottom: 4 }]}>
                {t.kycServicesNudgeTitle}
              </Text>
              <Text style={[styles.infoText, { marginBottom: 10 }]}>
                {t.kycServicesNudgeSubtitle}
              </Text>
              <ActionButton
                label={t.servicesSetupBannerButton}
                onPress={onOpenServices}
                variant="primary"
                size="sm"
                testID="kyc-open-services-button"
              />
            </View>
          ) : null}
        </View>
      ) : (
        <View testID="kyc-wizard">
          {/* Wizard Progress Header */}
          <View style={styles.wizardHeader}>
            <View style={styles.wizardStepRow}>
              <Text style={styles.wizardStepLabel} testID="kyc-wizard-step-label">
                {formatTemplate(t.kycWizardStepTemplate, { current: step, total: 4 })}
              </Text>
              {renderStatusBadge()}
            </View>
            <View style={styles.wizardProgressBarRow}>
              {WIZARD_STEPS.map((s) => (
                <View
                  key={s}
                  style={[
                    styles.wizardProgressSegment,
                    s < step && styles.wizardProgressSegmentDone,
                    s === step && styles.wizardProgressSegmentActive,
                  ]}
                />
              ))}
            </View>
          </View>

          {/* Step 1: Personal & Skills */}
          {step === 1 ? (
            <View testID="kyc-step-1">
              <Text style={styles.subSectionTitle}>{t.kycStep1Title}</Text>
              <Text style={styles.sectionSubtitle}>{t.kycStep1Subtitle}</Text>

              <Text style={styles.fieldLabel}>{t.fullNameLabel}</Text>
              <TextInput
                style={styles.input}
                value={fullNameInput}
                onChangeText={setFullNameInput}
                placeholder={t.fullNamePlaceholder}
                placeholderTextColor="#94a3b8"
                editable={!savingStep}
                testID="kyc-fullname-input"
              />

              <Text style={styles.fieldLabel}>{t.kycCategoriesTitle}</Text>
              <View style={layout.isSplitPane ? styles.twoColGrid : styles.selectableList}>
                {categories.map((cat) => {
                  const selected = selectedCategoryIds.includes(cat.id);
                  return (
                    <Pressable
                      key={cat.id}
                      style={[
                        styles.selectableCard,
                        layout.isSplitPane && styles.twoColItem,
                        selected && styles.selectableCardSelected,
                      ]}
                      onPress={() => toggleCategory(cat.id)}
                      testID={`kyc-category-${cat.slug}`}
                    >
                      <View style={styles.selectableCardHeader}>
                        <Text
                          style={[
                            styles.selectableCardTitle,
                            selected && styles.selectableCardTitleSelected,
                          ]}
                        >
                          {cat.nameEn}
                          {cat.nameLocal && cat.nameLocal !== cat.nameEn
                            ? ` · ${cat.nameLocal}`
                            : ''}
                        </Text>
                        <View style={[styles.checkboxBox, selected && styles.checkboxBoxChecked]}>
                          {selected ? <Text style={styles.checkboxTick}>✓</Text> : null}
                        </View>
                      </View>
                    </Pressable>
                  );
                })}
              </View>

              <ActionButton
                label={savingStep ? t.kycSavingButton : t.kycSavePrefsButton}
                onPress={() => void handleStep1Continue()}
                variant="primary"
                loading={savingStep}
                disabled={savingStep}
                style={{ marginTop: 6 }}
                testID="kyc-step-next-button"
              />
            </View>
          ) : null}

          {/* Step 2: Work Areas */}
          {step === 2 ? (
            <View testID="kyc-step-2">
              <Text style={styles.subSectionTitle}>{t.kycStep2Title}</Text>
              <Text style={styles.sectionSubtitle}>{t.kycStep2Subtitle}</Text>

              {selectedCategoryIds.length > 0 &&
              hasConfiguredServices === false &&
              onOpenServices ? (
                <View style={styles.infoBox} testID="kyc-step2-services-nudge">
                  <Text style={[styles.metaValue, { color: '#5b21b6', marginBottom: 4 }]}>
                    {t.kycServicesNudgeTitle}
                  </Text>
                  <Text style={[styles.infoText, { marginBottom: 8 }]}>
                    {t.kycServicesNudgeSubtitle}
                  </Text>
                  <ActionButton
                    label={t.servicesSetupBannerButton}
                    onPress={onOpenServices}
                    variant="secondary"
                    size="sm"
                    testID="kyc-step2-open-services-button"
                  />
                </View>
              ) : null}

              <View style={[styles.row, { marginBottom: 10 }]}>
                <TextInput
                  style={[styles.input, styles.flex1, styles.inputCompact]}
                  value={areaSearchInput}
                  onChangeText={setAreaSearchInput}
                  placeholder={t.kycAreaSearchPlaceholder}
                  placeholderTextColor="#94a3b8"
                  autoCapitalize="none"
                  testID="kyc-pincode-input"
                />
                <Pressable
                  style={[styles.secondaryButton, checkingPincode && styles.buttonDisabled]}
                  onPress={() => void handleCheckPincode()}
                  disabled={checkingPincode}
                  testID="kyc-check-pincode-button"
                >
                  <Text style={styles.secondaryButtonText}>
                    {checkingPincode ? t.kycCheckingPincodeButton : t.kycCheckPincodeButton}
                  </Text>
                </Pressable>
              </View>

              {selectedAreaIds.length === 0 ? (
                <Text style={[styles.mutedText, { marginBottom: 10 }]}>{t.kycNoAreasSelected}</Text>
              ) : null}

              {visibleAreas.length === 0 ? (
                <View style={styles.metaCard}>
                  <Text style={styles.mutedText}>{t.kycNoMatchingAreas}</Text>
                </View>
              ) : (
                <View style={styles.selectableList}>
                  {visibleAreas.map((area) => {
                    const selected = selectedAreaIds.includes(area.id);
                    const display = formatAreaDisplay(area);
                    return (
                      <Pressable
                        key={area.id}
                        style={[styles.selectableCard, selected && styles.selectableCardSelected]}
                        onPress={() => toggleArea(area.id)}
                        testID={`kyc-area-${area.id}`}
                      >
                        <View style={styles.selectableCardHeader}>
                          <Text
                            style={[
                              styles.selectableCardTitle,
                              selected && styles.selectableCardTitleSelected,
                            ]}
                          >
                            {display.title}
                          </Text>
                          <View style={styles.areaTypePill}>
                            <Text style={styles.areaTypePillText}>{display.typeLabel}</Text>
                          </View>
                          <View style={[styles.checkboxBox, selected && styles.checkboxBoxChecked]}>
                            {selected ? <Text style={styles.checkboxTick}>✓</Text> : null}
                          </View>
                        </View>
                        {display.pincodesText ? (
                          <Text style={styles.selectableCardMeta}>
                            {t.kycPincodesLabel}: {display.pincodesText}
                          </Text>
                        ) : null}
                      </Pressable>
                    );
                  })}
                </View>
              )}

              <View style={styles.wizardFooterRow}>
                <Pressable
                  style={[styles.secondaryButton, styles.flex1]}
                  onPress={() => {
                    clearBanners();
                    setStep(1);
                  }}
                  disabled={savingStep}
                  testID="kyc-step-back-button"
                >
                  <Text style={styles.secondaryButtonText}>{t.kycBackButton}</Text>
                </Pressable>
                <Pressable
                  style={[styles.primaryButton, styles.flex1, savingStep && styles.buttonDisabled]}
                  onPress={() => void handleStep2Continue()}
                  disabled={savingStep}
                  testID="kyc-step-next-button"
                >
                  <Text style={styles.primaryButtonText}>
                    {savingStep ? t.kycSavingButton : t.kycSavePrefsButton}
                  </Text>
                </Pressable>
              </View>
            </View>
          ) : null}

          {/* Step 3: Payout Bank & UPI */}
          {step === 3 ? (
            <View testID="kyc-step-3">
              <Text style={styles.subSectionTitle}>{t.kycStep3Title}</Text>
              <Text style={styles.sectionSubtitle}>{t.kycStep3Subtitle}</Text>

              <Text style={styles.trustNoteText}>{t.kycBankTrustNote}</Text>

              {providerStatus?.bankAccount ? (
                <View style={styles.infoBox}>
                  <Text style={styles.infoText}>
                    {t.kycBankExistingLabel}: {providerStatus.bankAccount.accountHolder} · ••••
                    {providerStatus.bankAccount.accountLast4} ({providerStatus.bankAccount.ifsc})
                    {providerStatus.bankAccount.upiIdMasked
                      ? ` · ${providerStatus.bankAccount.upiIdMasked}`
                      : ''}
                  </Text>
                  <Text style={[styles.mutedText, { marginTop: 4 }]}>
                    {t.kycBankKeepExistingHint}
                  </Text>
                </View>
              ) : null}

              <Text style={styles.fieldLabel}>{t.kycAccountHolderLabel}</Text>
              <TextInput
                style={styles.input}
                value={accountHolder}
                onChangeText={(val) => {
                  setAccountHolder(val);
                  setBankValidationError(null);
                }}
                placeholder={t.kycAccountHolderPlaceholder}
                placeholderTextColor="#94a3b8"
                testID="kyc-account-holder-input"
              />

              <Text style={styles.fieldLabel}>{t.kycAccountNumberLabel}</Text>
              <TextInput
                style={styles.input}
                value={accountNumber}
                onChangeText={(val) => {
                  setAccountNumber(val);
                  setBankValidationError(null);
                }}
                placeholder={t.kycAccountNumberPlaceholder}
                placeholderTextColor="#94a3b8"
                keyboardType="number-pad"
                testID="kyc-account-number-input"
              />

              <View style={styles.row}>
                <View style={styles.flex1}>
                  <Text style={styles.fieldLabel}>{t.kycIfscLabel}</Text>
                  <TextInput
                    style={styles.input}
                    value={ifsc}
                    onChangeText={(val) => {
                      setIfsc(val);
                      setBankValidationError(null);
                    }}
                    placeholder={t.kycIfscPlaceholder}
                    placeholderTextColor="#94a3b8"
                    autoCapitalize="characters"
                    testID="kyc-ifsc-input"
                  />
                </View>
                <View style={styles.flex1}>
                  <Text style={styles.fieldLabel}>{t.kycUpiLabel}</Text>
                  <TextInput
                    style={styles.input}
                    value={upiId}
                    onChangeText={(val) => {
                      setUpiId(val);
                      setBankValidationError(null);
                    }}
                    placeholder={t.kycUpiPlaceholder}
                    placeholderTextColor="#94a3b8"
                    autoCapitalize="none"
                    testID="kyc-upi-input"
                  />
                </View>
              </View>

              {bankValidationError ? (
                <Text style={styles.inlineErrorText} testID="kyc-bank-inline-error">
                  {bankValidationError}
                </Text>
              ) : null}

              <View style={styles.wizardFooterRow}>
                <Pressable
                  style={[styles.secondaryButton, styles.flex1]}
                  onPress={() => {
                    clearBanners();
                    setStep(2);
                  }}
                  disabled={savingStep}
                  testID="kyc-step-back-button"
                >
                  <Text style={styles.secondaryButtonText}>{t.kycBackButton}</Text>
                </Pressable>
                <Pressable
                  style={[styles.primaryButton, styles.flex1, savingStep && styles.buttonDisabled]}
                  onPress={() => void handleStep3Continue()}
                  disabled={savingStep}
                  testID="kyc-step-next-button"
                >
                  <Text style={styles.primaryButtonText}>
                    {savingStep ? t.kycSavingButton : t.kycSavePrefsButton}
                  </Text>
                </Pressable>
              </View>
            </View>
          ) : null}

          {/* Step 4: KYC Documents & Terms */}
          {step === 4 ? (
            <View testID="kyc-step-4">
              <View style={styles.sectionHeaderRow}>
                <View style={styles.flex1}>
                  <Text style={styles.subSectionTitle}>{t.kycStep4Title}</Text>
                  <Text style={styles.sectionSubtitle}>{t.kycStep4Subtitle}</Text>
                </View>
                <View style={styles.onboardingBadge}>
                  <Text style={styles.onboardingBadgeText} testID="kyc-docs-progress">
                    {formatTemplate(t.kycDocsProgressTemplate, {
                      uploaded: docProgress.uploadedCount,
                      total: docProgress.totalCount,
                    })}
                  </Text>
                </View>
              </View>

              <View style={styles.infoBox}>
                <Text style={styles.infoText}>{t.kycPhotoTip}</Text>
              </View>

              {REQUIRED_KYC_DOC_TYPES.map((docType) => renderDocCard(docType, true))}

              <Pressable
                style={styles.checkboxRow}
                onPress={() => setAcceptTerms((prev) => !prev)}
                testID="kyc-submit-terms-checkbox"
              >
                <View style={[styles.checkboxBox, acceptTerms && styles.checkboxBoxChecked]}>
                  {acceptTerms ? <Text style={styles.checkboxTick}>✓</Text> : null}
                </View>
                <Text style={styles.checkboxLabel}>{t.kycSubmitTerms}</Text>
              </Pressable>

              <View style={styles.wizardFooterRow}>
                <Pressable
                  style={[styles.secondaryButton, styles.flex1]}
                  onPress={() => {
                    clearBanners();
                    setStep(3);
                  }}
                  disabled={submittingKyc}
                  testID="kyc-step-back-button"
                >
                  <Text style={styles.secondaryButtonText}>{t.kycBackButton}</Text>
                </Pressable>
                <Pressable
                  style={[
                    styles.successButton,
                    styles.flex1,
                    submittingKyc && styles.buttonDisabled,
                  ]}
                  onPress={() => void handleSubmitKyc(false)}
                  disabled={submittingKyc}
                  testID="kyc-submit-button"
                >
                  <Text style={styles.successButtonText}>
                    {submittingKyc ? t.kycSubmittingButton : t.kycSubmitButton}
                  </Text>
                </Pressable>
              </View>
            </View>
          ) : null}
        </View>
      )}
    </View>
  );
}
