# TWIGGY — Your Food. Your Mood. Your AI.

A production-style, full-stack **AI-powered food ordering platform** built around three independent services:

1. **Twiggy Commerce API (`apps/commerce-api`)** — Node.js + Express backend powering restaurants, menus, user-scoped carts, transactional orders, a live 5-stage order status simulator, and the server-side Genie AI SSE orchestrator.
2. **Twiggy MCP Server (`apps/mcp-server`)** — TypeScript remote **Streamable HTTP** MCP server built with `@modelcontextprotocol/sdk`, exposing 12 schema-validated, authenticated, safety-verified food-ordering tools usable by both Genie Web and external AI assistants.
3. **Genie Web Application (`apps/web`)** — React + Vite + TypeScript frontend featuring warm cream & tangerine food-tech design, streaming AI responses, visible MCP tool execution timelines, live synchronized cart, dark/light mode, and real-time order tracking.

---

## Project Structure

```
.
├── data/
│   └── seed.json                # 10 restaurants, 40+ dishes (explicit allergens + unknown cases), offers, demo users
├── apps/
│   ├── commerce-api/            # Node.js + Express REST API + Genie SSE Orchestrator + Tests
│   ├── mcp-server/              # TypeScript Streamable HTTP MCP Server + Tests
│   └── web/                     # React + Vite + TypeScript Web App
├── .env.example                 # Root environment template
├── ARCHITECTURE.md              # System architecture, diagrams & safety invariants
├── API_DOCS.md                  # Full REST API & MCP tool contract reference
└── package.json                 # Workspace scripts
```

---

## Quick Start

### 1. Install Dependencies
```bash
npm install
```

### 2. Configure Environment (Optional for Local NLP Mode)
Copy the `.env.example` templates if you want custom secrets or LLM keys:
- `apps/commerce-api/.env.example` → `apps/commerce-api/.env`
- `apps/mcp-server/.env.example` → `apps/mcp-server/.env`
- `apps/web/.env.example` → `apps/web/.env`

### 3. Run All Three Components (3 terminals)

**Terminal 1 — Commerce API (`http://127.0.0.1:4000`):**
```bash
npm run dev:api
```

**Terminal 2 — Twiggy MCP Server (`http://127.0.0.1:4001/mcp`):**
```bash
npm run dev:mcp
```

**Terminal 3 — Genie Web App (`http://127.0.0.1:5173`):**
```bash
npm run dev:web
```

---

## Try the Signature Demo Flow

1. Open `http://localhost:5173`.
2. In the hero AI prompt bar, click **"Spicy veg · ₹300 · no peanuts"** (or type `"Order something spicy under ₹300 that arrives in 30 minutes, no peanuts, I'm vegetarian."`).
3. Watch Genie stream live, expand the **MCP Tool Execution** accordion (`search_menu_items`), and verify:
   - Peanut-containing spicy veg dishes (*Andhra Peanut Chilli Idli*, *Kung Pao Paneer*) are **blocked**.
   - Unknown-allergen dishes (*Chef's Secret Dragon Wonton Bowl*) are **treated as unsafe and blocked**.
   - Only verified safe matches under ₹300 and ≤ 30 min are recommended.
4. Click **Confirm Add** on any dish — Genie calls `add_to_cart` with `confirmedByUser: true` and updates your live cart.
5. Open **Cart**, optionally apply `GENIE50` or `SPICE20`, confirm delivery details, and click **Confirm & Place Order**.
6. Watch the **5-stage live order tracker** auto-advance (or click **Advance Stage (Simulate)**).
7. Click the **Arjun / Priya** persona button in the navbar to verify strict per-user cart and order isolation.

---

## Honest Notes on API Keys & Production Configuration

- **Genie AI Modes (`GENIE_PROVIDER` in `apps/commerce-api/.env`):**
  - `GEMINI_API_KEY`: Uses Google Gemini (`gemini-2.5-flash` by default) with real MCP function calling.
  - `OPENAI_API_KEY`: Uses OpenAI or any OpenAI-compatible API (`gpt-4o-mini` by default) with real MCP tool calling.
  - **No API key set (default `auto` → `local`):** Runs transparently labeled **Local NLP Mode**, which parses natural-language constraints locally (budget, ETA, dietary flags, allergens, spice, cuisine) and still executes the **exact same real remote MCP tools over Streamable HTTP**. Zero fake tool calls or mocked API responses.
- **Database:** Uses a persistent atomic JSON file store (`apps/commerce-api/data/twiggy-store.json`) seeded automatically from `data/seed.json` so it runs cleanly on Windows/macOS/Linux without native C++ build tools. Swap `JsonStore` for Postgres/SQLite in production.
- **Payments:** Demo Cash/UPI on Delivery only — no real payment gateway charges occur.
- **Authentication:** Uses HMAC-SHA256 signed JWTs and `scryptSync` password hashes. Set a strong random `JWT_SECRET` in production.

---

## Running Builds & Tests

```bash
npm run build
npm test
```

## External Dataset / Challenge Brief Note

This workspace initially contained no external dataset or challenge brief file, so Twiggy ships with a rich curated Indian food-tech dataset (`data/seed.json`) and clean, idiomatic MCP tool names (`search_restaurants`, `get_restaurant_menu`, `search_menu_items`, `get_item_details`, `get_cart`, `add_to_cart`, `update_cart_item`, `remove_from_cart`, `clear_cart`, `place_order`, `get_order_status`, `list_orders`). Both can be swapped seamlessly if an external brief is later supplied.

## Demo Accounts

| Persona | Email | Password | Saved Preferences |
|---|---|---|---|
| Arjun Mehta | `arjun@twiggy.ai` | `twiggy-demo` | Vegetarian, no peanuts, hot spice, ₹300 |
| Priya Sharma | `priya@twiggy.ai` | `twiggy-demo` | Any, no exclusions, medium spice, ₹450 |
