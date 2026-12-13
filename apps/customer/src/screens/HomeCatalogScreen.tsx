import {
  AreaCheckResponse,
  Banner,
  Category,
  LanguageCode,
  ServiceArea,
  ServiceDetail,
  ServiceSummary,
} from '@pariseva/shared';
import { useCallback, useEffect, useMemo, useState } from 'react';
import {
  ActivityIndicator,
  Modal,
  Pressable,
  SafeAreaView,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native';
import { AddToCartInput, AddToCartResult } from '../cart';
import {
  AuthedRunner,
  calculateServiceDetailPrice,
  extractErrorMessage,
  formatPaise,
  getLocalizedName,
  SessionExpiredError,
  ShowToastFn,
  validatePincode,
} from '../helpers';
import { CustomerTranslations } from '../i18n';
import { COLORS, sharedStyles } from '../theme';

interface HomeCatalogScreenProps {
  t: CustomerTranslations;
  language: LanguageCode;
  runAuthed: AuthedRunner;
  onAddToCart: (input: AddToCartInput) => AddToCartResult;
  onReplaceCart: (input: AddToCartInput) => void;
  onBookNow: () => void;
  onShowToast: ShowToastFn;
}

export function HomeCatalogScreen({
  t,
  language,
  runAuthed,
  onAddToCart,
  onReplaceCart,
  onBookNow,
  onShowToast,
}: HomeCatalogScreenProps) {
  const [pincodeInput, setPincodeInput] = useState('');
  const [areaCheck, setAreaCheck] = useState<AreaCheckResponse | null>(null);
  const [selectedArea, setSelectedArea] = useState<ServiceArea | null>(null);
  const [areaBusy, setAreaBusy] = useState(false);
  const [areaError, setAreaError] = useState<string | null>(null);

  const [banners, setBanners] = useState<Banner[]>([]);
  const [categories, setCategories] = useState<Category[]>([]);
  const [selectedCategoryId, setSelectedCategoryId] = useState<string | null>(null);
  const [services, setServices] = useState<ServiceSummary[]>([]);
  const [searchQuery, setSearchQuery] = useState('');
  const [activeSearchQuery, setActiveSearchQuery] = useState<string | null>(null);

  const [loadingCatalog, setLoadingCatalog] = useState(true);
  const [catalogError, setCatalogError] = useState<string | null>(null);

  // Service Detail Modal state
  const [detailOpen, setDetailOpen] = useState(false);
  const [detailLoading, setDetailLoading] = useState(false);
  const [detailError, setDetailError] = useState<string | null>(null);
  const [serviceDetail, setServiceDetail] = useState<ServiceDetail | null>(null);
  const [selectedVariantId, setSelectedVariantId] = useState<string | null>(null);
  const [selectedAddonIds, setSelectedAddonIds] = useState<string[]>([]);
  const [quantity, setQuantity] = useState(1);
  const [pendingMismatch, setPendingMismatch] = useState<{
    mode: 'add' | 'book';
    input: AddToCartInput;
  } | null>(null);

  const loadCatalog = useCallback(
    async (areaId: string | undefined, categoryId: string | null, search: string | null) => {
      setLoadingCatalog(true);
      setCatalogError(null);
      try {
        const [bannerList, categoryList, serviceList] = await Promise.all([
          runAuthed((client) => client.listBanners(areaId)),
          runAuthed((client) => client.listCategories()),
          search
            ? runAuthed((client) => client.searchCatalog(search, areaId))
            : runAuthed((client) =>
                client.listServices({
                  categoryId: categoryId ?? undefined,
                  areaId,
                }),
              ),
        ]);
        setBanners(
          bannerList.filter((item) => item.isActive).sort((a, b) => a.sortOrder - b.sortOrder),
        );
        setCategories(
          categoryList.filter((item) => item.isActive).sort((a, b) => a.sortOrder - b.sortOrder),
        );
        setServices(serviceList.filter((item) => item.isActive));
      } catch (err) {
        if (!(err instanceof SessionExpiredError)) {
          setCatalogError(extractErrorMessage(err, t.genericError));
        }
      } finally {
        setLoadingCatalog(false);
      }
    },
    [runAuthed, t.genericError],
  );

  useEffect(() => {
    void loadCatalog(selectedArea?.id, selectedCategoryId, activeSearchQuery);
  }, [activeSearchQuery, loadCatalog, selectedArea?.id, selectedCategoryId]);

  const handleCheckPincode = useCallback(async () => {
    setAreaError(null);
    const check = validatePincode(pincodeInput);
    if (!check.ok) {
      setAreaError(t.invalidPincodeError);
      return;
    }

    setAreaBusy(true);
    try {
      const result = await runAuthed((client) => client.checkArea(check.pincode));
      setAreaCheck(result);
      setSelectedArea(result.serviceable && result.area ? result.area : null);
    } catch (err) {
      if (!(err instanceof SessionExpiredError)) {
        const msg = extractErrorMessage(err, t.genericError);
        setAreaError(msg);
        onShowToast('error', msg);
      }
    } finally {
      setAreaBusy(false);
    }
  }, [onShowToast, pincodeInput, runAuthed, t.genericError, t.invalidPincodeError]);

  const handleClearArea = useCallback(() => {
    setAreaCheck(null);
    setSelectedArea(null);
    setPincodeInput('');
    setAreaError(null);
  }, []);

  const openServiceDetail = useCallback(
    async (serviceId: string) => {
      setDetailOpen(true);
      setDetailLoading(true);
      setDetailError(null);
      setServiceDetail(null);
      setSelectedVariantId(null);
      setSelectedAddonIds([]);
      setQuantity(1);
      setPendingMismatch(null);

      try {
        const detail = await runAuthed((client) =>
          client.getServiceDetail(serviceId, selectedArea?.id),
        );
        setServiceDetail(detail);
        const firstVariant = detail.options.find((opt) => opt.optionType === 'variant');
        if (firstVariant) {
          setSelectedVariantId(firstVariant.id);
        }
      } catch (err) {
        if (!(err instanceof SessionExpiredError)) {
          setDetailError(extractErrorMessage(err, t.genericError));
        }
      } finally {
        setDetailLoading(false);
      }
    },
    [runAuthed, selectedArea?.id, t.genericError],
  );

  const handleSearchSubmit = useCallback(() => {
    const trimmed = searchQuery.trim();
    setActiveSearchQuery(trimmed.length > 0 ? trimmed : null);
  }, [searchQuery]);

  const handleClearSearch = useCallback(() => {
    setSearchQuery('');
    setActiveSearchQuery(null);
  }, []);

  const handleBannerPress = useCallback(
    (banner: Banner) => {
      if (banner.targetType === 'category' && banner.targetId) {
        setActiveSearchQuery(null);
        setSelectedCategoryId(banner.targetId);
      } else if (banner.targetType === 'service' && banner.targetId) {
        void openServiceDetail(banner.targetId);
      }
    },
    [openServiceDetail],
  );

  const toggleAddon = useCallback((addonId: string) => {
    setSelectedAddonIds((prev) =>
      prev.includes(addonId) ? prev.filter((id) => id !== addonId) : [...prev, addonId],
    );
  }, []);

  const variants = useMemo(
    () => serviceDetail?.options.filter((opt) => opt.optionType === 'variant') ?? [],
    [serviceDetail],
  );
  const addons = useMemo(
    () => serviceDetail?.options.filter((opt) => opt.optionType === 'addon') ?? [],
    [serviceDetail],
  );

  const selectedOptions = useMemo(() => {
    if (!serviceDetail) {
      return [];
    }
    const ids = new Set<string>(selectedAddonIds);
    if (selectedVariantId) {
      ids.add(selectedVariantId);
    }
    return serviceDetail.options.filter((opt) => ids.has(opt.id));
  }, [selectedAddonIds, selectedVariantId, serviceDetail]);

  const detailPricing = useMemo(() => {
    if (!serviceDetail) {
      return null;
    }
    return calculateServiceDetailPrice(serviceDetail, selectedOptions, quantity);
  }, [quantity, selectedOptions, serviceDetail]);

  const submitCartAction = useCallback(
    (mode: 'add' | 'book') => {
      if (!serviceDetail) {
        return;
      }
      const input: AddToCartInput = {
        service: serviceDetail,
        selectedOptionIds: selectedOptions.map((opt) => opt.id),
        quantity,
        areaId: selectedArea?.id ?? null,
      };
      const result = onAddToCart(input);
      if (!result.ok) {
        setPendingMismatch({ mode, input });
        return;
      }
      setPendingMismatch(null);
      setDetailOpen(false);
      if (mode === 'book') {
        onBookNow();
      }
    },
    [onAddToCart, onBookNow, quantity, selectedArea?.id, selectedOptions, serviceDetail],
  );

  const handleConfirmReplaceCart = useCallback(() => {
    if (!pendingMismatch) {
      return;
    }
    const { mode, input } = pendingMismatch;
    onReplaceCart(input);
    setPendingMismatch(null);
    setDetailOpen(false);
    if (mode === 'book') {
      onBookNow();
    }
  }, [onBookNow, onReplaceCart, pendingMismatch]);

  return (
    <View style={styles.container}>
      {/* Pincode Serviceability Checker */}
      <View style={sharedStyles.card}>
        <Text style={sharedStyles.badge}>{t.stepBadge}</Text>
        <Text style={sharedStyles.title}>{t.homeTitle}</Text>

        <Text style={sharedStyles.fieldLabel}>{t.pincodeLabel}</Text>
        <View style={styles.inlineRow}>
          <TextInput
            style={[sharedStyles.input, styles.flexInput]}
            value={pincodeInput}
            onChangeText={setPincodeInput}
            placeholder={t.pincodePlaceholder}
            placeholderTextColor={COLORS.placeholder}
            keyboardType="number-pad"
            maxLength={6}
            testID="pincode-input"
          />
          <Pressable
            style={[
              sharedStyles.primaryButton,
              styles.inlineBtn,
              areaBusy && sharedStyles.buttonDisabled,
            ]}
            onPress={() => void handleCheckPincode()}
            disabled={areaBusy}
            testID="check-pincode-button"
          >
            <Text style={sharedStyles.primaryButtonText}>
              {areaBusy ? t.checkingPincode : t.checkPincode}
            </Text>
          </Pressable>
        </View>

        {areaError ? <Text style={sharedStyles.errorBanner}>{areaError}</Text> : null}

        {areaCheck ? (
          areaCheck.serviceable && areaCheck.area ? (
            <View style={[sharedStyles.successBanner, sharedStyles.rowBetween]}>
              <Text style={styles.areaStatusText}>
                {t.serviceableIn} {areaCheck.area.name} ({areaCheck.area.areaType})
              </Text>
              <Pressable onPress={handleClearArea}>
                <Text style={styles.clearLink}>{t.clearArea}</Text>
              </Pressable>
            </View>
          ) : (
            <Text style={sharedStyles.warnBanner}>{t.notServiceable}</Text>
          )
        ) : null}

        {/* Search Bar */}
        <View style={styles.inlineRow}>
          <TextInput
            style={[sharedStyles.input, styles.flexInput]}
            value={searchQuery}
            onChangeText={setSearchQuery}
            placeholder={t.searchPlaceholder}
            placeholderTextColor={COLORS.placeholder}
            onSubmitEditing={handleSearchSubmit}
            testID="catalog-search-input"
          />
          <Pressable
            style={[sharedStyles.accentButton, styles.inlineBtn]}
            onPress={handleSearchSubmit}
            testID="catalog-search-button"
          >
            <Text style={sharedStyles.primaryButtonText}>{t.searchButton}</Text>
          </Pressable>
          {activeSearchQuery ? (
            <Pressable
              style={[sharedStyles.secondaryButton, styles.inlineBtn]}
              onPress={handleClearSearch}
            >
              <Text style={sharedStyles.secondaryButtonText}>{t.clearSearch}</Text>
            </Pressable>
          ) : null}
        </View>
      </View>

      {/* Banners */}
      {banners.length > 0 ? (
        <View style={sharedStyles.card}>
          <Text style={sharedStyles.sectionTitle}>{t.featuredBanners}</Text>
          <ScrollView horizontal showsHorizontalScrollIndicator={false}>
            <View style={styles.bannerRow}>
              {banners.map((banner) => (
                <Pressable
                  key={banner.id}
                  style={styles.bannerCard}
                  onPress={() => handleBannerPress(banner)}
                  testID={`banner-${banner.id}`}
                >
                  <Text style={styles.bannerTag}>{banner.targetType.toUpperCase()}</Text>
                  <Text style={styles.bannerTitle}>{banner.title}</Text>
                </Pressable>
              ))}
            </View>
          </ScrollView>
        </View>
      ) : null}

      {/* Categories Grid */}
      <View style={sharedStyles.card}>
        <View style={sharedStyles.rowBetween}>
          <Text style={sharedStyles.sectionTitle}>{t.categoriesTitle}</Text>
          <Pressable
            onPress={() =>
              void loadCatalog(selectedArea?.id, selectedCategoryId, activeSearchQuery)
            }
          >
            <Text style={styles.clearLink}>{t.refreshLabel}</Text>
          </Pressable>
        </View>

        <View style={styles.categoryGrid}>
          <Pressable
            style={[
              styles.categoryCard,
              selectedCategoryId === null && !activeSearchQuery && styles.categoryCardActive,
            ]}
            onPress={() => {
              setActiveSearchQuery(null);
              setSelectedCategoryId(null);
            }}
            testID="category-all"
          >
            <Text
              style={[
                styles.categoryText,
                selectedCategoryId === null && !activeSearchQuery && styles.categoryTextActive,
              ]}
            >
              {t.allCategories}
            </Text>
          </Pressable>

          {categories.map((cat) => {
            const active = selectedCategoryId === cat.id && !activeSearchQuery;
            return (
              <Pressable
                key={cat.id}
                style={[styles.categoryCard, active && styles.categoryCardActive]}
                onPress={() => {
                  setActiveSearchQuery(null);
                  setSelectedCategoryId(cat.id);
                }}
                testID={`category-${cat.slug}`}
              >
                <Text style={[styles.categoryText, active && styles.categoryTextActive]}>
                  {getLocalizedName(cat.nameEn, cat.nameLocal, language)}
                </Text>
              </Pressable>
            );
          })}
        </View>
      </View>

      {/* Services List */}
      <View style={sharedStyles.card}>
        <Text style={sharedStyles.sectionTitle}>{t.servicesTitle}</Text>
        {catalogError ? <Text style={sharedStyles.errorBanner}>{catalogError}</Text> : null}

        {loadingCatalog ? (
          <View style={styles.centeredBox}>
            <ActivityIndicator size="small" color={COLORS.primary} />
            <Text style={sharedStyles.metaText}>{t.loadingLabel}</Text>
          </View>
        ) : services.length === 0 ? (
          <Text style={sharedStyles.metaText}>{t.noServicesFound}</Text>
        ) : (
          services.map((svc) => (
            <View key={svc.id} style={sharedStyles.subCard} testID={`service-card-${svc.slug}`}>
              <View style={sharedStyles.rowBetween}>
                <Text style={styles.serviceTitle}>
                  {getLocalizedName(svc.nameEn, svc.nameLocal, language)}
                </Text>
                <Text style={styles.priceBadge}>
                  {svc.areaPricePaise !== null && svc.areaPricePaise !== undefined
                    ? formatPaise(svc.areaPricePaise)
                    : t.priceOnAreaCheck}
                </Text>
              </View>
              <Text style={[sharedStyles.metaText, styles.serviceDesc]}>{svc.description}</Text>
              <View style={[sharedStyles.rowBetween, styles.serviceFooter]}>
                <Text style={sharedStyles.mutedText}>
                  {svc.durationMinutes} {t.durationMins} · {t.visitingCharge}:{' '}
                  {formatPaise(svc.visitingChargePaise)}
                </Text>
                <Pressable
                  style={sharedStyles.accentButton}
                  onPress={() => void openServiceDetail(svc.id)}
                  testID={`view-service-${svc.slug}`}
                >
                  <Text style={styles.smallBtnText}>{t.viewDetails}</Text>
                </Pressable>
              </View>
            </View>
          ))
        )}
      </View>

      {/* Service Detail Modal */}
      <Modal visible={detailOpen} animationType="slide" onRequestClose={() => setDetailOpen(false)}>
        <SafeAreaView style={styles.modalSafe}>
          <ScrollView contentContainerStyle={styles.modalScroll}>
            <View style={sharedStyles.card}>
              <View style={[sharedStyles.rowBetween, styles.modalHeader]}>
                <Text style={sharedStyles.title}>
                  {serviceDetail
                    ? getLocalizedName(serviceDetail.nameEn, serviceDetail.nameLocal, language)
                    : t.viewDetails}
                </Text>
                <Pressable
                  style={sharedStyles.secondaryButton}
                  onPress={() => setDetailOpen(false)}
                  testID="close-service-detail"
                >
                  <Text style={sharedStyles.secondaryButtonText}>{t.closeLabel}</Text>
                </Pressable>
              </View>

              {detailLoading ? (
                <View style={styles.centeredBox}>
                  <ActivityIndicator size="large" color={COLORS.primary} />
                  <Text style={sharedStyles.metaText}>{t.loadingLabel}</Text>
                </View>
              ) : detailError ? (
                <Text style={sharedStyles.errorBanner}>{detailError}</Text>
              ) : serviceDetail && detailPricing ? (
                <>
                  <Text style={sharedStyles.subtitle}>{serviceDetail.description}</Text>

                  {/* Variants */}
                  {variants.length > 0 ? (
                    <View style={styles.detailBlock}>
                      <Text style={sharedStyles.sectionTitle}>{t.variantsTitle}</Text>
                      {variants.map((variant) => {
                        const active = selectedVariantId === variant.id;
                        return (
                          <Pressable
                            key={variant.id}
                            style={[sharedStyles.subCard, active && sharedStyles.subCardSelected]}
                            onPress={() => setSelectedVariantId(active ? null : variant.id)}
                          >
                            <View style={sharedStyles.rowBetween}>
                              <Text style={styles.optionName}>{variant.name}</Text>
                              <Text style={styles.optionDelta}>
                                {variant.priceDeltaPaise >= 0 ? '+' : ''}
                                {formatPaise(variant.priceDeltaPaise)}
                              </Text>
                            </View>
                          </Pressable>
                        );
                      })}
                    </View>
                  ) : null}

                  {/* Add-ons */}
                  {addons.length > 0 ? (
                    <View style={styles.detailBlock}>
                      <Text style={sharedStyles.sectionTitle}>{t.addonsTitle}</Text>
                      {addons.map((addon) => {
                        const active = selectedAddonIds.includes(addon.id);
                        return (
                          <Pressable
                            key={addon.id}
                            style={[sharedStyles.subCard, active && sharedStyles.subCardSelected]}
                            onPress={() => toggleAddon(addon.id)}
                          >
                            <View style={sharedStyles.rowBetween}>
                              <Text style={styles.optionName}>
                                {active ? '✓ ' : '+ '}
                                {addon.name}
                              </Text>
                              <Text style={styles.optionDelta}>
                                {addon.priceDeltaPaise >= 0 ? '+' : ''}
                                {formatPaise(addon.priceDeltaPaise)}
                              </Text>
                            </View>
                          </Pressable>
                        );
                      })}
                    </View>
                  ) : null}

                  {/* Quantity */}
                  <View style={[sharedStyles.rowBetween, styles.detailBlock]}>
                    <Text style={sharedStyles.sectionTitle}>{t.quantityLabel}</Text>
                    <View style={sharedStyles.rowWrap}>
                      <Pressable
                        style={sharedStyles.secondaryButton}
                        onPress={() => setQuantity((q) => Math.max(1, q - 1))}
                        testID="qty-minus"
                      >
                        <Text style={sharedStyles.secondaryButtonText}>-</Text>
                      </Pressable>
                      <Text style={styles.qtyValue} testID="qty-value">
                        {quantity}
                      </Text>
                      <Pressable
                        style={sharedStyles.secondaryButton}
                        onPress={() => setQuantity((q) => Math.min(20, q + 1))}
                        testID="qty-plus"
                      >
                        <Text style={sharedStyles.secondaryButtonText}>+</Text>
                      </Pressable>
                    </View>
                  </View>

                  {/* Live Price Summary */}
                  <View style={styles.priceBox}>
                    <Text style={sharedStyles.sectionTitle}>{t.priceSummaryTitle}</Text>
                    <View style={sharedStyles.rowBetween}>
                      <Text style={sharedStyles.metaText}>{t.baseAndOptions}</Text>
                      <Text style={styles.priceVal}>
                        {formatPaise(detailPricing.subtotalPaise)}
                      </Text>
                    </View>
                    <View style={sharedStyles.rowBetween}>
                      <Text style={sharedStyles.metaText}>{t.visitingCharge}</Text>
                      <Text style={styles.priceVal}>
                        {formatPaise(detailPricing.visitingChargePaise)}
                      </Text>
                    </View>
                    <View style={sharedStyles.rowBetween}>
                      <Text style={sharedStyles.metaText}>
                        {t.gstLabel} ({(serviceDetail.gstRateBps / 100).toFixed(0)}%)
                      </Text>
                      <Text style={styles.priceVal}>{formatPaise(detailPricing.gstPaise)}</Text>
                    </View>
                    <View style={sharedStyles.divider} />
                    <View style={sharedStyles.rowBetween}>
                      <Text style={styles.totalLabel}>
                        {t.totalLabel} ({detailPricing.totalDurationMinutes} {t.durationMins})
                      </Text>
                      <Text style={styles.totalValue} testID="service-detail-total">
                        {formatPaise(detailPricing.totalPaise)}
                      </Text>
                    </View>
                  </View>

                  {pendingMismatch ? (
                    <View style={sharedStyles.warnBanner} testID="category-mismatch-prompt">
                      <Text style={styles.mismatchTitle}>{t.categoryMismatchTitle}</Text>
                      <Text style={styles.mismatchBody}>{t.categoryMismatchBody}</Text>
                      <View style={sharedStyles.rowWrap}>
                        <Pressable
                          style={sharedStyles.primaryButton}
                          onPress={handleConfirmReplaceCart}
                          testID="replace-cart-button"
                        >
                          <Text style={sharedStyles.primaryButtonText}>{t.replaceCartButton}</Text>
                        </Pressable>
                        <Pressable
                          style={sharedStyles.secondaryButton}
                          onPress={() => setPendingMismatch(null)}
                          testID="keep-cart-button"
                        >
                          <Text style={sharedStyles.secondaryButtonText}>{t.keepCartButton}</Text>
                        </Pressable>
                      </View>
                    </View>
                  ) : null}

                  <View style={styles.modalActionsRow}>
                    <Pressable
                      style={[sharedStyles.secondaryButton, styles.modalActionBtn]}
                      onPress={() => submitCartAction('add')}
                      testID="add-to-cart-button"
                    >
                      <Text style={sharedStyles.secondaryButtonText}>{t.addToCart}</Text>
                    </Pressable>
                    <Pressable
                      style={[sharedStyles.primaryButton, styles.modalActionBtn]}
                      onPress={() => submitCartAction('book')}
                      testID="book-now-button"
                    >
                      <Text style={sharedStyles.primaryButtonText}>{t.bookNow}</Text>
                    </Pressable>
                  </View>

                  {/* Inclusions */}
                  {serviceDetail.inclusions.length > 0 ? (
                    <View style={styles.infoSection}>
                      <Text style={sharedStyles.sectionTitle}>{t.inclusionsTitle}</Text>
                      {serviceDetail.inclusions.map((item, idx) => (
                        <Text key={idx} style={styles.listItem}>
                          ✓ {item}
                        </Text>
                      ))}
                    </View>
                  ) : null}

                  {/* Exclusions */}
                  {serviceDetail.exclusions.length > 0 ? (
                    <View style={styles.infoSection}>
                      <Text style={sharedStyles.sectionTitle}>{t.exclusionsTitle}</Text>
                      {serviceDetail.exclusions.map((item, idx) => (
                        <Text key={idx} style={styles.listItemMuted}>
                          ✕ {item}
                        </Text>
                      ))}
                    </View>
                  ) : null}

                  {/* FAQs */}
                  {serviceDetail.faqs.length > 0 ? (
                    <View style={styles.infoSection}>
                      <Text style={sharedStyles.sectionTitle}>{t.faqsTitle}</Text>
                      {serviceDetail.faqs.map((faq, idx) => (
                        <View key={idx} style={sharedStyles.subCard}>
                          <Text style={styles.faqQ}>Q: {faq.question}</Text>
                          <Text style={sharedStyles.metaText}>{faq.answer}</Text>
                        </View>
                      ))}
                    </View>
                  ) : null}
                </>
              ) : null}
            </View>
          </ScrollView>
        </SafeAreaView>
      </Modal>
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    width: '100%',
    alignItems: 'center',
  },
  inlineRow: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: 8,
  },
  flexInput: {
    flex: 1,
  },
  inlineBtn: {
    paddingVertical: 11,
    paddingHorizontal: 14,
  },
  areaStatusText: {
    color: COLORS.successText,
    fontSize: 13,
    fontWeight: '600',
    flex: 1,
  },
  clearLink: {
    color: COLORS.accent,
    fontSize: 13,
    fontWeight: '600',
  },
  bannerRow: {
    flexDirection: 'row',
    gap: 10,
  },
  bannerCard: {
    width: 220,
    padding: 14,
    borderRadius: 12,
    backgroundColor: COLORS.accentSoft,
    borderWidth: 1,
    borderColor: '#bae6fd',
  },
  bannerTag: {
    fontSize: 10,
    fontWeight: '700',
    color: COLORS.accent,
    marginBottom: 4,
  },
  bannerTitle: {
    fontSize: 15,
    fontWeight: '700',
    color: COLORS.text,
  },
  categoryGrid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 8,
  },
  categoryCard: {
    paddingHorizontal: 14,
    paddingVertical: 10,
    borderRadius: 10,
    borderWidth: 1,
    borderColor: COLORS.borderStrong,
    backgroundColor: COLORS.bg,
  },
  categoryCardActive: {
    backgroundColor: COLORS.primary,
    borderColor: COLORS.primary,
  },
  categoryText: {
    fontSize: 13,
    fontWeight: '600',
    color: COLORS.text,
  },
  categoryTextActive: {
    color: COLORS.white,
  },
  centeredBox: {
    alignItems: 'center',
    paddingVertical: 16,
    gap: 8,
  },
  serviceTitle: {
    fontSize: 15,
    fontWeight: '700',
    color: COLORS.text,
    flex: 1,
  },
  priceBadge: {
    fontSize: 14,
    fontWeight: '700',
    color: COLORS.accent,
  },
  serviceDesc: {
    marginTop: 4,
    marginBottom: 10,
  },
  serviceFooter: {
    alignItems: 'center',
  },
  smallBtnText: {
    color: COLORS.white,
    fontSize: 13,
    fontWeight: '600',
  },
  modalSafe: {
    flex: 1,
    backgroundColor: COLORS.bg,
  },
  modalScroll: {
    padding: 16,
    alignItems: 'center',
  },
  modalHeader: {
    marginBottom: 8,
  },
  detailBlock: {
    marginBottom: 14,
  },
  optionName: {
    fontSize: 14,
    fontWeight: '600',
    color: COLORS.text,
    flex: 1,
  },
  optionDelta: {
    fontSize: 14,
    fontWeight: '700',
    color: COLORS.accent,
  },
  qtyValue: {
    fontSize: 16,
    fontWeight: '700',
    color: COLORS.text,
    paddingHorizontal: 12,
  },
  priceBox: {
    backgroundColor: COLORS.bg,
    borderRadius: 10,
    borderWidth: 1,
    borderColor: COLORS.border,
    padding: 14,
    marginBottom: 14,
    gap: 6,
  },
  priceVal: {
    fontSize: 13,
    fontWeight: '600',
    color: COLORS.text,
  },
  totalLabel: {
    fontSize: 15,
    fontWeight: '700',
    color: COLORS.text,
  },
  totalValue: {
    fontSize: 17,
    fontWeight: '700',
    color: COLORS.accent,
  },
  modalActionsRow: {
    flexDirection: 'row',
    gap: 10,
  },
  modalActionBtn: {
    flex: 1,
  },
  mismatchTitle: {
    fontSize: 14,
    fontWeight: '700',
    color: COLORS.warnText,
    marginBottom: 4,
  },
  mismatchBody: {
    fontSize: 13,
    color: COLORS.warnText,
    marginBottom: 10,
  },
  infoSection: {
    marginTop: 18,
  },
  listItem: {
    fontSize: 13,
    color: COLORS.successText,
    marginBottom: 5,
  },
  listItemMuted: {
    fontSize: 13,
    color: COLORS.textSecondary,
    marginBottom: 5,
  },
  faqQ: {
    fontSize: 13,
    fontWeight: '700',
    color: COLORS.text,
    marginBottom: 4,
  },
});
