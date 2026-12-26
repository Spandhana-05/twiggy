import { Client } from '@modelcontextprotocol/sdk/client/index.js';
import { StreamableHTTPClientTransport } from '@modelcontextprotocol/sdk/client/streamableHttp.js';
import { config as defaultConfig, resolveGenieProvider } from '../config.js';
import { normalizeAllergen } from '../utils/safety.js';

const SYSTEM_PROMPT = `You are Genie, the AI food-ordering assistant for TWIGGY — Your Food. Your Mood. Your AI.

Strict safety and honesty rules:
1. ALWAYS use the MCP tools to look up restaurants, dishes, allergens, prices, delivery times, cart state, and order status. NEVER invent dishes, prices, ratings, or delivery times.
2. NEVER claim a dish is vegetarian, vegan, or allergen-free unless verified in tool output (\`safetyVerification.allergenStatus === "verified"\` and matching flags).
3. When a user excludes an allergen (e.g., "no peanuts"), pass \`excludeAllergens\` to \`search_menu_items\`. Unknown allergen info is ALWAYS treated as unsafe and excluded.
4. NEVER exceed the user's stated budget (\`maxPriceInr\`) or delivery limit (\`maxDeliveryMinutes\`).
5. NEVER call \`add_to_cart\` or \`place_order\` unless the user has explicitly confirmed that exact action. Always present clear recommendations first and ask for confirmation before adding or ordering.
6. Keep responses warm, concise, appetite-whetting, and transparent about why each dish matches the request (budget, ETA, spice, verified safety). Mention excluded unsafe dishes briefly when relevant so the user knows Twiggy protected them.`;

function parseNaturalLanguageConstraints(text) {
  const lower = String(text || '').toLowerCase();

  // Budget extraction: "under ₹300", "below 200", "less than rs 250", "max 300", "₹250 budget"
  let maxPriceInr;
  const budgetMatch =
    lower.match(/(?:under|below|less than|within|max(?:imum)?|up to|upto|budget(?:\s+of)?)\s*(?:₹|rs\.?|inr)?\s*(\d{2,4})/) ||
    lower.match(/(?:₹|rs\.?)\s*(\d{2,4})\s*(?:or less|max|budget|limit)?/);
  if (budgetMatch) maxPriceInr = Number(budgetMatch[1]);

  // Delivery time extraction: "in 30 minutes", "under 25 min", "within 20 mins"
  let maxDeliveryMinutes;
  const timeMatch = lower.match(/(?:in|within|under|below|less than|max)\s*(\d{1,3})\s*(?:min|mins|minute|minutes)\b/);
  if (timeMatch) maxDeliveryMinutes = Number(timeMatch[1]);
  else if (/\b(?:super fast|quick|asap|fastest)\b/.test(lower)) maxDeliveryMinutes = 25;

  // Dietary
  const veganOnly = /\bvegan\b/.test(lower);
  const vegetarianOnly = veganOnly || /\b(?:vegetarian|veg|no meat|meatless|pure veg)\b/.test(lower);

  // Excluded allergens
  const excludeAllergens = [];
  const allergenPatterns = [
    { regex: /(?:no|without|avoid|free of|allergic to|allergy to|exclude)\s+(?:any\s+)?peanuts?|peanut[- ]free|no groundnuts?/, allergen: 'peanuts' },
    { regex: /(?:no|without|avoid|free of|allergic to|allergy to|exclude)\s+(?:any\s+)?(?:tree\s+)?nuts?|nut[- ]free|cashew[- ]free|almond[- ]free/, allergen: 'tree_nuts' },
    { regex: /(?:no|without|avoid|free of|allergic to|allergy to|exclude)\s+(?:any\s+)?(?:dairy|milk|lactose|cheese)|dairy[- ]free|lactose[- ]free/, allergen: 'dairy' },
    { regex: /(?:no|without|avoid|free of|allergic to|allergy to|exclude)\s+(?:any\s+)?(?:gluten|wheat)|gluten[- ]free/, allergen: 'gluten' },
    { regex: /(?:no|without|avoid|free of|allergic to|allergy to|exclude)\s+(?:any\s+)?soy(?:a)?|soy[- ]free/, allergen: 'soy' },
    { regex: /(?:no|without|avoid|free of|allergic to|allergy to|exclude)\s+(?:any\s+)?(?:shellfish|prawn|prawns|shrimp|seafood)|shellfish[- ]free/, allergen: 'shellfish' },
    { regex: /(?:no|without|avoid|free of|allergic to|allergy to|exclude)\s+(?:any\s+)?sesame|sesame[- ]free/, allergen: 'sesame' },
    { regex: /(?:no|without|avoid|free of|allergic to|allergy to|exclude)\s+(?:any\s+)?eggs?|egg[- ]?free|eggless/, allergen: 'egg' },
  ];
  for (const p of allergenPatterns) {
    if (p.regex.test(lower)) excludeAllergens.push(normalizeAllergen(p.allergen));
  }

  // Spice level
  const spiceLevels = [];
  if (/\b(?:extra hot|extra spicy|super spicy|fiery|very spicy)\b/.test(lower)) {
    spiceLevels.push('hot', 'extra_hot');
  } else if (/\b(?:spicy|hot|chilli|chili|schezwan|guntur|tangy spicy)\b/.test(lower)) {
    spiceLevels.push('hot', 'extra_hot');
  } else if (/\b(?:mild|not spicy|no spice|light spice)\b/.test(lower)) {
    spiceLevels.push('mild');
  } else if (/\b(?:medium spice|moderately spicy)\b/.test(lower)) {
    spiceLevels.push('medium');
  }

  // Cuisine / mood keyword
  let cuisine;
  if (/\bsouth indian|dosa|idli|uthappam\b/.test(lower)) cuisine = 'South Indian';
  else if (/\bnorth indian|paneer|dal|naan|curry|makhani\b/.test(lower)) cuisine = 'North Indian';
  else if (/\bchinese|noodles|fried rice|wok|hakka|schezwan\b/.test(lower)) cuisine = 'Indo-Chinese';
  else if (/\bpizza|pasta|italian|margherita\b/.test(lower)) cuisine = 'Pizza';
  else if (/\bhealthy|salad|quinoa|protein|low[- ]cal|fit|bowl\b/.test(lower)) cuisine = 'Healthy';
  else if (/\bchaat|street food|pani puri|samosa\b/.test(lower)) cuisine = 'Street Food';
  else if (/\bbiryani|hyderabadi|dum\b/.test(lower)) cuisine = 'Biryani';
  else if (/\bwrap|roll|burger|fries|melt\b/.test(lower)) cuisine = 'Wraps';
  else if (/\bdessert|sweet|cake|chocolate|kulfi|gulab jamun|lassi\b/.test(lower)) cuisine = 'Dessert';

  let query = '';
  if (/\bcheesy|cheese|mozzarella|cheddar|melt\b/.test(lower)) query = 'cheese';
  else if (/\bhealthy|salad|quinoa|millet|protein\b/.test(lower)) query = 'healthy';
  else if (/\bsurprise\b/.test(lower) && spiceLevels.length > 0) query = '';
  else if (/\bdosa\b/.test(lower)) query = 'dosa';
  else if (/\bpaneer\b/.test(lower)) query = 'paneer';
  else if (/\bnoodles\b/.test(lower)) query = 'noodles';
  else if (/\bbiryani\b/.test(lower)) query = 'biryani';
  else if (/\bpizza\b/.test(lower)) query = 'pizza';
  else if (/\bburger\b/.test(lower)) query = 'burger';
  else if (/\broll|wrap\b/.test(lower)) query = 'roll';
  else if (/\bchocolate|lava|cake\b/.test(lower)) query = 'chocolate';
  else if (/\bdessert|sweet\b/.test(lower)) query = 'sweet';
  else if (/\bchaat|puri\b/.test(lower)) query = 'chaat';

  const wantsCart = /\b(?:show|view|check|what'?s in|my)\s+cart\b/.test(lower);
  const wantsOrders = /\b(?:track|where is|status|my orders?|recent order)\b/.test(lower);
  const wantsRestaurants = /\b(?:list|show|all|popular|best)\s+restaurants?\b/.test(lower);

  return {
    constraints: {
      query: query || undefined,
      cuisine: cuisine || undefined,
      maxPriceInr,
      maxDeliveryMinutes,
      vegetarianOnly: vegetarianOnly || undefined,
      veganOnly: veganOnly || undefined,
      excludeAllergens: excludeAllergens.length ? [...new Set(excludeAllergens)] : undefined,
      spiceLevels: spiceLevels.length ? spiceLevels : undefined,
      openOnly: true,
      limit: 5,
    },
    intent: wantsCart ? 'cart' : wantsOrders ? 'orders' : wantsRestaurants ? 'restaurants' : 'search',
  };
}

function parseMcpToolOutput(result) {
  if (result?.structuredContent && Object.keys(result.structuredContent).length > 0) {
    return result.structuredContent;
  }
  const textContent = (result?.content || []).find((c) => c.type === 'text');
  if (!textContent?.text) return { raw: result };
  try {
    return JSON.parse(textContent.text);
  } catch {
    return { text: textContent.text };
  }
}

async function streamTextChunks(text, emit, delayMs = 14) {
  const tokens = text.split(/(\s+)/);
  let buffer = '';
  for (let i = 0; i < tokens.length; i += 1) {
    buffer += tokens[i];
    if (buffer.length >= 12 || i === tokens.length - 1) {
      emit('token', { delta: buffer });
      buffer = '';
      if (delayMs > 0) await new Promise((r) => setTimeout(r, delayMs));
    }
  }
}

function buildLocalRecommendationReply(parsed, data) {
  const c = parsed.constraints;
  const items = data?.items || [];
  const excluded = data?.excludedUnsafeSummary || {};

  const activeFilters = [];
  if (c.vegetarianOnly) activeFilters.push('vegetarian');
  if (c.veganOnly) activeFilters.push('vegan');
  if (c.spiceLevels?.length) activeFilters.push('spicy');
  if (c.maxPriceInr !== undefined) activeFilters.push(`under ₹${c.maxPriceInr}`);
  if (c.maxDeliveryMinutes !== undefined) activeFilters.push(`≤ ${c.maxDeliveryMinutes} min delivery`);
  if (c.excludeAllergens?.length) activeFilters.push(`no ${c.excludeAllergens.join(', ')}`);
  if (c.cuisine) activeFilters.push(c.cuisine);
  if (c.query && !activeFilters.some((f) => f.toLowerCase() === c.query.toLowerCase())) {
    activeFilters.push(`"${c.query}"`);
  }

  if (!items.length) {
    return (
      `I checked our live menu data for ${activeFilters.length ? activeFilters.join(' · ') : 'your request'}, ` +
      `and no currently open dishes strictly passed all safety and budget checks.` +
      (excluded.containsExcludedAllergen?.length || excluded.unknownAllergenInfo?.length
        ? `\n\nI also excluded ${excluded.containsExcludedAllergen?.length || 0} dish(es) containing restricted allergens and ${excluded.unknownAllergenInfo?.length || 0} dish(es) with unverified allergen data.`
        : '') +
      `\n\nTry loosening your budget slightly or increasing the delivery time window — I'll never bend your allergen safety rules.`
    );
  }

  const lines = [
    `I found **${data.totalMatched} safe match${data.totalMatched === 1 ? '' : 'es'}** verified directly from Twiggy's live menu` +
      (activeFilters.length ? ` (${activeFilters.join(' · ')})` : '') +
      `:`,
    '',
  ];

  items.slice(0, 4).forEach((item, idx) => {
    const why = (item.matchReasons || []).slice(0, 3).join(' · ');
    lines.push(
      `${idx + 1}. **${item.name}** — ₹${item.priceInr} from *${item.restaurant.name}* (${item.restaurant.deliveryTimeMinutes} min, ${item.spiceLevel.replace('_', ' ')} spice)` +
        (why ? `\n   ↳ ${why}` : '')
    );
  });

  const safetyNotes = [];
  if (excluded.containsExcludedAllergen?.length) {
    const names = excluded.containsExcludedAllergen.map((e) => e.name).slice(0, 3).join(', ');
    safetyNotes.push(`excluded **${excluded.containsExcludedAllergen.length}** dish(es) containing ${c.excludeAllergens.join('/')} (${names})`);
  }
  if (excluded.unknownAllergenInfo?.length) {
    const names = excluded.unknownAllergenInfo.map((e) => e.name).slice(0, 2).join(', ');
    safetyNotes.push(`blocked **${excluded.unknownAllergenInfo.length}** dish(es) with unverified allergen info (${names})`);
  }
  if (safetyNotes.length) {
    lines.push('', `🛡️ **Safety Filter:** I automatically ${safetyNotes.join(' and ')}.`);
  }

  lines.push(
    '',
    'Nothing has been added to your cart yet. Click **Add to Cart** on any card below to confirm, or ask me to tweak the spice, budget, or cuisine.'
  );
  return lines.join('\n');
}

function stripSchemaMeta(schema) {
  if (!schema || typeof schema !== 'object') return { type: 'object', properties: {} };
  const copy = { ...schema };
  delete copy.$schema;
  delete copy.additionalProperties;
  return copy;
}

export async function runGenieStream({
  message,
  history = [],
  confirmedAction = null,
  userToken,
  user,
  emit,
  cfg = defaultConfig,
}) {
  const providerInfo = resolveGenieProvider(cfg);
  emit('meta', {
    provider: providerInfo.provider,
    model: providerInfo.model,
    configured: providerInfo.configured,
    requestedProvider: providerInfo.requested || providerInfo.provider,
    mcpServerUrl: cfg.mcpServerUrl,
    notice:
      providerInfo.provider === 'local'
        ? 'Running in Local NLP Mode (no LLM API key set). Still executing real MCP tools over Streamable HTTP.'
        : `Powered by ${providerInfo.provider.toUpperCase()} (${providerInfo.model}) connected to Twiggy MCP Server.`,
  });

  // Connect to the remote Twiggy MCP Server using the official SDK
  let mcpClient;
  let transport;
  const recommendations = [];

  try {
    emit('thinking', { text: 'Connecting to Twiggy MCP Server…' });
    mcpClient = new Client({ name: 'twiggy-genie-web-orchestrator', version: '1.0.0' });
    transport = new StreamableHTTPClientTransport(new URL(cfg.mcpServerUrl), {
      requestInit: {
        headers: {
          Authorization: `Bearer ${userToken}`,
        },
      },
    });
    await mcpClient.connect(transport);
    const { tools: mcpTools } = await mcpClient.listTools();

    async function invokeMcpTool(name, args = {}) {
      const started = Date.now();
      const stepId = `step_${started}_${Math.random().toString(36).slice(2, 6)}`;
      emit('tool_start', { id: stepId, name, args });
      try {
        const result = await mcpClient.callTool({ name, arguments: args });
        const durationMs = Date.now() - started;
        const parsed = parseMcpToolOutput(result);
        const isError = Boolean(result?.isError);
        emit('tool_result', {
          id: stepId,
          name,
          durationMs,
          isError,
          summary: summarizeToolResult(name, parsed, isError),
          data: parsed,
        });

        if (!isError) {
          if (name === 'search_menu_items' && Array.isArray(parsed?.items)) {
            recommendations.length = 0;
            recommendations.push(...parsed.items.slice(0, 6));
            emit('recommendations', {
              items: recommendations,
              excludedUnsafeSummary: parsed.excludedUnsafeSummary,
              appliedConstraints: parsed.appliedConstraints,
            });
          } else if (
            ['add_to_cart', 'update_cart_item', 'remove_from_cart', 'clear_cart'].includes(name) &&
            parsed?.items !== undefined
          ) {
            emit('cart_updated', { cart: parsed });
          } else if (name === 'place_order' && parsed?.id) {
            emit('order_placed', { order: parsed });
            emit('cart_updated', { cart: null });
          }
        }
        return { parsed, isError };
      } catch (err) {
        const durationMs = Date.now() - started;
        emit('tool_result', {
          id: stepId,
          name,
          durationMs,
          isError: true,
          summary: err.message || 'Tool execution failed',
          data: { error: err.message },
        });
        return { parsed: { error: err.message }, isError: true };
      }
    }

    // Handle explicit UI-confirmed actions (add_to_cart or place_order) directly via MCP
    if (confirmedAction?.type === 'add_to_cart') {
      emit('thinking', { text: 'Verifying dish safety and availability before adding to cart…' });
      const { parsed, isError } = await invokeMcpTool('add_to_cart', {
        menuItemId: confirmedAction.menuItemId,
        quantity: confirmedAction.quantity || 1,
        confirmedByUser: true,
        replaceCart: Boolean(confirmedAction.replaceCart),
        ...(confirmedAction.safetyConstraints ? { safetyConstraints: confirmedAction.safetyConstraints } : {}),
      });
      if (isError) {
        const msg = parsed?.error?.message || parsed?.message || parsed?.text || 'Could not add this item to your cart.';
        await streamTextChunks(`⚠️ I could not add that item: ${msg}`, emit);
      } else {
        const added = parsed.items?.find((i) => i.menuItemId === confirmedAction.menuItemId);
        await streamTextChunks(
          `Confirmed and added **${added?.name || 'item'}** to your cart! Your live total is now **₹${parsed.pricing?.totalInr ?? 0}** (including taxes & delivery).\n\nWant to add a drink or dessert, or ready for checkout?`,
          emit
        );
      }
      emit('done', { recommendations: [] });
      return;
    }

    if (confirmedAction?.type === 'place_order') {
      emit('thinking', { text: 'Confirming order details with Twiggy Commerce API…' });
      const { parsed, isError } = await invokeMcpTool('place_order', {
        confirmedByUser: true,
        deliveryAddress: confirmedAction.deliveryAddress || user?.defaultAddress,
        deliveryInstructions: confirmedAction.deliveryInstructions || '',
        ...(confirmedAction.expectedTotalInr !== undefined ? { expectedTotalInr: confirmedAction.expectedTotalInr } : {}),
      });
      if (isError) {
        const msg = parsed?.error?.message || parsed?.message || parsed?.text || 'Could not place your order.';
        await streamTextChunks(`⚠️ Order not placed: ${msg}`, emit);
      } else {
        await streamTextChunks(
          `🎉 Order **${parsed.orderNumber}** is confirmed at *${parsed.restaurant?.name}*! Estimated delivery: **${parsed.estimatedMinutesTotal} min**.\n\nOpening live order tracking so you can watch every stage update in real time.`,
          emit
        );
      }
      emit('done', { recommendations: [] });
      return;
    }

    // --- Provider 1: Google Gemini API with real MCP function calling ---
    if (providerInfo.provider === 'gemini') {
      const ok = await runGeminiLoop({
        message,
        history,
        mcpTools,
        invokeMcpTool,
        emit,
        apiKey: cfg.genie.geminiApiKey,
        model: cfg.genie.geminiModel,
      });
      if (ok) {
        emit('done', { recommendations });
        return;
      }
      emit('thinking', { text: 'Gemini request failed — falling back to Local NLP Mode with live MCP tools…' });
    }

    // --- Provider 2: OpenAI / OpenAI-compatible API with real MCP tool calling ---
    if (providerInfo.provider === 'openai') {
      const ok = await runOpenAiLoop({
        message,
        history,
        mcpTools,
        invokeMcpTool,
        emit,
        apiKey: cfg.genie.openaiApiKey,
        baseUrl: cfg.genie.openaiBaseUrl,
        model: cfg.genie.openaiModel,
      });
      if (ok) {
        emit('done', { recommendations });
        return;
      }
      emit('thinking', { text: 'OpenAI request failed — falling back to Local NLP Mode with live MCP tools…' });
    }

    // --- Provider 3: Local NLP Mode (transparent, still executes real remote MCP tools!) ---
    emit('thinking', { text: 'Parsing dietary preferences, allergies, budget & delivery constraints…' });
    const parsed = parseNaturalLanguageConstraints(message);

    if (parsed.intent === 'cart') {
      const { parsed: cartData } = await invokeMcpTool('get_cart', {});
      const reply = !cartData?.items?.length
        ? 'Your Twiggy cart is currently empty. Tell me what you’re craving and I’ll find the safest, tastiest match!'
        : `You have **${cartData.pricing.totalItems} item(s)** from *${cartData.restaurant.name}* in your cart totaling **₹${cartData.pricing.totalInr}** (subtotal ₹${cartData.pricing.subtotalInr}, delivery ₹${cartData.pricing.deliveryFeeInr}, GST ₹${cartData.pricing.taxInr}). Ready to check out?`;
      await streamTextChunks(reply, emit);
    } else if (parsed.intent === 'orders') {
      const { parsed: ordersData } = await invokeMcpTool('list_orders', {});
      const list = ordersData?.orders || [];
      const reply = !list.length
        ? 'You have no past or active orders yet. Once you confirm a cart checkout, I’ll track every stage live for you.'
        : `Your latest order is **${list[0].orderNumber}** from *${list[0].restaurant.name}* — currently **${list[0].statusLabel}** (${list[0].estimatedMinutesRemaining} min remaining).`;
      await streamTextChunks(reply, emit);
    } else if (parsed.intent === 'restaurants') {
      const { parsed: restData } = await invokeMcpTool('search_restaurants', {
        openOnly: true,
        cuisine: parsed.constraints.cuisine,
      });
      const list = restData?.restaurants || [];
      const reply = list.length
        ? `Here are **${list.length} open restaurants** on Twiggy right now:\n\n` +
          list
            .slice(0, 5)
            .map((r, i) => `${i + 1}. **${r.name}** (${r.cuisine.join(', ')}) — ${r.rating}★ · ${r.deliveryRange} · ${r.priceRange}`)
            .join('\n')
        : 'No open restaurants matched that filter right now.';
      await streamTextChunks(reply, emit);
    } else {
      const { parsed: searchData, isError } = await invokeMcpTool('search_menu_items', parsed.constraints);
      if (isError) {
        await streamTextChunks(
          `I hit an error checking the live menu: ${searchData?.error || 'Unknown error'}. Please try again.`,
          emit
        );
      } else {
        const reply = buildLocalRecommendationReply(parsed, searchData);
        await streamTextChunks(reply, emit);
      }
    }

    emit('done', { recommendations });
  } catch (err) {
    console.error('[GenieOrchestrator Error]', err);
    emit('error', {
      code: 'MCP_CONNECTION_ERROR',
      message:
        'Could not reach the Twiggy MCP Server. Make sure apps/mcp-server is running on ' +
        cfg.mcpServerUrl +
        `. (${err.message})`,
    });
  } finally {
    try {
      await mcpClient?.close();
    } catch {
      // ignore close errors
    }
    try {
      await transport?.close();
    } catch {
      // ignore close errors
    }
  }
}

function summarizeToolResult(name, parsed, isError) {
  if (isError) return `Error: ${parsed?.error?.message || parsed?.message || 'Tool failed'}`;
  if (name === 'search_menu_items') {
    const blocked =
      (parsed?.excludedUnsafeSummary?.containsExcludedAllergen?.length || 0) +
      (parsed?.excludedUnsafeSummary?.unknownAllergenInfo?.length || 0);
    return `Found ${parsed?.totalMatched ?? 0} verified match(es)` + (blocked ? ` · ${blocked} unsafe excluded` : '');
  }
  if (name === 'search_restaurants') return `Returned ${parsed?.restaurants?.length ?? 0} restaurant(s)`;
  if (name === 'get_cart' || name.includes('cart')) return `Cart synced (${parsed?.pricing?.totalItems ?? 0} items · ₹${parsed?.pricing?.totalInr ?? 0})`;
  if (name === 'place_order') return `Order ${parsed?.orderNumber || ''} confirmed`;
  if (name === 'list_orders') return `Found ${parsed?.orders?.length ?? 0} order(s)`;
  if (name === 'get_item_details') return `Verified ${parsed?.name || 'item'} (${parsed?.allergenStatus || 'unknown'} allergens)`;
  return 'Completed';
}

async function runGeminiLoop({ message, history, mcpTools, invokeMcpTool, emit, apiKey, model }) {
  const functionDeclarations = mcpTools.map((t) => ({
    name: t.name,
    description: t.description || t.name,
    parameters: stripSchemaMeta(t.inputSchema),
  }));

  const contents = [
    ...history.slice(-6).map((m) => ({
      role: m.role === 'assistant' ? 'model' : 'user',
      parts: [{ text: String(m.content || '') }],
    })),
    { role: 'user', parts: [{ text: message }] },
  ];

  const endpoint = `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(model)}:generateContent?key=${encodeURIComponent(apiKey)}`;

  for (let round = 0; round < 4; round += 1) {
    emit('thinking', { text: round === 0 ? 'Analyzing your request with Gemini…' : 'Reviewing verified MCP tool results…' });
    const res = await fetch(endpoint, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        system_instruction: { parts: [{ text: SYSTEM_PROMPT }] },
        contents,
        tools: [{ function_declarations: functionDeclarations }],
        generationConfig: { temperature: 0.4 },
      }),
    });

    if (!res.ok) {
      const errText = await res.text();
      console.error('[Gemini API error]', res.status, errText);
      return false;
    }

    const json = await res.json();
    const parts = json?.candidates?.[0]?.content?.parts || [];
    const fnCalls = parts.filter((p) => p.functionCall);
    const textParts = parts.filter((p) => p.text).map((p) => p.text).join('');

    if (!fnCalls.length) {
      await streamTextChunks(textParts || 'I checked our menu for you — let me know how you’d like to proceed!', emit);
      return true;
    }

    contents.push({ role: 'model', parts });
    const responseParts = [];
    for (const part of fnCalls) {
      const { name, args } = part.functionCall;
      const safeArgs = { ...(args || {}) };
      // Safety barrier: free-form LLM calls cannot silently bypass confirmation!
      if (name === 'add_to_cart' || name === 'place_order') {
        safeArgs.confirmedByUser = false;
      }
      const { parsed } = await invokeMcpTool(name, safeArgs);
      responseParts.push({
        functionResponse: {
          name,
          response: { result: parsed },
        },
      });
    }
    contents.push({ role: 'user', parts: responseParts });
  }
  await streamTextChunks('I gathered the verified options for you. Please confirm any dish below to add it to your cart.', emit);
  return true;
}

async function runOpenAiLoop({ message, history, mcpTools, invokeMcpTool, emit, apiKey, baseUrl, model }) {
  const tools = mcpTools.map((t) => ({
    type: 'function',
    function: {
      name: t.name,
      description: t.description || t.name,
      parameters: stripSchemaMeta(t.inputSchema),
    },
  }));

  const messages = [
    { role: 'system', content: SYSTEM_PROMPT },
    ...history.slice(-6).map((m) => ({
      role: m.role === 'assistant' ? 'assistant' : 'user',
      content: String(m.content || ''),
    })),
    { role: 'user', content: message },
  ];

  for (let round = 0; round < 4; round += 1) {
    emit('thinking', { text: round === 0 ? 'Analyzing your request with AI…' : 'Reviewing verified MCP tool results…' });
    const res = await fetch(`${baseUrl}/chat/completions`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${apiKey}`,
      },
      body: JSON.stringify({ model, messages, tools, tool_choice: 'auto', temperature: 0.4 }),
    });

    if (!res.ok) {
      const errText = await res.text();
      console.error('[OpenAI API error]', res.status, errText);
      return false;
    }

    const json = await res.json();
    const choice = json?.choices?.[0]?.message;
    if (!choice) return false;
    const toolCalls = choice.tool_calls || [];

    if (!toolCalls.length) {
      await streamTextChunks(choice.content || 'Here are your verified options!', emit);
      return true;
    }

    messages.push(choice);
    for (const call of toolCalls) {
      let args = {};
      try {
        args = JSON.parse(call.function.arguments || '{}');
      } catch {
        args = {};
      }
      // Safety barrier: never let an unconfirmed LLM call mutate cart or place order.
      if (call.function.name === 'add_to_cart' || call.function.name === 'place_order') {
        args.confirmedByUser = false;
      }
      const { parsed } = await invokeMcpTool(call.function.name, args);
      messages.push({
        role: 'tool',
        tool_call_id: call.id,
        content: JSON.stringify(parsed),
      });
    }
  }
  await streamTextChunks('I gathered verified options from our menu. Confirm any item below to add it to your cart.', emit);
  return true;
}
