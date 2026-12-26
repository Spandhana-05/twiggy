import { notFound } from '../utils/errors.js';
import {
  evaluateItemAgainstConstraints,
  normalizeAllergenList,
  SPICE_RANK,
} from '../utils/safety.js';

export function createCatalogService(store) {
  function listCategories() {
    return store.getState().categories;
  }

  function listOffers() {
    return store.getState().offers;
  }

  function listRestaurants(filters = {}) {
    const state = store.getState();
    let list = state.restaurants.map((r) => {
      const dishes = state.menuItems.filter((i) => i.restaurantId === r.id);
      return {
        ...r,
        dishCount: dishes.length,
        hasVegetarianOptions: dishes.some((d) => d.isVegetarian),
      };
    });

    if (filters.query) {
      const q = String(filters.query).trim().toLowerCase();
      list = list.filter(
        (r) =>
          r.name.toLowerCase().includes(q) ||
          r.description.toLowerCase().includes(q) ||
          r.neighborhood.toLowerCase().includes(q) ||
          r.cuisine.some((c) => c.toLowerCase().includes(q))
      );
    }

    if (filters.cuisine) {
      const c = String(filters.cuisine).trim().toLowerCase();
      if (c !== 'all') {
        list = list.filter((r) => r.cuisine.some((rc) => rc.toLowerCase().includes(c)));
      }
    }

    if (filters.openOnly === true || filters.openOnly === 'true') {
      list = list.filter((r) => r.isOpen);
    }

    if (filters.maxDeliveryMinutes !== undefined) {
      const max = Number(filters.maxDeliveryMinutes);
      if (Number.isFinite(max)) list = list.filter((r) => r.deliveryTimeMinutes <= max);
    }

    if (filters.priceRange) {
      list = list.filter((r) => r.priceRange === filters.priceRange);
    }

    if (filters.minRating !== undefined) {
      const min = Number(filters.minRating);
      if (Number.isFinite(min)) list = list.filter((r) => r.rating >= min);
    }

    const sortBy = filters.sortBy || 'rating';
    list.sort((a, b) => {
      if (sortBy === 'delivery_time') return a.deliveryTimeMinutes - b.deliveryTimeMinutes;
      if (sortBy === 'price_low') return a.priceForTwo - b.priceForTwo;
      if (sortBy === 'price_high') return b.priceForTwo - a.priceForTwo;
      if (sortBy === 'popular') return b.reviewCount - a.reviewCount;
      // Open restaurants first when ratings are equal
      if (a.isOpen !== b.isOpen) return a.isOpen ? -1 : 1;
      return b.rating - a.rating;
    });

    return list;
  }

  function getRestaurantById(restaurantId) {
    const state = store.getState();
    const restaurant = state.restaurants.find(
      (r) => r.id === restaurantId || r.slug === restaurantId
    );
    if (!restaurant) throw notFound(`Restaurant "${restaurantId}" not found.`, 'RESTAURANT_NOT_FOUND');
    const menu = state.menuItems.filter((item) => item.restaurantId === restaurant.id);
    return {
      ...restaurant,
      menu,
    };
  }

  function enrichItem(item, restaurant) {
    return {
      ...item,
      restaurant: {
        id: restaurant.id,
        name: restaurant.name,
        rating: restaurant.rating,
        deliveryTimeMinutes: restaurant.deliveryTimeMinutes,
        deliveryRange: restaurant.deliveryRange,
        deliveryFeeInr: restaurant.deliveryFeeInr,
        isOpen: restaurant.isOpen,
        cuisine: restaurant.cuisine,
        neighborhood: restaurant.neighborhood,
      },
    };
  }

  function getMenuItemById(itemId) {
    const item = store.getMenuItemById(itemId);
    if (!item) throw notFound(`Menu item "${itemId}" not found.`, 'ITEM_NOT_FOUND');
    const restaurant = store.getRestaurantById(item.restaurantId);
    return enrichItem(item, restaurant);
  }

  function searchMenuItems(filters = {}) {
    const state = store.getState();
    const restMap = new Map(state.restaurants.map((r) => [r.id, r]));

    const excludeAllergens = normalizeAllergenList(filters.excludeAllergens || []);
    const spiceLevels = Array.isArray(filters.spiceLevels)
      ? filters.spiceLevels.filter(Boolean).map((s) => String(s).toLowerCase())
      : [];

    const constraints = {
      openOnly: filters.openOnly !== undefined ? Boolean(filters.openOnly) : false,
      requireAvailable: filters.requireAvailable !== undefined ? Boolean(filters.requireAvailable) : false,
      vegetarianOnly: Boolean(filters.vegetarianOnly),
      veganOnly: Boolean(filters.veganOnly),
      excludeAllergens,
      maxPriceInr: filters.maxPriceInr !== undefined ? Number(filters.maxPriceInr) : undefined,
      maxDeliveryMinutes: filters.maxDeliveryMinutes !== undefined ? Number(filters.maxDeliveryMinutes) : undefined,
      spiceLevels,
    };

    const queryTokens = String(filters.query || '')
      .trim()
      .toLowerCase()
      .split(/\s+/)
      .filter((t) => t.length > 1);

    const cuisineFilter = filters.cuisine && filters.cuisine.toLowerCase() !== 'all'
      ? String(filters.cuisine).trim().toLowerCase()
      : null;

    const results = [];
    const excludedUnsafeSummary = {
      containsExcludedAllergen: [],
      unknownAllergenInfo: [],
      overBudget: 0,
      tooSlow: 0,
      notVegetarian: 0,
      closedOrUnavailable: 0,
    };

    for (const item of state.menuItems) {
      const restaurant = restMap.get(item.restaurantId);
      if (!restaurant) continue;

      if (filters.restaurantId && restaurant.id !== filters.restaurantId) continue;
      if (filters.trendingOnly && !item.isTrending) continue;

      if (cuisineFilter) {
        const matchesCat = item.category.toLowerCase().includes(cuisineFilter);
        const matchesRestCuisine = restaurant.cuisine.some((c) => c.toLowerCase().includes(cuisineFilter));
        if (!matchesCat && !matchesRestCuisine) continue;
      }

      if (queryTokens.length > 0) {
        const haystack = [
          item.name,
          item.description,
          item.category,
          ...(item.tags || []),
          ...(item.ingredients || []),
          restaurant.name,
          ...restaurant.cuisine,
        ]
          .join(' ')
          .toLowerCase();
        const matchesAll = queryTokens.every((t) => haystack.includes(t));
        const matchesAny = queryTokens.some((t) => haystack.includes(t));
        if (filters.strictQuery ? !matchesAll : !matchesAny) continue;
      }

      const evaluation = evaluateItemAgainstConstraints(item, restaurant, constraints);
      if (!evaluation.safe) {
        for (const v of evaluation.violations) {
          if (v.code === 'CONTAINS_EXCLUDED_ALLERGEN') {
            excludedUnsafeSummary.containsExcludedAllergen.push({
              id: item.id,
              name: item.name,
              reason: v.message,
            });
          } else if (v.code === 'UNKNOWN_ALLERGEN_STATUS') {
            excludedUnsafeSummary.unknownAllergenInfo.push({
              id: item.id,
              name: item.name,
              reason: v.message,
            });
          } else if (v.code === 'OVER_BUDGET') excludedUnsafeSummary.overBudget += 1;
          else if (v.code === 'DELIVERY_TOO_SLOW') excludedUnsafeSummary.tooSlow += 1;
          else if (v.code === 'NOT_VEGETARIAN' || v.code === 'NOT_VEGAN') excludedUnsafeSummary.notVegetarian += 1;
          else if (v.code === 'RESTAURANT_CLOSED' || v.code === 'ITEM_UNAVAILABLE') excludedUnsafeSummary.closedOrUnavailable += 1;
        }
        continue;
      }

      const matchReasons = [...evaluation.matchReasons];
      if (item.isTrending) matchReasons.push('Trending dish right now');
      if (queryTokens.length > 0) {
        matchReasons.push(`Matches craving: "${filters.query}"`);
      }

      results.push({
        ...enrichItem(item, restaurant),
        matchReasons,
        safetyVerification: {
          verifiedFromMenuData: true,
          allergenStatus: item.allergenStatus,
          allergens: evaluation.normalizedItemAllergens,
          excludedAllergensChecked: evaluation.excludedAllergensChecked,
          isVegetarian: item.isVegetarian,
          isVegan: item.isVegan,
          withinBudget: constraints.maxPriceInr !== undefined ? item.priceInr <= constraints.maxPriceInr : null,
          withinDeliveryLimit:
            constraints.maxDeliveryMinutes !== undefined
              ? restaurant.deliveryTimeMinutes <= constraints.maxDeliveryMinutes
              : null,
        },
      });
    }

    const sortBy = filters.sortBy || 'recommended';
    results.sort((a, b) => {
      if (sortBy === 'price_low') return a.priceInr - b.priceInr;
      if (sortBy === 'price_high') return b.priceInr - a.priceInr;
      if (sortBy === 'delivery_time') return a.restaurant.deliveryTimeMinutes - b.restaurant.deliveryTimeMinutes;
      if (sortBy === 'spice_high') return (SPICE_RANK[b.spiceLevel] || 0) - (SPICE_RANK[a.spiceLevel] || 0);
      if (sortBy === 'rating') return b.rating - a.rating;
      // Default recommended: open + available + trending + rating + speed
      if (a.restaurant.isOpen !== b.restaurant.isOpen) return a.restaurant.isOpen ? -1 : 1;
      if (a.isTrending !== b.isTrending) return a.isTrending ? -1 : 1;
      const scoreA = a.rating * 20 - a.restaurant.deliveryTimeMinutes * 0.3;
      const scoreB = b.rating * 20 - b.restaurant.deliveryTimeMinutes * 0.3;
      return scoreB - scoreA;
    });

    const limit = filters.limit !== undefined ? Math.max(1, Math.min(50, Number(filters.limit))) : 50;
    return {
      totalMatched: results.length,
      items: results.slice(0, limit),
      appliedConstraints: {
        ...constraints,
        query: filters.query || null,
        cuisine: cuisineFilter,
      },
      excludedUnsafeSummary,
    };
  }

  return {
    listCategories,
    listOffers,
    listRestaurants,
    getRestaurantById,
    getMenuItemById,
    searchMenuItems,
  };
}
