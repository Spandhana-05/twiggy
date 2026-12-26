import type {
  Cart,
  Category,
  GenieStatus,
  MenuItem,
  Offer,
  Order,
  Restaurant,
  User,
} from '../types';

export const API_BASE_URL = (import.meta.env.VITE_API_BASE_URL || 'http://localhost:4000').replace(/\/+$/, '');
export const MCP_INFO_URL = import.meta.env.VITE_MCP_INFO_URL || 'http://localhost:4001/.well-known/mcp-info';

export class ApiError extends Error {
  status: number;
  code: string;
  details?: unknown;

  constructor(status: number, code: string, message: string, details?: unknown) {
    super(message);
    this.status = status;
    this.code = code;
    this.details = details;
  }
}

async function apiFetch<T>(path: string, opts: RequestInit = {}, token?: string | null): Promise<T> {
  const res = await fetch(`${API_BASE_URL}${path}`, {
    ...opts,
    headers: {
      Accept: 'application/json',
      ...(opts.body ? { 'Content-Type': 'application/json' } : {}),
      ...(token ? { Authorization: `Bearer ${token}` } : {}),
      ...(opts.headers || {}),
    },
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) {
    throw new ApiError(
      res.status,
      data?.error?.code || 'REQUEST_FAILED',
      data?.error?.message || `Request failed (${res.status})`,
      data?.error?.details
    );
  }
  return data as T;
}

export const api = {
  getCategories: () => apiFetch<{ categories: Category[] }>('/api/menu/categories'),
  getOffers: () => apiFetch<{ offers: Offer[] }>('/api/menu/offers'),
  getGenieStatus: () => apiFetch<GenieStatus>('/api/genie/status'),
  getMcpInfo: async () => {
    const res = await fetch(MCP_INFO_URL);
    if (!res.ok) throw new Error('MCP info unavailable');
    return res.json() as Promise<{ name: string; transport: string; endpoint: string; tools: string[] }>;
  },

  getRestaurants: (params: Record<string, string | number | boolean | undefined> = {}) => {
    const qs = new URLSearchParams();
    Object.entries(params).forEach(([k, v]) => {
      if (v !== undefined && v !== '' && v !== 'all') qs.set(k, String(v));
    });
    const suffix = qs.toString() ? `?${qs}` : '';
    return apiFetch<{ count: number; restaurants: Restaurant[] }>(`/api/restaurants${suffix}`);
  },

  getRestaurantDetail: (id: string) =>
    apiFetch<{ restaurant: Restaurant }>(`/api/restaurants/${encodeURIComponent(id)}`),

  getMenuItems: (params: Record<string, string | number | boolean | undefined> = {}) => {
    const qs = new URLSearchParams();
    Object.entries(params).forEach(([k, v]) => {
      if (v !== undefined && v !== '' && v !== 'all') qs.set(k, String(v));
    });
    const suffix = qs.toString() ? `?${qs}` : '';
    return apiFetch<{ totalMatched: number; items: MenuItem[] }>(`/api/menu/items${suffix}`);
  },

  // Auth
  getDemoUsers: () => apiFetch<{ users: User[] }>('/api/auth/demo-users'),
  createDemoSession: (userId: string) =>
    apiFetch<{ token: string; user: User }>('/api/auth/demo-session', {
      method: 'POST',
      body: JSON.stringify({ userId }),
    }),
  login: (email: string, password: string) =>
    apiFetch<{ token: string; user: User }>('/api/auth/login', {
      method: 'POST',
      body: JSON.stringify({ email, password }),
    }),
  register: (payload: { name: string; email: string; password: string; defaultAddress?: string }) =>
    apiFetch<{ token: string; user: User }>('/api/auth/register', {
      method: 'POST',
      body: JSON.stringify(payload),
    }),
  getMe: (token: string) => apiFetch<{ user: User }>('/api/auth/me', {}, token),

  // Cart
  getCart: (token: string) => apiFetch<{ cart: Cart }>('/api/cart', {}, token),
  addToCart: (
    token: string,
    payload: { menuItemId: string; quantity?: number; replaceCart?: boolean; safetyConstraints?: Record<string, unknown> }
  ) =>
    apiFetch<{ cart: Cart }>(
      '/api/cart/items',
      { method: 'POST', body: JSON.stringify(payload) },
      token
    ),
  updateCartItem: (token: string, menuItemId: string, quantity: number) =>
    apiFetch<{ cart: Cart }>(
      `/api/cart/items/${encodeURIComponent(menuItemId)}`,
      { method: 'PATCH', body: JSON.stringify({ quantity }) },
      token
    ),
  removeCartItem: (token: string, menuItemId: string) =>
    apiFetch<{ cart: Cart }>(
      `/api/cart/items/${encodeURIComponent(menuItemId)}`,
      { method: 'DELETE' },
      token
    ),
  applyPromo: (token: string, promoCode: string | null) =>
    apiFetch<{ cart: Cart }>(
      '/api/cart/promo',
      { method: 'POST', body: JSON.stringify({ promoCode }) },
      token
    ),
  clearCart: (token: string) => apiFetch<{ cart: Cart }>('/api/cart', { method: 'DELETE' }, token),

  // Orders
  getOrders: (token: string) => apiFetch<{ count: number; orders: Order[] }>('/api/orders', {}, token),
  getOrder: (token: string, orderId: string) =>
    apiFetch<{ order: Order }>(`/api/orders/${encodeURIComponent(orderId)}`, {}, token),
  placeOrder: (
    token: string,
    payload: { deliveryAddress: string; deliveryInstructions?: string; confirmedByUser: true; expectedTotalInr: number }
  ) =>
    apiFetch<{ order: Order }>(
      '/api/orders',
      { method: 'POST', body: JSON.stringify(payload) },
      token
    ),
  advanceOrder: (token: string, orderId: string) =>
    apiFetch<{ order: Order }>(
      `/api/orders/${encodeURIComponent(orderId)}/advance`,
      { method: 'POST' },
      token
    ),
};

export interface GenieStreamEventHandler {
  onEvent: (event: string, data: Record<string, unknown>) => void;
}

export async function streamGenieChat({
  token,
  message,
  history,
  confirmedAction,
  signal,
  onEvent,
}: {
  token: string;
  message: string;
  history: Array<{ role: 'user' | 'assistant'; content: string }>;
  confirmedAction?: Record<string, unknown> | null;
  signal?: AbortSignal;
  onEvent: GenieStreamEventHandler['onEvent'];
}): Promise<void> {
  const res = await fetch(`${API_BASE_URL}/api/genie/chat`, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Accept: 'text/event-stream',
      Authorization: `Bearer ${token}`,
    },
    body: JSON.stringify({
      message,
      history,
      confirmedAction: confirmedAction ?? null,
    }),
    signal,
  });

  if (!res.ok) {
    const errJson = await res.json().catch(() => ({}));
    throw new ApiError(
      res.status,
      errJson?.error?.code || 'GENIE_STREAM_ERROR',
      errJson?.error?.message || `Genie stream failed (HTTP ${res.status})`
    );
  }

  const reader = res.body?.getReader();
  if (!reader) throw new Error('ReadableStream not supported in this browser.');

  const decoder = new TextDecoder();
  let buffer = '';

  while (true) {
    const { done, value } = await reader.read();
    if (done) break;
    buffer += decoder.decode(value, { stream: true });

    const blocks = buffer.split('\n\n');
    buffer = blocks.pop() ?? '';

    for (const block of blocks) {
      if (!block.trim()) continue;
      let eventName = 'message';
      const dataLines: string[] = [];
      for (const line of block.split('\n')) {
        if (line.startsWith('event:')) {
          eventName = line.slice(6).trim();
        } else if (line.startsWith('data:')) {
          dataLines.push(line.slice(5).trim());
        }
      }
      if (dataLines.length > 0) {
        try {
          const parsed = JSON.parse(dataLines.join('\n')) as Record<string, unknown>;
          onEvent(eventName, parsed);
        } catch {
          onEvent(eventName, { raw: dataLines.join('\n') });
        }
      }
    }
  }
}

export function formatInr(amount: number): string {
  const num = Number(amount || 0);
  return `₹${Number.isInteger(num) ? num : num.toFixed(2)}`;
}
