import crypto from 'node:crypto';
import { badRequest, conflict, forbidden, notFound } from '../utils/errors.js';

export const ORDER_STAGES = [
  {
    key: 'ORDER_PLACED',
    label: 'Order Placed',
    description: 'We received your order and sent it to the kitchen.',
  },
  {
    key: 'RESTAURANT_CONFIRMED',
    label: 'Restaurant Confirmed',
    description: 'The chef accepted your order and fired up the station.',
  },
  {
    key: 'PREPARING_FOOD',
    label: 'Preparing Food',
    description: 'Freshly cooking and sealing your meal with allergen care.',
  },
  {
    key: 'OUT_FOR_DELIVERY',
    label: 'Out for Delivery',
    description: 'Your delivery partner picked up the order and is en route.',
  },
  {
    key: 'DELIVERED',
    label: 'Delivered',
    description: 'Enjoy your meal! Crafted by Twiggy & Genie.',
  },
];

const DELIVERY_PARTNERS = [
  { name: 'Rohan Kulkarni', vehicle: 'EV Scooter · KA-01-TW-4021', rating: 4.9 },
  { name: 'Ananya Nair', vehicle: 'EV Scooter · KA-03-TW-1844', rating: 4.8 },
  { name: 'Vikram Singh', vehicle: 'E-Bike · KA-05-TW-7712', rating: 4.9 },
];

export function createOrderService(store, cartService, { stageIntervalMs = 12000, enableSimulator = true } = {}) {
  const timers = new Map();

  function clearOrderTimer(orderId) {
    const handle = timers.get(orderId);
    if (handle) {
      clearTimeout(handle);
      timers.delete(orderId);
    }
  }

  function scheduleNextStage(orderId) {
    if (!enableSimulator || stageIntervalMs <= 0) return;
    clearOrderTimer(orderId);
    const timer = setTimeout(() => {
      try {
        const order = store.getState().orders.find((o) => o.id === orderId);
        if (!order || order.status === 'DELIVERED' || order.status === 'CANCELLED') {
          clearOrderTimer(orderId);
          return;
        }
        advanceOrderInternal(order);
        if (order.status !== 'DELIVERED') {
          scheduleNextStage(orderId);
        } else {
          clearOrderTimer(orderId);
        }
      } catch (err) {
        console.error('[OrderSimulator Error]', err);
        clearOrderTimer(orderId);
      }
    }, stageIntervalMs);
    if (typeof timer.unref === 'function') timer.unref();
    timers.set(orderId, timer);
  }

  function advanceOrderInternal(order) {
    const currentIndex = ORDER_STAGES.findIndex((s) => s.key === order.status);
    if (currentIndex === -1 || currentIndex >= ORDER_STAGES.length - 1) return order;
    const nextStage = ORDER_STAGES[currentIndex + 1];
    const now = new Date().toISOString();
    order.status = nextStage.key;
    order.statusLabel = nextStage.label;
    order.stageIndex = currentIndex + 1;
    order.updatedAt = now;
    order.estimatedMinutesRemaining = Math.max(0, Math.round(order.estimatedMinutesTotal * (1 - (currentIndex + 1) / (ORDER_STAGES.length - 1))));
    order.timeline.push({
      key: nextStage.key,
      label: nextStage.label,
      description: nextStage.description,
      timestamp: now,
    });
    store.save();
    return order;
  }

  function resumeActiveSimulators() {
    if (!enableSimulator) return;
    for (const order of store.getState().orders) {
      if (order.status !== 'DELIVERED' && order.status !== 'CANCELLED') {
        scheduleNextStage(order.id);
      }
    }
  }

  function stopAllSimulators() {
    for (const handle of timers.values()) clearTimeout(handle);
    timers.clear();
  }

  function placeOrder(userId, { deliveryAddress, deliveryInstructions = '', confirmedByUser, expectedTotalInr } = {}) {
    if (confirmedByUser !== true) {
      throw badRequest(
        'Explicit user confirmation is required before placing an order.',
        undefined,
        'CONFIRMATION_REQUIRED'
      );
    }

    const cart = cartService.getCart(userId);
    if (!cart.items.length) {
      throw badRequest('Your cart is empty. Add items before placing an order.', undefined, 'EMPTY_CART');
    }

    const restaurant = store.getRestaurantById(cart.restaurant.id);
    if (!restaurant || !restaurant.isOpen) {
      throw conflict(`${cart.restaurant.name} is currently closed.`, undefined, 'RESTAURANT_CLOSED');
    }

    for (const line of cart.items) {
      const liveItem = store.getMenuItemById(line.menuItemId);
      if (!liveItem || !liveItem.isAvailable) {
        throw conflict(`"${line.name}" is no longer available.`, undefined, 'ITEM_UNAVAILABLE');
      }
    }

    if (
      expectedTotalInr !== undefined &&
      Math.abs(Number(expectedTotalInr) - cart.pricing.totalInr) > 0.5
    ) {
      throw conflict(
        `Order total changed from ₹${expectedTotalInr} to ₹${cart.pricing.totalInr}. Please confirm the updated total.`,
        { updatedTotalInr: cart.pricing.totalInr },
        'PRICE_CHANGED'
      );
    }

    const user = store.getUserById(userId);
    const finalAddress = String(deliveryAddress || user?.defaultAddress || '').trim();
    if (finalAddress.length < 8) {
      throw badRequest('Please provide a valid delivery address.', undefined, 'INVALID_ADDRESS');
    }

    const now = new Date().toISOString();
    const orderId = `ord_${crypto.randomBytes(4).toString('hex')}`;
    const orderNumber = `TWG-${Math.floor(100000 + Math.random() * 900000)}`;
    const partner = DELIVERY_PARTNERS[Math.floor(Math.random() * DELIVERY_PARTNERS.length)];

    const order = {
      id: orderId,
      orderNumber,
      userId,
      restaurant: {
        id: restaurant.id,
        name: restaurant.name,
        neighborhood: restaurant.neighborhood,
        imageUrl: restaurant.imageUrl,
      },
      items: cart.items.map((item) => ({ ...item })),
      pricing: { ...cart.pricing },
      deliveryAddress: finalAddress,
      deliveryInstructions: String(deliveryInstructions || '').trim(),
      paymentMethod: 'Cash on Delivery / UPI on Delivery (Demo)',
      status: ORDER_STAGES[0].key,
      statusLabel: ORDER_STAGES[0].label,
      stageIndex: 0,
      estimatedMinutesTotal: restaurant.deliveryTimeMinutes,
      estimatedMinutesRemaining: restaurant.deliveryTimeMinutes,
      deliveryPartner: partner,
      timeline: [
        {
          key: ORDER_STAGES[0].key,
          label: ORDER_STAGES[0].label,
          description: ORDER_STAGES[0].description,
          timestamp: now,
        },
      ],
      createdAt: now,
      updatedAt: now,
    };

    store.getState().orders.unshift(order);
    store.save();
    cartService.clearCart(userId);
    scheduleNextStage(order.id);
    return order;
  }

  function listOrders(userId) {
    return store
      .getState()
      .orders.filter((o) => o.userId === userId)
      .sort((a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime());
  }

  function getOrderById(userId, orderId) {
    const order = store.getState().orders.find((o) => o.id === orderId || o.orderNumber === orderId);
    if (!order) throw notFound(`Order "${orderId}" not found.`, 'ORDER_NOT_FOUND');
    if (order.userId !== userId) {
      throw forbidden('You do not have access to another user’s order.', 'ORDER_ACCESS_DENIED');
    }
    return order;
  }

  function advanceOrder(userId, orderId) {
    const order = getOrderById(userId, orderId);
    if (order.status === 'DELIVERED') return order;
    advanceOrderInternal(order);
    if (order.status === 'DELIVERED') {
      clearOrderTimer(order.id);
    } else {
      scheduleNextStage(order.id);
    }
    return order;
  }

  return {
    ORDER_STAGES,
    placeOrder,
    listOrders,
    getOrderById,
    advanceOrder,
    resumeActiveSimulators,
    stopAllSimulators,
  };
}
