import {
  AreaCheckResponse,
  AreaType,
  Banner,
  Category,
  CategorySchema,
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
  ServiceDetailSchema,
  ServiceSummary,
  ServiceSummarySchema,
  UpdateServiceAreaBodySchema,
  UpdateServiceBodySchema,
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

/** Convert a rupees input string to integer paise, supporting optional empty values. */
export function parseRupeesToPaise(
  input: string,
  options: { required?: boolean; label?: string } = {},
): { ok: true; value: number | null } | { ok: false; error: string } {
  const label = options.label ?? 'Amount';
  const trimmed = input.trim();
  if (!trimmed) {
    if (options.required) {
      return { ok: false, error: `${label} is required.` };
    }
    return { ok: true, value: null };
  }
  const parsed = Number(trimmed);
  if (!Number.isFinite(parsed) || parsed < 0) {
    return { ok: false, error: `${label} must be a valid non-negative amount in ₹.` };
  }
  return { ok: true, value: Math.round(parsed * 100) };
}

/** Validate optional Min/Max ₹ price guardrail inputs and convert them to paise. */
export function parseServicePriceBounds(
  minRupeesInput: string,
  maxRupeesInput: string,
):
  | { ok: true; minPricePaise: number | null; maxPricePaise: number | null }
  | { ok: false; error: string } {
  const minParsed = parseRupeesToPaise(minRupeesInput, { label: 'Min price (₹)' });
  if (!minParsed.ok) {
    return minParsed;
  }
  const maxParsed = parseRupeesToPaise(maxRupeesInput, { label: 'Max price (₹)' });
  if (!maxParsed.ok) {
    return maxParsed;
  }
  if (minParsed.value !== null && maxParsed.value !== null && maxParsed.value < minParsed.value) {
    return {
      ok: false,
      error: 'Max price (₹) must be greater than or equal to Min price (₹).',
    };
  }
  return {
    ok: true,
    minPricePaise: minParsed.value,
    maxPricePaise: maxParsed.value,
  };
}

/** Format integer paise into a clean numeric rupees input string (e.g. 49900 -> "499"). */
export function paiseToRupeesInput(paise: number | null | undefined): string {
  if (paise === null || paise === undefined) {
    return '';
  }
  return Number((paise / 100).toFixed(2)).toString();
}

/** Format optional min/max price guardrails into a human-readable catalog summary. */
export function formatPriceGuardrails(
  minPricePaise: number | null | undefined,
  maxPricePaise: number | null | undefined,
): string {
  const hasMin = minPricePaise !== null && minPricePaise !== undefined;
  const hasMax = maxPricePaise !== null && maxPricePaise !== undefined;
  if (hasMin && hasMax) {
    return `${formatPaise(minPricePaise)} – ${formatPaise(maxPricePaise)}`;
  }
  if (hasMin) {
    return `Min ${formatPaise(minPricePaise)}`;
  }
  if (hasMax) {
    return `Max ${formatPaise(maxPricePaise)}`;
  }
  return 'Open (Partner sets price)';
}

/** Convert a percentage input string (e.g. "18" or "15.5") into basis points. */
export function percentInputToBps(
  input: string,
  maxPercent = 100,
  label = 'Percentage',
): { ok: true; value: number } | { ok: false; error: string } {
  const trimmed = input.trim();
  if (!trimmed) {
    return { ok: false, error: `${label} is required.` };
  }
  const parsed = Number(trimmed);
  if (!Number.isFinite(parsed) || parsed < 0 || parsed > maxPercent) {
    return { ok: false, error: `${label} must be between 0% and ${maxPercent}%.` };
  }
  return { ok: true, value: Math.round(parsed * 100) };
}

/** Format basis points as a clean percentage input string (e.g. 1500 -> "15"). */
export function bpsToPercentInput(bps: number): string {
  return Number((bps / 100).toFixed(2)).toString();
}

function splitLines(text: string): string[] {
  return text
    .split('\n')
    .map((s) => s.trim())
    .filter(Boolean);
}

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

interface ServiceTemplateFormState {
  categoryId: string;
  slug: string;
  nameEn: string;
  nameLocal: string;
  description: string;
  durationMinutes: string;
  gstPercent: string;
  visitingChargeRupees: string;
  minPriceRupees: string;
  maxPriceRupees: string;
  inclusions: string;
  exclusions: string;
  isActive: boolean;
}

function createEmptyServiceForm(categoryId = ''): ServiceTemplateFormState {
  return {
    categoryId,
    slug: '',
    nameEn: '',
    nameLocal: '',
    description: '',
    durationMinutes: '60',
    gstPercent: '18',
    visitingChargeRupees: '0',
    minPriceRupees: '',
    maxPriceRupees: '',
    inclusions: '',
    exclusions: '',
    isActive: true,
  };
}

function serviceDetailToFormState(detail: ServiceDetail): ServiceTemplateFormState {
  return {
    categoryId: detail.categoryId,
    slug: detail.slug,
    nameEn: detail.nameEn,
    nameLocal: detail.nameLocal ?? '',
    description: detail.description,
    durationMinutes: String(detail.durationMinutes),
    gstPercent: bpsToPercentInput(detail.gstRateBps),
    visitingChargeRupees: paiseToRupeesInput(detail.visitingChargePaise),
    minPriceRupees: paiseToRupeesInput(detail.minPricePaise),
    maxPriceRupees: paiseToRupeesInput(detail.maxPricePaise),
    inclusions: detail.inclusions.join('\n'),
    exclusions: detail.exclusions.join('\n'),
    isActive: detail.isActive,
  };
}

function ServiceTemplateFields({
  idPrefix,
  form,
  categories,
  boundsError,
  onChange,
}: {
  idPrefix: string;
  form: ServiceTemplateFormState;
  categories: readonly Category[];
  boundsError: string | null;
  onChange: (next: ServiceTemplateFormState) => void;
}) {
  return (
    <>
      <div className="form-row">
        <div className="field">
          <label htmlFor={`${idPrefix}-cat`}>Category</label>
          <select
            id={`${idPrefix}-cat`}
            value={form.categoryId}
            onChange={(e) => onChange({ ...form, categoryId: e.target.value })}
          >
            <option value="">Select category</option>
            {categories.map((c) => (
              <option key={c.id} value={c.id}>
                {c.nameEn}
                {!c.isActive ? ' (Inactive)' : ''}
              </option>
            ))}
          </select>
        </div>
        <div className="field">
          <label htmlFor={`${idPrefix}-slug`}>Slug</label>
          <input
            id={`${idPrefix}-slug`}
            type="text"
            placeholder="tap-repair"
            value={form.slug}
            onChange={(e) => onChange({ ...form, slug: e.target.value })}
            required
          />
        </div>
        <div className="field">
          <label htmlFor={`${idPrefix}-name-en`}>Name (English)</label>
          <input
            id={`${idPrefix}-name-en`}
            type="text"
            placeholder="Tap & Mixer Repair"
            value={form.nameEn}
            onChange={(e) => onChange({ ...form, nameEn: e.target.value })}
            required
          />
        </div>
        <div className="field">
          <label htmlFor={`${idPrefix}-name-local`}>Local Name (optional)</label>
          <input
            id={`${idPrefix}-name-local`}
            type="text"
            placeholder="नल मरम्मत"
            value={form.nameLocal}
            onChange={(e) => onChange({ ...form, nameLocal: e.target.value })}
          />
        </div>
      </div>

      <div className="form-row">
        <div className="field">
          <label htmlFor={`${idPrefix}-duration`}>Default Duration (mins)</label>
          <input
            id={`${idPrefix}-duration`}
            type="number"
            min={1}
            value={form.durationMinutes}
            onChange={(e) => onChange({ ...form, durationMinutes: e.target.value })}
          />
        </div>
        <div className="field">
          <label htmlFor={`${idPrefix}-gst`}>GST (%)</label>
          <input
            id={`${idPrefix}-gst`}
            type="number"
            min={0}
            max={50}
            step="0.5"
            placeholder="18"
            value={form.gstPercent}
            onChange={(e) => onChange({ ...form, gstPercent: e.target.value })}
          />
        </div>
        <div className="field">
          <label htmlFor={`${idPrefix}-visiting`}>Visiting Charge (₹)</label>
          <input
            id={`${idPrefix}-visiting`}
            type="number"
            min={0}
            step="1"
            placeholder="0"
            value={form.visitingChargeRupees}
            onChange={(e) => onChange({ ...form, visitingChargeRupees: e.target.value })}
          />
        </div>
      </div>

      <div className="form-row">
        <div className="field">
          <label htmlFor={`${idPrefix}-min-price`}>Optional Min Price (₹)</label>
          <input
            id={`${idPrefix}-min-price`}
            type="number"
            min={0}
            step="1"
            className={boundsError ? 'input-error' : undefined}
            placeholder="Leave blank for no minimum"
            value={form.minPriceRupees}
            onChange={(e) => onChange({ ...form, minPriceRupees: e.target.value })}
          />
          <span className="field-hint">Lowest price a partner can set for this service.</span>
        </div>
        <div className="field">
          <label htmlFor={`${idPrefix}-max-price`}>Optional Max Price (₹)</label>
          <input
            id={`${idPrefix}-max-price`}
            type="number"
            min={0}
            step="1"
            className={boundsError ? 'input-error' : undefined}
            placeholder="Leave blank for no maximum"
            value={form.maxPriceRupees}
            onChange={(e) => onChange({ ...form, maxPriceRupees: e.target.value })}
          />
          <span className="field-hint">Highest price cap partners can charge.</span>
        </div>
      </div>

      {boundsError && (
        <span className="field-error" role="alert">
          {boundsError}
        </span>
      )}

      <div className="field">
        <label htmlFor={`${idPrefix}-desc`}>Description</label>
        <textarea
          id={`${idPrefix}-desc`}
          rows={2}
          placeholder="Scope of work, standard tools, and service expectations..."
          value={form.description}
          onChange={(e) => onChange({ ...form, description: e.target.value })}
          required
        />
      </div>

      <div className="form-row">
        <div className="field">
          <label htmlFor={`${idPrefix}-inc`}>Inclusions (one per line)</label>
          <textarea
            id={`${idPrefix}-inc`}
            rows={2}
            placeholder="Inspection & leak check"
            value={form.inclusions}
            onChange={(e) => onChange({ ...form, inclusions: e.target.value })}
          />
        </div>
        <div className="field">
          <label htmlFor={`${idPrefix}-exc`}>Exclusions (one per line)</label>
          <textarea
            id={`${idPrefix}-exc`}
            rows={2}
            placeholder="Spare parts charged separately"
            value={form.exclusions}
            onChange={(e) => onChange({ ...form, exclusions: e.target.value })}
          />
        </div>
      </div>

      <label className="checkbox-item">
        <input
          type="checkbox"
          checked={form.isActive}
          onChange={(e) => onChange({ ...form, isActive: e.target.checked })}
        />
        <span>Service template active (visible to partners &amp; customers)</span>
      </label>
    </>
  );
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

  // Categories state (Create + Edit)
  const [catSlug, setCatSlug] = useState('');
  const [catNameEn, setCatNameEn] = useState('');
  const [catNameLocal, setCatNameLocal] = useState('');
  const [catCommissionPct, setCatCommissionPct] = useState('15');
  const [catSortOrder, setCatSortOrder] = useState('0');
  const [catActive, setCatActive] = useState(true);

  const [editingCategoryId, setEditingCategoryId] = useState<string | null>(null);
  const [editCatSlug, setEditCatSlug] = useState('');
  const [editCatNameEn, setEditCatNameEn] = useState('');
  const [editCatNameLocal, setEditCatNameLocal] = useState('');
  const [editCatCommissionPct, setEditCatCommissionPct] = useState('15');
  const [editCatSortOrder, setEditCatSortOrder] = useState('0');
  const [editCatActive, setEditCatActive] = useState(true);
  const categoryEditorRef = useRef<HTMLElement | null>(null);

  // Services state (Create + Filter + Edit)
  const [serviceFilterCategoryId, setServiceFilterCategoryId] = useState('');
  const [serviceFilterAreaId, setServiceFilterAreaId] = useState('');
  const [serviceSearchQuery, setServiceSearchQuery] = useState('');
  const [createServiceForm, setCreateServiceForm] = useState<ServiceTemplateFormState>(() =>
    createEmptyServiceForm(),
  );
  const [createBoundsError, setCreateBoundsError] = useState<string | null>(null);
  const createServicePanelRef = useRef<HTMLElement | null>(null);

  // Selected service drawer (Template Edit, Options, Checklists, Fallback Area Prices)
  const [selectedService, setSelectedService] = useState<ServiceDetail | null>(null);
  const [editServiceForm, setEditServiceForm] = useState<ServiceTemplateFormState>(() =>
    createEmptyServiceForm(),
  );
  const [editBoundsError, setEditBoundsError] = useState<string | null>(null);
  const [scrollToServiceTick, setScrollToServiceTick] = useState(0);
  const serviceEditorPanelRef = useRef<HTMLElement | null>(null);

  const [optName, setOptName] = useState('');
  const [optType, setOptType] = useState<'variant' | 'addon'>('addon');
  const [optPriceDelta, setOptPriceDelta] = useState('0');
  const [optDurationDelta, setOptDurationDelta] = useState('0');

  const [priceAreaId, setPriceAreaId] = useState('');
  const [priceBaseRupees, setPriceBaseRupees] = useState('');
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
      const [
        areaRows,
        rawCategoryRows,
        rawAdminServices,
        previewAreaServices,
        rateRows,
        bannerRows,
      ] = await Promise.all([
        runAuthenticated((client) => client.adminListAreas()),
        runAuthenticated((client) => client.request<Category[]>('/v1/admin/categories')),
        runAuthenticated((client) => client.request<ServiceSummary[]>('/v1/admin/services')),
        serviceFilterAreaId
          ? runAuthenticated((client) =>
              client.listServices({
                areaId: serviceFilterAreaId,
              }),
            )
          : Promise.resolve<ServiceSummary[]>([]),
        runAuthenticated((client) => client.listRateCardItems(rcFilterCatId || undefined)),
        runAuthenticated((client) => client.listBanners()),
      ]);

      const categoryRows = rawCategoryRows.map((c) => CategorySchema.parse(c));
      const areaPriceByServiceId = new Map(
        previewAreaServices.map((s) => [s.id, s.areaPricePaise ?? null]),
      );
      const serviceRows = rawAdminServices.map((s) => {
        const parsed = ServiceSummarySchema.parse(s);
        return serviceFilterAreaId
          ? {
              ...parsed,
              areaPricePaise: areaPriceByServiceId.get(parsed.id) ?? parsed.areaPricePaise ?? null,
            }
          : parsed;
      });

      setAreas(areaRows);
      setCategories(categoryRows);
      setServices(serviceRows);
      setRateCardItems(rateRows);
      setBanners(bannerRows);

      if (!pincodeAreaId && areaRows[0]) setPincodeAreaId(areaRows[0].id);
      if (!priceAreaId && areaRows[0]) setPriceAreaId(areaRows[0].id);
      if (!createServiceForm.categoryId && categoryRows[0]) {
        setCreateServiceForm((prev) =>
          prev.categoryId ? prev : { ...prev, categoryId: categoryRows[0]!.id },
        );
      }
      if (!rcCategoryId && categoryRows[0]) setRcCategoryId(categoryRows[0].id);
    } catch (err) {
      setErrorMessage(getErrorMessage(err, 'Failed to load areas and catalog data.'));
    } finally {
      setLoading(false);
    }
  }, [
    createServiceForm.categoryId,
    pincodeAreaId,
    priceAreaId,
    rcCategoryId,
    rcFilterCatId,
    runAuthenticated,
    serviceFilterAreaId,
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
  const editingCategory = useMemo(
    () => categories.find((c) => c.id === editingCategoryId) ?? null,
    [categories, editingCategoryId],
  );

  const serviceCountByCategoryId = useMemo(() => {
    const counts = new Map<string, number>();
    for (const srv of services) {
      counts.set(srv.categoryId, (counts.get(srv.categoryId) ?? 0) + 1);
    }
    return counts;
  }, [services]);

  const filteredServices = useMemo(() => {
    const q = serviceSearchQuery.trim().toLowerCase();
    return services.filter((srv) => {
      if (serviceFilterCategoryId && srv.categoryId !== serviceFilterCategoryId) {
        return false;
      }
      if (!q) {
        return true;
      }
      return (
        srv.nameEn.toLowerCase().includes(q) ||
        srv.slug.toLowerCase().includes(q) ||
        (srv.nameLocal ?? '').toLowerCase().includes(q)
      );
    });
  }, [serviceFilterCategoryId, serviceSearchQuery, services]);

  const groupedServiceSections = useMemo(() => {
    const sortedCategories = [...categories].sort((a, b) => a.sortOrder - b.sortOrder);
    const matchingCategories = serviceFilterCategoryId
      ? sortedCategories.filter((c) => c.id === serviceFilterCategoryId)
      : sortedCategories;

    const servicesByCat = new Map<string, ServiceSummary[]>();
    for (const srv of filteredServices) {
      const list = servicesByCat.get(srv.categoryId) ?? [];
      list.push(srv);
      servicesByCat.set(srv.categoryId, list);
    }

    const sections: Array<{ category: Category | null; items: ServiceSummary[] }> = [];
    const seenIds = new Set<string>();
    const hasSearch = serviceSearchQuery.trim().length > 0;

    for (const cat of matchingCategories) {
      const items = servicesByCat.get(cat.id) ?? [];
      seenIds.add(cat.id);
      if (hasSearch && items.length === 0) {
        continue;
      }
      sections.push({ category: cat, items });
    }

    const uncategorized = filteredServices.filter((s) => !seenIds.has(s.categoryId));
    if (uncategorized.length > 0) {
      sections.push({ category: null, items: uncategorized });
    }
    return sections;
  }, [categories, filteredServices, serviceFilterCategoryId, serviceSearchQuery]);

  useEffect(() => {
    if (!editingAreaId || scrollToEditorTick === 0) {
      return;
    }
    editorPanelRef.current?.scrollIntoView?.({ behavior: 'smooth', block: 'nearest' });
  }, [editingAreaId, scrollToEditorTick]);

  useEffect(() => {
    if (!selectedService || scrollToServiceTick === 0) {
      return;
    }
    serviceEditorPanelRef.current?.scrollIntoView?.({ behavior: 'smooth', block: 'nearest' });
  }, [selectedService, scrollToServiceTick]);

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

    const commission = percentInputToBps(catCommissionPct, 100, 'Commission');
    if (!commission.ok) {
      setErrorMessage(commission.error);
      onToast('error', commission.error);
      return;
    }

    const parsed = CreateCategoryBodySchema.safeParse({
      slug: catSlug,
      nameEn: catNameEn,
      nameLocal: catNameLocal.trim() || null,
      commissionBps: commission.value,
      sortOrder: Number(catSortOrder || 0),
      isActive: catActive,
    });
    if (!parsed.success) {
      const msg = parsed.error.issues[0]?.message ?? 'Invalid category input.';
      setErrorMessage(msg);
      onToast('error', msg);
      return;
    }

    setBusy(true);
    try {
      const created = await runAuthenticated((client) => client.adminCreateCategory(parsed.data));
      setCategories((prev) => [...prev, created]);
      setCatSlug('');
      setCatNameEn('');
      setCatNameLocal('');
      const msg = `Created category ${created.nameEn}.`;
      setSuccessMessage(msg);
      onToast('success', msg);
    } catch (err) {
      const msg = getErrorMessage(err, 'Failed to create category.');
      setErrorMessage(msg);
      onToast('error', msg);
    } finally {
      setBusy(false);
    }
  };

  const handleStartEditCategory = (cat: Category) => {
    setEditingCategoryId(cat.id);
    setEditCatSlug(cat.slug);
    setEditCatNameEn(cat.nameEn);
    setEditCatNameLocal(cat.nameLocal ?? '');
    setEditCatCommissionPct(bpsToPercentInput(cat.commissionBps));
    setEditCatSortOrder(String(cat.sortOrder));
    setEditCatActive(cat.isActive);
    setTimeout(() => {
      categoryEditorRef.current?.scrollIntoView?.({ behavior: 'smooth', block: 'nearest' });
    }, 0);
  };

  const handleUpdateCategory = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (!editingCategory) return;
    setErrorMessage(null);
    setSuccessMessage(null);

    const commission = percentInputToBps(editCatCommissionPct, 100, 'Commission');
    if (!commission.ok) {
      setErrorMessage(commission.error);
      onToast('error', commission.error);
      return;
    }

    const parsed = CreateCategoryBodySchema.partial().safeParse({
      slug: editCatSlug,
      nameEn: editCatNameEn,
      nameLocal: editCatNameLocal.trim() || null,
      commissionBps: commission.value,
      sortOrder: Number(editCatSortOrder || 0),
      isActive: editCatActive,
    });
    if (!parsed.success) {
      const msg = parsed.error.issues[0]?.message ?? 'Invalid category input.';
      setErrorMessage(msg);
      onToast('error', msg);
      return;
    }

    setBusy(true);
    try {
      const updatedRaw = await runAuthenticated((client) =>
        client.request<Category>(`/v1/admin/categories/${editingCategory.id}`, {
          method: 'PATCH',
          body: JSON.stringify(parsed.data),
        }),
      );
      const updated = CategorySchema.parse(updatedRaw);
      setCategories((prev) => prev.map((c) => (c.id === updated.id ? updated : c)));
      setEditingCategoryId(null);
      const msg = `Updated category ${updated.nameEn}.`;
      setSuccessMessage(msg);
      onToast('success', msg);
    } catch (err) {
      const msg = getErrorMessage(err, 'Failed to update category.');
      setErrorMessage(msg);
      onToast('error', msg);
    } finally {
      setBusy(false);
    }
  };

  const handleToggleCategoryActive = async (cat: Category) => {
    setErrorMessage(null);
    setSuccessMessage(null);
    setBusy(true);
    try {
      const updatedRaw = await runAuthenticated((client) =>
        client.request<Category>(`/v1/admin/categories/${cat.id}`, {
          method: 'PATCH',
          body: JSON.stringify({ isActive: !cat.isActive }),
        }),
      );
      const updated = CategorySchema.parse(updatedRaw);
      setCategories((prev) => prev.map((c) => (c.id === updated.id ? updated : c)));
      if (editingCategoryId === updated.id) {
        setEditCatActive(updated.isActive);
      }
      const msg = `${updated.nameEn} is now ${updated.isActive ? 'active' : 'inactive'}.`;
      setSuccessMessage(msg);
      onToast('success', msg);
    } catch (err) {
      const msg = getErrorMessage(err, 'Failed to update category status.');
      setErrorMessage(msg);
      onToast('error', msg);
    } finally {
      setBusy(false);
    }
  };

  const buildValidatedServicePayload = (
    form: ServiceTemplateFormState,
    setInlineBoundsError: (msg: string | null) => void,
  ) => {
    setInlineBoundsError(null);

    const gst = percentInputToBps(form.gstPercent, 50, 'GST');
    if (!gst.ok) {
      return { ok: false as const, error: gst.error };
    }

    const visiting = parseRupeesToPaise(form.visitingChargeRupees || '0', {
      required: true,
      label: 'Visiting charge (₹)',
    });
    if (!visiting.ok || visiting.value === null) {
      return {
        ok: false as const,
        error: visiting.ok ? 'Visiting charge is required.' : visiting.error,
      };
    }

    const bounds = parseServicePriceBounds(form.minPriceRupees, form.maxPriceRupees);
    if (!bounds.ok) {
      setInlineBoundsError(bounds.error);
      return { ok: false as const, error: bounds.error };
    }

    return {
      ok: true as const,
      payload: {
        categoryId: form.categoryId,
        slug: form.slug,
        nameEn: form.nameEn,
        nameLocal: form.nameLocal.trim() || null,
        description: form.description,
        inclusions: splitLines(form.inclusions),
        exclusions: splitLines(form.exclusions),
        faqs: [],
        durationMinutes: Number(form.durationMinutes || 60),
        gstRateBps: gst.value,
        visitingChargePaise: visiting.value,
        minPricePaise: bounds.minPricePaise,
        maxPricePaise: bounds.maxPricePaise,
        isActive: form.isActive,
      },
    };
  };

  const handleCreateService = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    setErrorMessage(null);
    setSuccessMessage(null);

    const built = buildValidatedServicePayload(createServiceForm, setCreateBoundsError);
    if (!built.ok) {
      setErrorMessage(built.error);
      onToast('error', built.error);
      return;
    }

    const parsed = CreateServiceBodySchema.safeParse(built.payload);
    if (!parsed.success) {
      const msg = parsed.error.issues[0]?.message ?? 'Invalid service template input.';
      setErrorMessage(msg);
      onToast('error', msg);
      return;
    }

    setBusy(true);
    try {
      const created = await runAuthenticated((client) => client.adminCreateService(parsed.data));
      setServices((prev) => [created, ...prev]);
      setSelectedService(created);
      setEditServiceForm(serviceDetailToFormState(created));
      setEditBoundsError(null);
      setCreateServiceForm(createEmptyServiceForm(created.categoryId));
      setCreateBoundsError(null);
      const msg = `Created service template ${created.nameEn}.`;
      setSuccessMessage(msg);
      onToast('success', msg);
    } catch (err) {
      const msg = getErrorMessage(err, 'Failed to create service template.');
      setErrorMessage(msg);
      onToast('error', msg);
    } finally {
      setBusy(false);
    }
  };

  const handleOpenServiceDetail = async (serviceId: string) => {
    setErrorMessage(null);
    setEditBoundsError(null);
    setBusy(true);
    try {
      const detail = await runAuthenticated((client) =>
        client.getServiceDetail(serviceId, serviceFilterAreaId || undefined),
      );
      setSelectedService(detail);
      setEditServiceForm(serviceDetailToFormState(detail));
      setScrollToServiceTick((t) => t + 1);
    } catch (err) {
      const msg = getErrorMessage(err, 'Failed to load service template details.');
      setErrorMessage(msg);
      onToast('error', msg);
    } finally {
      setBusy(false);
    }
  };

  const handleUpdateService = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (!selectedService) return;
    setErrorMessage(null);
    setSuccessMessage(null);

    const built = buildValidatedServicePayload(editServiceForm, setEditBoundsError);
    if (!built.ok) {
      setErrorMessage(built.error);
      onToast('error', built.error);
      return;
    }

    const parsed = UpdateServiceBodySchema.safeParse(built.payload);
    if (!parsed.success) {
      const msg = parsed.error.issues[0]?.message ?? 'Invalid service template input.';
      setErrorMessage(msg);
      onToast('error', msg);
      return;
    }

    setBusy(true);
    try {
      const updatedRaw = await runAuthenticated((client) =>
        client.request<ServiceDetail>(`/v1/admin/services/${selectedService.id}`, {
          method: 'PATCH',
          body: JSON.stringify(parsed.data),
        }),
      );
      const updated = ServiceDetailSchema.parse(updatedRaw);
      const mergedDetail: ServiceDetail = {
        ...updated,
        areaPricePaise: selectedService.areaPricePaise ?? updated.areaPricePaise ?? null,
      };
      setSelectedService(mergedDetail);
      setEditServiceForm(serviceDetailToFormState(mergedDetail));
      setServices((prev) =>
        prev.map((srv) =>
          srv.id === mergedDetail.id
            ? {
                ...srv,
                categoryId: mergedDetail.categoryId,
                slug: mergedDetail.slug,
                nameEn: mergedDetail.nameEn,
                nameLocal: mergedDetail.nameLocal,
                description: mergedDetail.description,
                durationMinutes: mergedDetail.durationMinutes,
                gstRateBps: mergedDetail.gstRateBps,
                visitingChargePaise: mergedDetail.visitingChargePaise,
                minPricePaise: mergedDetail.minPricePaise,
                maxPricePaise: mergedDetail.maxPricePaise,
                isActive: mergedDetail.isActive,
              }
            : srv,
        ),
      );
      const msg = `Saved service template ${mergedDetail.nameEn}.`;
      setSuccessMessage(msg);
      onToast('success', msg);
    } catch (err) {
      const msg = getErrorMessage(err, 'Failed to update service template.');
      setErrorMessage(msg);
      onToast('error', msg);
    } finally {
      setBusy(false);
    }
  };

  const handleToggleServiceActive = async (srv: ServiceSummary) => {
    setErrorMessage(null);
    setSuccessMessage(null);
    setBusy(true);
    try {
      const updatedRaw = await runAuthenticated((client) =>
        client.request<ServiceDetail>(`/v1/admin/services/${srv.id}`, {
          method: 'PATCH',
          body: JSON.stringify({ isActive: !srv.isActive }),
        }),
      );
      const updated = ServiceDetailSchema.parse(updatedRaw);
      setServices((prev) =>
        prev.map((item) =>
          item.id === updated.id ? { ...item, isActive: updated.isActive } : item,
        ),
      );
      if (selectedService?.id === updated.id) {
        setSelectedService((prev) => (prev ? { ...prev, isActive: updated.isActive } : null));
        setEditServiceForm((prev) => ({ ...prev, isActive: updated.isActive }));
      }
      const msg = `${updated.nameEn} is now ${updated.isActive ? 'active' : 'inactive'}.`;
      setSuccessMessage(msg);
      onToast('success', msg);
    } catch (err) {
      const msg = getErrorMessage(err, 'Failed to update service template status.');
      setErrorMessage(msg);
      onToast('error', msg);
    } finally {
      setBusy(false);
    }
  };

  const handleQuickAddServiceInCategory = (categoryId: string) => {
    setCreateServiceForm((prev) => ({ ...prev, categoryId }));
    setCreateBoundsError(null);
    createServicePanelRef.current?.scrollIntoView?.({ behavior: 'smooth', block: 'start' });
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

    const parsedRupees = parseRupeesToPaise(priceBaseRupees, {
      required: true,
      label: 'Fallback base price (₹)',
    });
    if (!parsedRupees.ok || parsedRupees.value === null) {
      const msg = parsedRupees.ok ? 'Fallback base price (₹) is required.' : parsedRupees.error;
      setErrorMessage(msg);
      onToast('error', msg);
      return;
    }

    const parsed = UpsertServicePriceBodySchema.safeParse({
      serviceId: selectedService.id,
      areaId: priceAreaId,
      basePricePaise: parsedRupees.value,
      isActive: priceActive,
    });
    if (!parsed.success) {
      const msg = parsed.error.issues[0]?.message ?? 'Invalid fallback area price input.';
      setErrorMessage(msg);
      onToast('error', msg);
      return;
    }

    setBusy(true);
    try {
      const saved = await runAuthenticated((client) => client.adminUpsertServicePrice(parsed.data));
      const msg = `Saved fallback area price ${formatPaise(saved.basePricePaise)} for ${areaNameById.get(saved.areaId) ?? saved.areaId}.`;
      setSuccessMessage(msg);
      onToast('success', msg);
      setPriceBaseRupees('');
    } catch (err) {
      const msg = getErrorMessage(err, 'Failed to save fallback area price.');
      setErrorMessage(msg);
      onToast('error', msg);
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

  const isInitialLoading =
    loading && areas.length === 0 && categories.length === 0 && services.length === 0;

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
          Service Templates ({services.length})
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

      {activeTab !== 'areas' && (
        <div className="catalog-model-banner" role="note">
          <div>
            <strong>Catalog Model · Admin Templates &amp; Partner Pricing</strong>
            <p className="muted">
              Admin defines Categories and Service Templates (with optional Min/Max ₹ price
              guardrails). Partners select services they offer and set their own prices within your
              guardrails. Area Base Prices are optional fallbacks only.
            </p>
          </div>
        </div>
      )}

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

      {isInitialLoading && (
        <section className="panel skeleton-stack" aria-label="Loading catalog data">
          <div className="skeleton skeleton-line skeleton-title" />
          <div className="skeleton-grid">
            <div className="skeleton skeleton-card" />
            <div className="skeleton skeleton-card" />
          </div>
          <div className="skeleton skeleton-line" />
          <div className="skeleton skeleton-line skeleton-short" />
        </section>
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
            <p className="subtitle">
              Top-level marketplace categories with platform commission percentage and display
              order.
            </p>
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
                  <label htmlFor="cat-commission">Commission (%)</label>
                  <input
                    id="cat-commission"
                    type="number"
                    min={0}
                    max={100}
                    step="0.5"
                    placeholder="15"
                    value={catCommissionPct}
                    onChange={(e) => setCatCommissionPct(e.target.value)}
                  />
                  <span className="field-hint">
                    Platform fee retained per completed booking (e.g. 15 = 15%).
                  </span>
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
                  {busy ? 'Saving...' : 'Create Category'}
                </button>
              </div>
            </form>
          </section>

          <section className="panel">
            <div className="panel-header">
              <div>
                <h3>Categories</h3>
                <p className="muted">
                  Manage category visibility, commission rates, and jump directly to their service
                  templates.
                </p>
              </div>
              <button
                type="button"
                className="btn-secondary btn-sm"
                onClick={() => void loadAll()}
                disabled={loading}
              >
                {loading ? 'Refreshing...' : 'Refresh'}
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
                      <th>Commission %</th>
                      <th>Sort</th>
                      <th>Templates</th>
                      <th>Status</th>
                      <th>Actions</th>
                    </tr>
                  </thead>
                  <tbody>
                    {categories.map((cat) => (
                      <tr
                        key={cat.id}
                        className={editingCategoryId === cat.id ? 'row-selected' : undefined}
                      >
                        <td>
                          <code className="action-code">{cat.slug}</code>
                        </td>
                        <td>
                          <strong>{cat.nameEn}</strong>
                        </td>
                        <td>{cat.nameLocal ?? '—'}</td>
                        <td>{(cat.commissionBps / 100).toFixed(2)}%</td>
                        <td>{cat.sortOrder}</td>
                        <td>{serviceCountByCategoryId.get(cat.id) ?? 0}</td>
                        <td>
                          <span className={`status-pill ${cat.isActive ? 'active' : 'suspended'}`}>
                            {cat.isActive ? 'active' : 'inactive'}
                          </span>
                        </td>
                        <td>
                          <div className="inline-actions">
                            <button
                              type="button"
                              className="btn-secondary btn-sm"
                              disabled={busy}
                              onClick={() => handleStartEditCategory(cat)}
                            >
                              Edit
                            </button>
                            <button
                              type="button"
                              className="btn-secondary btn-sm"
                              disabled={busy}
                              onClick={() => void handleToggleCategoryActive(cat)}
                            >
                              {cat.isActive ? 'Deactivate' : 'Activate'}
                            </button>
                            <button
                              type="button"
                              className="btn-ghost btn-sm"
                              onClick={() => {
                                setServiceFilterCategoryId(cat.id);
                                setActiveTab('services');
                              }}
                            >
                              Templates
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

          {editingCategory && (
            <section ref={categoryEditorRef} className="panel">
              <div className="panel-header">
                <div>
                  <h3>Edit Category: {editingCategory.nameEn}</h3>
                  <p className="muted mono">{editingCategory.id}</p>
                </div>
                <button
                  type="button"
                  className="btn-ghost btn-sm"
                  onClick={() => setEditingCategoryId(null)}
                >
                  Close
                </button>
              </div>
              <form
                className="stack-form"
                onSubmit={(e) => void handleUpdateCategory(e)}
                noValidate
              >
                <div className="form-row">
                  <div className="field">
                    <label htmlFor="edit-cat-slug">Slug</label>
                    <input
                      id="edit-cat-slug"
                      type="text"
                      value={editCatSlug}
                      onChange={(e) => setEditCatSlug(e.target.value)}
                      required
                    />
                  </div>
                  <div className="field">
                    <label htmlFor="edit-cat-name-en">Name (English)</label>
                    <input
                      id="edit-cat-name-en"
                      type="text"
                      value={editCatNameEn}
                      onChange={(e) => setEditCatNameEn(e.target.value)}
                      required
                    />
                  </div>
                  <div className="field">
                    <label htmlFor="edit-cat-name-local">Local Name (optional)</label>
                    <input
                      id="edit-cat-name-local"
                      type="text"
                      value={editCatNameLocal}
                      onChange={(e) => setEditCatNameLocal(e.target.value)}
                    />
                  </div>
                </div>
                <div className="form-row">
                  <div className="field">
                    <label htmlFor="edit-cat-commission">Commission (%)</label>
                    <input
                      id="edit-cat-commission"
                      type="number"
                      min={0}
                      max={100}
                      step="0.5"
                      value={editCatCommissionPct}
                      onChange={(e) => setEditCatCommissionPct(e.target.value)}
                    />
                  </div>
                  <div className="field">
                    <label htmlFor="edit-cat-sort">Sort Order</label>
                    <input
                      id="edit-cat-sort"
                      type="number"
                      value={editCatSortOrder}
                      onChange={(e) => setEditCatSortOrder(e.target.value)}
                    />
                  </div>
                </div>
                <label className="checkbox-item">
                  <input
                    type="checkbox"
                    checked={editCatActive}
                    onChange={(e) => setEditCatActive(e.target.checked)}
                  />
                  <span>Category active</span>
                </label>
                <div className="inline-actions">
                  <button type="submit" className="btn-primary btn-sm" disabled={busy}>
                    {busy ? 'Saving...' : 'Save Category Changes'}
                  </button>
                  <button
                    type="button"
                    className="btn-ghost btn-sm"
                    onClick={() => setEditingCategoryId(null)}
                  >
                    Cancel
                  </button>
                </div>
              </form>
            </section>
          )}
        </div>
      )}

      {activeTab === 'services' && (
        <div className="page-stack">
          <section ref={createServicePanelRef} className="panel">
            <h3>Create Service Template</h3>
            <p className="subtitle">
              Define standardized service scope, duration, GST, visiting charge, and optional
              Min/Max ₹ price guardrails. Partners set their own rates within these bounds.
            </p>
            <form className="stack-form" onSubmit={(e) => void handleCreateService(e)} noValidate>
              <ServiceTemplateFields
                idPrefix="srv"
                form={createServiceForm}
                categories={categories}
                boundsError={createBoundsError}
                onChange={(next) => {
                  setCreateServiceForm(next);
                  setCreateBoundsError(null);
                }}
              />
              <div className="form-actions">
                <button type="submit" className="btn-primary" disabled={busy}>
                  {busy ? 'Creating...' : 'Create Service Template'}
                </button>
              </div>
            </form>
          </section>

          <section className="panel">
            <div className="panel-header">
              <div>
                <h3>Defined Admin Service Templates</h3>
                <p className="muted">
                  Organized by Category. Click Edit &amp; Configure to update template fields,
                  guardrails, options, checklists, or optional area fallback pricing.
                </p>
              </div>
              <button
                type="button"
                className="btn-secondary btn-sm"
                onClick={() => void loadAll()}
                disabled={loading}
              >
                {loading ? 'Refreshing...' : 'Refresh'}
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
                <label htmlFor="srv-filter-search">Search Templates</label>
                <input
                  id="srv-filter-search"
                  type="text"
                  placeholder="Name or slug..."
                  value={serviceSearchQuery}
                  onChange={(e) => setServiceSearchQuery(e.target.value)}
                />
              </div>
              <div className="field">
                <label htmlFor="srv-filter-area">Preview Fallback Area Price (Optional)</label>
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

            {groupedServiceSections.length === 0 ? (
              <p className="muted">No service templates match the current filter.</p>
            ) : (
              <div className="page-stack">
                {groupedServiceSections.map(({ category, items }) => (
                  <div key={category?.id ?? 'uncategorized'} className="category-group-card">
                    <div className="category-group-header">
                      <div className="category-group-title">
                        <h4>{category ? category.nameEn : 'Uncategorized Templates'}</h4>
                        {category && (
                          <div className="badge-row">
                            <code className="action-code">{category.slug}</code>
                            <span className="role-badge">
                              {(category.commissionBps / 100).toFixed(1)}% commission
                            </span>
                            <span
                              className={`status-pill ${category.isActive ? 'active' : 'suspended'}`}
                            >
                              {category.isActive ? 'active' : 'inactive'}
                            </span>
                          </div>
                        )}
                      </div>
                      <div className="inline-actions">
                        <span className="muted">
                          {items.length} {items.length === 1 ? 'template' : 'templates'}
                        </span>
                        {category && (
                          <button
                            type="button"
                            className="btn-secondary btn-sm"
                            onClick={() => handleQuickAddServiceInCategory(category.id)}
                          >
                            + Add Template
                          </button>
                        )}
                      </div>
                    </div>

                    {items.length === 0 ? (
                      <p className="muted">
                        No service templates defined in {category?.nameEn ?? 'this category'} yet.
                      </p>
                    ) : (
                      <div className="table-wrap">
                        <table className="data-table">
                          <thead>
                            <tr>
                              <th>Service Template</th>
                              <th>Duration &amp; GST</th>
                              <th>Visiting Charge</th>
                              <th>Price Guardrails (₹)</th>
                              {serviceFilterAreaId && <th>Fallback Area Price</th>}
                              <th>Status</th>
                              <th>Actions</th>
                            </tr>
                          </thead>
                          <tbody>
                            {items.map((srv) => (
                              <tr
                                key={srv.id}
                                className={
                                  selectedService?.id === srv.id ? 'row-selected' : undefined
                                }
                              >
                                <td>
                                  <div className="target-cell">
                                    <strong>{srv.nameEn}</strong>
                                    {srv.nameLocal && (
                                      <span className="muted">{srv.nameLocal}</span>
                                    )}
                                    <code className="action-code">{srv.slug}</code>
                                  </div>
                                </td>
                                <td className="nowrap">
                                  {srv.durationMinutes}m · {(srv.gstRateBps / 100).toFixed(1)}% GST
                                </td>
                                <td className="nowrap">{formatPaise(srv.visitingChargePaise)}</td>
                                <td>
                                  <div className="target-cell">
                                    <span className="guardrail-pill">
                                      {formatPriceGuardrails(srv.minPricePaise, srv.maxPricePaise)}
                                    </span>
                                    {(srv.activeProvidersCount !== undefined ||
                                      srv.minPartnerPricePaise !== undefined) && (
                                      <span className="muted">
                                        {srv.activeProvidersCount ?? 0} partner(s)
                                        {srv.minPartnerPricePaise !== null &&
                                        srv.minPartnerPricePaise !== undefined
                                          ? ` · from ${formatPaise(srv.minPartnerPricePaise)}`
                                          : ''}
                                      </span>
                                    )}
                                  </div>
                                </td>
                                {serviceFilterAreaId && (
                                  <td className="nowrap">
                                    {srv.areaPricePaise !== null && srv.areaPricePaise !== undefined
                                      ? formatPaise(srv.areaPricePaise)
                                      : '—'}
                                  </td>
                                )}
                                <td>
                                  <span
                                    className={`status-pill ${srv.isActive ? 'active' : 'suspended'}`}
                                  >
                                    {srv.isActive ? 'active' : 'inactive'}
                                  </span>
                                </td>
                                <td>
                                  <div className="inline-actions">
                                    <button
                                      type="button"
                                      className="btn-secondary btn-sm"
                                      disabled={busy}
                                      onClick={() => void handleOpenServiceDetail(srv.id)}
                                    >
                                      Edit &amp; Configure
                                    </button>
                                    <button
                                      type="button"
                                      className="btn-ghost btn-sm"
                                      disabled={busy}
                                      onClick={() => void handleToggleServiceActive(srv)}
                                    >
                                      {srv.isActive ? 'Deactivate' : 'Activate'}
                                    </button>
                                  </div>
                                </td>
                              </tr>
                            ))}
                          </tbody>
                        </table>
                      </div>
                    )}
                  </div>
                ))}
              </div>
            )}
          </section>

          {selectedService && (
            <section ref={serviceEditorPanelRef} className="panel">
              <div className="panel-header">
                <div>
                  <h3>Edit &amp; Configure Template · {selectedService.nameEn}</h3>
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

              <div className="subpanel stack-form">
                <h4>Template Details &amp; Price Guardrails</h4>
                <form
                  className="stack-form"
                  onSubmit={(e) => void handleUpdateService(e)}
                  noValidate
                >
                  <ServiceTemplateFields
                    idPrefix="edit-srv"
                    form={editServiceForm}
                    categories={categories}
                    boundsError={editBoundsError}
                    onChange={(next) => {
                      setEditServiceForm(next);
                      setEditBoundsError(null);
                    }}
                  />
                  <div className="inline-actions">
                    <button type="submit" className="btn-primary btn-sm" disabled={busy}>
                      {busy ? 'Saving...' : 'Save Service Template'}
                    </button>
                    <button
                      type="button"
                      className="btn-ghost btn-sm"
                      onClick={() => {
                        setEditServiceForm(serviceDetailToFormState(selectedService));
                        setEditBoundsError(null);
                      }}
                    >
                      Reset Changes
                    </button>
                  </div>
                </form>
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
                      {busy ? 'Adding...' : 'Add Option'}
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
                      {busy ? 'Saving...' : 'Save Checklist'}
                    </button>
                  </form>
                </div>

                <div className="subpanel stack-form">
                  <div className="section-heading-row">
                    <h4>Fallback / Base Area Prices (Optional)</h4>
                    <span className="optional-badge">Optional Fallback</span>
                  </div>
                  <p className="muted">
                    Partners set their own prices within your Min/Max guardrails. Only configure an
                    Area Base Price when you need a city-level fallback price without partner custom
                    pricing.
                  </p>
                  <form
                    className="stack-form"
                    onSubmit={(e) => void handleUpsertPrice(e)}
                    noValidate
                  >
                    <div className="form-row">
                      <div className="field">
                        <label htmlFor="price-area">Service Area</label>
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
                        <label htmlFor="price-rupees">Fallback Base Price (₹)</label>
                        <input
                          id="price-rupees"
                          type="number"
                          min={0}
                          step="1"
                          placeholder="499"
                          value={priceBaseRupees}
                          onChange={(e) => setPriceBaseRupees(e.target.value)}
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
                      <span>Fallback area price active</span>
                    </label>
                    <button type="submit" className="btn-secondary btn-sm" disabled={busy}>
                      {busy ? 'Saving...' : 'Save Fallback Area Price'}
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
