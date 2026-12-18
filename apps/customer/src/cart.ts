import { AvailableProviderSummary, ServiceDetail, ServiceDetailSchema } from '@pariseva/shared';

export interface CartItem {
  service: ServiceDetail;
  quantity: number;
  selectedOptionIds: string[];
  addedAt: string;
}

export interface ConfirmedTimeslot {
  addressId: string;
  areaId: string;
  categoryId: string;
  slotDate: string;
  slotStart: string;
  slotEnd: string;
}

export interface CustomerCartState {
  areaId: string | null;
  categoryId: string | null;
  items: CartItem[];
  confirmedSlot: ConfirmedTimeslot | null;
}

export interface AddToCartInput {
  service: ServiceDetail;
  quantity?: number;
  selectedOptionIds: readonly string[];
  areaId?: string | null;
  addedAt?: string;
}

export type AddToCartResult =
  | { ok: true; cart: CustomerCartState }
  | { ok: false; reason: 'category_mismatch'; cart: CustomerCartState };

export interface CartCheckoutPricingSummary {
  subtotalPaise: number;
  visitingChargePaise: number;
  gstPaise: number;
  totalPaise: number;
}

export type ProviderPricingContext = Pick<
  AvailableProviderSummary,
  'estimatedSubtotalPaise' | 'serviceOfferings'
>;

const SINGLE_SERVICE_QUANTITY = 1;

/**
 * Normalizes option IDs to a deduplicated, deterministic sorted list.
 */
export function normalizeCartOptionIds(optionIds: readonly string[]): string[] {
  return [...new Set(optionIds)].sort();
}

/**
 * Builds a deterministic key for a cart line item combining service ID and selected options.
 */
export function getCartItemKey(serviceId: string, selectedOptionIds: readonly string[]): string {
  return `${serviceId}::${normalizeCartOptionIds(selectedOptionIds).join(',')}`;
}

function matchesCartItem(item: CartItem, itemKey: string): boolean {
  if (getCartItemKey(item.service.id, item.selectedOptionIds) === itemKey) {
    return true;
  }
  return !itemKey.includes('::') && item.service.id === itemKey;
}

/**
 * Returns a fresh empty cart state.
 */
export function clearCartState(): CustomerCartState {
  return {
    areaId: null,
    categoryId: null,
    items: [],
    confirmedSlot: null,
  };
}

/**
 * Checks whether a service ID is currently present in the cart.
 */
export function isServiceInCart(cart: CustomerCartState, serviceId: string): boolean {
  return cart.items.some((item) => item.service.id === serviceId);
}

/**
 * Adds a single service item (quantity = 1) to the cart idempotently, enforcing one category per booking.
 */
export function addItemToCart(cart: CustomerCartState, input: AddToCartInput): AddToCartResult {
  if (cart.items.length > 0 && cart.categoryId && cart.categoryId !== input.service.categoryId) {
    return {
      ok: false,
      reason: 'category_mismatch',
      cart,
    };
  }

  const normalizedOptions = normalizeCartOptionIds(input.selectedOptionIds);
  const targetKey = getCartItemKey(input.service.id, normalizedOptions);

  let matched = false;
  const nextItems = cart.items.map((item) => {
    if (getCartItemKey(item.service.id, item.selectedOptionIds) !== targetKey) {
      return item;
    }
    matched = true;
    return {
      ...item,
      service: input.service,
      quantity: SINGLE_SERVICE_QUANTITY,
    };
  });

  if (!matched) {
    nextItems.push({
      service: input.service,
      quantity: SINGLE_SERVICE_QUANTITY,
      selectedOptionIds: normalizedOptions,
      addedAt: input.addedAt ?? new Date().toISOString(),
    });
  }

  const nextAreaId = input.areaId !== undefined ? input.areaId : cart.areaId;
  const keepConfirmedSlot =
    cart.confirmedSlot !== null &&
    cart.confirmedSlot.categoryId === input.service.categoryId &&
    (!nextAreaId || cart.confirmedSlot.areaId === nextAreaId);

  return {
    ok: true,
    cart: {
      areaId: nextAreaId,
      categoryId: input.service.categoryId,
      items: nextItems,
      confirmedSlot: keepConfirmedSlot ? cart.confirmedSlot : null,
    },
  };
}

/**
 * Replaces the cart with a single service item (quantity = 1) from a newly selected category.
 */
export function replaceCartWithItem(input: AddToCartInput): CustomerCartState {
  return {
    areaId: input.areaId ?? null,
    categoryId: input.service.categoryId,
    items: [
      {
        service: input.service,
        quantity: SINGLE_SERVICE_QUANTITY,
        selectedOptionIds: normalizeCartOptionIds(input.selectedOptionIds),
        addedAt: input.addedAt ?? new Date().toISOString(),
      },
    ],
    confirmedSlot: null,
  };
}

/**
 * Keeps an existing cart item at quantity = 1 or removes it when nextQuantity <= 0.
 */
export function updateCartItemQuantity(
  cart: CustomerCartState,
  itemKey: string,
  nextQuantity: number,
): CustomerCartState {
  if (!Number.isFinite(nextQuantity) || nextQuantity <= 0) {
    return removeCartItem(cart, itemKey);
  }
  const nextItems = cart.items.map((item) =>
    matchesCartItem(item, itemKey) ? { ...item, quantity: SINGLE_SERVICE_QUANTITY } : item,
  );
  return {
    ...cart,
    items: nextItems,
  };
}

/**
 * Removes an item from the cart by item key or service ID and resets metadata when empty.
 */
export function removeCartItem(cart: CustomerCartState, itemKey: string): CustomerCartState {
  const nextItems = cart.items.filter((item) => !matchesCartItem(item, itemKey));
  if (nextItems.length === 0) {
    return clearCartState();
  }
  return {
    ...cart,
    items: nextItems,
  };
}

/**
 * Removes all entries for a given service ID from the cart.
 */
export function removeServiceFromCart(
  cart: CustomerCartState,
  serviceId: string,
): CustomerCartState {
  return removeCartItem(cart, serviceId);
}

/**
 * Sets or clears the confirmed address and timeslot on the cart.
 */
export function setCartConfirmedSlot(
  cart: CustomerCartState,
  slot: ConfirmedTimeslot | null,
): CustomerCartState {
  if (slot === null) {
    return {
      ...cart,
      confirmedSlot: null,
    };
  }
  if (cart.items.length === 0) {
    return cart;
  }
  if (cart.categoryId && slot.categoryId !== cart.categoryId) {
    return cart;
  }
  return {
    ...cart,
    areaId: slot.areaId,
    confirmedSlot: slot,
  };
}

/**
 * Updates cached ServiceDetail objects on cart items after refreshing area-specific pricing.
 */
export function updateCartItemsAreaPricing(
  cart: CustomerCartState,
  detailsByServiceId: ReadonlyMap<string, ServiceDetail>,
  areaId: string,
): CustomerCartState {
  if (cart.items.length === 0) {
    return cart;
  }
  const nextItems = cart.items.map((item) => {
    const refreshed = detailsByServiceId.get(item.service.id);
    return refreshed ? { ...item, service: refreshed, quantity: SINGLE_SERVICE_QUANTITY } : item;
  });
  const keepSlot =
    cart.confirmedSlot !== null && cart.confirmedSlot.areaId === areaId ? cart.confirmedSlot : null;
  return {
    ...cart,
    areaId,
    items: nextItems,
    confirmedSlot: keepSlot,
  };
}

/**
 * Returns total selected service count in the cart (1 per service item).
 */
export function getCartItemCount(cart: CustomerCartState): number {
  return cart.items.length;
}

function getCartItemOptionDeltaPaise(
  item: Pick<CartItem, 'service' | 'selectedOptionIds'>,
): number {
  const selectedSet = new Set(item.selectedOptionIds);
  return item.service.options.reduce(
    (sum, opt) => (selectedSet.has(opt.id) ? sum + opt.priceDeltaPaise : sum),
    0,
  );
}

/**
 * Calculates single-service price in whole paise including selected options and optional partner base override.
 */
export function calculateCartItemUnitPaise(
  item: Pick<CartItem, 'service' | 'selectedOptionIds'>,
  customBasePricePaise?: number | null,
): number {
  const fallbackBase =
    item.service.areaPricePaise ??
    item.service.minPartnerPricePaise ??
    item.service.minPricePaise ??
    0;
  const basePrice = Math.max(0, customBasePricePaise ?? fallbackBase);
  const optionDelta = getCartItemOptionDeltaPaise(item);
  return Math.max(0, basePrice + optionDelta);
}

/**
 * Resolves per-item prices for a cart, applying a selected partner's custom offerings when present.
 */
export function resolveCartLinePaiseList(
  cart: CustomerCartState,
  selectedProvider?: ProviderPricingContext | null,
): number[] {
  const offerings = selectedProvider?.serviceOfferings;
  if (offerings && offerings.length > 0) {
    const byServiceId = new Map(offerings.map((o) => [o.serviceId, o.customPricePaise]));
    return cart.items.map((item) =>
      calculateCartItemUnitPaise(item, byServiceId.get(item.service.id) ?? null),
    );
  }

  if (
    selectedProvider &&
    typeof selectedProvider.estimatedSubtotalPaise === 'number' &&
    Number.isFinite(selectedProvider.estimatedSubtotalPaise) &&
    cart.items.length > 0
  ) {
    const standardLines = cart.items.map((item) => calculateCartItemUnitPaise(item));
    const totalOptionDelta = cart.items.reduce(
      (sum, item) => sum + getCartItemOptionDeltaPaise(item),
      0,
    );
    const targetSubtotal = Math.max(
      0,
      Math.round(selectedProvider.estimatedSubtotalPaise) + totalOptionDelta,
    );

    if (cart.items.length === 1) {
      return [targetSubtotal];
    }

    const standardTotal = standardLines.reduce((sum, val) => sum + val, 0);
    let allocated = 0;
    return cart.items.map((_, index) => {
      if (index === cart.items.length - 1) {
        return Math.max(0, targetSubtotal - allocated);
      }
      const share =
        standardTotal > 0 ? standardLines[index]! / standardTotal : 1 / cart.items.length;
      const value = Math.round(targetSubtotal * share);
      allocated += value;
      return value;
    });
  }

  return cart.items.map((item) => calculateCartItemUnitPaise(item));
}

/**
 * Calculates the pre-tax, pre-discount subtotal across all cart items in whole paise.
 */
export function calculateCartSubtotalPaise(
  cart: CustomerCartState,
  selectedProvider?: ProviderPricingContext | null,
): number {
  return resolveCartLinePaiseList(cart, selectedProvider).reduce((sum, line) => sum + line, 0);
}

/**
 * Checks whether the cart has a valid confirmed timeslot matching its current category and items.
 */
export function isConfirmedSlotValid(cart: CustomerCartState): boolean {
  if (cart.items.length === 0 || !cart.confirmedSlot || !cart.categoryId) {
    return false;
  }
  return (
    cart.confirmedSlot.categoryId === cart.categoryId &&
    cart.confirmedSlot.addressId.length > 0 &&
    cart.confirmedSlot.areaId.length > 0 &&
    /^\d{4}-\d{2}-\d{2}$/.test(cart.confirmedSlot.slotDate) &&
    /^\d{2}:\d{2}$/.test(cart.confirmedSlot.slotStart) &&
    /^\d{2}:\d{2}$/.test(cart.confirmedSlot.slotEnd)
  );
}

/**
 * Computes multi-item cart checkout pricing matching backend booking totals, with optional partner pricing.
 */
export function calculateCartCheckoutPricing(
  cart: CustomerCartState,
  selectedProvider?: ProviderPricingContext | null,
): CartCheckoutPricingSummary {
  const lineTotals = resolveCartLinePaiseList(cart, selectedProvider);
  const subtotalPaise = lineTotals.reduce((sum, line) => sum + line, 0);
  const visitingChargePaise = cart.items.reduce(
    (max, item) => Math.max(max, Math.max(0, Math.round(item.service.visitingChargePaise))),
    0,
  );

  const gstPaise = cart.items.reduce((sum, item, idx) => {
    const lineTotal = lineTotals[idx] ?? 0;
    const proportion = subtotalPaise > 0 ? lineTotal / subtotalPaise : 0;
    const taxableShare = Math.round((subtotalPaise + visitingChargePaise) * proportion);
    return sum + Math.round((taxableShare * item.service.gstRateBps) / 10000);
  }, 0);

  const totalPaise = subtotalPaise + visitingChargePaise + gstPaise;

  return {
    subtotalPaise,
    visitingChargePaise,
    gstPaise,
    totalPaise,
  };
}

function parseConfirmedSlot(raw: unknown): ConfirmedTimeslot | null {
  if (!raw || typeof raw !== 'object') {
    return null;
  }
  const candidate = raw as Record<string, unknown>;
  if (
    typeof candidate.addressId !== 'string' ||
    typeof candidate.areaId !== 'string' ||
    typeof candidate.categoryId !== 'string' ||
    typeof candidate.slotDate !== 'string' ||
    typeof candidate.slotStart !== 'string' ||
    typeof candidate.slotEnd !== 'string'
  ) {
    return null;
  }
  return {
    addressId: candidate.addressId,
    areaId: candidate.areaId,
    categoryId: candidate.categoryId,
    slotDate: candidate.slotDate,
    slotStart: candidate.slotStart,
    slotEnd: candidate.slotEnd,
  };
}

/**
 * Parses and validates serialized cart JSON into a safe CustomerCartState with quantity normalized to 1.
 */
export function parseStoredCartJson(raw: string | null): CustomerCartState {
  if (!raw) {
    return clearCartState();
  }
  try {
    const parsed: unknown = JSON.parse(raw);
    if (!parsed || typeof parsed !== 'object') {
      return clearCartState();
    }
    const record = parsed as Record<string, unknown>;
    const rawItems = Array.isArray(record.items) ? record.items : [];
    const items: CartItem[] = [];

    for (const rawItem of rawItems) {
      if (!rawItem || typeof rawItem !== 'object') {
        continue;
      }
      const itemObj = rawItem as Record<string, unknown>;
      const serviceCheck = ServiceDetailSchema.safeParse(itemObj.service);
      if (!serviceCheck.success) {
        continue;
      }
      const selectedOptionIds = Array.isArray(itemObj.selectedOptionIds)
        ? itemObj.selectedOptionIds.filter((id): id is string => typeof id === 'string')
        : [];
      const addedAt =
        typeof itemObj.addedAt === 'string' && itemObj.addedAt.length > 0
          ? itemObj.addedAt
          : new Date().toISOString();

      items.push({
        service: serviceCheck.data,
        quantity: SINGLE_SERVICE_QUANTITY,
        selectedOptionIds: normalizeCartOptionIds(selectedOptionIds),
        addedAt,
      });
    }

    if (items.length === 0) {
      return clearCartState();
    }

    const categoryId =
      typeof record.categoryId === 'string' && record.categoryId.length > 0
        ? record.categoryId
        : items[0].service.categoryId;
    const areaId =
      typeof record.areaId === 'string' && record.areaId.length > 0 ? record.areaId : null;
    const confirmedSlot = parseConfirmedSlot(record.confirmedSlot);

    return {
      areaId,
      categoryId,
      items: items.filter((item) => item.service.categoryId === categoryId),
      confirmedSlot:
        confirmedSlot && confirmedSlot.categoryId === categoryId ? confirmedSlot : null,
    };
  } catch {
    return clearCartState();
  }
}
