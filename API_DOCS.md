# TWIGGY API & MCP Tool Documentation

## 1. Commerce API (`http://127.0.0.1:4000`)

### Health
- `GET /health` — Service status and seeded counts.

### Authentication (`/api/auth`)
- `GET /api/auth/demo-users` — Lists available demo accounts (`arjun@twiggy.ai`, `priya@twiggy.ai`).
- `POST /api/auth/register` — `{ name, email, password, defaultAddress? }` → `{ token, user }`.
- `POST /api/auth/login` — `{ email, password }` → `{ token, user }`.
- `POST /api/auth/demo-session` — `{ userId }` (seeded demo accounts only) → `{ token, user }`.
- `GET /api/auth/me` *(Bearer JWT)* — Current authenticated user profile.
- `PATCH /api/auth/preferences` *(Bearer JWT)* — Update dietary/allergen/budget preferences.

### Catalog (`/api/restaurants` & `/api/menu`)
- `GET /api/restaurants?q=&cuisine=&openOnly=&maxDeliveryMinutes=&priceRange=&minRating=&sortBy=`
- `GET /api/restaurants/:id` — Full restaurant details including menu array.
- `GET /api/restaurants/:id/menu` — Restaurant summary + menu items.
- `GET /api/menu/categories` — Food category cards.
- `GET /api/menu/offers` — Promo offers (`GENIE50`, `SPICE20`, `FREEDEL`).
- `GET /api/menu/items?q=&cuisine=&maxPriceInr=&maxDeliveryMinutes=&vegetarianOnly=&veganOnly=&excludeAllergens=&spiceLevels=&trendingOnly=&openOnly=&sortBy=&limit=`
- `GET /api/menu/items/:id` — Authoritative dish details with live restaurant metadata.

### Cart (`/api/cart`) — *All endpoints require Bearer JWT*
- `GET /api/cart` — Hydrated user cart with backend-calculated `pricing` (`subtotalInr`, `discountInr`, `deliveryFeeInr`, `platformFeeInr`, `taxInr`, `totalInr`).
- `POST /api/cart/items` — `{ menuItemId, quantity?, replaceCart?, safetyConstraints? }`.
- `PATCH /api/cart/items/:menuItemId` — `{ quantity }` (`0` removes item).
- `DELETE /api/cart/items/:menuItemId` — Remove item from cart.
- `POST /api/cart/promo` — `{ promoCode }` (`null` removes promo).
- `DELETE /api/cart` — Clear user's cart.

### Orders (`/api/orders`) — *All endpoints require Bearer JWT*
- `GET /api/orders/stages` — Ordered list of the 5 lifecycle stages.
- `GET /api/orders` — Authenticated user's order history.
- `POST /api/orders` — `{ confirmedByUser: true, deliveryAddress?, deliveryInstructions?, expectedTotalInr? }`.
- `GET /api/orders/:id` — Single order with timeline (returns `403` if owned by another user).
- `POST /api/orders/:id/advance` — Advance live simulator by one stage.

### Genie AI Orchestrator (`/api/genie`)
- `GET /api/genie/status` — Active provider (`gemini`, `openai`, or `local`), model, and MCP endpoint.
- `POST /api/genie/chat` *(Bearer JWT, SSE stream)* — `{ message, history?, confirmedAction? }`.
  - SSE events: `meta`, `thinking`, `tool_start`, `tool_result`, `recommendations`, `token`, `cart_updated`, `order_placed`, `done`, `error`.

---

## 2. Twiggy MCP Server (`http://127.0.0.1:4001/mcp`)

- **Transport:** Remote Streamable HTTP (`POST /mcp`)
- **Auth:** `Authorization: Bearer <JWT>` on every request (returns HTTP `401` JSON-RPC error if missing/invalid).
- **Discovery:**
  - `GET /health`
  - `GET /.well-known/mcp-info`

### Exposed Tools (12)

| Tool Name | Key Inputs | Safety / Auth Notes |
|---|---|---|
| `search_restaurants` | `query`, `cuisine`, `maxDeliveryMinutes`, `priceRange`, `minRating`, `openOnly`, `sortBy` | Public catalog query (auth still required on `/mcp`) |
| `get_restaurant_menu` | `restaurantId` | Returns authoritative menu + allergen flags |
| `search_menu_items` | `query`, `cuisine`, `maxPriceInr`, `maxDeliveryMinutes`, `vegetarianOnly`, `veganOnly`, `excludeAllergens[]`, `spiceLevels[]`, `openOnly`, `sortBy`, `limit` | Double-layer safety check; unknown allergens = UNSAFE |
| `get_item_details` | `menuItemId` | Verifies live price, availability, and allergen record |
| `get_cart` | *(none)* | Scoped strictly to authenticated user |
| `add_to_cart` | `menuItemId`, `quantity`, `confirmedByUser`, `replaceCart?`, `safetyConstraints?` | Requires `confirmedByUser: true`; re-verifies live item safety |
| `update_cart_item` | `menuItemId`, `quantity` | Scoped strictly to authenticated user |
| `remove_from_cart` | `menuItemId` | Scoped strictly to authenticated user |
| `clear_cart` | *(none)* | Scoped strictly to authenticated user |
| `place_order` | `confirmedByUser`, `deliveryAddress?`, `deliveryInstructions?`, `expectedTotalInr?` | Requires `confirmedByUser: true`; validates price & open status |
| `get_order_status` | `orderId` | Scoped strictly to owning user (`403` otherwise) |
| `list_orders` | *(none)* | Scoped strictly to authenticated user |
