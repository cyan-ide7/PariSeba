import { ServiceDetail, ServiceDetailSchema } from '@pariseva/shared';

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
  quantity: number;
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

function clampCartQuantity(quantity: number): number {
  const safe = Number.isFinite(quantity) ? Math.floor(quantity) : 1;
  return Math.max(1, Math.min(20, safe));
}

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
 * Adds a service item to the cart, enforcing a single service category per booking.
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
  const addQty = clampCartQuantity(input.quantity);

  let matched = false;
  const nextItems = cart.items.map((item) => {
    if (getCartItemKey(item.service.id, item.selectedOptionIds) !== targetKey) {
      return item;
    }
    matched = true;
    return {
      ...item,
      service: input.service,
      quantity: Math.min(20, item.quantity + addQty),
    };
  });

  if (!matched) {
    nextItems.push({
      service: input.service,
      quantity: addQty,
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
 * Replaces the cart with a single item from a newly selected category.
 */
export function replaceCartWithItem(input: AddToCartInput): CustomerCartState {
  return {
    areaId: input.areaId ?? null,
    categoryId: input.service.categoryId,
    items: [
      {
        service: input.service,
        quantity: clampCartQuantity(input.quantity),
        selectedOptionIds: normalizeCartOptionIds(input.selectedOptionIds),
        addedAt: input.addedAt ?? new Date().toISOString(),
      },
    ],
    confirmedSlot: null,
  };
}

/**
 * Updates the quantity of an existing cart item; removes the item if quantity <= 0.
 */
export function updateCartItemQuantity(
  cart: CustomerCartState,
  itemKey: string,
  nextQuantity: number,
): CustomerCartState {
  if (!Number.isFinite(nextQuantity) || nextQuantity <= 0) {
    return removeCartItem(cart, itemKey);
  }
  const safeQuantity = clampCartQuantity(nextQuantity);
  const nextItems = cart.items.map((item) =>
    matchesCartItem(item, itemKey) ? { ...item, quantity: safeQuantity } : item,
  );
  return {
    ...cart,
    items: nextItems,
  };
}

/**
 * Removes an item from the cart and resets category/slot metadata when the cart becomes empty.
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
    return refreshed ? { ...item, service: refreshed } : item;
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
 * Returns total unit count across all items in the cart.
 */
export function getCartItemCount(cart: CustomerCartState): number {
  return cart.items.reduce((sum, item) => sum + Math.max(0, Math.floor(item.quantity)), 0);
}

/**
 * Calculates unit price in whole paise for a single cart item including selected options.
 */
export function calculateCartItemUnitPaise(
  item: Pick<CartItem, 'service' | 'selectedOptionIds'>,
): number {
  const basePrice = Math.max(0, item.service.areaPricePaise ?? 0);
  const selectedSet = new Set(item.selectedOptionIds);
  const optionDelta = item.service.options.reduce(
    (sum, opt) => (selectedSet.has(opt.id) ? sum + opt.priceDeltaPaise : sum),
    0,
  );
  return Math.max(0, basePrice + optionDelta);
}

/**
 * Calculates the pre-tax, pre-discount subtotal across all cart items in whole paise.
 */
export function calculateCartSubtotalPaise(cart: CustomerCartState): number {
  return cart.items.reduce(
    (sum, item) => sum + calculateCartItemUnitPaise(item) * clampCartQuantity(item.quantity),
    0,
  );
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
 * Computes multi-item cart checkout pricing matching backend booking totals.
 */
export function calculateCartCheckoutPricing(cart: CustomerCartState): CartCheckoutPricingSummary {
  const subtotalPaise = calculateCartSubtotalPaise(cart);
  const visitingChargePaise = cart.items.reduce(
    (max, item) => Math.max(max, Math.max(0, Math.round(item.service.visitingChargePaise))),
    0,
  );

  const gstPaise = cart.items.reduce((sum, item) => {
    const lineTotal = calculateCartItemUnitPaise(item) * clampCartQuantity(item.quantity);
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
 * Parses and validates serialized cart JSON into a safe CustomerCartState.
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
      const quantity =
        typeof itemObj.quantity === 'number' && Number.isFinite(itemObj.quantity)
          ? Math.max(1, Math.min(20, Math.floor(itemObj.quantity)))
          : 1;
      const selectedOptionIds = Array.isArray(itemObj.selectedOptionIds)
        ? itemObj.selectedOptionIds.filter((id): id is string => typeof id === 'string')
        : [];
      const addedAt =
        typeof itemObj.addedAt === 'string' && itemObj.addedAt.length > 0
          ? itemObj.addedAt
          : new Date().toISOString();

      items.push({
        service: serviceCheck.data,
        quantity,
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
