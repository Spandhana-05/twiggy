import assert from 'node:assert/strict';
import { after, before, describe, it } from 'node:test';
import { createMcpApp } from '../index.js';
import { verifyMenuItemSafety } from '../safety.js';

describe('Twiggy MCP Server Safety & Auth', () => {
  let server: ReturnType<ReturnType<typeof createMcpApp>['listen']>;
  let baseUrl = '';

  before(async () => {
    const app = createMcpApp({ commerceApiUrl: 'http://127.0.0.1:59999' });
    await new Promise<void>((resolve) => {
      server = app.listen(0, '127.0.0.1', () => resolve());
    });
    const addr = server.address();
    if (addr && typeof addr === 'object') {
      baseUrl = `http://127.0.0.1:${addr.port}`;
    }
  });

  after(() => {
    server?.close();
  });

  it('exposes health and /.well-known/mcp-info metadata', async () => {
    const res = await fetch(`${baseUrl}/.well-known/mcp-info`);
    assert.equal(res.status, 200);
    const body = (await res.json()) as { tools: string[]; transport: string };
    assert.equal(body.transport, 'Streamable HTTP');
    assert.ok(body.tools.includes('search_menu_items'));
    assert.ok(body.tools.includes('add_to_cart'));
    assert.ok(body.tools.includes('place_order'));
  });

  it('rejects unauthenticated requests to /mcp with 401', async () => {
    const res = await fetch(`${baseUrl}/mcp`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ jsonrpc: '2.0', method: 'tools/list', id: 1 }),
    });
    assert.equal(res.status, 401);
  });

  it('treats unknown allergen status as UNSAFE for allergy-sensitive requests', () => {
    const result = verifyMenuItemSafety(
      {
        id: 'mystery',
        name: 'Mystery Wonton Bowl',
        priceInr: 259,
        isVegetarian: true,
        isVegan: false,
        allergenStatus: 'unknown',
        allergens: [],
        isAvailable: true,
        restaurant: { id: 'r1', name: 'Wok', deliveryTimeMinutes: 25, isOpen: true },
      },
      { excludeAllergens: ['peanuts'], vegetarianOnly: true, maxPriceInr: 300 }
    );
    assert.equal(result.safe, false);
    assert.ok(result.violations.some((v) => v.includes('UNSAFE')));
  });

  it('blocks dishes containing excluded allergens or exceeding budget/ETA', () => {
    const result = verifyMenuItemSafety(
      {
        id: 'peanut-idli',
        name: 'Andhra Peanut Idli',
        priceInr: 320,
        isVegetarian: true,
        isVegan: true,
        allergenStatus: 'verified',
        allergens: ['peanuts'],
        isAvailable: true,
        restaurant: { id: 'r2', name: 'Darbar', deliveryTimeMinutes: 40, isOpen: true },
      },
      { excludeAllergens: ['peanut'], maxPriceInr: 300, maxDeliveryMinutes: 30 }
    );
    assert.equal(result.safe, false);
    assert.equal(result.violations.length, 3);
  });

  it('approves verified safe dish matching all constraints', () => {
    const result = verifyMenuItemSafety(
      {
        id: 'fiery-paneer',
        name: 'Fiery Paneer Tikka Bowl',
        priceInr: 269,
        isVegetarian: true,
        isVegan: false,
        allergenStatus: 'verified',
        allergens: ['dairy'],
        isAvailable: true,
        restaurant: { id: 'r1', name: 'Spice Route', deliveryTimeMinutes: 24, isOpen: true },
      },
      { excludeAllergens: ['peanuts'], vegetarianOnly: true, maxPriceInr: 300, maxDeliveryMinutes: 30 }
    );
    assert.equal(result.safe, true);
    assert.equal(result.violations.length, 0);
  });
});
