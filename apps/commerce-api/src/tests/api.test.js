import assert from 'node:assert/strict';
import path from 'node:path';
import { after, before, describe, it } from 'node:test';
import { fileURLToPath } from 'node:url';
import { createApp } from '../app.js';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const testConfig = {
  port: 0,
  host: '127.0.0.1',
  jwtSecret: 'test-secret-twiggy-commerce-api-32-chars!!',
  tokenTtlSeconds: 3600,
  corsOrigins: [
    'http://localhost:5173',
    'http://localhost:5174',
    'http://127.0.0.1:5173',
    'http://127.0.0.1:5174',
  ],
  mcpServerUrl: 'http://127.0.0.1:4001/mcp',
  seedFile: path.resolve(__dirname, '../../../../data/seed.json'),
  dbFile: path.resolve(__dirname, './tmp-test-store.json'),
  orderStageIntervalMs: 60000,
  genie: { requestedProvider: 'local', geminiApiKey: '', openaiApiKey: '' },
};

describe('Twiggy Commerce API', () => {
  let server;
  let baseUrl;
  let arjunToken;
  let priyaToken;
  let orderService;

  before(async () => {
    const built = createApp({ cfg: testConfig, persist: false, enableSimulator: false });
    orderService = built.orderService;
    await new Promise((resolve) => {
      server = built.app.listen(0, '127.0.0.1', resolve);
    });
    const addr = server.address();
    baseUrl = `http://127.0.0.1:${addr.port}`;

    // Login both demo users
    const resA = await fetch(`${baseUrl}/api/auth/demo-session`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ userId: 'user_arjun' }),
    });
    arjunToken = (await resA.json()).token;

    const resP = await fetch(`${baseUrl}/api/auth/demo-session`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ userId: 'user_priya' }),
    });
    priyaToken = (await resP.json()).token;
  });

  after(() => {
    orderService?.stopAllSimulators();
    server?.close();
  });

  it('returns healthy status and seeded catalog', async () => {
    const res = await fetch(`${baseUrl}/health`);
    assert.equal(res.status, 200);
    const body = await res.json();
    assert.equal(body.status, 'ok');
    assert.ok(body.restaurants >= 10);
    assert.ok(body.menuItems >= 30);
  });

  it('filters spicy veg dishes under ₹300 in 30 min excluding peanuts AND unknown allergens', async () => {
    const qs = new URLSearchParams({
      vegetarianOnly: 'true',
      excludeAllergens: 'peanuts',
      spiceLevels: 'hot,extra_hot',
      maxPriceInr: '300',
      maxDeliveryMinutes: '30',
      openOnly: 'true',
      requireAvailable: 'true',
    });
    const res = await fetch(`${baseUrl}/api/menu/items?${qs}`);
    assert.equal(res.status, 200);
    const body = await res.json();
    assert.ok(body.items.length >= 4, 'Expected multiple verified spicy veg peanut-free dishes');

    for (const item of body.items) {
      assert.equal(item.isVegetarian, true);
      assert.ok(item.priceInr <= 300, `${item.name} exceeded budget`);
      assert.ok(item.restaurant.deliveryTimeMinutes <= 30, `${item.name} exceeded ETA`);
      assert.equal(item.allergenStatus, 'verified', `${item.name} must have verified allergen info`);
      assert.equal(item.allergens.includes('peanuts'), false, `${item.name} must not contain peanuts`);
    }

    const blockedAllergenIds = body.excludedUnsafeSummary.containsExcludedAllergen.map((e) => e.id);
    assert.ok(blockedAllergenIds.includes('item_andhra_peanut_idli'));
    assert.ok(blockedAllergenIds.includes('item_kung_pao_paneer'));

    const blockedUnknownIds = body.excludedUnsafeSummary.unknownAllergenInfo.map((e) => e.id);
    assert.ok(blockedUnknownIds.includes('item_mystery_wonton_bowl'));
  });

  it('blocks adding an item with excluded allergens or from closed restaurants', async () => {
    const unsafeRes = await fetch(`${baseUrl}/api/cart/items`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${arjunToken}` },
      body: JSON.stringify({
        menuItemId: 'item_andhra_peanut_idli',
        quantity: 1,
        safetyConstraints: { excludeAllergens: ['peanuts'] },
      }),
    });
    assert.equal(unsafeRes.status, 409);

    const closedRes = await fetch(`${baseUrl}/api/cart/items`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${arjunToken}` },
      body: JSON.stringify({ menuItemId: 'item_malabar_prawn_curry', quantity: 1 }),
    });
    assert.equal(closedRes.status, 409);
  });

  it('enforces strict confirmation on order placement and per-user cart/order isolation', async () => {
    // Arjun adds a safe dish
    const addRes = await fetch(`${baseUrl}/api/cart/items`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${arjunToken}` },
      body: JSON.stringify({
        menuItemId: 'item_fiery_paneer_bowl',
        quantity: 1,
        safetyConstraints: { excludeAllergens: ['peanuts'], vegetarianOnly: true, maxPriceInr: 300 },
      }),
    });
    assert.equal(addRes.status, 201);
    const { cart: arjunCart } = await addRes.json();
    assert.equal(arjunCart.pricing.subtotalInr, 269);

    // Priya's cart must still be empty
    const priyaCartRes = await fetch(`${baseUrl}/api/cart`, {
      headers: { Authorization: `Bearer ${priyaToken}` },
    });
    const { cart: priyaCart } = await priyaCartRes.json();
    assert.equal(priyaCart.items.length, 0);

    // Placing order without confirmation MUST fail
    const unconfirmed = await fetch(`${baseUrl}/api/orders`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${arjunToken}` },
      body: JSON.stringify({ confirmedByUser: false }),
    });
    assert.equal(unconfirmed.status, 400);

    // Placing order WITH confirmation succeeds
    const confirmed = await fetch(`${baseUrl}/api/orders`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${arjunToken}` },
      body: JSON.stringify({
        confirmedByUser: true,
        expectedTotalInr: arjunCart.pricing.totalInr,
      }),
    });
    assert.equal(confirmed.status, 201);
    const { order } = await confirmed.json();
    assert.equal(order.status, 'ORDER_PLACED');

    // Priya MUST get 403 trying to read Arjun's order
    const crossUserRes = await fetch(`${baseUrl}/api/orders/${order.id}`, {
      headers: { Authorization: `Bearer ${priyaToken}` },
    });
    assert.equal(crossUserRes.status, 403);

    // Order status simulator advance
    const advRes = await fetch(`${baseUrl}/api/orders/${order.id}/advance`, {
      method: 'POST',
      headers: { Authorization: `Bearer ${arjunToken}` },
    });
    assert.equal(advRes.status, 200);
    const { order: advanced } = await advRes.json();
    assert.equal(advanced.status, 'RESTAURANT_CONFIRMED');
  });

  it('rejects unauthenticated access to protected cart and order endpoints', async () => {
    const res = await fetch(`${baseUrl}/api/cart`);
    assert.equal(res.status, 401);
    const res2 = await fetch(`${baseUrl}/api/orders`);
    assert.equal(res2.status, 401);
  });

  it('enforces explicit CORS allowlist and handles OPTIONS preflight requests', async () => {
    const allowedOrigins = [
      'http://localhost:5173',
      'http://localhost:5174',
      'http://127.0.0.1:5173',
      'http://127.0.0.1:5174',
    ];

    for (const origin of allowedOrigins) {
      const preflight = await fetch(`${baseUrl}/api/cart/items/item_fiery_paneer_bowl`, {
        method: 'OPTIONS',
        headers: {
          Origin: origin,
          'Access-Control-Request-Method': 'PATCH',
          'Access-Control-Request-Headers': 'Authorization, Content-Type',
        },
      });
      assert.equal(preflight.status, 204, `Expected 204 preflight for ${origin}`);
      assert.equal(preflight.headers.get('access-control-allow-origin'), origin);
      assert.equal(preflight.headers.get('access-control-allow-credentials'), 'true');
      const allowMethods = preflight.headers.get('access-control-allow-methods') || '';
      for (const m of ['GET', 'POST', 'PUT', 'PATCH', 'DELETE', 'OPTIONS']) {
        assert.ok(allowMethods.includes(m), `Expected method ${m} allowed for ${origin}`);
      }
      const allowHeaders = (preflight.headers.get('access-control-allow-headers') || '').toLowerCase();
      assert.ok(allowHeaders.includes('authorization'));
      assert.ok(allowHeaders.includes('content-type'));
    }

    const blocked = await fetch(`${baseUrl}/health`, {
      headers: { Origin: 'https://evil.example' },
    });
    assert.equal(blocked.headers.get('access-control-allow-origin'), null);
  });
});
