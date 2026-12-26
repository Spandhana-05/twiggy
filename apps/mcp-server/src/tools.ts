import { McpServer } from '@modelcontextprotocol/sdk/server/mcp.js';
import type { AuthContext } from './auth.js';
import { CommerceApiError, CommerceClient } from './commerceClient.js';
import { verifyMenuItemSafety, type VerifiableMenuItem } from './safety.js';
import {
  addToCartInput,
  getItemDetailsInput,
  getOrderStatusInput,
  getRestaurantMenuInput,
  placeOrderInput,
  removeFromCartInput,
  searchMenuItemsInput,
  searchRestaurantsInput,
  updateCartItemInput,
} from './schemas.js';

export const MCP_TOOL_NAMES = [
  'search_restaurants',
  'get_restaurant_menu',
  'search_menu_items',
  'get_item_details',
  'get_cart',
  'add_to_cart',
  'update_cart_item',
  'remove_from_cart',
  'clear_cart',
  'place_order',
  'get_order_status',
  'list_orders',
] as const;

function ok(payload: Record<string, unknown>) {
  return {
    content: [{ type: 'text' as const, text: JSON.stringify(payload) }],
    structuredContent: payload,
  };
}

function fail(code: string, message: string, details?: unknown) {
  const payload = { error: { code, message, ...(details !== undefined ? { details } : {}) } };
  return {
    isError: true,
    content: [{ type: 'text' as const, text: JSON.stringify(payload) }],
  };
}

function handleError(err: unknown) {
  if (err instanceof CommerceApiError) {
    return fail(err.code, err.message, err.details);
  }
  const msg = err instanceof Error ? err.message : 'Unexpected MCP tool error';
  return fail('MCP_TOOL_ERROR', msg);
}

export function createTwiggyMcpServer(authContext: AuthContext, commerceApiUrl: string): McpServer {
  const server = new McpServer({
    name: 'twiggy-mcp-server',
    version: '1.0.0',
  });

  const client = new CommerceClient(commerceApiUrl, authContext.token);

  server.tool(
    'search_restaurants',
    'Search and filter Twiggy restaurants by query, cuisine, delivery ETA, rating, price range, and open status.',
    searchRestaurantsInput,
    async (args) => {
      try {
        const res = await client.searchRestaurants(args);
        return ok(res);
      } catch (err) {
        return handleError(err);
      }
    }
  );

  server.tool(
    'get_restaurant_menu',
    'Fetch the authoritative menu for a specific restaurant, including verified allergen info, spice levels, prices, and prep times.',
    getRestaurantMenuInput,
    async ({ restaurantId }) => {
      try {
        const res = await client.getRestaurantMenu(restaurantId);
        return ok(res);
      } catch (err) {
        return handleError(err);
      }
    }
  );

  server.tool(
    'search_menu_items',
    'Search and strictly verify Twiggy dishes against dietary preferences, excluded allergens (unknown allergen = unsafe), budget in INR, spice level, and delivery time.',
    searchMenuItemsInput,
    async (args) => {
      try {
        const res = (await client.searchMenuItems({
          ...args,
          requireAvailable: args.openOnly ?? true,
        })) as {
          items?: VerifiableMenuItem[];
          excludedUnsafeSummary?: Record<string, unknown>;
          appliedConstraints?: Record<string, unknown>;
          totalMatched?: number;
        };

        // Defense-in-depth: independently re-verify every returned item in MCP layer
        const verifiedItems: VerifiableMenuItem[] = [];
        let recheckedBlocked = 0;
        for (const item of res.items ?? []) {
          const check = verifyMenuItemSafety(item, {
            excludeAllergens: args.excludeAllergens,
            vegetarianOnly: args.vegetarianOnly,
            veganOnly: args.veganOnly,
            maxPriceInr: args.maxPriceInr,
            maxDeliveryMinutes: args.maxDeliveryMinutes,
          });
          if (check.safe) {
            verifiedItems.push(item);
          } else {
            recheckedBlocked += 1;
          }
        }

        return ok({
          ...res,
          items: verifiedItems,
          totalMatched: verifiedItems.length,
          mcpSafetyLayer: {
            verifiedBy: 'twiggy-mcp-server',
            authenticatedUserId: authContext.user.id,
            recheckedBlocked,
          },
        });
      } catch (err) {
        return handleError(err);
      }
    }
  );

  server.tool(
    'get_item_details',
    'Look up authoritative details (price, availability, vegetarian flag, allergenStatus, ingredients) for a single dish.',
    getItemDetailsInput,
    async ({ menuItemId }) => {
      try {
        const res = await client.getItemDetails(menuItemId);
        return ok(res.item);
      } catch (err) {
        return handleError(err);
      }
    }
  );

  server.tool(
    'get_cart',
    'Fetch the authenticated user’s live cart with backend-calculated subtotal, delivery fee, GST, discount, and final total.',
    {},
    async () => {
      try {
        const res = await client.getCart();
        return ok(res.cart);
      } catch (err) {
        return handleError(err);
      }
    }
  );

  server.tool(
    'add_to_cart',
    'Add an item to the authenticated user’s cart ONLY after explicit user confirmation (`confirmedByUser: true`). Re-verifies live availability, price, and allergen safety.',
    addToCartInput,
    async (args) => {
      if (args.confirmedByUser !== true) {
        return fail(
          'CONFIRMATION_REQUIRED',
          'Refused to add item: explicit user confirmation (`confirmedByUser: true`) is required before modifying the cart.'
        );
      }
      try {
        // Independently verify live item data before mutating cart
        const { item } = await client.getItemDetails(args.menuItemId);
        if (args.safetyConstraints) {
          const check = verifyMenuItemSafety(
            item as unknown as VerifiableMenuItem,
            args.safetyConstraints
          );
          if (!check.safe) {
            return fail(
              'SAFETY_VERIFICATION_FAILED',
              `Blocked adding "${String(item.name)}" because it violated safety constraints.`,
              { violations: check.violations }
            );
          }
        }
        const res = await client.addToCart({
          menuItemId: args.menuItemId,
          quantity: args.quantity,
          replaceCart: args.replaceCart,
          ...(args.safetyConstraints ? { safetyConstraints: args.safetyConstraints } : {}),
        });
        return ok(res.cart);
      } catch (err) {
        return handleError(err);
      }
    }
  );

  server.tool(
    'update_cart_item',
    'Update the quantity of an item in the authenticated user’s cart (set quantity to 0 to remove it).',
    updateCartItemInput,
    async ({ menuItemId, quantity }) => {
      try {
        const res = await client.updateCartItem(menuItemId, quantity);
        return ok(res.cart);
      } catch (err) {
        return handleError(err);
      }
    }
  );

  server.tool(
    'remove_from_cart',
    'Remove a specific dish from the authenticated user’s cart.',
    removeFromCartInput,
    async ({ menuItemId }) => {
      try {
        const res = await client.removeFromCart(menuItemId);
        return ok(res.cart);
      } catch (err) {
        return handleError(err);
      }
    }
  );

  server.tool(
    'clear_cart',
    'Remove all items from the authenticated user’s cart.',
    {},
    async () => {
      try {
        const res = await client.clearCart();
        return ok(res.cart);
      } catch (err) {
        return handleError(err);
      }
    }
  );

  server.tool(
    'place_order',
    'Place an order from the authenticated user’s cart ONLY after explicit user confirmation (`confirmedByUser: true`). Enforces backend price and availability checks.',
    placeOrderInput,
    async (args) => {
      if (args.confirmedByUser !== true) {
        return fail(
          'CONFIRMATION_REQUIRED',
          'Refused to place order: explicit user confirmation (`confirmedByUser: true`) is required before checkout.'
        );
      }
      try {
        const res = await client.placeOrder(args);
        return ok(res.order);
      } catch (err) {
        return handleError(err);
      }
    }
  );

  server.tool(
    'get_order_status',
    'Get live simulated order status and timeline for an order owned by the authenticated user.',
    getOrderStatusInput,
    async ({ orderId }) => {
      try {
        const res = await client.getOrderStatus(orderId);
        return ok(res.order);
      } catch (err) {
        return handleError(err);
      }
    }
  );

  server.tool(
    'list_orders',
    'List all orders belonging strictly to the authenticated user.',
    {},
    async () => {
      try {
        const res = await client.listOrders();
        return ok(res);
      } catch (err) {
        return handleError(err);
      }
    }
  );

  return server;
}
