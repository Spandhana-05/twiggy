export class CommerceApiError extends Error {
  public readonly statusCode: number;
  public readonly code: string;
  public readonly details?: unknown;

  constructor(statusCode: number, code: string, message: string, details?: unknown) {
    super(message);
    this.name = 'CommerceApiError';
    this.statusCode = statusCode;
    this.code = code;
    this.details = details;
  }
}

export class CommerceClient {
  private readonly baseUrl: string;
  private readonly token: string;

  constructor(baseUrl: string, token: string) {
    this.baseUrl = baseUrl.replace(/\/+$/, '');
    this.token = token;
  }

  private async request<T>(method: string, path: string, body?: unknown): Promise<T> {
    const res = await fetch(`${this.baseUrl}${path}`, {
      method,
      headers: {
        Authorization: `Bearer ${this.token}`,
        Accept: 'application/json',
        ...(body !== undefined ? { 'Content-Type': 'application/json' } : {}),
      },
      ...(body !== undefined ? { body: JSON.stringify(body) } : {}),
    });

    const json = (await res.json().catch(() => ({}))) as {
      error?: { code?: string; message?: string; details?: unknown };
    };

    if (!res.ok) {
      throw new CommerceApiError(
        res.status,
        json.error?.code ?? 'COMMERCE_API_ERROR',
        json.error?.message ?? `Commerce API returned HTTP ${res.status}`,
        json.error?.details
      );
    }

    return json as T;
  }

  searchRestaurants(params: Record<string, string | number | boolean | undefined>) {
    const qs = new URLSearchParams();
    for (const [k, v] of Object.entries(params)) {
      if (v !== undefined && v !== '') qs.set(k, String(v));
    }
    const suffix = qs.toString() ? `?${qs.toString()}` : '';
    return this.request<{ count: number; restaurants: unknown[] }>('GET', `/api/restaurants${suffix}`);
  }

  getRestaurantMenu(restaurantId: string) {
    return this.request<{ restaurant: Record<string, unknown>; items: unknown[] }>(
      'GET',
      `/api/restaurants/${encodeURIComponent(restaurantId)}/menu`
    );
  }

  searchMenuItems(params: Record<string, string | number | boolean | string[] | undefined>) {
    const qs = new URLSearchParams();
    for (const [k, v] of Object.entries(params)) {
      if (v === undefined || v === '') continue;
      if (Array.isArray(v)) {
        if (v.length) qs.set(k, v.join(','));
      } else {
        qs.set(k, String(v));
      }
    }
    const suffix = qs.toString() ? `?${qs.toString()}` : '';
    return this.request<Record<string, unknown>>('GET', `/api/menu/items${suffix}`);
  }

  getItemDetails(itemId: string) {
    return this.request<{ item: Record<string, unknown> }>(
      'GET',
      `/api/menu/items/${encodeURIComponent(itemId)}`
    );
  }

  getCart() {
    return this.request<{ cart: Record<string, unknown> }>('GET', '/api/cart');
  }

  addToCart(payload: Record<string, unknown>) {
    return this.request<{ cart: Record<string, unknown> }>('POST', '/api/cart/items', payload);
  }

  updateCartItem(menuItemId: string, quantity: number) {
    return this.request<{ cart: Record<string, unknown> }>(
      'PATCH',
      `/api/cart/items/${encodeURIComponent(menuItemId)}`,
      { quantity }
    );
  }

  removeFromCart(menuItemId: string) {
    return this.request<{ cart: Record<string, unknown> }>(
      'DELETE',
      `/api/cart/items/${encodeURIComponent(menuItemId)}`
    );
  }

  clearCart() {
    return this.request<{ cart: Record<string, unknown> }>('DELETE', '/api/cart');
  }

  placeOrder(payload: Record<string, unknown>) {
    return this.request<{ order: Record<string, unknown> }>('POST', '/api/orders', payload);
  }

  getOrderStatus(orderId: string) {
    return this.request<{ order: Record<string, unknown> }>(
      'GET',
      `/api/orders/${encodeURIComponent(orderId)}`
    );
  }

  listOrders() {
    return this.request<{ count: number; orders: unknown[] }>('GET', '/api/orders');
  }
}
