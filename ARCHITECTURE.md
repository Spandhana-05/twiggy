# TWIGGY Architecture

This document describes the three-component architecture, security boundaries, MCP tool execution flow, and safety invariants powering **TWIGGY – Your Food. Your Mood. Your AI.**

## System Overview

```mermaid
flowchart LR
    Web["Genie Web App (React + Vite)\nPort 5173"]
    ExtAI["External AI Assistant\n(Claude / Cursor / MCP Client)"]
    API["Twiggy Commerce API (Express)\nPort 4000\n+ Genie SSE Orchestrator"]
    MCP["Twiggy MCP Server (TypeScript)\nPort 4001 · /mcp (Streamable HTTP)"]
    DB["Persistent Store (JSON DB)\nSeeded from data/seed.json"]
    LLM["Gemini / OpenAI API\n(Optional — Server-Side Only)"]

    Web -- "REST + SSE (Bearer JWT)" --> API
    API -- "MCP Client SDK (Bearer JWT)" --> MCP
    ExtAI -- "Streamable HTTP (Bearer JWT)" --> MCP
    MCP -- "Verified REST Calls (Bearer JWT)" --> API
    API -- "Read / Atomic Write" --> DB
    API -. "Function Calling (if key set)" .-> LLM
```

### Why This Architecture Matters
1. **Single Tool Contract for Everyone:** Both the built-in Genie Web App and any external MCP-compatible assistant invoke the **exact same remote Streamable HTTP MCP tools** at `/mcp`.
2. **Zero Browser Secrets:** `GEMINI_API_KEY`, `OPENAI_API_KEY`, and `JWT_SECRET` never leave the server.
3. **Defense-in-Depth Safety:** Allergy, vegetarian, budget, ETA, and confirmation rules are enforced independently in **both** the MCP Server (`apps/mcp-server/src/safety.ts`) **and** the Commerce API (`apps/commerce-api/src/utils/safety.js`).
4. **Per-User Zero-Trust Forwarding:** The user's Bearer JWT flows from Browser → Genie Orchestrator → MCP Server → Commerce API. The MCP server validates every token via `/api/auth/me` and forwards it to scope every cart and order operation strictly to `req.user.id`.

---

## Request Flow: Allergy-Safe Natural Language Order

```mermaid
sequenceDiagram
    participant U as User (Browser)
    participant G as Genie Orchestrator (API)
    participant M as MCP Server (/mcp)
    participant C as Commerce API

    U->>G: POST /api/genie/chat ("Spicy veg < ₹300, 30 min, no peanuts")
    G->>M: Streamable HTTP: tools/list (Bearer JWT)
    M-->>G: 12 verified MCP tool schemas
    G->>M: tools/call search_menu_items(constraints)
    M->>C: GET /api/menu/items?vegetarianOnly=true&excludeAllergens=peanuts...
    C-->>M: Verified safe items + excluded unsafe summary
    M->>M: Re-verify allergenStatus === "verified" & budget/ETA
    M-->>G: Structured verified payload
    G-->>U: SSE tool_start, tool_result, recommendations, streaming tokens
    Note over U,G: Nothing added yet — explicit confirmation required!
    U->>G: Click "Confirm Add" (confirmedAction: add_to_cart)
    G->>M: tools/call add_to_cart(confirmedByUser: true, safetyConstraints)
    M->>C: GET /api/menu/items/:id (fresh check)
    M->>C: POST /api/cart/items
    C-->>M: Updated cart with live backend pricing
    M-->>G: Cart state
    G-->>U: SSE cart_updated + confirmation message
```

---

## Safety Invariants

| Invariant | Enforcement Point | Failure Behavior |
|---|---|---|
| Never recommend dishes containing excluded allergens | Commerce API + MCP Server | Excluded from results; returned in `excludedUnsafeSummary` |
| Treat `allergenStatus: "unknown"` as **unsafe** on allergy requests | Commerce API + MCP Server | Blocked and logged in `unknownAllergenInfo` |
| Verify vegetarian/vegan status from actual menu booleans | Commerce API + MCP Server | Rejects non-veg items even if prompt text claims otherwise |
| Never exceed stated budget (`maxPriceInr`) | Commerce API + MCP Server | Blocked with `OVER_BUDGET` violation |
| Never mutate cart or place order without explicit confirmation | Genie Orchestrator + MCP Server + Commerce API | Free-form LLM calls have `confirmedByUser` forced to `false`; returns `CONFIRMATION_REQUIRED` |
| Backend-authoritative pricing & availability | `cartService.js` & `orderService.js` | Always recalculates from live catalog; rejects closed restaurants and changed totals |
| Strict user isolation | `auth.js`, `cartService.js`, `orderService.js` | Returns `401` without valid JWT and `403` on cross-user order access |

---

## Order Status Simulator

Every placed order starts at `ORDER_PLACED` and automatically advances every `ORDER_STAGE_INTERVAL_MS` (default `12000 ms`):

`ORDER_PLACED` → `RESTAURANT_CONFIRMED` → `PREPARING_FOOD` → `OUT_FOR_DELIVERY` → `DELIVERED`

Users can also step immediately using `POST /api/orders/:id/advance` from the UI for quick demos.
