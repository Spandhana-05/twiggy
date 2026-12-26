const ALLERGEN_ALIASES = new Map([
  ['peanut', 'peanuts'],
  ['peanuts', 'peanuts'],
  ['groundnut', 'peanuts'],
  ['groundnuts', 'peanuts'],
  ['tree nut', 'tree_nuts'],
  ['tree nuts', 'tree_nuts'],
  ['tree_nut', 'tree_nuts'],
  ['tree_nuts', 'tree_nuts'],
  ['nut', 'tree_nuts'],
  ['nuts', 'tree_nuts'],
  ['almond', 'tree_nuts'],
  ['almonds', 'tree_nuts'],
  ['cashew', 'tree_nuts'],
  ['cashews', 'tree_nuts'],
  ['pistachio', 'tree_nuts'],
  ['dairy', 'dairy'],
  ['milk', 'dairy'],
  ['lactose', 'dairy'],
  ['cheese', 'dairy'],
  ['gluten', 'gluten'],
  ['wheat', 'gluten'],
  ['soy', 'soy'],
  ['soya', 'soy'],
  ['shellfish', 'shellfish'],
  ['prawn', 'shellfish'],
  ['prawns', 'shellfish'],
  ['shrimp', 'shellfish'],
  ['seafood', 'shellfish'],
  ['sesame', 'sesame'],
  ['egg', 'egg'],
  ['eggs', 'egg'],
]);

export const SPICE_RANK = {
  mild: 1,
  medium: 2,
  hot: 3,
  extra_hot: 4,
};

export function normalizeAllergen(raw) {
  const cleaned = String(raw || '')
    .trim()
    .toLowerCase()
    .replace(/[_-]+/g, ' ');
  return ALLERGEN_ALIASES.get(cleaned) || cleaned.replace(/\s+/g, '_');
}

export function normalizeAllergenList(list = []) {
  const set = new Set();
  for (const item of list) {
    if (!item) continue;
    const norm = normalizeAllergen(item);
    if (norm) set.add(norm);
  }
  return Array.from(set);
}

/**
 * Authoritative safety & constraint check against ACTUAL menu and restaurant data.
 * Never trusts AI-generated dietary or allergen claims.
 *
 * CRITICAL INVARIANT:
 * If `excludeAllergens` is non-empty and `item.allergenStatus !== 'verified'`,
 * the item is ALWAYS treated as UNSAFE.
 */
export function evaluateItemAgainstConstraints(item, restaurant, constraints = {}) {
  const violations = [];
  const matchReasons = [];
  const excludeAllergens = normalizeAllergenList(constraints.excludeAllergens || []);

  if (constraints.openOnly !== false && !restaurant.isOpen) {
    violations.push({ code: 'RESTAURANT_CLOSED', message: `${restaurant.name} is currently closed.` });
  }

  if (constraints.requireAvailable !== false && !item.isAvailable) {
    violations.push({ code: 'ITEM_UNAVAILABLE', message: `${item.name} is currently unavailable.` });
  }

  if (constraints.vegetarianOnly) {
    if (item.isVegetarian === true) {
      matchReasons.push('Verified vegetarian from menu data');
    } else {
      violations.push({ code: 'NOT_VEGETARIAN', message: `${item.name} is not vegetarian.` });
    }
  }

  if (constraints.veganOnly) {
    if (item.isVegan === true) {
      matchReasons.push('Verified vegan from menu data');
    } else {
      violations.push({ code: 'NOT_VEGAN', message: `${item.name} is not vegan.` });
    }
  }

  if (excludeAllergens.length > 0) {
    if (item.allergenStatus !== 'verified') {
      violations.push({
        code: 'UNKNOWN_ALLERGEN_STATUS',
        message: `${item.name} has unverified allergen information and is excluded for your safety.`,
      });
    } else {
      const itemAllergens = normalizeAllergenList(item.allergens || []);
      const overlaps = excludeAllergens.filter((a) => itemAllergens.includes(a));
      if (overlaps.length > 0) {
        violations.push({
          code: 'CONTAINS_EXCLUDED_ALLERGEN',
          message: `${item.name} contains excluded allergen(s): ${overlaps.join(', ')}.`,
        });
      } else {
        matchReasons.push(`Verified free of ${excludeAllergens.join(', ')}`);
      }
    }
  }

  if (typeof constraints.maxPriceInr === 'number' && Number.isFinite(constraints.maxPriceInr)) {
    if (item.priceInr <= constraints.maxPriceInr) {
      const saved = constraints.maxPriceInr - item.priceInr;
      matchReasons.push(saved > 0 ? `₹${item.priceInr} (₹${saved} under your ₹${constraints.maxPriceInr} budget)` : `₹${item.priceInr} (fits your ₹${constraints.maxPriceInr} budget)`);
    } else {
      violations.push({
        code: 'OVER_BUDGET',
        message: `${item.name} costs ₹${item.priceInr}, exceeding your ₹${constraints.maxPriceInr} budget.`,
      });
    }
  }

  if (typeof constraints.maxDeliveryMinutes === 'number' && Number.isFinite(constraints.maxDeliveryMinutes)) {
    if (restaurant.deliveryTimeMinutes <= constraints.maxDeliveryMinutes) {
      matchReasons.push(`Estimated delivery in ${restaurant.deliveryTimeMinutes} min (within ${constraints.maxDeliveryMinutes} min)`);
    } else {
      violations.push({
        code: 'DELIVERY_TOO_SLOW',
        message: `${restaurant.name} delivers in ~${restaurant.deliveryTimeMinutes} min, above your ${constraints.maxDeliveryMinutes} min limit.`,
      });
    }
  }

  if (Array.isArray(constraints.spiceLevels) && constraints.spiceLevels.length > 0) {
    const allowed = new Set(constraints.spiceLevels.map((s) => String(s).toLowerCase()));
    if (allowed.has(String(item.spiceLevel).toLowerCase())) {
      matchReasons.push(`Spice level: ${String(item.spiceLevel).replace('_', ' ')}`);
    } else {
      violations.push({
        code: 'SPICE_MISMATCH',
        message: `${item.name} is ${item.spiceLevel}, which does not match requested spice level.`,
      });
    }
  }

  return {
    safe: violations.length === 0,
    violations,
    matchReasons,
    allergenVerified: item.allergenStatus === 'verified',
    normalizedItemAllergens: normalizeAllergenList(item.allergens || []),
    excludedAllergensChecked: excludeAllergens,
  };
}
