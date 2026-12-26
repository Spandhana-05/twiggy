export function roundInr(amount) {
  return Math.round((Number(amount) + Number.EPSILON) * 100) / 100;
}

export function calculateCartPricing({
  items,
  restaurantDeliveryFee = 35,
  offers = [],
  promoCode = null,
  settings = {},
}) {
  const taxRate = settings.taxRate ?? 0.05;
  const platformFeeInr = items.length > 0 ? (settings.platformFeeInr ?? 6) : 0;
  const freeDeliveryThreshold = settings.freeDeliveryThresholdInr ?? 399;

  const subtotalInr = roundInr(
    items.reduce((sum, item) => sum + Number(item.unitPriceInr) * Number(item.quantity), 0)
  );

  let deliveryFeeInr = items.length === 0 ? 0 : Number(restaurantDeliveryFee);
  let freeDeliveryApplied = false;
  if (items.length > 0 && subtotalInr >= freeDeliveryThreshold) {
    deliveryFeeInr = 0;
    freeDeliveryApplied = true;
  }

  let discountInr = 0;
  let appliedOffer = null;
  let promoError = null;

  if (promoCode && items.length > 0) {
    const normalized = String(promoCode).trim().toUpperCase();
    const offer = offers.find((o) => o.code.toUpperCase() === normalized);
    if (!offer) {
      promoError = `Promo code "${normalized}" is not valid.`;
    } else if (subtotalInr < offer.minOrderInr) {
      promoError = `Add ₹${roundInr(offer.minOrderInr - subtotalInr)} more to unlock ${offer.code}.`;
    } else if (offer.discountType === 'flat') {
      discountInr = Math.min(offer.discountValue, subtotalInr);
      appliedOffer = { code: offer.code, title: offer.title, discountInr };
    } else if (offer.discountType === 'percent') {
      const raw = (subtotalInr * offer.discountValue) / 100;
      discountInr = roundInr(Math.min(raw, offer.maxDiscountInr ?? raw));
      appliedOffer = { code: offer.code, title: offer.title, discountInr };
    } else if (offer.discountType === 'free_delivery') {
      deliveryFeeInr = 0;
      freeDeliveryApplied = true;
      appliedOffer = { code: offer.code, title: offer.title, discountInr: 0 };
    }
  }

  const taxableBase = Math.max(0, subtotalInr - discountInr);
  const taxInr = roundInr(taxableBase * taxRate);
  const totalInr = roundInr(taxableBase + deliveryFeeInr + platformFeeInr + taxInr);
  const totalItems = items.reduce((sum, i) => sum + Number(i.quantity), 0);

  return {
    currency: 'INR',
    totalItems,
    subtotalInr,
    discountInr,
    deliveryFeeInr,
    freeDeliveryApplied,
    freeDeliveryThresholdInr: freeDeliveryThreshold,
    amountForFreeDeliveryInr: items.length === 0 ? freeDeliveryThreshold : Math.max(0, roundInr(freeDeliveryThreshold - subtotalInr)),
    platformFeeInr,
    taxRate,
    taxInr,
    totalInr,
    appliedOffer,
    promoError,
  };
}
