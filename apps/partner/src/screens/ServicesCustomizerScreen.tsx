import { ProviderServiceCatalogItem } from '@pariseva/shared';
import { useCallback, useEffect, useMemo, useState } from 'react';
import { Pressable, Text, TextInput, View } from 'react-native';
import {
  ActionButton,
  EmptyStateCard,
  SkeletonCardList,
  StatMetricCard,
  StatusPill,
} from '../components/UiKit';
import {
  countActivePricedServices,
  createInitialServiceDrafts,
  extractErrorMessage,
  formatServicePriceBounds,
  groupProviderServicesByCategory,
  paiseToRupeesInput,
  ServiceDraftFieldErrors,
  ServiceOfferingDraft,
  validateAndBuildServiceOfferingsPayload,
  validateServiceOfferingDraft,
} from '../helpers';
import { formatTemplate } from '../i18n';
import { useResponsiveLayout } from '../responsive';
import { partnerStyles as styles } from '../styles';
import { PartnerScreenBaseProps } from '../types';

export interface ServicesCustomizerScreenProps extends PartnerScreenBaseProps {
  onOpenKyc?: () => void;
  onServicesUpdated?: (activeCount: number) => void;
}

export function ServicesCustomizerScreen({
  t,
  runAuthenticated,
  onError,
  onSuccess,
  clearBanners,
  onOpenKyc,
  onServicesUpdated,
}: ServicesCustomizerScreenProps) {
  const layout = useResponsiveLayout();
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [items, setItems] = useState<ProviderServiceCatalogItem[]>([]);
  const [drafts, setDrafts] = useState<Record<string, ServiceOfferingDraft>>({});
  const [fieldErrors, setFieldErrors] = useState<Record<string, ServiceDraftFieldErrors>>({});
  const [selectedCategoryId, setSelectedCategoryId] = useState<string>('all');
  const [hasUnsavedChanges, setHasUnsavedChanges] = useState(false);

  const loadServices = useCallback(async () => {
    setLoading(true);
    try {
      const catalog = await runAuthenticated((client) => client.getProviderServices());
      setItems(catalog);
      setDrafts(createInitialServiceDrafts(catalog));
      setFieldErrors({});
      setHasUnsavedChanges(false);
      onServicesUpdated?.(countActivePricedServices(catalog));
    } catch (err) {
      onError(extractErrorMessage(err, t.genericError));
    } finally {
      setLoading(false);
    }
  }, [onError, onServicesUpdated, runAuthenticated, t.genericError]);

  useEffect(() => {
    void loadServices();
  }, [loadServices]);

  const groups = useMemo(() => groupProviderServicesByCategory(items), [items]);

  useEffect(() => {
    if (
      selectedCategoryId !== 'all' &&
      !groups.some((group) => group.categoryId === selectedCategoryId)
    ) {
      setSelectedCategoryId('all');
    }
  }, [groups, selectedCategoryId]);

  const activeDraftCount = useMemo(
    () => items.filter((item) => drafts[item.serviceId]?.isActive).length,
    [drafts, items],
  );

  const visibleGroups = useMemo(() => {
    if (selectedCategoryId === 'all') {
      return groups;
    }
    return groups.filter((group) => group.categoryId === selectedCategoryId);
  }, [groups, selectedCategoryId]);

  const updateDraft = useCallback(
    (item: ProviderServiceCatalogItem, patch: Partial<ServiceOfferingDraft>) => {
      setHasUnsavedChanges(true);
      setDrafts((prev) => {
        const current = prev[item.serviceId] ?? {
          serviceId: item.serviceId,
          isActive: false,
          priceRupees: paiseToRupeesInput(item.minPricePaise),
          durationMinutes: String(item.durationMinutes),
          customNotes: '',
        };
        const nextDraft: ServiceOfferingDraft = { ...current, ...patch };
        if (patch.isActive && !nextDraft.priceRupees.trim() && item.minPricePaise !== null) {
          nextDraft.priceRupees = paiseToRupeesInput(item.minPricePaise);
        }
        const validation = validateServiceOfferingDraft(item, nextDraft, t);
        setFieldErrors((prevErrors) => {
          const updated = { ...prevErrors };
          if (validation.ok) {
            delete updated[item.serviceId];
          } else {
            updated[item.serviceId] = validation.errors;
          }
          return updated;
        });
        return { ...prev, [item.serviceId]: nextDraft };
      });
    },
    [t],
  );

  const handleSaveCatalog = async () => {
    clearBanners();
    const validation = validateAndBuildServiceOfferingsPayload(items, drafts, t);
    if (!validation.ok) {
      setFieldErrors(validation.fieldErrors);
      const errorGroup = groups.find((g) =>
        g.items.some((svc) => svc.serviceId === validation.firstErrorServiceId),
      );
      if (
        errorGroup &&
        selectedCategoryId !== 'all' &&
        selectedCategoryId !== errorGroup.categoryId
      ) {
        setSelectedCategoryId(errorGroup.categoryId);
      }
      onError(t.servicesValidationBanner);
      return;
    }

    setSaving(true);
    try {
      const saved = await runAuthenticated((client) =>
        client.updateProviderServices({ offerings: validation.offerings }),
      );
      setItems(saved);
      setDrafts(createInitialServiceDrafts(saved));
      setFieldErrors({});
      setHasUnsavedChanges(false);
      onServicesUpdated?.(countActivePricedServices(saved));
      onSuccess(t.servicesSavedMessage);
    } catch (err) {
      onError(extractErrorMessage(err, t.genericError));
    } finally {
      setSaving(false);
    }
  };

  const renderCategorySelector = (vertical: boolean) => (
    <View style={vertical ? undefined : styles.rowWrap}>
      <Pressable
        style={
          vertical
            ? [styles.categoryNavCard, selectedCategoryId === 'all' && styles.categoryNavCardActive]
            : [styles.chip, selectedCategoryId === 'all' && styles.chipSelected]
        }
        onPress={() => setSelectedCategoryId('all')}
        testID="services-filter-all"
      >
        <Text
          style={
            vertical
              ? [
                  styles.categoryNavTitle,
                  selectedCategoryId === 'all' && styles.categoryNavTitleActive,
                ]
              : [styles.chipText, selectedCategoryId === 'all' && styles.chipTextSelected]
          }
        >
          {t.servicesAllCategoriesLabel}
        </Text>
        {vertical ? (
          <Text style={styles.categoryNavMeta}>
            {formatTemplate(t.servicesCategoryCountTemplate, {
              active: activeDraftCount,
              total: items.length,
            })}
          </Text>
        ) : null}
      </Pressable>

      {groups.map((group) => {
        const selected = selectedCategoryId === group.categoryId;
        const groupActiveCount = group.items.filter(
          (svc) => drafts[svc.serviceId]?.isActive,
        ).length;

        return (
          <Pressable
            key={group.categoryId}
            style={
              vertical
                ? [styles.categoryNavCard, selected && styles.categoryNavCardActive]
                : [styles.chip, selected && styles.chipSelected]
            }
            onPress={() => setSelectedCategoryId(group.categoryId)}
            testID={`services-filter-${group.categoryId}`}
          >
            <Text
              style={
                vertical
                  ? [styles.categoryNavTitle, selected && styles.categoryNavTitleActive]
                  : [styles.chipText, selected && styles.chipTextSelected]
              }
            >
              {group.categoryName}
            </Text>
            {vertical ? (
              <Text style={styles.categoryNavMeta}>
                {formatTemplate(t.servicesCategoryCountTemplate, {
                  active: groupActiveCount,
                  total: group.items.length,
                })}
              </Text>
            ) : (
              <Text style={[styles.chipText, selected && styles.chipTextSelected]}>
                {' '}
                ({groupActiveCount}/{group.items.length})
              </Text>
            )}
          </Pressable>
        );
      })}
    </View>
  );

  const renderServiceCard = (item: ProviderServiceCatalogItem) => {
    const draft = drafts[item.serviceId] ?? {
      serviceId: item.serviceId,
      isActive: false,
      priceRupees: '',
      durationMinutes: String(item.durationMinutes),
      customNotes: '',
    };
    const errors = fieldErrors[item.serviceId];
    const boundsLabel = formatServicePriceBounds(item.minPricePaise, item.maxPricePaise, t);

    return (
      <View
        key={item.serviceId}
        style={[
          styles.serviceCard,
          draft.isActive ? styles.serviceCardActive : styles.serviceCardInactive,
        ]}
        testID={`service-card-${item.slug}`}
      >
        <View style={styles.serviceHeaderRow}>
          <View style={styles.flex1}>
            <Text style={styles.serviceTitle}>
              {item.nameEn}
              {item.nameLocal && item.nameLocal !== item.nameEn ? ` · ${item.nameLocal}` : ''}
            </Text>
            <View style={styles.jobMetaChipRow}>
              <StatusPill
                label={formatTemplate(t.servicesDefaultDurationTemplate, {
                  mins: item.durationMinutes,
                })}
                tone="neutral"
                compact
              />
              {item.visitingChargePaise > 0 ? (
                <StatusPill
                  label={`+₹${paiseToRupeesInput(item.visitingChargePaise)} visit`}
                  tone="primary"
                  compact
                />
              ) : null}
            </View>
          </View>

          <Pressable
            onPress={() => updateDraft(item, { isActive: !draft.isActive })}
            style={[
              styles.serviceTogglePill,
              draft.isActive ? styles.serviceTogglePillOn : styles.serviceTogglePillOff,
            ]}
            accessibilityRole="switch"
            accessibilityState={{ checked: draft.isActive }}
            accessibilityLabel={`${t.servicesOfferToggleLabel}: ${item.nameEn}`}
            testID={`service-toggle-${item.slug}`}
          >
            <View
              style={[
                styles.headerStatusDot,
                draft.isActive ? styles.headerStatusDotOnline : styles.headerStatusDotOffline,
              ]}
            />
            <Text style={draft.isActive ? styles.serviceToggleTextOn : styles.serviceToggleTextOff}>
              {draft.isActive ? t.servicesOfferActiveLabel : t.servicesOfferInactiveLabel}
            </Text>
          </Pressable>
        </View>

        {item.description ? (
          <Text style={styles.serviceDescription}>{item.description}</Text>
        ) : null}

        {boundsLabel ? (
          <View style={styles.boundsHintPill}>
            <Text style={styles.boundsHintText}>{boundsLabel}</Text>
          </View>
        ) : null}

        <View style={layout.compact ? undefined : styles.row}>
          <View style={layout.compact ? undefined : styles.flex1}>
            <Text style={styles.fieldLabel}>{t.servicesPriceLabel}</Text>
            <TextInput
              style={[
                styles.input,
                styles.inputCompact,
                errors?.priceError ? styles.inputError : null,
              ]}
              value={draft.priceRupees}
              onChangeText={(val) => updateDraft(item, { priceRupees: val })}
              placeholder={t.servicesPricePlaceholder}
              placeholderTextColor="#94a3b8"
              keyboardType="numeric"
              editable={!saving}
              testID={`service-price-${item.slug}`}
            />
            {errors?.priceError ? (
              <Text style={styles.inlineErrorText} testID={`service-price-error-${item.slug}`}>
                {errors.priceError}
              </Text>
            ) : null}
          </View>

          <View style={layout.compact ? undefined : styles.flex1}>
            <Text style={styles.fieldLabel}>{t.servicesDurationLabel}</Text>
            <TextInput
              style={[
                styles.input,
                styles.inputCompact,
                errors?.durationError ? styles.inputError : null,
              ]}
              value={draft.durationMinutes}
              onChangeText={(val) => updateDraft(item, { durationMinutes: val })}
              placeholder={t.servicesDurationPlaceholder}
              placeholderTextColor="#94a3b8"
              keyboardType="number-pad"
              editable={!saving}
              testID={`service-duration-${item.slug}`}
            />
            {errors?.durationError ? (
              <Text style={styles.inlineErrorText} testID={`service-duration-error-${item.slug}`}>
                {errors.durationError}
              </Text>
            ) : null}
          </View>
        </View>

        <Text style={styles.fieldLabel}>{t.servicesNotesLabel}</Text>
        <TextInput
          style={[
            styles.input,
            styles.textArea,
            styles.inputCompact,
            errors?.notesError ? styles.inputError : null,
          ]}
          value={draft.customNotes}
          onChangeText={(val) => updateDraft(item, { customNotes: val })}
          placeholder={t.servicesNotesPlaceholder}
          placeholderTextColor="#94a3b8"
          multiline
          maxLength={500}
          editable={!saving}
          testID={`service-notes-${item.slug}`}
        />
        {errors?.notesError ? (
          <Text style={styles.inlineErrorText}>{errors.notesError}</Text>
        ) : null}
      </View>
    );
  };

  return (
    <View style={styles.section} testID="services-customizer-screen">
      <View style={styles.sectionHeaderRow}>
        <View style={styles.flex1}>
          <Text style={styles.sectionTitle}>{t.servicesTitle}</Text>
          <Text style={styles.sectionSubtitle}>{t.servicesSubtitle}</Text>
        </View>
        <ActionButton
          label={t.refreshButton}
          onPress={() => void loadServices()}
          variant="secondary"
          size="sm"
          loading={loading}
          testID="refresh-services-button"
        />
      </View>

      {loading ? (
        <SkeletonCardList count={3} compact={layout.compact} testID="services-skeleton" />
      ) : items.length === 0 ? (
        <EmptyStateCard
          iconName="part-tag-active"
          title={t.servicesEmptyTitle}
          description={t.servicesEmptySubtitle}
          actionLabel={onOpenKyc ? t.servicesOpenKycButton : undefined}
          onAction={onOpenKyc}
          secondaryActionLabel={t.refreshButton}
          onSecondaryAction={() => void loadServices()}
          testID="services-empty-state"
        />
      ) : (
        <View>
          {/* Summary Stats Row */}
          <View style={[styles.statGrid, { marginBottom: 14 }]}>
            <StatMetricCard
              label={t.servicesActiveCountLabel}
              value={activeDraftCount}
              tone="success"
              style={{ flex: 1, minWidth: layout.compact ? '46%' : 140 }}
              testID="services-active-count-stat"
            />
            <StatMetricCard
              label={t.servicesTotalCatalogLabel}
              value={items.length}
              tone="primary"
              style={{ flex: 1, minWidth: layout.compact ? '46%' : 140 }}
            />
            {!layout.compact ? (
              <StatMetricCard
                label={t.servicesCategoriesCountLabel}
                value={groups.length}
                style={{ flex: 1, minWidth: 140 }}
              />
            ) : null}
          </View>

          {layout.isSplitPane ? (
            <View style={styles.splitPaneContainer} testID="services-split-pane">
              <View style={styles.splitPaneSidebar}>{renderCategorySelector(true)}</View>
              <View style={styles.splitPaneMain}>
                {visibleGroups.map((group) => (
                  <View key={group.categoryId} style={{ marginBottom: 12 }}>
                    <Text style={styles.subSectionTitle}>{group.categoryName}</Text>
                    {group.items.map(renderServiceCard)}
                  </View>
                ))}
              </View>
            </View>
          ) : (
            <View>
              {groups.length > 1 ? renderCategorySelector(false) : null}
              {visibleGroups.map((group) => (
                <View key={group.categoryId} style={{ marginBottom: 8 }}>
                  <View style={styles.sectionHeaderRow}>
                    <Text style={styles.subSectionTitle}>{group.categoryName}</Text>
                    <StatusPill
                      label={formatTemplate(t.servicesCategoryCountTemplate, {
                        active: group.items.filter((svc) => drafts[svc.serviceId]?.isActive).length,
                        total: group.items.length,
                      })}
                      tone="primary"
                      compact
                    />
                  </View>
                  {group.items.map(renderServiceCard)}
                </View>
              ))}
            </View>
          )}

          {/* Save Catalog Action Bar */}
          <View style={styles.stickySaveBar}>
            {hasUnsavedChanges ? (
              <View style={styles.unsavedPill} testID="services-unsaved-pill">
                <Text style={styles.unsavedPillText}>● {t.servicesUnsavedHint}</Text>
              </View>
            ) : null}
            <ActionButton
              label={saving ? t.servicesSavingButton : t.servicesSaveButton}
              onPress={() => void handleSaveCatalog()}
              variant="primary"
              loading={saving}
              testID="save-service-catalog-button"
            />
          </View>
        </View>
      )}
    </View>
  );
}
