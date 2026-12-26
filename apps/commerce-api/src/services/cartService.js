import { badRequest, conflict, notFound } from '../utils/errors.js';
import { calculateCartPricing } from '../utils/pricing.js';
import { evaluateItemAgainstConstraints } from '../utils/safety.js';

export function createCartService(store) {
  function getRawCart(userId) {
    const state = store.getState();
    if (!state.carts[userId]) {
      state.carts[userId] = {
        userId,
        items: [],
        promoCode: null,
        updatedAt: new Date().toISOString(),
      };
    }
    return state.carts[userId];
  }

  function hydrateCart(userId) {
    const state = store.getState();
    const cart = getRawCart(userId);
    const hydratedItems = [];
    let restaurant = null;

    for (const entry of cart.items) {
      const item = store.getMenuItemById(entry.menuItemId);
      if (!item) continue;
      const rest = store.getRestaurantById(item.restaurantId);
      if (!rest) continue;
      if (!restaurant) restaurant = rest;

      hydratedItems.push({
        menuItemId: item.id,
        restaurantId: rest.id,
        restaurantName: rest.name,
        name: item.name,
        imageUrl: item.imageUrl,
        isVegetarian: item.isVegetarian,
        isVegan: item.isVegan,
        spiceLevel: item.spiceLevel,
        allergenStatus: item.allergenStatus,
        allergens: item.allergens,
        prepTimeMinutes: item.prepTimeMinutes,
        isAvailable: item.isAvailable && rest.isOpen,
        unitPriceInr: item.priceInr, // Always live backend price
        quantity: entry.quantity,
        lineTotalInr: Math.round(item.priceInr * entry.quantity * 100) / 100,
      });
    }

    const pricing = calculateCartPricing({
      items: hydratedItems,
      restaurantDeliveryFee: restaurant?.deliveryFeeInr ?? state.meta.defaultDeliveryFeeInr,
      offers: state.offers,
      promoCode: cart.promoCode,
      settings: state.meta,
    });

    return {
      userId,
      restaurant: restaurant
        ? {
            id: restaurant.id,
            name: restaurant.name,
            deliveryRange: restaurant.deliveryRange,
            deliveryTimeMinutes: restaurant.deliveryTimeMinutes,
            isOpen: restaurant.isOpen,
          }
        : null,
      items: hydratedItems,
      promoCode: cart.promoCode,
      pricing,
      updatedAt: cart.updatedAt,
    };
  }

  function addItem(userId, { menuItemId, quantity = 1, safetyConstraints = null, replaceCart = false }) {
    if (!Number.isInteger(quantity) || quantity < 1 || quantity > 20) {
      throw badRequest('Quantity must be an integer between 1 and 20.', undefined, 'INVALID_QUANTITY');
    }

    const item = store.getMenuItemById(menuItemId);
    if (!item) throw notFound(`Menu item "${menuItemId}" not found.`, 'ITEM_NOT_FOUND');

    const restaurant = store.getRestaurantById(item.restaurantId);
    if (!restaurant) throw notFound('Restaurant not found.', 'RESTAURANT_NOT_FOUND');
    if (!restaurant.isOpen) {
      throw conflict(`${restaurant.name} is currently closed and cannot accept orders.`, undefined, 'RESTAURANT_CLOSED');
    }
    if (!item.isAvailable) {
      throw conflict(`${item.name} is currently sold out or unavailable.`, undefined, 'ITEM_UNAVAILABLE');
    }

    if (safetyConstraints) {
      const check = evaluateItemAgainstConstraints(item, restaurant, {
        ...safetyConstraints,
        openOnly: true,
        requireAvailable: true,
      });
      if (!check.safe) {
        throw conflict(
          `Safety check blocked adding ${item.name}.`,
          { violations: check.violations },
          'SAFETY_CHECK_FAILED'
        );
      }
    }

    const cart = getRawCart(userId);
    if (cart.items.length > 0) {
      const firstItem = store.getMenuItemById(cart.items[0].menuItemId);
      if (firstItem && firstItem.restaurantId !== item.restaurantId) {
        if (!replaceCart) {
          const existingRest = store.getRestaurantById(firstItem.restaurantId);
          throw conflict(
            `Your cart has items from ${existingRest?.name || 'another restaurant'}. Confirm replacing your cart to order from ${restaurant.name}.`,
            {
              currentRestaurantId: existingRest?.id,
              currentRestaurantName: existingRest?.name,
              newRestaurantId: restaurant.id,
              newRestaurantName: restaurant.name,
            },
            'MULTI_RESTAURANT_CONFLICT'
          );
        }
        cart.items = [];
        cart.promoCode = null;
      }
    }

    const existing = cart.items.find((i) => i.menuItemId === item.id);
    if (existing) {
      existing.quantity = Math.min(20, existing.quantity + quantity);
    } else {
      cart.items.push({ menuItemId: item.id, quantity });
    }
    cart.updatedAt = new Date().toISOString();
    store.save();
    return hydrateCart(userId);
  }

  function updateItemQuantity(userId, menuItemId, quantity) {
    if (!Number.isInteger(quantity) || quantity < 0 || quantity > 20) {
      throw badRequest('Quantity must be an integer between 0 and 20.', undefined, 'INVALID_QUANTITY');
    }
    const cart = getRawCart(userId);
    const idx = cart.items.findIndex((i) => i.menuItemId === menuItemId);
    if (idx === -1) throw notFound('Item not found in your cart.', 'CART_ITEM_NOT_FOUND');

    if (quantity === 0) {
      cart.items.splice(idx, 1);
      if (cart.items.length === 0) cart.promoCode = null;
    } else {
      cart.items[idx].quantity = quantity;
    }
    cart.updatedAt = new Date().toISOString();
    store.save();
    return hydrateCart(userId);
  }

  function removeItem(userId, menuItemId) {
    const cart = getRawCart(userId);
    const idx = cart.items.findIndex((i) => i.menuItemId === menuItemId);
    if (idx === -1) throw notFound('Item not found in your cart.', 'CART_ITEM_NOT_FOUND');
    cart.items.splice(idx, 1);
    if (cart.items.length === 0) cart.promoCode = null;
    cart.updatedAt = new Date().toISOString();
    store.save();
    return hydrateCart(userId);
  }

  function applyPromo(userId, promoCode) {
    const cart = getRawCart(userId);
    cart.promoCode = promoCode ? String(promoCode).trim().toUpperCase() : null;
    cart.updatedAt = new Date().toISOString();
    store.save();
    return hydrateCart(userId);
  }

  function clearCart(userId) {
    const cart = getRawCart(userId);
    cart.items = [];
    cart.promoCode = null;
    cart.updatedAt = new Date().toISOString();
    store.save();
    return hydrateCart(userId);
  }

  return {
    getCart: hydrateCart,
    addItem,
    updateItemQuantity,
    removeItem,
    applyPromo,
    clearCart,
  };
}
