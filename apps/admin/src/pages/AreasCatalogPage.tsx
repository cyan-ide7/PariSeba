import {
  AreaCheckResponse,
  AreaType,
  Banner,
  Category,
  CreateAreaPincodeBodySchema,
  CreateBannerBodySchema,
  CreateCategoryBodySchema,
  CreateChecklistBodySchema,
  CreateRateCardItemBodySchema,
  CreateServiceAreaBodySchema,
  CreateServiceBodySchema,
  CreateServiceOptionBodySchema,
  GeoValidateCityResponse,
  GeoValidatePincodeResponse,
  ParisevaApiClient,
  PincodeSchema,
  RateCardItem,
  ServiceArea,
  ServiceDetail,
  ServiceSummary,
  UpdateServiceAreaBodySchema,
  UpsertServicePriceBodySchema,
} from '@pariseva/shared';
import { FormEvent, useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { ToastHandler } from '../components/ToastContainer';
import { formatPaise, getErrorMessage } from '../utils/format';

export type AreasCatalogTab = 'areas' | 'categories' | 'services' | 'rate-card' | 'banners';

interface AreasCatalogPageProps {
  initialTab?: 'areas' | 'catalog';
  runAuthenticated: <T>(fn: (client: ParisevaApiClient) => Promise<T>) => Promise<T>;
  onToast: ToastHandler;
}

interface VerifiedCityState {
  query: string;
  result: GeoValidateCityResponse;
}

interface ServiceabilityLookupResult {
  query: string;
  response: AreaCheckResponse;
}

export type ServiceabilityQueryClassification =
  | { kind: 'pincode'; value: string }
  | { kind: 'city'; value: string }
  | { kind: 'empty' | 'invalid'; value: string; error: string };

/** Format a verified city response into a human-readable badge label. */
export function formatVerifiedCityLabel(geo: GeoValidateCityResponse): string {
  const name = geo.normalizedName ?? geo.displayName ?? '';
  if (!name) {
    return '✓ Verified';
  }
  return geo.state ? `✓ Verified: ${name}, ${geo.state}` : `✓ Verified: ${name}`;
}

/** Parse comma- or whitespace-separated pincodes into a deduplicated list. */
export function parsePincodeList(text: string): string[] {
  const seen = new Set<string>();
  const result: string[] = [];
  for (const token of text.split(/[\s,]+/)) {
    const trimmed = token.trim();
    if (trimmed && !seen.has(trimmed)) {
      seen.add(trimmed);
      result.push(trimmed);
    }
  }
  return result;
}

/** Classify a serviceability lookup query as a 6-digit pincode, city name, or invalid input. */
export function classifyServiceabilityQuery(input: string): ServiceabilityQueryClassification {
  const trimmed = input.trim();
  if (!trimmed) {
    return {
      kind: 'empty',
      value: '',
      error: 'Enter a 6-digit pincode or city name to check serviceability.',
    };
  }
  if (/^\d+$/.test(trimmed)) {
    if (/^\d{6}$/.test(trimmed)) {
      return { kind: 'pincode', value: trimmed };
    }
    return {
      kind: 'invalid',
      value: trimmed,
      error: 'Pincode must be a 6-digit number.',
    };
  }
  if (trimmed.length < 2) {
    return {
      kind: 'invalid',
      value: trimmed,
      error: 'Enter at least 2 characters for a city name or a 6-digit pincode.',
    };
  }
  return { kind: 'city', value: trimmed };
}

/** Return an error message when a pincode validation fails or mismatches the target city. */
export function formatPincodeValidationError(
  res: GeoValidatePincodeResponse,
  targetCityName: string,
): string | null {
  if (!res.valid) {
    return `Pincode ${res.pincode} was not found or is invalid.`;
  }
  if (res.matchesCity === false) {
    const detected =
      res.cities.length > 0 ? res.cities.join(', ') : (res.displayName ?? 'another city');
    return `Pincode ${res.pincode} belongs to ${detected}, not ${targetCityName}.`;
  }
  return null;
}

function isSameCityName(a: string, b: string): boolean {
  return a.trim().toLowerCase() === b.trim().toLowerCase();
}

function readFileAsBase64(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => {
      const result = typeof reader.result === 'string' ? reader.result : '';
      const base64 = result.includes(',') ? (result.split(',')[1] ?? '') : result;
      resolve(base64);
    };
    reader.onerror = () => reject(new Error('Failed to read file'));
    reader.readAsDataURL(file);
  });
}

export function AreasCatalogPage({
  initialTab = 'areas',
  runAuthenticated,
  onToast,
}: AreasCatalogPageProps) {
  const [activeTab, setActiveTab] = useState<AreasCatalogTab>(
    initialTab === 'catalog' ? 'categories' : 'areas',
  );

  const [areas, setAreas] = useState<ServiceArea[]>([]);
  const [categories, setCategories] = useState<Category[]>([]);
  const [services, setServices] = useState<ServiceSummary[]>([]);
  const [rateCardItems, setRateCardItems] = useState<RateCardItem[]>([]);
  const [banners, setBanners] = useState<Banner[]>([]);

  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [successMessage, setSuccessMessage] = useState<string | null>(null);

  // Areas & Pincodes state (Create)
  const [areaName, setAreaName] = useState('');
  const [areaType, setAreaType] = useState<AreaType>('city');
  const [showCreatePincodes, setShowCreatePincodes] = useState(false);
  const [areaPincodesText, setAreaPincodesText] = useState('');
  const [areaActive, setAreaActive] = useState(true);
  const [createCityVerify, setCreateCityVerify] = useState<VerifiedCityState | null>(null);
  const [createCityError, setCreateCityError] = useState<string | null>(null);
  const [createVerifying, setCreateVerifying] = useState(false);

  // Area Editor state
  const [editingAreaId, setEditingAreaId] = useState<string | null>(null);
  const [editAreaName, setEditAreaName] = useState('');
  const [editAreaType, setEditAreaType] = useState<AreaType>('city');
  const [editAreaActive, setEditAreaActive] = useState(true);
  const [editCityVerify, setEditCityVerify] = useState<VerifiedCityState | null>(null);
  const [editCityError, setEditCityError] = useState<string | null>(null);
  const [editVerifying, setEditVerifying] = useState(false);
  const [editPincodeValue, setEditPincodeValue] = useState('');
  const [editPincodeError, setEditPincodeError] = useState<string | null>(null);
  const [scrollToEditorTick, setScrollToEditorTick] = useState(0);
  const editorPanelRef = useRef<HTMLElement | null>(null);

  // Quick Add Pincode & Coverage Check state
  const [pincodeAreaId, setPincodeAreaId] = useState('');
  const [pincodeValue, setPincodeValue] = useState('');
  const [pincodeActive, setPincodeActive] = useState(true);
  const [quickPincodeError, setQuickPincodeError] = useState<string | null>(null);
  const [lookupQuery, setLookupQuery] = useState('');
  const [lookupResult, setLookupResult] = useState<ServiceabilityLookupResult | null>(null);

  // Categories state
  const [catSlug, setCatSlug] = useState('');
  const [catNameEn, setCatNameEn] = useState('');
  const [catNameLocal, setCatNameLocal] = useState('');
  const [catCommissionBps, setCatCommissionBps] = useState('1500');
  const [catSortOrder, setCatSortOrder] = useState('0');
  const [catActive, setCatActive] = useState(true);

  // Services state
  const [serviceFilterCategoryId, setServiceFilterCategoryId] = useState('');
  const [serviceFilterAreaId, setServiceFilterAreaId] = useState('');
  const [srvCategoryId, setSrvCategoryId] = useState('');
  const [srvSlug, setSrvSlug] = useState('');
  const [srvNameEn, setSrvNameEn] = useState('');
  const [srvNameLocal, setSrvNameLocal] = useState('');
  const [srvDescription, setSrvDescription] = useState('');
  const [srvDuration, setSrvDuration] = useState('60');
  const [srvGstBps, setSrvGstBps] = useState('1800');
  const [srvVisitingPaise, setSrvVisitingPaise] = useState('0');
  const [srvInclusions, setSrvInclusions] = useState('');
  const [srvExclusions, setSrvExclusions] = useState('');
  const [srvActive, setSrvActive] = useState(true);

  // Selected service drawer (Options, Area Prices, Checklists)
  const [selectedService, setSelectedService] = useState<ServiceDetail | null>(null);
  const [optName, setOptName] = useState('');
  const [optType, setOptType] = useState<'variant' | 'addon'>('addon');
  const [optPriceDelta, setOptPriceDelta] = useState('0');
  const [optDurationDelta, setOptDurationDelta] = useState('0');

  const [priceAreaId, setPriceAreaId] = useState('');
  const [priceBasePaise, setPriceBasePaise] = useState('');
  const [priceActive, setPriceActive] = useState(true);

  const [checklistText, setChecklistText] = useState('');

  // Rate card state
  const [rcFilterCatId, setRcFilterCatId] = useState('');
  const [rcCategoryId, setRcCategoryId] = useState('');
  const [rcTitle, setRcTitle] = useState('');
  const [rcUnit, setRcUnit] = useState('unit');
  const [rcPricePaise, setRcPricePaise] = useState('');
  const [rcActive, setRcActive] = useState(true);

  // Banners state
  const [bannerTitle, setBannerTitle] = useState('');
  const [bannerTargetType, setBannerTargetType] = useState<
    'category' | 'service' | 'offer' | 'none'
  >('none');
  const [bannerTargetId, setBannerTargetId] = useState('');
  const [bannerAreaId, setBannerAreaId] = useState('');
  const [bannerSortOrder, setBannerSortOrder] = useState('0');
  const [bannerImageFileId, setBannerImageFileId] = useState('');
  const [bannerActive, setBannerActive] = useState(true);

  useEffect(() => {
    setActiveTab(initialTab === 'catalog' ? 'categories' : 'areas');
  }, [initialTab]);

  const loadAll = useCallback(async () => {
    setLoading(true);
    setErrorMessage(null);
    try {
      const [areaRows, categoryRows, serviceRows, rateRows, bannerRows] = await Promise.all([
        runAuthenticated((client) => client.adminListAreas()),
        runAuthenticated((client) => client.listCategories()),
        runAuthenticated((client) =>
          client.listServices({
            categoryId: serviceFilterCategoryId || undefined,
            areaId: serviceFilterAreaId || undefined,
          }),
        ),
        runAuthenticated((client) => client.listRateCardItems(rcFilterCatId || undefined)),
        runAuthenticated((client) => client.listBanners()),
      ]);

      setAreas(areaRows);
      setCategories(categoryRows);
      setServices(serviceRows);
      setRateCardItems(rateRows);
      setBanners(bannerRows);

      if (!pincodeAreaId && areaRows[0]) setPincodeAreaId(areaRows[0].id);
      if (!priceAreaId && areaRows[0]) setPriceAreaId(areaRows[0].id);
      if (!srvCategoryId && categoryRows[0]) setSrvCategoryId(categoryRows[0].id);
      if (!rcCategoryId && categoryRows[0]) setRcCategoryId(categoryRows[0].id);
    } catch (err) {
      setErrorMessage(getErrorMessage(err, 'Failed to load areas and catalog data.'));
    } finally {
      setLoading(false);
    }
  }, [
    pincodeAreaId,
    priceAreaId,
    rcCategoryId,
    rcFilterCatId,
    runAuthenticated,
    serviceFilterAreaId,
    serviceFilterCategoryId,
    srvCategoryId,
  ]);

  useEffect(() => {
    void loadAll();
  }, [loadAll]);

  const areaNameById = useMemo(() => new Map(areas.map((a) => [a.id, a.name])), [areas]);
  const categoryNameById = useMemo(
    () => new Map(categories.map((c) => [c.id, c.nameEn])),
    [categories],
  );
  const editingArea = useMemo(
    () => areas.find((a) => a.id === editingAreaId) ?? null,
    [areas, editingAreaId],
  );

  useEffect(() => {
    if (!editingAreaId || scrollToEditorTick === 0) {
      return;
    }
    editorPanelRef.current?.scrollIntoView?.({ behavior: 'smooth', block: 'nearest' });
  }, [editingAreaId, scrollToEditorTick]);

  const verifyCityName = useCallback(
    async (
      rawName: string,
    ): Promise<
      | { ok: true; canonicalName: string; geo: GeoValidateCityResponse }
      | { ok: false; error: string }
    > => {
      const trimmed = rawName.trim();
      if (trimmed.length < 2) {
        return { ok: false, error: 'Enter at least 2 characters to verify city.' };
      }
      const res = await runAuthenticated((client) => client.geoValidateCity(trimmed));
      if (!res.valid) {
        return {
          ok: false,
          error: `City "${trimmed}" was not found. Please check the spelling and try again.`,
        };
      }
      return {
        ok: true,
        canonicalName: res.normalizedName ?? trimmed,
        geo: res,
      };
    },
    [runAuthenticated],
  );

  const handleVerifyCreateCity = async () => {
    setCreateCityError(null);
    setErrorMessage(null);
    setCreateVerifying(true);
    try {
      const check = await verifyCityName(areaName);
      if (!check.ok) {
        setCreateCityVerify(null);
        setCreateCityError(check.error);
        onToast('error', check.error);
        return;
      }
      setAreaName(check.canonicalName);
      setCreateCityVerify({ query: check.canonicalName, result: check.geo });
      onToast('success', formatVerifiedCityLabel(check.geo));
    } catch (err) {
      const msg = getErrorMessage(err, 'Failed to verify city.');
      setCreateCityVerify(null);
      setCreateCityError(msg);
      onToast('error', msg);
    } finally {
      setCreateVerifying(false);
    }
  };

  const handleCreateArea = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    setErrorMessage(null);
    setSuccessMessage(null);
    setCreateCityError(null);

    const pincodesList = parsePincodeList(areaPincodesText);
    const parsed = CreateServiceAreaBodySchema.safeParse({
      name: areaName,
      areaType,
      isActive: areaActive,
      pincodes: pincodesList.length > 0 ? pincodesList : undefined,
    });
    if (!parsed.success) {
      const msg = parsed.error.issues[0]?.message ?? 'Invalid service area input.';
      setCreateCityError(msg);
      setErrorMessage(msg);
      onToast('error', msg);
      return;
    }

    setBusy(true);
    try {
      let finalName = parsed.data.name;
      const alreadyVerified =
        createCityVerify !== null &&
        createCityVerify.result.valid &&
        isSameCityName(createCityVerify.query, finalName);

      if (!alreadyVerified) {
        const check = await verifyCityName(finalName);
        if (!check.ok) {
          setCreateCityVerify(null);
          setCreateCityError(check.error);
          setErrorMessage(check.error);
          onToast('error', check.error);
          return;
        }
        finalName = check.canonicalName;
        setAreaName(finalName);
        setCreateCityVerify({ query: finalName, result: check.geo });
      }

      const created = await runAuthenticated((client) =>
        client.adminCreateArea({ ...parsed.data, name: finalName }),
      );
      setAreas((prev) => [created, ...prev]);
      setAreaName('');
      setAreaPincodesText('');
      setShowCreatePincodes(false);
      setCreateCityVerify(null);
      setCreateCityError(null);
      if (!pincodeAreaId) setPincodeAreaId(created.id);
      const msg = `Created service area ${created.name}.`;
      setSuccessMessage(msg);
      onToast('success', msg);
    } catch (err) {
      const msg = getErrorMessage(err, 'Failed to create service area.');
      setErrorMessage(msg);
      onToast('error', msg);
    } finally {
      setBusy(false);
    }
  };

  const handleToggleAreaActive = async (area: ServiceArea) => {
    setErrorMessage(null);
    setSuccessMessage(null);
    setBusy(true);
    try {
      const updated = await runAuthenticated((client) =>
        client.adminUpdateArea(area.id, { isActive: !area.isActive }),
      );
      const merged: ServiceArea = { ...updated, pincodes: updated.pincodes ?? area.pincodes };
      setAreas((prev) => prev.map((a) => (a.id === area.id ? merged : a)));
      if (editingAreaId === area.id) {
        setEditAreaActive(merged.isActive);
      }
      const msg = `${merged.name} is now ${merged.isActive ? 'active' : 'inactive'}.`;
      setSuccessMessage(msg);
      onToast('success', msg);
    } catch (err) {
      const msg = getErrorMessage(err, 'Failed to update service area.');
      setErrorMessage(msg);
      onToast('error', msg);
    } finally {
      setBusy(false);
    }
  };

  const handleStartEditArea = (area: ServiceArea) => {
    setEditingAreaId(area.id);
    setEditAreaName(area.name);
    setEditAreaType(area.areaType);
    setEditAreaActive(area.isActive);
    setEditCityVerify(null);
    setEditCityError(null);
    setEditPincodeValue('');
    setEditPincodeError(null);
    setScrollToEditorTick((t) => t + 1);
  };

  const handleVerifyEditCity = async () => {
    setEditCityError(null);
    setErrorMessage(null);
    setEditVerifying(true);
    try {
      const check = await verifyCityName(editAreaName);
      if (!check.ok) {
        setEditCityVerify(null);
        setEditCityError(check.error);
        onToast('error', check.error);
        return;
      }
      setEditAreaName(check.canonicalName);
      setEditCityVerify({ query: check.canonicalName, result: check.geo });
      onToast('success', formatVerifiedCityLabel(check.geo));
    } catch (err) {
      const msg = getErrorMessage(err, 'Failed to verify city.');
      setEditCityVerify(null);
      setEditCityError(msg);
      onToast('error', msg);
    } finally {
      setEditVerifying(false);
    }
  };

  const handleUpdateArea = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (!editingArea) return;
    setErrorMessage(null);
    setSuccessMessage(null);
    setEditCityError(null);

    const parsed = UpdateServiceAreaBodySchema.safeParse({
      name: editAreaName,
      areaType: editAreaType,
      isActive: editAreaActive,
    });
    if (!parsed.success) {
      const msg = parsed.error.issues[0]?.message ?? 'Invalid service area input.';
      setEditCityError(msg);
      setErrorMessage(msg);
      onToast('error', msg);
      return;
    }

    setBusy(true);
    try {
      let finalName = parsed.data.name ?? editingArea.name;
      const nameChanged = !isSameCityName(finalName, editingArea.name);
      const alreadyVerified =
        editCityVerify !== null &&
        editCityVerify.result.valid &&
        isSameCityName(editCityVerify.query, finalName);

      if (nameChanged && !alreadyVerified) {
        const check = await verifyCityName(finalName);
        if (!check.ok) {
          setEditCityVerify(null);
          setEditCityError(check.error);
          setErrorMessage(check.error);
          onToast('error', check.error);
          return;
        }
        finalName = check.canonicalName;
        setEditAreaName(finalName);
        setEditCityVerify({ query: finalName, result: check.geo });
      }

      const updated = await runAuthenticated((client) =>
        client.adminUpdateArea(editingArea.id, {
          name: finalName,
          areaType: parsed.data.areaType,
          isActive: parsed.data.isActive,
        }),
      );
      const merged: ServiceArea = {
        ...updated,
        pincodes: updated.pincodes ?? editingArea.pincodes,
      };
      setAreas((prev) => prev.map((a) => (a.id === merged.id ? merged : a)));
      const msg = `Updated service area ${merged.name}.`;
      setSuccessMessage(msg);
      onToast('success', msg);
    } catch (err) {
      const msg = getErrorMessage(err, 'Failed to update service area.');
      setEditCityError(msg);
      setErrorMessage(msg);
      onToast('error', msg);
    } finally {
      setBusy(false);
    }
  };

  const handleRemoveAreaPincode = async (area: ServiceArea, pincode: string) => {
    setErrorMessage(null);
    setSuccessMessage(null);
    setEditPincodeError(null);
    setBusy(true);
    try {
      await runAuthenticated((client) => client.adminRemoveAreaPincode(area.id, pincode));
      setAreas((prev) =>
        prev.map((a) =>
          a.id === area.id
            ? { ...a, pincodes: (a.pincodes ?? []).filter((pin) => pin !== pincode) }
            : a,
        ),
      );
      const msg = `Removed pincode ${pincode} from ${area.name}.`;
      setSuccessMessage(msg);
      onToast('success', msg);
    } catch (err) {
      const msg = getErrorMessage(err, 'Failed to remove pincode.');
      setErrorMessage(msg);
      onToast('error', msg);
    } finally {
      setBusy(false);
    }
  };

  const validateAndAddPincode = async (params: {
    areaId: string;
    cityName: string;
    rawPincode: string;
    isActive: boolean;
    onInlineError: (msg: string | null) => void;
    onSuccessReset: () => void;
  }) => {
    setErrorMessage(null);
    setSuccessMessage(null);
    params.onInlineError(null);

    const parsed = CreateAreaPincodeBodySchema.safeParse({
      areaId: params.areaId,
      pincode: params.rawPincode,
      isActive: params.isActive,
    });
    if (!parsed.success) {
      const msg = parsed.error.issues[0]?.message ?? 'Invalid pincode input.';
      params.onInlineError(msg);
      setErrorMessage(msg);
      onToast('error', msg);
      return;
    }

    setBusy(true);
    try {
      const geoRes = await runAuthenticated((client) =>
        client.geoValidatePincode(parsed.data.pincode, params.cityName),
      );
      const validationError = formatPincodeValidationError(geoRes, params.cityName);
      if (validationError) {
        params.onInlineError(validationError);
        setErrorMessage(validationError);
        onToast('error', validationError);
        return;
      }

      const res = await runAuthenticated((client) => client.adminAddPincode(parsed.data));
      setAreas((prev) =>
        prev.map((a) => {
          if (a.id !== params.areaId) return a;
          const existing = a.pincodes ?? [];
          if (existing.includes(res.pincode)) return a;
          return { ...a, pincodes: [...existing, res.pincode] };
        }),
      );
      params.onSuccessReset();
      const msg = `Added pincode ${res.pincode} to ${params.cityName}.`;
      setSuccessMessage(msg);
      onToast('success', msg);
    } catch (err) {
      const msg = getErrorMessage(err, 'Failed to add pincode.');
      params.onInlineError(msg);
      setErrorMessage(msg);
      onToast('error', msg);
    } finally {
      setBusy(false);
    }
  };

  const handleEditorAddPincode = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (!editingArea) return;
    const pinCheck = PincodeSchema.safeParse(editPincodeValue);
    if (!pinCheck.success) {
      const msg = pinCheck.error.issues[0]?.message ?? 'Pincode must be a 6-digit number.';
      setEditPincodeError(msg);
      onToast('error', msg);
      return;
    }
    await validateAndAddPincode({
      areaId: editingArea.id,
      cityName: editingArea.name,
      rawPincode: pinCheck.data,
      isActive: true,
      onInlineError: setEditPincodeError,
      onSuccessReset: () => {
        setEditPincodeValue('');
        setEditPincodeError(null);
      },
    });
  };

  const handleAddPincode = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    const targetArea = areas.find((a) => a.id === pincodeAreaId);
    if (!targetArea) {
      const msg = 'Select a service area before adding a pincode.';
      setQuickPincodeError(msg);
      setErrorMessage(msg);
      onToast('error', msg);
      return;
    }
    await validateAndAddPincode({
      areaId: targetArea.id,
      cityName: targetArea.name,
      rawPincode: pincodeValue,
      isActive: pincodeActive,
      onInlineError: setQuickPincodeError,
      onSuccessReset: () => {
        setPincodeValue('');
        setQuickPincodeError(null);
      },
    });
  };

  const handleCheckServiceability = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    setErrorMessage(null);
    setLookupResult(null);

    const classified = classifyServiceabilityQuery(lookupQuery);
    if (classified.kind === 'empty' || classified.kind === 'invalid') {
      setErrorMessage(classified.error);
      onToast('error', classified.error);
      return;
    }

    setBusy(true);
    try {
      const res = await runAuthenticated((client) =>
        classified.kind === 'pincode'
          ? client.checkArea(classified.value)
          : client.checkAreaByCity(classified.value),
      );
      setLookupResult({ query: classified.value, response: res });
      if (res.serviceable) {
        onToast('success', `${classified.value} is serviceable (${res.area?.name ?? 'Active'}).`);
      } else {
        onToast('info', `${classified.value} is currently not serviceable.`);
      }
    } catch (err) {
      const msg = getErrorMessage(err, 'Failed to check serviceability.');
      setErrorMessage(msg);
      onToast('error', msg);
    } finally {
      setBusy(false);
    }
  };

  const handleCreateCategory = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    setErrorMessage(null);
    setSuccessMessage(null);

    const parsed = CreateCategoryBodySchema.safeParse({
      slug: catSlug,
      nameEn: catNameEn,
      nameLocal: catNameLocal.trim() || null,
      commissionBps: Number(catCommissionBps || 1500),
      sortOrder: Number(catSortOrder || 0),
      isActive: catActive,
    });
    if (!parsed.success) {
      setErrorMessage(parsed.error.issues[0]?.message ?? 'Invalid category input.');
      return;
    }

    setBusy(true);
    try {
      const created = await runAuthenticated((client) => client.adminCreateCategory(parsed.data));
      setCategories((prev) => [...prev, created]);
      setCatSlug('');
      setCatNameEn('');
      setCatNameLocal('');
      setSuccessMessage(`Created category ${created.nameEn}.`);
    } catch (err) {
      setErrorMessage(getErrorMessage(err, 'Failed to create category.'));
    } finally {
      setBusy(false);
    }
  };

  const handleCreateService = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    setErrorMessage(null);
    setSuccessMessage(null);

    const splitLines = (text: string) =>
      text
        .split('\n')
        .map((s) => s.trim())
        .filter(Boolean);

    const parsed = CreateServiceBodySchema.safeParse({
      categoryId: srvCategoryId,
      slug: srvSlug,
      nameEn: srvNameEn,
      nameLocal: srvNameLocal.trim() || null,
      description: srvDescription,
      inclusions: splitLines(srvInclusions),
      exclusions: splitLines(srvExclusions),
      faqs: [],
      durationMinutes: Number(srvDuration || 60),
      gstRateBps: Number(srvGstBps || 1800),
      visitingChargePaise: Number(srvVisitingPaise || 0),
      isActive: srvActive,
    });

    if (!parsed.success) {
      setErrorMessage(parsed.error.issues[0]?.message ?? 'Invalid service input.');
      return;
    }

    setBusy(true);
    try {
      const created = await runAuthenticated((client) => client.adminCreateService(parsed.data));
      setServices((prev) => [created, ...prev]);
      setSelectedService(created);
      setSrvSlug('');
      setSrvNameEn('');
      setSrvNameLocal('');
      setSrvDescription('');
      setSrvInclusions('');
      setSrvExclusions('');
      setSuccessMessage(`Created service ${created.nameEn}.`);
    } catch (err) {
      setErrorMessage(getErrorMessage(err, 'Failed to create service.'));
    } finally {
      setBusy(false);
    }
  };

  const handleOpenServiceDetail = async (serviceId: string) => {
    setErrorMessage(null);
    setBusy(true);
    try {
      const detail = await runAuthenticated((client) =>
        client.getServiceDetail(serviceId, serviceFilterAreaId || undefined),
      );
      setSelectedService(detail);
    } catch (err) {
      setErrorMessage(getErrorMessage(err, 'Failed to load service details.'));
    } finally {
      setBusy(false);
    }
  };

  const handleAddOption = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (!selectedService) return;
    setErrorMessage(null);
    setSuccessMessage(null);

    const parsed = CreateServiceOptionBodySchema.safeParse({
      name: optName,
      optionType: optType,
      priceDeltaPaise: Number(optPriceDelta || 0),
      durationDeltaMinutes: Number(optDurationDelta || 0),
    });
    if (!parsed.success) {
      setErrorMessage(parsed.error.issues[0]?.message ?? 'Invalid service option input.');
      return;
    }

    setBusy(true);
    try {
      const created = await runAuthenticated((client) =>
        client.adminCreateServiceOption(selectedService.id, parsed.data),
      );
      setSelectedService((prev) =>
        prev ? { ...prev, options: [...prev.options, created] } : null,
      );
      setOptName('');
      setOptPriceDelta('0');
      setOptDurationDelta('0');
      setSuccessMessage(`Added option ${created.name}.`);
    } catch (err) {
      setErrorMessage(getErrorMessage(err, 'Failed to add service option.'));
    } finally {
      setBusy(false);
    }
  };

  const handleUpsertPrice = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (!selectedService) return;
    setErrorMessage(null);
    setSuccessMessage(null);

    const parsed = UpsertServicePriceBodySchema.safeParse({
      serviceId: selectedService.id,
      areaId: priceAreaId,
      basePricePaise: Number(priceBasePaise),
      isActive: priceActive,
    });
    if (!parsed.success) {
      setErrorMessage(parsed.error.issues[0]?.message ?? 'Invalid area price input.');
      return;
    }

    setBusy(true);
    try {
      const saved = await runAuthenticated((client) => client.adminUpsertServicePrice(parsed.data));
      setSuccessMessage(
        `Saved area price ${formatPaise(saved.basePricePaise)} for ${areaNameById.get(saved.areaId) ?? saved.areaId}.`,
      );
      setPriceBasePaise('');
    } catch (err) {
      setErrorMessage(getErrorMessage(err, 'Failed to save service price.'));
    } finally {
      setBusy(false);
    }
  };

  const handleCreateChecklist = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (!selectedService) return;
    setErrorMessage(null);
    setSuccessMessage(null);

    const items = checklistText
      .split('\n')
      .map((s) => s.trim())
      .filter(Boolean);

    const parsed = CreateChecklistBodySchema.safeParse({
      serviceId: selectedService.id,
      items,
    });
    if (!parsed.success) {
      setErrorMessage(parsed.error.issues[0]?.message ?? 'Enter at least one checklist item.');
      return;
    }

    setBusy(true);
    try {
      await runAuthenticated((client) => client.adminCreateChecklist(parsed.data));
      setChecklistText('');
      setSuccessMessage(`Saved checklist with ${items.length} items.`);
    } catch (err) {
      setErrorMessage(getErrorMessage(err, 'Failed to save checklist.'));
    } finally {
      setBusy(false);
    }
  };

  const handleCreateRateCardItem = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    setErrorMessage(null);
    setSuccessMessage(null);

    const parsed = CreateRateCardItemBodySchema.safeParse({
      categoryId: rcCategoryId,
      title: rcTitle,
      unit: rcUnit,
      pricePaise: Number(rcPricePaise),
      isActive: rcActive,
    });
    if (!parsed.success) {
      setErrorMessage(parsed.error.issues[0]?.message ?? 'Invalid rate card item.');
      return;
    }

    setBusy(true);
    try {
      const created = await runAuthenticated((client) =>
        client.adminCreateRateCardItem(parsed.data),
      );
      setRateCardItems((prev) => [created, ...prev]);
      setRcTitle('');
      setRcPricePaise('');
      setSuccessMessage(`Added rate card item ${created.title}.`);
    } catch (err) {
      setErrorMessage(getErrorMessage(err, 'Failed to add rate card item.'));
    } finally {
      setBusy(false);
    }
  };

  const handleUploadBannerImage = async (file: File | undefined) => {
    if (!file) return;
    const allowedMimeTypes = ['image/jpeg', 'image/png', 'image/webp'] as const;
    const mimeType = allowedMimeTypes.find((t) => t === file.type);
    if (!mimeType) {
      setErrorMessage('Upload a JPEG, PNG, or WebP image for the banner.');
      return;
    }
    setBusy(true);
    setErrorMessage(null);
    try {
      const base64Data = await readFileAsBase64(file);
      const uploaded = await runAuthenticated((client) =>
        client.uploadFile({
          fileName: file.name,
          mimeType,
          visibility: 'public',
          base64Data,
        }),
      );
      setBannerImageFileId(uploaded.id);
      setSuccessMessage(`Uploaded banner image (${uploaded.id.slice(0, 8)}).`);
    } catch (err) {
      setErrorMessage(getErrorMessage(err, 'Failed to upload banner image.'));
    } finally {
      setBusy(false);
    }
  };

  const handleCreateBanner = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    setErrorMessage(null);
    setSuccessMessage(null);

    const parsed = CreateBannerBodySchema.safeParse({
      title: bannerTitle,
      imageFileId: bannerImageFileId.trim() || null,
      targetType: bannerTargetType,
      targetId: bannerTargetId.trim() || null,
      areaId: bannerAreaId.trim() || null,
      sortOrder: Number(bannerSortOrder || 0),
      isActive: bannerActive,
    });
    if (!parsed.success) {
      setErrorMessage(parsed.error.issues[0]?.message ?? 'Invalid banner input.');
      return;
    }

    setBusy(true);
    try {
      const created = await runAuthenticated((client) => client.adminCreateBanner(parsed.data));
      setBanners((prev) => [created, ...prev]);
      setBannerTitle('');
      setBannerTargetId('');
      setBannerImageFileId('');
      setSuccessMessage(`Created banner "${created.title}".`);
    } catch (err) {
      setErrorMessage(getErrorMessage(err, 'Failed to create banner.'));
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="page-stack">
      <div className="tabs-row" role="tablist" aria-label="Catalog and Areas sections">
        <button
          type="button"
          role="tab"
          aria-selected={activeTab === 'areas'}
          className={`tab-btn ${activeTab === 'areas' ? 'active' : ''}`}
          onClick={() => setActiveTab('areas')}
        >
          Service Areas &amp; Pincodes ({areas.length})
        </button>
        <button
          type="button"
          role="tab"
          aria-selected={activeTab === 'categories'}
          className={`tab-btn ${activeTab === 'categories' ? 'active' : ''}`}
          onClick={() => setActiveTab('categories')}
        >
          Categories ({categories.length})
        </button>
        <button
          type="button"
          role="tab"
          aria-selected={activeTab === 'services'}
          className={`tab-btn ${activeTab === 'services' ? 'active' : ''}`}
          onClick={() => setActiveTab('services')}
        >
          Services, Prices &amp; Checklists ({services.length})
        </button>
        <button
          type="button"
          role="tab"
          aria-selected={activeTab === 'rate-card'}
          className={`tab-btn ${activeTab === 'rate-card' ? 'active' : ''}`}
          onClick={() => setActiveTab('rate-card')}
        >
          Rate Card ({rateCardItems.length})
        </button>
        <button
          type="button"
          role="tab"
          aria-selected={activeTab === 'banners'}
          className={`tab-btn ${activeTab === 'banners' ? 'active' : ''}`}
          onClick={() => setActiveTab('banners')}
        >
          Banners ({banners.length})
        </button>
      </div>

      {errorMessage && (
        <div className="alert error" role="alert">
          {errorMessage}
        </div>
      )}
      {successMessage && (
        <div className="alert success" role="status">
          {successMessage}
        </div>
      )}

      {activeTab === 'areas' && (
        <div className="page-stack">
          <div className="split-two">
            <section className="panel">
              <h3>Create Service Area</h3>
              <form className="stack-form" onSubmit={(e) => void handleCreateArea(e)} noValidate>
                <div className="form-row">
                  <div className="field">
                    <label htmlFor="area-name">City / Town / Village Name</label>
                    <div className="input-with-action">
                      <input
                        id="area-name"
                        type="text"
                        className={createCityError ? 'input-error' : undefined}
                        placeholder="Bengaluru"
                        value={areaName}
                        onChange={(e) => {
                          const next = e.target.value;
                          setAreaName(next);
                          setCreateCityError(null);
                          if (createCityVerify && !isSameCityName(createCityVerify.query, next)) {
                            setCreateCityVerify(null);
                          }
                        }}
                        required
                      />
                      <button
                        type="button"
                        className="btn-secondary btn-sm nowrap"
                        disabled={busy || createVerifying}
                        onClick={() => void handleVerifyCreateCity()}
                      >
                        {createVerifying ? 'Verifying...' : 'Verify City'}
                      </button>
                    </div>
                    {createCityVerify && (
                      <span className="verified-hint" role="status">
                        {formatVerifiedCityLabel(createCityVerify.result)}
                      </span>
                    )}
                    {createCityError && (
                      <span className="field-error" role="alert">
                        {createCityError}
                      </span>
                    )}
                  </div>
                  <div className="field">
                    <label htmlFor="area-type">Area Type</label>
                    <select
                      id="area-type"
                      value={areaType}
                      onChange={(e) => setAreaType(e.target.value as AreaType)}
                    >
                      <option value="city">City</option>
                      <option value="town">Town</option>
                      <option value="village">Village</option>
                    </select>
                  </div>
                </div>

                <button
                  type="button"
                  className="toggle-link-btn"
                  aria-expanded={showCreatePincodes}
                  onClick={() => setShowCreatePincodes((prev) => !prev)}
                >
                  {showCreatePincodes ? '− Hide optional pincodes' : '+ Optional: Add pincodes now'}
                </button>

                {showCreatePincodes && (
                  <div className="field">
                    <label htmlFor="area-pincodes">
                      Initial Pincodes (comma-separated, optional)
                    </label>
                    <input
                      id="area-pincodes"
                      type="text"
                      placeholder="560001, 560034"
                      value={areaPincodesText}
                      onChange={(e) => setAreaPincodesText(e.target.value)}
                    />
                  </div>
                )}

                <label className="checkbox-item">
                  <input
                    type="checkbox"
                    checked={areaActive}
                    onChange={(e) => setAreaActive(e.target.checked)}
                  />
                  <span>Serviceable immediately</span>
                </label>
                <button
                  type="submit"
                  className="btn-primary btn-sm"
                  disabled={busy || createVerifying}
                >
                  Create Service Area
                </button>
              </form>
            </section>

            <section className="panel">
              <h3>Add Pincode &amp; Check Coverage</h3>
              <form className="stack-form" onSubmit={(e) => void handleAddPincode(e)} noValidate>
                <div className="form-row">
                  <div className="field">
                    <label htmlFor="pin-area-select">Service Area</label>
                    <select
                      id="pin-area-select"
                      value={pincodeAreaId}
                      onChange={(e) => {
                        setPincodeAreaId(e.target.value);
                        setQuickPincodeError(null);
                      }}
                    >
                      <option value="">Select area</option>
                      {areas.map((a) => (
                        <option key={a.id} value={a.id}>
                          {a.name}
                        </option>
                      ))}
                    </select>
                  </div>
                  <div className="field">
                    <label htmlFor="pin-input">6-Digit Pincode</label>
                    <input
                      id="pin-input"
                      type="text"
                      maxLength={6}
                      className={quickPincodeError ? 'input-error' : undefined}
                      placeholder="700001"
                      value={pincodeValue}
                      onChange={(e) => {
                        setPincodeValue(e.target.value);
                        setQuickPincodeError(null);
                      }}
                      required
                    />
                    {quickPincodeError && (
                      <span className="field-error" role="alert">
                        {quickPincodeError}
                      </span>
                    )}
                  </div>
                </div>
                <label className="checkbox-item">
                  <input
                    type="checkbox"
                    checked={pincodeActive}
                    onChange={(e) => setPincodeActive(e.target.checked)}
                  />
                  <span>Pincode active</span>
                </label>
                <button type="submit" className="btn-secondary btn-sm" disabled={busy}>
                  Add Pincode
                </button>
              </form>

              <div className="divider" />
              <form
                className="inline-actions"
                onSubmit={(e) => void handleCheckServiceability(e)}
                noValidate
              >
                <input
                  type="text"
                  className="input-compact"
                  aria-label="Check serviceability by pincode or city"
                  placeholder="Enter pincode or city name..."
                  value={lookupQuery}
                  onChange={(e) => setLookupQuery(e.target.value)}
                />
                <button type="submit" className="btn-ghost btn-sm" disabled={busy}>
                  Check Serviceability
                </button>
              </form>
              {lookupResult && (
                <p className="meta">
                  {lookupResult.response.pincode || lookupResult.query}:{' '}
                  <strong>
                    {lookupResult.response.serviceable
                      ? `Serviceable (${lookupResult.response.area?.name ?? 'Active'})`
                      : 'Not serviceable'}
                  </strong>
                </p>
              )}
            </section>
          </div>

          <section className="panel">
            <div className="panel-header">
              <h3>Service Areas Directory</h3>
              <button
                type="button"
                className="btn-secondary btn-sm"
                onClick={() => void loadAll()}
                disabled={loading}
              >
                Refresh
              </button>
            </div>
            {areas.length === 0 ? (
              <p className="muted">No service areas created yet.</p>
            ) : (
              <div className="table-wrap">
                <table className="data-table">
                  <thead>
                    <tr>
                      <th>Name</th>
                      <th>Type</th>
                      <th>Pincodes</th>
                      <th>Status</th>
                      <th>Action</th>
                    </tr>
                  </thead>
                  <tbody>
                    {areas.map((area) => (
                      <tr
                        key={area.id}
                        className={editingAreaId === area.id ? 'row-selected' : undefined}
                      >
                        <td>
                          <strong>{area.name}</strong>
                        </td>
                        <td>
                          <span className="role-badge">{area.areaType}</span>
                        </td>
                        <td className="mono muted">
                          {area.pincodes && area.pincodes.length > 0
                            ? area.pincodes.join(', ')
                            : '—'}
                        </td>
                        <td>
                          <span className={`status-pill ${area.isActive ? 'active' : 'suspended'}`}>
                            {area.isActive ? 'active' : 'inactive'}
                          </span>
                        </td>
                        <td>
                          <div className="inline-actions">
                            <button
                              type="button"
                              className="btn-secondary btn-sm"
                              disabled={busy}
                              onClick={() => handleStartEditArea(area)}
                            >
                              Edit
                            </button>
                            <button
                              type="button"
                              className="btn-secondary btn-sm"
                              disabled={busy}
                              onClick={() => void handleToggleAreaActive(area)}
                            >
                              {area.isActive ? 'Deactivate' : 'Activate'}
                            </button>
                          </div>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </section>

          {editingArea && (
            <section id="area-editor-panel" ref={editorPanelRef} className="panel">
              <div className="panel-header">
                <div>
                  <h3>Edit Service Area: {editingArea.name}</h3>
                  <p className="muted">
                    Update city details, remove incorrect pincodes, or validate and add new ones.
                  </p>
                </div>
                <button
                  type="button"
                  className="btn-ghost btn-sm"
                  onClick={() => setEditingAreaId(null)}
                >
                  Close
                </button>
              </div>

              <div className="split-two">
                <form className="stack-form" onSubmit={(e) => void handleUpdateArea(e)} noValidate>
                  <div className="field">
                    <label htmlFor="edit-area-name">City / Town / Village Name</label>
                    <div className="input-with-action">
                      <input
                        id="edit-area-name"
                        type="text"
                        className={editCityError ? 'input-error' : undefined}
                        value={editAreaName}
                        onChange={(e) => {
                          const next = e.target.value;
                          setEditAreaName(next);
                          setEditCityError(null);
                          if (editCityVerify && !isSameCityName(editCityVerify.query, next)) {
                            setEditCityVerify(null);
                          }
                        }}
                        required
                      />
                      <button
                        type="button"
                        className="btn-secondary btn-sm nowrap"
                        disabled={busy || editVerifying}
                        onClick={() => void handleVerifyEditCity()}
                      >
                        {editVerifying ? 'Verifying...' : 'Verify City'}
                      </button>
                    </div>
                    {editCityVerify && (
                      <span className="verified-hint" role="status">
                        {formatVerifiedCityLabel(editCityVerify.result)}
                      </span>
                    )}
                    {editCityError && (
                      <span className="field-error" role="alert">
                        {editCityError}
                      </span>
                    )}
                  </div>

                  <div className="field">
                    <label htmlFor="edit-area-type">Area Type</label>
                    <select
                      id="edit-area-type"
                      value={editAreaType}
                      onChange={(e) => setEditAreaType(e.target.value as AreaType)}
                    >
                      <option value="city">City</option>
                      <option value="town">Town</option>
                      <option value="village">Village</option>
                    </select>
                  </div>

                  <label className="checkbox-item">
                    <input
                      type="checkbox"
                      checked={editAreaActive}
                      onChange={(e) => setEditAreaActive(e.target.checked)}
                    />
                    <span>Area active (serviceable)</span>
                  </label>

                  <div className="inline-actions">
                    <button
                      type="submit"
                      className="btn-primary btn-sm"
                      disabled={busy || editVerifying}
                    >
                      Save Area Changes
                    </button>
                  </div>
                </form>

                <div className="stack-form">
                  <div className="field">
                    <label>Assigned Pincodes ({editingArea.pincodes?.length ?? 0})</label>
                    {editingArea.pincodes && editingArea.pincodes.length > 0 ? (
                      <div className="pincode-chips">
                        {editingArea.pincodes.map((pin) => (
                          <span key={pin} className="pincode-chip">
                            <span className="mono">{pin}</span>
                            <button
                              type="button"
                              className="pincode-chip-remove"
                              aria-label={`Remove pincode ${pin}`}
                              disabled={busy}
                              onClick={() => void handleRemoveAreaPincode(editingArea, pin)}
                            >
                              ×
                            </button>
                          </span>
                        ))}
                      </div>
                    ) : (
                      <p className="muted">No pincodes assigned to {editingArea.name} yet.</p>
                    )}
                  </div>

                  <form
                    className="stack-form"
                    onSubmit={(e) => void handleEditorAddPincode(e)}
                    noValidate
                  >
                    <div className="field">
                      <label htmlFor="editor-pincode-input">
                        Add Pincode to {editingArea.name}
                      </label>
                      <div className="input-with-action">
                        <input
                          id="editor-pincode-input"
                          type="text"
                          maxLength={6}
                          className={editPincodeError ? 'input-error' : undefined}
                          placeholder="Enter 6-digit pincode..."
                          value={editPincodeValue}
                          onChange={(e) => {
                            setEditPincodeValue(e.target.value);
                            setEditPincodeError(null);
                          }}
                        />
                        <button
                          type="submit"
                          className="btn-secondary btn-sm nowrap"
                          disabled={busy}
                        >
                          Verify &amp; Add Pincode
                        </button>
                      </div>
                      {editPincodeError && (
                        <span className="field-error" role="alert">
                          {editPincodeError}
                        </span>
                      )}
                    </div>
                  </form>
                </div>
              </div>
            </section>
          )}
        </div>
      )}

      {activeTab === 'categories' && (
        <div className="page-stack">
          <section className="panel">
            <h3>Create Service Category</h3>
            <form className="stack-form" onSubmit={(e) => void handleCreateCategory(e)} noValidate>
              <div className="form-row">
                <div className="field">
                  <label htmlFor="cat-slug">Slug</label>
                  <input
                    id="cat-slug"
                    type="text"
                    placeholder="plumbing"
                    value={catSlug}
                    onChange={(e) => setCatSlug(e.target.value)}
                    required
                  />
                </div>
                <div className="field">
                  <label htmlFor="cat-name-en">Name (English)</label>
                  <input
                    id="cat-name-en"
                    type="text"
                    placeholder="Plumbing"
                    value={catNameEn}
                    onChange={(e) => setCatNameEn(e.target.value)}
                    required
                  />
                </div>
                <div className="field">
                  <label htmlFor="cat-name-local">Local Name (optional)</label>
                  <input
                    id="cat-name-local"
                    type="text"
                    placeholder="नलसाजी / প্লাম্বিং"
                    value={catNameLocal}
                    onChange={(e) => setCatNameLocal(e.target.value)}
                  />
                </div>
              </div>
              <div className="form-row">
                <div className="field">
                  <label htmlFor="cat-commission">Commission (bps · 1500 = 15%)</label>
                  <input
                    id="cat-commission"
                    type="number"
                    min={0}
                    max={10000}
                    value={catCommissionBps}
                    onChange={(e) => setCatCommissionBps(e.target.value)}
                  />
                </div>
                <div className="field">
                  <label htmlFor="cat-sort">Sort Order</label>
                  <input
                    id="cat-sort"
                    type="number"
                    value={catSortOrder}
                    onChange={(e) => setCatSortOrder(e.target.value)}
                  />
                </div>
              </div>
              <label className="checkbox-item">
                <input
                  type="checkbox"
                  checked={catActive}
                  onChange={(e) => setCatActive(e.target.checked)}
                />
                <span>Category active</span>
              </label>
              <div className="form-actions">
                <button type="submit" className="btn-primary" disabled={busy}>
                  Create Category
                </button>
              </div>
            </form>
          </section>

          <section className="panel">
            <div className="panel-header">
              <h3>Categories</h3>
              <button
                type="button"
                className="btn-secondary btn-sm"
                onClick={() => void loadAll()}
                disabled={loading}
              >
                Refresh
              </button>
            </div>
            {categories.length === 0 ? (
              <p className="muted">No categories created yet.</p>
            ) : (
              <div className="table-wrap">
                <table className="data-table">
                  <thead>
                    <tr>
                      <th>Slug</th>
                      <th>Name (EN)</th>
                      <th>Local Name</th>
                      <th>Commission</th>
                      <th>Sort</th>
                      <th>Status</th>
                    </tr>
                  </thead>
                  <tbody>
                    {categories.map((cat) => (
                      <tr key={cat.id}>
                        <td>
                          <code className="action-code">{cat.slug}</code>
                        </td>
                        <td>
                          <strong>{cat.nameEn}</strong>
                        </td>
                        <td>{cat.nameLocal ?? '—'}</td>
                        <td>{(cat.commissionBps / 100).toFixed(2)}%</td>
                        <td>{cat.sortOrder}</td>
                        <td>
                          <span className={`status-pill ${cat.isActive ? 'active' : 'suspended'}`}>
                            {cat.isActive ? 'active' : 'inactive'}
                          </span>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </section>
        </div>
      )}

      {activeTab === 'services' && (
        <div className="page-stack">
          <section className="panel">
            <h3>Create Service</h3>
            <form className="stack-form" onSubmit={(e) => void handleCreateService(e)} noValidate>
              <div className="form-row">
                <div className="field">
                  <label htmlFor="srv-cat">Category</label>
                  <select
                    id="srv-cat"
                    value={srvCategoryId}
                    onChange={(e) => setSrvCategoryId(e.target.value)}
                  >
                    <option value="">Select category</option>
                    {categories.map((c) => (
                      <option key={c.id} value={c.id}>
                        {c.nameEn}
                      </option>
                    ))}
                  </select>
                </div>
                <div className="field">
                  <label htmlFor="srv-slug">Slug</label>
                  <input
                    id="srv-slug"
                    type="text"
                    placeholder="tap-repair"
                    value={srvSlug}
                    onChange={(e) => setSrvSlug(e.target.value)}
                    required
                  />
                </div>
                <div className="field">
                  <label htmlFor="srv-name-en">Name (English)</label>
                  <input
                    id="srv-name-en"
                    type="text"
                    placeholder="Tap & Mixer Repair"
                    value={srvNameEn}
                    onChange={(e) => setSrvNameEn(e.target.value)}
                    required
                  />
                </div>
              </div>

              <div className="form-row">
                <div className="field">
                  <label htmlFor="srv-name-local">Local Name (optional)</label>
                  <input
                    id="srv-name-local"
                    type="text"
                    value={srvNameLocal}
                    onChange={(e) => setSrvNameLocal(e.target.value)}
                  />
                </div>
                <div className="field">
                  <label htmlFor="srv-duration">Duration (mins)</label>
                  <input
                    id="srv-duration"
                    type="number"
                    min={1}
                    value={srvDuration}
                    onChange={(e) => setSrvDuration(e.target.value)}
                  />
                </div>
                <div className="field">
                  <label htmlFor="srv-gst">GST Rate (bps)</label>
                  <input
                    id="srv-gst"
                    type="number"
                    min={0}
                    max={5000}
                    value={srvGstBps}
                    onChange={(e) => setSrvGstBps(e.target.value)}
                  />
                </div>
                <div className="field">
                  <label htmlFor="srv-visiting">Visiting Charge (paise)</label>
                  <input
                    id="srv-visiting"
                    type="number"
                    min={0}
                    value={srvVisitingPaise}
                    onChange={(e) => setSrvVisitingPaise(e.target.value)}
                  />
                </div>
              </div>

              <div className="field">
                <label htmlFor="srv-desc">Description</label>
                <textarea
                  id="srv-desc"
                  rows={2}
                  value={srvDescription}
                  onChange={(e) => setSrvDescription(e.target.value)}
                  required
                />
              </div>

              <div className="form-row">
                <div className="field">
                  <label htmlFor="srv-inc">Inclusions (one per line)</label>
                  <textarea
                    id="srv-inc"
                    rows={2}
                    placeholder="Inspection & leak check"
                    value={srvInclusions}
                    onChange={(e) => setSrvInclusions(e.target.value)}
                  />
                </div>
                <div className="field">
                  <label htmlFor="srv-exc">Exclusions (one per line)</label>
                  <textarea
                    id="srv-exc"
                    rows={2}
                    placeholder="Spare parts charged separately"
                    value={srvExclusions}
                    onChange={(e) => setSrvExclusions(e.target.value)}
                  />
                </div>
              </div>

              <label className="checkbox-item">
                <input
                  type="checkbox"
                  checked={srvActive}
                  onChange={(e) => setSrvActive(e.target.checked)}
                />
                <span>Service active</span>
              </label>

              <div className="form-actions">
                <button type="submit" className="btn-primary" disabled={busy}>
                  Create Service
                </button>
              </div>
            </form>
          </section>

          <section className="panel">
            <div className="panel-header">
              <h3>Services Catalog</h3>
              <button
                type="button"
                className="btn-secondary btn-sm"
                onClick={() => void loadAll()}
                disabled={loading}
              >
                Refresh
              </button>
            </div>

            <div className="toolbar">
              <div className="field">
                <label htmlFor="srv-filter-cat">Filter Category</label>
                <select
                  id="srv-filter-cat"
                  value={serviceFilterCategoryId}
                  onChange={(e) => setServiceFilterCategoryId(e.target.value)}
                >
                  <option value="">All categories</option>
                  {categories.map((c) => (
                    <option key={c.id} value={c.id}>
                      {c.nameEn}
                    </option>
                  ))}
                </select>
              </div>
              <div className="field">
                <label htmlFor="srv-filter-area">Preview Area Pricing</label>
                <select
                  id="srv-filter-area"
                  value={serviceFilterAreaId}
                  onChange={(e) => setServiceFilterAreaId(e.target.value)}
                >
                  <option value="">No area selected</option>
                  {areas.map((a) => (
                    <option key={a.id} value={a.id}>
                      {a.name}
                    </option>
                  ))}
                </select>
              </div>
            </div>

            {services.length === 0 ? (
              <p className="muted">No services match the current filter.</p>
            ) : (
              <div className="table-wrap">
                <table className="data-table">
                  <thead>
                    <tr>
                      <th>Service</th>
                      <th>Category</th>
                      <th>Duration</th>
                      <th>GST</th>
                      <th>Visiting Charge</th>
                      <th>Area Price</th>
                      <th>Status</th>
                      <th>Actions</th>
                    </tr>
                  </thead>
                  <tbody>
                    {services.map((srv) => (
                      <tr
                        key={srv.id}
                        className={selectedService?.id === srv.id ? 'row-selected' : undefined}
                      >
                        <td>
                          <div className="target-cell">
                            <strong>{srv.nameEn}</strong>
                            <code className="action-code">{srv.slug}</code>
                          </div>
                        </td>
                        <td>{categoryNameById.get(srv.categoryId) ?? srv.categoryId}</td>
                        <td>{srv.durationMinutes}m</td>
                        <td>{(srv.gstRateBps / 100).toFixed(1)}%</td>
                        <td>{formatPaise(srv.visitingChargePaise)}</td>
                        <td>
                          {srv.areaPricePaise !== null && srv.areaPricePaise !== undefined
                            ? formatPaise(srv.areaPricePaise)
                            : '—'}
                        </td>
                        <td>
                          <span className={`status-pill ${srv.isActive ? 'active' : 'suspended'}`}>
                            {srv.isActive ? 'active' : 'inactive'}
                          </span>
                        </td>
                        <td>
                          <button
                            type="button"
                            className="btn-secondary btn-sm"
                            onClick={() => void handleOpenServiceDetail(srv.id)}
                          >
                            Options / Price
                          </button>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </section>

          {selectedService && (
            <section className="panel">
              <div className="panel-header">
                <div>
                  <h3>Configure · {selectedService.nameEn}</h3>
                  <p className="muted mono">{selectedService.id}</p>
                </div>
                <button
                  type="button"
                  className="btn-ghost btn-sm"
                  onClick={() => setSelectedService(null)}
                >
                  Close
                </button>
              </div>

              <div className="split-two">
                <div className="subpanel stack-form">
                  <h4>Service Options ({selectedService.options.length})</h4>
                  {selectedService.options.length > 0 && (
                    <ul className="compact-list">
                      {selectedService.options.map((opt) => (
                        <li key={opt.id}>
                          <span className="role-badge">{opt.optionType}</span> {opt.name} ·{' '}
                          {formatPaise(opt.priceDeltaPaise)} (
                          {opt.durationDeltaMinutes >= 0 ? '+' : ''}
                          {opt.durationDeltaMinutes}m)
                        </li>
                      ))}
                    </ul>
                  )}

                  <form className="stack-form" onSubmit={(e) => void handleAddOption(e)} noValidate>
                    <div className="form-row">
                      <div className="field">
                        <label htmlFor="opt-name">Option Name</label>
                        <input
                          id="opt-name"
                          type="text"
                          placeholder="Extra pipe fitting"
                          value={optName}
                          onChange={(e) => setOptName(e.target.value)}
                          required
                        />
                      </div>
                      <div className="field">
                        <label htmlFor="opt-type">Type</label>
                        <select
                          id="opt-type"
                          value={optType}
                          onChange={(e) => setOptType(e.target.value as 'variant' | 'addon')}
                        >
                          <option value="addon">Add-on</option>
                          <option value="variant">Variant</option>
                        </select>
                      </div>
                    </div>
                    <div className="form-row">
                      <div className="field">
                        <label htmlFor="opt-price">Price Delta (paise)</label>
                        <input
                          id="opt-price"
                          type="number"
                          value={optPriceDelta}
                          onChange={(e) => setOptPriceDelta(e.target.value)}
                        />
                      </div>
                      <div className="field">
                        <label htmlFor="opt-dur">Duration Delta (mins)</label>
                        <input
                          id="opt-dur"
                          type="number"
                          value={optDurationDelta}
                          onChange={(e) => setOptDurationDelta(e.target.value)}
                        />
                      </div>
                    </div>
                    <button type="submit" className="btn-secondary btn-sm" disabled={busy}>
                      Add Option
                    </button>
                  </form>
                </div>

                <div className="subpanel stack-form">
                  <h4>Set Area Base Price &amp; Checklist</h4>
                  <form
                    className="stack-form"
                    onSubmit={(e) => void handleUpsertPrice(e)}
                    noValidate
                  >
                    <div className="form-row">
                      <div className="field">
                        <label htmlFor="price-area">Area</label>
                        <select
                          id="price-area"
                          value={priceAreaId}
                          onChange={(e) => setPriceAreaId(e.target.value)}
                        >
                          <option value="">Select area</option>
                          {areas.map((a) => (
                            <option key={a.id} value={a.id}>
                              {a.name}
                            </option>
                          ))}
                        </select>
                      </div>
                      <div className="field">
                        <label htmlFor="price-paise">Base Price (paise)</label>
                        <input
                          id="price-paise"
                          type="number"
                          min={0}
                          placeholder="49900"
                          value={priceBasePaise}
                          onChange={(e) => setPriceBasePaise(e.target.value)}
                          required
                        />
                      </div>
                    </div>
                    <label className="checkbox-item">
                      <input
                        type="checkbox"
                        checked={priceActive}
                        onChange={(e) => setPriceActive(e.target.checked)}
                      />
                      <span>Price active in area</span>
                    </label>
                    <button type="submit" className="btn-primary btn-sm" disabled={busy}>
                      Save Area Price
                    </button>
                  </form>

                  <div className="divider" />
                  <form
                    className="stack-form"
                    onSubmit={(e) => void handleCreateChecklist(e)}
                    noValidate
                  >
                    <div className="field">
                      <label htmlFor="srv-checklist">Execution Checklist (one step per line)</label>
                      <textarea
                        id="srv-checklist"
                        rows={3}
                        placeholder="Shut off main valve&#10;Inspect washer & spindle&#10;Test for zero leakage"
                        value={checklistText}
                        onChange={(e) => setChecklistText(e.target.value)}
                      />
                    </div>
                    <button type="submit" className="btn-secondary btn-sm" disabled={busy}>
                      Save Checklist
                    </button>
                  </form>
                </div>
              </div>
            </section>
          )}
        </div>
      )}

      {activeTab === 'rate-card' && (
        <div className="page-stack">
          <section className="panel">
            <h3>Add Rate Card Item</h3>
            <form
              className="stack-form"
              onSubmit={(e) => void handleCreateRateCardItem(e)}
              noValidate
            >
              <div className="form-row">
                <div className="field">
                  <label htmlFor="rc-cat">Category</label>
                  <select
                    id="rc-cat"
                    value={rcCategoryId}
                    onChange={(e) => setRcCategoryId(e.target.value)}
                  >
                    <option value="">Select category</option>
                    {categories.map((c) => (
                      <option key={c.id} value={c.id}>
                        {c.nameEn}
                      </option>
                    ))}
                  </select>
                </div>
                <div className="field">
                  <label htmlFor="rc-title">Item Title</label>
                  <input
                    id="rc-title"
                    type="text"
                    placeholder="PVC Pipe 1-inch"
                    value={rcTitle}
                    onChange={(e) => setRcTitle(e.target.value)}
                    required
                  />
                </div>
                <div className="field">
                  <label htmlFor="rc-unit">Unit</label>
                  <input
                    id="rc-unit"
                    type="text"
                    placeholder="meter"
                    value={rcUnit}
                    onChange={(e) => setRcUnit(e.target.value)}
                    required
                  />
                </div>
                <div className="field">
                  <label htmlFor="rc-price">Price (paise)</label>
                  <input
                    id="rc-price"
                    type="number"
                    min={0}
                    placeholder="12000"
                    value={rcPricePaise}
                    onChange={(e) => setRcPricePaise(e.target.value)}
                    required
                  />
                </div>
              </div>
              <label className="checkbox-item">
                <input
                  type="checkbox"
                  checked={rcActive}
                  onChange={(e) => setRcActive(e.target.checked)}
                />
                <span>Item active</span>
              </label>
              <div className="form-actions">
                <button type="submit" className="btn-primary" disabled={busy}>
                  Add Rate Card Item
                </button>
              </div>
            </form>
          </section>

          <section className="panel">
            <div className="panel-header">
              <h3>Standard Rate Card</h3>
              <div className="inline-actions">
                <select
                  aria-label="Filter rate card by category"
                  className="input-compact"
                  value={rcFilterCatId}
                  onChange={(e) => setRcFilterCatId(e.target.value)}
                >
                  <option value="">All categories</option>
                  {categories.map((c) => (
                    <option key={c.id} value={c.id}>
                      {c.nameEn}
                    </option>
                  ))}
                </select>
                <button
                  type="button"
                  className="btn-secondary btn-sm"
                  onClick={() => void loadAll()}
                  disabled={loading}
                >
                  Refresh
                </button>
              </div>
            </div>
            {rateCardItems.length === 0 ? (
              <p className="muted">No rate card items found.</p>
            ) : (
              <div className="table-wrap">
                <table className="data-table">
                  <thead>
                    <tr>
                      <th>Title</th>
                      <th>Category</th>
                      <th>Unit</th>
                      <th>Price</th>
                      <th>Status</th>
                    </tr>
                  </thead>
                  <tbody>
                    {rateCardItems.map((item) => (
                      <tr key={item.id}>
                        <td>
                          <strong>{item.title}</strong>
                        </td>
                        <td>{categoryNameById.get(item.categoryId) ?? item.categoryId}</td>
                        <td>{item.unit}</td>
                        <td>{formatPaise(item.pricePaise)}</td>
                        <td>
                          <span className={`status-pill ${item.isActive ? 'active' : 'suspended'}`}>
                            {item.isActive ? 'active' : 'inactive'}
                          </span>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </section>
        </div>
      )}

      {activeTab === 'banners' && (
        <div className="page-stack">
          <section className="panel">
            <h3>Create Promotional Banner</h3>
            <form className="stack-form" onSubmit={(e) => void handleCreateBanner(e)} noValidate>
              <div className="form-row">
                <div className="field">
                  <label htmlFor="banner-title">Banner Title</label>
                  <input
                    id="banner-title"
                    type="text"
                    placeholder="Monsoon AC Tune-Up"
                    value={bannerTitle}
                    onChange={(e) => setBannerTitle(e.target.value)}
                    required
                  />
                </div>
                <div className="field">
                  <label htmlFor="banner-target-type">Target Type</label>
                  <select
                    id="banner-target-type"
                    value={bannerTargetType}
                    onChange={(e) =>
                      setBannerTargetType(
                        e.target.value as 'category' | 'service' | 'offer' | 'none',
                      )
                    }
                  >
                    <option value="none">None</option>
                    <option value="category">Category</option>
                    <option value="service">Service</option>
                    <option value="offer">Offer</option>
                  </select>
                </div>
                <div className="field">
                  <label htmlFor="banner-target-id">Target ID (optional)</label>
                  <input
                    id="banner-target-id"
                    type="text"
                    placeholder="Category/Service/Offer ID"
                    value={bannerTargetId}
                    onChange={(e) => setBannerTargetId(e.target.value)}
                  />
                </div>
              </div>

              <div className="form-row">
                <div className="field">
                  <label htmlFor="banner-area">Area Scope (optional)</label>
                  <select
                    id="banner-area"
                    value={bannerAreaId}
                    onChange={(e) => setBannerAreaId(e.target.value)}
                  >
                    <option value="">All areas</option>
                    {areas.map((a) => (
                      <option key={a.id} value={a.id}>
                        {a.name}
                      </option>
                    ))}
                  </select>
                </div>
                <div className="field">
                  <label htmlFor="banner-sort">Sort Order</label>
                  <input
                    id="banner-sort"
                    type="number"
                    value={bannerSortOrder}
                    onChange={(e) => setBannerSortOrder(e.target.value)}
                  />
                </div>
                <div className="field">
                  <label htmlFor="banner-image-upload">Upload Image (optional)</label>
                  <input
                    id="banner-image-upload"
                    type="file"
                    accept="image/jpeg,image/png,image/webp"
                    onChange={(e) => void handleUploadBannerImage(e.target.files?.[0])}
                  />
                </div>
              </div>

              {bannerImageFileId && (
                <p className="muted mono">Uploaded image file ID: {bannerImageFileId}</p>
              )}

              <label className="checkbox-item">
                <input
                  type="checkbox"
                  checked={bannerActive}
                  onChange={(e) => setBannerActive(e.target.checked)}
                />
                <span>Banner active</span>
              </label>

              <div className="form-actions">
                <button type="submit" className="btn-primary" disabled={busy}>
                  Create Banner
                </button>
              </div>
            </form>
          </section>

          <section className="panel">
            <div className="panel-header">
              <h3>Configured Banners</h3>
              <button
                type="button"
                className="btn-secondary btn-sm"
                onClick={() => void loadAll()}
                disabled={loading}
              >
                Refresh
              </button>
            </div>
            {banners.length === 0 ? (
              <p className="muted">No banners configured yet.</p>
            ) : (
              <div className="table-wrap">
                <table className="data-table">
                  <thead>
                    <tr>
                      <th>Title</th>
                      <th>Target</th>
                      <th>Area</th>
                      <th>Sort</th>
                      <th>Status</th>
                    </tr>
                  </thead>
                  <tbody>
                    {banners.map((banner) => (
                      <tr key={banner.id}>
                        <td>
                          <strong>{banner.title}</strong>
                        </td>
                        <td>
                          <span className="role-badge">{banner.targetType}</span>{' '}
                          <span className="mono muted">{banner.targetId ?? ''}</span>
                        </td>
                        <td>
                          {banner.areaId
                            ? (areaNameById.get(banner.areaId) ?? banner.areaId)
                            : 'All areas'}
                        </td>
                        <td>{banner.sortOrder}</td>
                        <td>
                          <span
                            className={`status-pill ${banner.isActive ? 'active' : 'suspended'}`}
                          >
                            {banner.isActive ? 'active' : 'inactive'}
                          </span>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </section>
        </div>
      )}
    </div>
  );
}
