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
  LayoutChangeEvent,
  Modal,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native';
import { SafeAreaProvider, SafeAreaView } from 'react-native-safe-area-context';
import { AddToCartInput, AddToCartResult, CustomerCartState, isServiceInCart } from '../cart';
import { ParisevaIcon, ParisevaIconName } from '../components/ParisevaIcon';
import {
  ActionButton,
  EmptyStateCard,
  SectionHeader,
  SkeletonCardList,
  StatusPill,
} from '../components/UiKit';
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
import { getGridItemWidth, useResponsiveLayout } from '../responsive';
import { CARD_SHADOW, COLORS, sharedStyles } from '../theme';

interface HomeCatalogScreenProps {
  t: CustomerTranslations;
  language: LanguageCode;
  cart: CustomerCartState;
  runAuthed: AuthedRunner;
  onAddToCart: (input: AddToCartInput) => AddToCartResult;
  onReplaceCart: (input: AddToCartInput) => void;
  onRemoveService: (serviceId: string) => void;
  onBookNow: () => void;
  onShowToast: ShowToastFn;
}

export function HomeCatalogScreen({
  t,
  language,
  cart,
  runAuthed,
  onAddToCart,
  onReplaceCart,
  onRemoveService,
  onBookNow,
  onShowToast,
}: HomeCatalogScreenProps) {
  const layout = useResponsiveLayout();
  const [pincodeInput, setPincodeInput] = useState('');
  const [areaCheck, setAreaCheck] = useState<AreaCheckResponse | null>(null);
  const [selectedArea, setSelectedArea] = useState<ServiceArea | null>(null);
  const [pincodeDrawerOpen, setPincodeDrawerOpen] = useState(true);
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
  const [catGridWidth, setCatGridWidth] = useState<number>(0);

  // Service Detail Modal / Split-pane state
  const [detailOpen, setDetailOpen] = useState(false);
  const [detailLoading, setDetailLoading] = useState(false);
  const [detailError, setDetailError] = useState<string | null>(null);
  const [serviceDetail, setServiceDetail] = useState<ServiceDetail | null>(null);
  const [selectedVariantId, setSelectedVariantId] = useState<string | null>(null);
  const [selectedAddonIds, setSelectedAddonIds] = useState<string[]>([]);
  const [quickBusyServiceId, setQuickBusyServiceId] = useState<string | null>(null);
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
      if (result.serviceable && result.area) {
        setSelectedArea(result.area);
        setPincodeDrawerOpen(false);
      } else {
        setSelectedArea(null);
      }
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
    setPincodeDrawerOpen(true);
  }, []);

  const openServiceDetail = useCallback(
    async (serviceId: string) => {
      if (!layout.isSplitPane) {
        setDetailOpen(true);
      }
      setDetailLoading(true);
      setDetailError(null);
      setServiceDetail(null);
      setSelectedVariantId(null);
      setSelectedAddonIds([]);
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
    [layout.isSplitPane, runAuthed, selectedArea?.id, t.genericError],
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
    return calculateServiceDetailPrice(serviceDetail, selectedOptions, 1);
  }, [selectedOptions, serviceDetail]);

  const detailInCart = useMemo(
    () => (serviceDetail ? isServiceInCart(cart, serviceDetail.id) : false),
    [cart, serviceDetail],
  );

  const submitCartAction = useCallback(
    (mode: 'add' | 'book') => {
      if (!serviceDetail) {
        return;
      }
      if (mode === 'add' && isServiceInCart(cart, serviceDetail.id)) {
        onRemoveService(serviceDetail.id);
        setPendingMismatch(null);
        return;
      }

      const input: AddToCartInput = {
        service: serviceDetail,
        selectedOptionIds: selectedOptions.map((opt) => opt.id),
        quantity: 1,
        areaId: selectedArea?.id ?? null,
      };
      const result = onAddToCart(input);
      if (!result.ok) {
        setPendingMismatch({ mode, input });
        return;
      }
      setPendingMismatch(null);
      if (!layout.isSplitPane) {
        setDetailOpen(false);
      }
      if (mode === 'book') {
        onBookNow();
      }
    },
    [
      cart,
      layout.isSplitPane,
      onAddToCart,
      onBookNow,
      onRemoveService,
      selectedArea?.id,
      selectedOptions,
      serviceDetail,
    ],
  );

  const handleQuickServiceAction = useCallback(
    async (svc: ServiceSummary, mode: 'toggle' | 'book') => {
      const alreadyInCart = isServiceInCart(cart, svc.id);
      if (mode === 'toggle' && alreadyInCart) {
        onRemoveService(svc.id);
        return;
      }
      if (mode === 'book' && alreadyInCart) {
        onBookNow();
        return;
      }

      setQuickBusyServiceId(svc.id);
      try {
        const detail =
          serviceDetail?.id === svc.id
            ? serviceDetail
            : await runAuthed((client) => client.getServiceDetail(svc.id, selectedArea?.id));
        const defaultVariant = detail.options.find((opt) => opt.optionType === 'variant');
        const input: AddToCartInput = {
          service: detail,
          selectedOptionIds: defaultVariant ? [defaultVariant.id] : [],
          quantity: 1,
          areaId: selectedArea?.id ?? null,
        };
        const result = onAddToCart(input);
        if (!result.ok) {
          setServiceDetail(detail);
          setSelectedVariantId(defaultVariant?.id ?? null);
          setSelectedAddonIds([]);
          setPendingMismatch({ mode: mode === 'book' ? 'book' : 'add', input });
          if (!layout.isSplitPane) {
            setDetailOpen(true);
          }
          return;
        }
        if (mode === 'book') {
          onBookNow();
        }
      } catch (err) {
        if (!(err instanceof SessionExpiredError)) {
          onShowToast('error', extractErrorMessage(err, t.genericError));
        }
      } finally {
        setQuickBusyServiceId(null);
      }
    },
    [
      cart,
      layout.isSplitPane,
      onAddToCart,
      onBookNow,
      onRemoveService,
      onShowToast,
      runAuthed,
      selectedArea?.id,
      serviceDetail,
      t.genericError,
    ],
  );

  const handleConfirmReplaceCart = useCallback(() => {
    if (!pendingMismatch) {
      return;
    }
    const { mode, input } = pendingMismatch;
    onReplaceCart(input);
    setPendingMismatch(null);
    if (!layout.isSplitPane) {
      setDetailOpen(false);
    }
    if (mode === 'book') {
      onBookNow();
    }
  }, [layout.isSplitPane, onBookNow, onReplaceCart, pendingMismatch]);

  const handleCategoryGridLayout = useCallback((event: LayoutChangeEvent) => {
    const measured = event.nativeEvent.layout.width;
    if (measured > 0) {
      setCatGridWidth(measured);
    }
  }, []);

  const fallbackGridContainerWidth = useMemo(() => {
    const fullInner =
      Math.min(layout.width - layout.horizontalPadding * 2, layout.contentMaxWidth) -
      layout.cardPadding * 2;
    return layout.isSplitPane ? Math.floor(fullInner * 0.54) : fullInner;
  }, [layout]);

  const effectiveGridWidth = catGridWidth > 0 ? catGridWidth : fallbackGridContainerWidth;
  const categoryCardWidth = getGridItemWidth(effectiveGridWidth, layout.columns, layout.gridGap);

  const renderMismatchBanner = () =>
    pendingMismatch ? (
      <View style={sharedStyles.warnBanner} testID="category-mismatch-prompt">
        <Text style={styles.mismatchTitle}>{t.categoryMismatchTitle}</Text>
        <Text style={styles.mismatchBody}>{t.categoryMismatchBody}</Text>
        <View style={sharedStyles.rowWrap}>
          <ActionButton
            label={t.replaceCartButton}
            onPress={handleConfirmReplaceCart}
            variant="primary"
            compact
            testID="replace-cart-button"
          />
          <ActionButton
            label={t.keepCartButton}
            onPress={() => setPendingMismatch(null)}
            variant="secondary"
            compact
            testID="keep-cart-button"
          />
        </View>
      </View>
    ) : null;

  const renderDetailContent = () => {
    if (detailLoading) {
      return <SkeletonCardList count={2} compact={layout.isCompact} />;
    }
    if (detailError) {
      return <Text style={sharedStyles.errorBanner}>{detailError}</Text>;
    }
    if (!serviceDetail || !detailPricing) {
      return (
        <EmptyStateCard
          iconName="hdr-category"
          title={t.viewDetails}
          subtitle={t.selectServicePrompt}
        />
      );
    }

    const detailUnitPrice = detailPricing.unitPricePaise;
    const hasAreaOrPartnerPrice =
      serviceDetail.areaPricePaise != null ||
      serviceDetail.minPartnerPricePaise != null ||
      serviceDetail.minPricePaise != null;
    const effectiveUnitPaise =
      serviceDetail.areaPricePaise != null
        ? detailUnitPrice
        : Math.max(
            0,
            (serviceDetail.minPartnerPricePaise ?? serviceDetail.minPricePaise ?? 0) +
              selectedOptions.reduce((sum, opt) => sum + opt.priceDeltaPaise, 0),
          );

    return (
      <>
        <View style={styles.detailTopMeta}>
          <StatusPill
            label={`${detailPricing.totalDurationMinutes} ${t.durationMins}`}
            tone="accent"
          />
          {(serviceDetail.activeProvidersCount ?? 0) > 0 ? (
            <StatusPill
              label={`${serviceDetail.activeProvidersCount} ${
                serviceDetail.activeProvidersCount === 1
                  ? t.proAvailableSingular
                  : t.proAvailablePlural
              }`}
              tone="success"
            />
          ) : null}
        </View>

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

        {/* Live Price Summary (always single service, no quantity controls) */}
        <View style={styles.priceBox}>
          <Text style={sharedStyles.sectionTitle}>{t.priceSummaryTitle}</Text>
          <View style={sharedStyles.rowBetween}>
            <Text style={sharedStyles.metaText}>{t.baseAndOptions}</Text>
            <Text style={styles.priceVal}>
              {hasAreaOrPartnerPrice
                ? formatPaise(
                    serviceDetail.areaPricePaise != null
                      ? detailPricing.subtotalPaise
                      : effectiveUnitPaise,
                  )
                : t.priceOnAreaCheck}
            </Text>
          </View>
          <View style={sharedStyles.rowBetween}>
            <Text style={sharedStyles.metaText}>{t.visitingCharge}</Text>
            <Text style={styles.priceVal}>{formatPaise(detailPricing.visitingChargePaise)}</Text>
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

        {renderMismatchBanner()}

        <View style={styles.modalActionsRow}>
          <ActionButton
            label={detailInCart ? t.addedServiceButton : t.addServiceButton}
            variant={detailInCart ? 'success' : 'secondary'}
            onPress={() => submitCartAction('add')}
            style={styles.modalActionBtn}
            testID="add-to-cart-button"
          />
          <ActionButton
            label={t.bookNow}
            variant="primary"
            onPress={() => submitCartAction('book')}
            style={styles.modalActionBtn}
            testID="book-now-button"
          />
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
    );
  };

  const categoriesCard = (
    <View style={[sharedStyles.card, { padding: layout.cardPadding }]}>
      <SectionHeader
        title={t.categoriesTitle}
        actionLabel={t.refreshLabel}
        onActionPress={() =>
          void loadCatalog(selectedArea?.id, selectedCategoryId, activeSearchQuery)
        }
      />

      <View
        style={[styles.categoryGrid, { gap: layout.gridGap }]}
        onLayout={handleCategoryGridLayout}
      >
        <Pressable
          style={({ pressed }) => [
            styles.categoryCard,
            { width: categoryCardWidth },
            selectedCategoryId === null && !activeSearchQuery && styles.categoryCardActive,
            pressed && styles.pressedScale,
          ]}
          onPress={() => {
            setActiveSearchQuery(null);
            setSelectedCategoryId(null);
          }}
          testID="category-all"
        >
          <View
            style={[
              styles.catIconBadge,
              selectedCategoryId === null && !activeSearchQuery && styles.catIconBadgeActive,
            ]}
          >
            <ParisevaIcon
              name="hdr-category"
              size={18}
              color={
                selectedCategoryId === null && !activeSearchQuery ? COLORS.white : COLORS.accent
              }
            />
          </View>
          <Text
            style={[
              styles.categoryText,
              selectedCategoryId === null && !activeSearchQuery && styles.categoryTextActive,
            ]}
            numberOfLines={2}
          >
            {t.allCategories}
          </Text>
        </Pressable>

        {categories.map((cat) => {
          const active = selectedCategoryId === cat.id && !activeSearchQuery;
          const label = getLocalizedName(cat.nameEn, cat.nameLocal, language);
          const lowerSlug = cat.slug.toLowerCase();
          const catIcon: ParisevaIconName =
            lowerSlug.includes('ac') ||
            lowerSlug.includes('cool') ||
            lowerSlug.includes('appliance')
              ? 'cat-ac'
              : lowerSlug.includes('plumb') ||
                  lowerSlug.includes('water') ||
                  lowerSlug.includes('tap')
                ? 'cat-plumbing'
                : lowerSlug.includes('electr') || lowerSlug.includes('wire')
                  ? 'cat-electrician'
                  : lowerSlug.includes('office')
                    ? 'cat-office'
                    : lowerSlug.includes('comm')
                      ? 'cat-commercial'
                      : lowerSlug.includes('clean') ||
                          lowerSlug.includes('house') ||
                          lowerSlug.includes('home')
                        ? 'cat-house'
                        : 'svc-worker';
          return (
            <Pressable
              key={cat.id}
              style={({ pressed }) => [
                styles.categoryCard,
                { width: categoryCardWidth },
                active && styles.categoryCardActive,
                pressed && styles.pressedScale,
              ]}
              onPress={() => {
                setActiveSearchQuery(null);
                setSelectedCategoryId(cat.id);
              }}
              testID={`category-${cat.slug}`}
            >
              <View style={[styles.catIconBadge, active && styles.catIconBadgeActive]}>
                <ParisevaIcon name={catIcon} size={18} color={active ? COLORS.white : undefined} />
              </View>
              <Text
                style={[styles.categoryText, active && styles.categoryTextActive]}
                numberOfLines={2}
              >
                {label}
              </Text>
            </Pressable>
          );
        })}
      </View>
    </View>
  );

  const servicesCard = (
    <View style={[sharedStyles.card, { padding: layout.cardPadding }]}>
      <SectionHeader
        title={t.servicesTitle}
        subtitle={
          selectedArea ? `${t.deliveringToPrefix} ${selectedArea.name}` : t.priceOnAreaCheck
        }
      />
      {catalogError ? <Text style={sharedStyles.errorBanner}>{catalogError}</Text> : null}

      {!layout.isSplitPane ? renderMismatchBanner() : null}

      {loadingCatalog ? (
        <SkeletonCardList count={4} compact={layout.isCompact} />
      ) : services.length === 0 ? (
        <EmptyStateCard
          iconName="ui-search"
          title={t.noServicesFound}
          actionLabel={activeSearchQuery ? t.clearSearch : t.refreshLabel}
          onActionPress={
            activeSearchQuery
              ? handleClearSearch
              : () => void loadCatalog(selectedArea?.id, selectedCategoryId, activeSearchQuery)
          }
        />
      ) : (
        services.map((svc) => {
          const startingPricePaise =
            svc.minPartnerPricePaise ?? svc.areaPricePaise ?? svc.minPricePaise ?? null;
          const activePros = svc.activeProvidersCount ?? 0;
          const inCart = isServiceInCart(cart, svc.id);
          const isQuickBusy = quickBusyServiceId === svc.id;
          const isInspected = layout.isSplitPane && serviceDetail?.id === svc.id;

          return (
            <View
              key={svc.id}
              style={[styles.serviceCard, isInspected && styles.serviceCardSelected]}
              testID={`service-card-${svc.slug}`}
            >
              <Pressable
                onPress={() => void openServiceDetail(svc.id)}
                style={({ pressed }) => [pressed && styles.pressedFade]}
              >
                <View style={styles.serviceHeaderRow}>
                  <Text style={styles.serviceTitle}>
                    {getLocalizedName(svc.nameEn, svc.nameLocal, language)}
                  </Text>
                  <View style={styles.priceBadgePill}>
                    <Text style={styles.priceBadge}>
                      {startingPricePaise !== null
                        ? `${t.fromPricePrefix} ${formatPaise(startingPricePaise)}`
                        : t.priceOnAreaCheck}
                    </Text>
                  </View>
                </View>

                <Text style={[sharedStyles.metaText, styles.serviceDesc]} numberOfLines={2}>
                  {svc.description}
                </Text>

                <View style={[sharedStyles.rowWrap, styles.serviceMetaPills]}>
                  <StatusPill label={`${svc.durationMinutes} ${t.durationMins}`} tone="neutral" />
                  {activePros > 0 ? (
                    <StatusPill
                      label={`${activePros} ${
                        activePros === 1 ? t.proAvailableSingular : t.proAvailablePlural
                      }`}
                      tone="success"
                    />
                  ) : null}
                  {svc.visitingChargePaise > 0 ? (
                    <Text style={sharedStyles.mutedText}>
                      {t.visitingCharge}: {formatPaise(svc.visitingChargePaise)}
                    </Text>
                  ) : null}
                </View>
              </Pressable>

              <View
                style={[styles.serviceActionsRow, layout.isCompact && styles.serviceActionsCompact]}
              >
                <ActionButton
                  label={inCart ? t.addedServiceButton : t.addServiceButton}
                  variant={inCart ? 'success' : 'secondary'}
                  compact
                  busy={isQuickBusy}
                  onPress={() => void handleQuickServiceAction(svc, 'toggle')}
                  style={styles.serviceActionBtn}
                  testID={`toggle-service-${svc.slug}`}
                />
                <ActionButton
                  label={t.bookNow}
                  variant="primary"
                  compact
                  busy={isQuickBusy}
                  onPress={() => void handleQuickServiceAction(svc, 'book')}
                  style={styles.serviceActionBtn}
                  testID={`book-service-${svc.slug}`}
                />
                <ActionButton
                  label={t.viewDetails}
                  variant="ghost"
                  compact
                  onPress={() => void openServiceDetail(svc.id)}
                  testID={`view-service-${svc.slug}`}
                />
              </View>
            </View>
          );
        })
      )}
    </View>
  );

  return (
    <View style={[styles.container, { maxWidth: layout.contentMaxWidth }]}>
      {/* Sticky Discovery Bar: Location Pill + Pincode + Search */}
      <View style={[sharedStyles.card, { padding: layout.cardPadding }]}>
        <View style={styles.locationHeaderRow}>
          <Pressable
            style={({ pressed }) => [
              styles.locationPill,
              selectedArea && styles.locationPillActive,
              pressed && styles.pressedFade,
            ]}
            onPress={() => setPincodeDrawerOpen((prev) => !prev)}
            testID="location-pill-toggle"
          >
            <View style={styles.locationPillContent}>
              <ParisevaIcon
                name="prof-marker"
                size={15}
                color={selectedArea ? COLORS.accentDark : COLORS.text}
              />
              <Text
                style={[styles.locationPillText, selectedArea && styles.locationPillTextActive]}
              >
                {selectedArea
                  ? `${t.deliveringToPrefix} ${selectedArea.name} ▾`
                  : `${t.setLocationLabel} ▾`}
              </Text>
            </View>
          </Pressable>

          {selectedArea ? (
            <Pressable onPress={handleClearArea}>
              <Text style={styles.clearLink}>{t.clearArea}</Text>
            </Pressable>
          ) : null}
        </View>

        {pincodeDrawerOpen || !selectedArea ? (
          <View style={styles.pincodeDrawer}>
            <Text style={sharedStyles.fieldLabel}>{t.pincodeLabel}</Text>
            <View style={styles.inlineRow}>
              <TextInput
                style={[sharedStyles.input, styles.flexInput, styles.compactInput]}
                value={pincodeInput}
                onChangeText={setPincodeInput}
                placeholder={t.pincodePlaceholder}
                placeholderTextColor={COLORS.placeholder}
                keyboardType="number-pad"
                maxLength={6}
                returnKeyType="done"
                onSubmitEditing={() => void handleCheckPincode()}
                testID="pincode-input"
              />
              <ActionButton
                label={t.checkPincode}
                busyLabel={t.checkingPincode}
                busy={areaBusy}
                onPress={() => void handleCheckPincode()}
                variant="primary"
                compact
                style={styles.inlineActionBtn}
                testID="check-pincode-button"
              />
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
          </View>
        ) : null}

        {/* Search Bar */}
        <View style={styles.inlineRow}>
          <View style={styles.searchIconAdornment}>
            <ParisevaIcon name="ui-search" size={16} color={COLORS.textMuted} />
          </View>
          <TextInput
            style={[sharedStyles.input, styles.flexInput, styles.compactInput]}
            value={searchQuery}
            onChangeText={setSearchQuery}
            placeholder={t.searchPlaceholder}
            placeholderTextColor={COLORS.placeholder}
            returnKeyType="search"
            onSubmitEditing={handleSearchSubmit}
            testID="catalog-search-input"
          />
          <ActionButton
            label={t.searchButton}
            variant="accent"
            compact
            onPress={handleSearchSubmit}
            style={styles.inlineActionBtn}
            testID="catalog-search-button"
          />
          {activeSearchQuery ? (
            <ActionButton
              label={t.clearSearch}
              variant="secondary"
              compact
              onPress={handleClearSearch}
              style={styles.inlineActionBtn}
            />
          ) : null}
        </View>
      </View>

      {/* Urban Company style Trust Hero Card */}
      <View style={[styles.heroCard, { padding: layout.cardPadding }]}>
        <StatusPill label={t.homeTitle} tone="accent" />
        <Text style={[styles.heroHeadline, layout.isCompact && styles.heroHeadlineCompact]}>
          {t.heroHeadline}
        </Text>
        <Text style={styles.heroSubtext}>{t.heroSubtext}</Text>
      </View>

      {/* Featured Banners */}
      {banners.length > 0 ? (
        <View style={[sharedStyles.card, { padding: layout.cardPadding }]}>
          <SectionHeader title={t.featuredBanners} />
          <ScrollView horizontal showsHorizontalScrollIndicator={false}>
            <View style={styles.bannerRow}>
              {banners.map((banner) => (
                <Pressable
                  key={banner.id}
                  style={({ pressed }) => [styles.bannerCard, pressed && styles.pressedScale]}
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

      {/* Main Content: Split-pane on >=768px, stacked on mobile */}
      {layout.isSplitPane ? (
        <View style={styles.splitContainer}>
          <View style={styles.splitLeft}>
            {categoriesCard}
            {servicesCard}
          </View>
          <View style={styles.splitRight}>
            <View style={[sharedStyles.card, { padding: layout.cardPadding }]}>
              <SectionHeader
                title={
                  serviceDetail
                    ? getLocalizedName(serviceDetail.nameEn, serviceDetail.nameLocal, language)
                    : t.viewDetails
                }
                actionLabel={serviceDetail ? t.closeLabel : undefined}
                onActionPress={
                  serviceDetail
                    ? () => {
                        setServiceDetail(null);
                        setPendingMismatch(null);
                      }
                    : undefined
                }
              />
              {renderDetailContent()}
            </View>
          </View>
        </View>
      ) : (
        <>
          {categoriesCard}
          {servicesCard}
        </>
      )}

      {/* Mobile Service Detail Modal (<768px) */}
      <Modal
        visible={detailOpen && !layout.isSplitPane}
        animationType="slide"
        onRequestClose={() => setDetailOpen(false)}
      >
        <SafeAreaProvider>
          <SafeAreaView style={styles.modalSafe} edges={['top', 'bottom', 'left', 'right']}>
            <ScrollView
              contentContainerStyle={[
                styles.modalScroll,
                { paddingHorizontal: layout.horizontalPadding },
              ]}
              keyboardShouldPersistTaps="handled"
            >
              <View style={[sharedStyles.card, { padding: layout.cardPadding }]}>
                <View style={[sharedStyles.rowBetween, styles.modalHeader]}>
                  <Text style={[sharedStyles.title, styles.modalTitle]}>
                    {serviceDetail
                      ? getLocalizedName(serviceDetail.nameEn, serviceDetail.nameLocal, language)
                      : t.viewDetails}
                  </Text>
                  <ActionButton
                    label={t.closeLabel}
                    variant="secondary"
                    compact
                    onPress={() => setDetailOpen(false)}
                    testID="close-service-detail"
                  />
                </View>
                {renderDetailContent()}
              </View>
            </ScrollView>
          </SafeAreaView>
        </SafeAreaProvider>
      </Modal>
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    width: '100%',
    alignItems: 'center',
  },
  locationHeaderRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 8,
    marginBottom: 10,
    flexWrap: 'wrap',
  },
  locationPill: {
    backgroundColor: COLORS.surfaceAlt,
    borderWidth: 1,
    borderColor: COLORS.borderStrong,
    paddingHorizontal: 12,
    paddingVertical: 7,
    borderRadius: 999,
    flexShrink: 1,
    maxWidth: '100%',
  },
  locationPillContent: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    flexShrink: 1,
  },
  searchIconAdornment: {
    width: 34,
    height: 38,
    borderRadius: 10,
    backgroundColor: COLORS.surfaceAlt,
    alignItems: 'center',
    justifyContent: 'center',
  },
  locationPillActive: {
    backgroundColor: COLORS.accentSoft,
    borderColor: COLORS.accent,
  },
  locationPillText: {
    fontSize: 13,
    fontWeight: '700',
    color: COLORS.text,
    flexShrink: 1,
  },
  locationPillTextActive: {
    color: COLORS.accentDark,
  },
  pincodeDrawer: {
    marginBottom: 4,
  },
  inlineRow: {
    flexDirection: 'row',
    alignItems: 'center',
    flexWrap: 'wrap',
    gap: 8,
  },
  flexInput: {
    flex: 1,
    minWidth: 130,
  },
  compactInput: {
    marginBottom: 0,
    paddingVertical: 9,
  },
  inlineActionBtn: {
    minHeight: 40,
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
    fontWeight: '700',
  },
  heroCard: {
    width: '100%',
    backgroundColor: COLORS.primary,
    borderRadius: 20,
    marginBottom: 14,
    gap: 8,
    ...CARD_SHADOW,
  },
  heroHeadline: {
    fontSize: 19,
    fontWeight: '800',
    color: COLORS.white,
    letterSpacing: -0.3,
  },
  heroHeadlineCompact: {
    fontSize: 17,
  },
  heroSubtext: {
    fontSize: 13,
    lineHeight: 19,
    color: '#A4ACB6',
  },
  bannerRow: {
    flexDirection: 'row',
    gap: 10,
  },
  bannerCard: {
    width: 220,
    padding: 14,
    borderRadius: 14,
    backgroundColor: COLORS.accentSoft,
    borderWidth: 1,
    borderColor: '#FFD4BC',
  },
  bannerTag: {
    fontSize: 10,
    fontWeight: '800',
    color: COLORS.accentDark,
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
  },
  categoryCard: {
    paddingHorizontal: 10,
    paddingVertical: 12,
    borderRadius: 12,
    borderWidth: 1,
    borderColor: COLORS.border,
    backgroundColor: COLORS.bg,
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
  },
  categoryCardActive: {
    backgroundColor: COLORS.primary,
    borderColor: COLORS.primary,
  },
  catIconBadge: {
    width: 36,
    height: 36,
    borderRadius: 12,
    backgroundColor: COLORS.accentSoft,
    alignItems: 'center',
    justifyContent: 'center',
  },
  catIconBadgeActive: {
    backgroundColor: COLORS.accent,
  },
  categoryText: {
    fontSize: 12,
    fontWeight: '700',
    color: COLORS.text,
    textAlign: 'center',
  },
  categoryTextActive: {
    color: COLORS.white,
  },
  splitContainer: {
    width: '100%',
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: 16,
  },
  splitLeft: {
    flex: 1.25,
  },
  splitRight: {
    flex: 1,
  },
  serviceCard: {
    borderWidth: 1,
    borderColor: COLORS.border,
    borderRadius: 14,
    padding: 14,
    backgroundColor: COLORS.surface,
    marginBottom: 12,
    ...CARD_SHADOW,
  },
  serviceCardSelected: {
    borderColor: COLORS.accent,
    borderWidth: 1.5,
    backgroundColor: COLORS.accentSoft,
  },
  serviceHeaderRow: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    justifyContent: 'space-between',
    flexWrap: 'wrap',
    gap: 8,
  },
  serviceTitle: {
    fontSize: 15,
    fontWeight: '800',
    color: COLORS.text,
    flex: 1,
    minWidth: 150,
  },
  priceBadgePill: {
    backgroundColor: COLORS.accentSoft,
    borderWidth: 1,
    borderColor: '#FFD4BC',
    borderRadius: 8,
    paddingHorizontal: 8,
    paddingVertical: 4,
    flexShrink: 1,
    maxWidth: '100%',
  },
  priceBadge: {
    fontSize: 13,
    fontWeight: '800',
    color: COLORS.accentDark,
  },
  serviceDesc: {
    marginTop: 5,
    marginBottom: 10,
  },
  serviceMetaPills: {
    marginBottom: 12,
  },
  serviceActionsRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    flexWrap: 'wrap',
  },
  serviceActionsCompact: {
    gap: 6,
  },
  serviceActionBtn: {
    flexGrow: 1,
  },
  pressedFade: {
    opacity: 0.78,
  },
  pressedScale: {
    opacity: 0.9,
    transform: [{ scale: 0.98 }],
  },
  modalSafe: {
    flex: 1,
    backgroundColor: COLORS.bg,
  },
  modalScroll: {
    paddingTop: 16,
    paddingBottom: 32,
    alignItems: 'center',
  },
  modalHeader: {
    marginBottom: 10,
  },
  modalTitle: {
    flex: 1,
    marginBottom: 0,
  },
  detailTopMeta: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 8,
    marginBottom: 10,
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
    color: COLORS.accentDark,
  },
  priceBox: {
    backgroundColor: COLORS.bg,
    borderRadius: 12,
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
    fontWeight: '800',
    color: COLORS.text,
  },
  totalValue: {
    fontSize: 17,
    fontWeight: '800',
    color: COLORS.accentDark,
  },
  modalActionsRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 10,
  },
  modalActionBtn: {
    flex: 1,
    minWidth: 130,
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
