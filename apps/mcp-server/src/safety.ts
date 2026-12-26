const ALLERGEN_ALIASES = new Map<string, string>([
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
  ['cashew', 'tree_nuts'],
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

export function normalizeAllergen(raw: string): string {
  const cleaned = raw.trim().toLowerCase().replace(/[_-]+/g, ' ');
  return ALLERGEN_ALIASES.get(cleaned) ?? cleaned.replace(/\s+/g, '_');
}

export function normalizeAllergens(list: string[] = []): string[] {
  return Array.from(new Set(list.filter(Boolean).map(normalizeAllergen)));
}

export interface VerifiableMenuItem {
  id: string;
  name: string;
  priceInr: number;
  isVegetarian: boolean;
  isVegan: boolean;
  allergenStatus: 'verified' | 'unknown' | string;
  allergens: string[];
  isAvailable: boolean;
  restaurant?: {
    id: string;
    name: string;
    deliveryTimeMinutes: number;
    isOpen: boolean;
  };
}

export interface SafetyConstraints {
  excludeAllergens?: string[];
  vegetarianOnly?: boolean;
  veganOnly?: boolean;
  maxPriceInr?: number;
  maxDeliveryMinutes?: number;
}

export interface SafetyVerificationResult {
  safe: boolean;
  violations: string[];
  verifiedChecks: string[];
}

/**
 * Independent server-side safety verifier inside the MCP server.
 * Never trusts AI-generated dietary or allergen claims without verifying
 * authoritative Commerce API menu data directly.
 *
 * CRITICAL INVARIANT: unknown allergenStatus is ALWAYS treated as UNSAFE
 * for any allergy-sensitive request.
 */
export function verifyMenuItemSafety(
  item: VerifiableMenuItem,
  constraints: SafetyConstraints = {}
): SafetyVerificationResult {
  const violations: string[] = [];
  const verifiedChecks: string[] = [];
  const excluded = normalizeAllergens(constraints.excludeAllergens ?? []);

  if (!item.isAvailable) {
    violations.push(`${item.name} is currently unavailable.`);
  }
  if (item.restaurant && !item.restaurant.isOpen) {
    violations.push(`${item.restaurant.name} is currently closed.`);
  }

  if (constraints.vegetarianOnly) {
    if (item.isVegetarian === true) verifiedChecks.push('verified vegetarian');
    else violations.push(`${item.name} is NOT vegetarian according to live menu data.`);
  }

  if (constraints.veganOnly) {
    if (item.isVegan === true) verifiedChecks.push('verified vegan');
    else violations.push(`${item.name} is NOT vegan according to live menu data.`);
  }

  if (excluded.length > 0) {
    if (item.allergenStatus !== 'verified') {
      violations.push(
        `${item.name} has unverified/unknown allergen info and is treated as UNSAFE for [${excluded.join(', ')}].`
      );
    } else {
      const itemAllergens = normalizeAllergens(item.allergens ?? []);
      const overlaps = excluded.filter((a) => itemAllergens.includes(a));
      if (overlaps.length > 0) {
        violations.push(`${item.name} contains excluded allergen(s): ${overlaps.join(', ')}.`);
      } else {
        verifiedChecks.push(`verified free of ${excluded.join(', ')}`);
      }
    }
  }

  if (typeof constraints.maxPriceInr === 'number') {
    if (item.priceInr <= constraints.maxPriceInr) {
      verifiedChecks.push(`price ₹${item.priceInr} <= ₹${constraints.maxPriceInr}`);
    } else {
      violations.push(`${item.name} costs ₹${item.priceInr}, exceeding budget ₹${constraints.maxPriceInr}.`);
    }
  }

  if (typeof constraints.maxDeliveryMinutes === 'number' && item.restaurant) {
    if (item.restaurant.deliveryTimeMinutes <= constraints.maxDeliveryMinutes) {
      verifiedChecks.push(`ETA ${item.restaurant.deliveryTimeMinutes} min <= ${constraints.maxDeliveryMinutes} min`);
    } else {
      violations.push(
        `${item.restaurant.name} ETA ${item.restaurant.deliveryTimeMinutes} min exceeds ${constraints.maxDeliveryMinutes} min limit.`
      );
    }
  }

  return {
    safe: violations.length === 0,
    violations,
    verifiedChecks,
  };
}
