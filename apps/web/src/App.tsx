import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  ArrowRight,
  ChefHat,
  Clock,
  Flame,
  IceCreamCone,
  Leaf,
  Pizza,
  Salad,
  Search,
  ShieldCheck,
  Soup,
  Sparkles,
  Star,
  UtensilsCrossed,
  AlertCircle,
} from 'lucide-react';
import { CartDrawer } from './components/CartDrawer';
import { DishCard } from './components/DishCard';
import { Footer } from './components/Footer';
import { GenieView } from './components/GenieView';
import { LandingHero } from './components/LandingHero';
import { Navbar } from './components/Navbar';
import { OrderTracker } from './components/OrderTracker';
import { RestaurantModal } from './components/RestaurantModal';
import { CardSkeletonGrid } from './components/Skeletons';
import { ToastContainer } from './components/ToastContainer';
import { api, ApiError, streamGenieChat } from './lib/api';
import type {
  Cart,
  Category,
  ChatMessage,
  ExcludedUnsafeSummary,
  GenieStatus,
  MenuItem,
  Offer,
  Order,
  Restaurant,
  ToastItem,
  ToolExecutionStep,
  User,
} from './types';

const TOKEN_KEY = 'twiggy_auth_token';
const THEME_KEY = 'twiggy_theme';

function CategoryIcon({ name }: { name: string }) {
  const props = { size: 22, strokeWidth: 2 };
  switch (name) {
    case 'Flame': return <Flame {...props} />;
    case 'Soup': return <Soup {...props} />;
    case 'UtensilsCrossed': return <UtensilsCrossed {...props} />;
    case 'Pizza': return <Pizza {...props} />;
    case 'Salad': return <Salad {...props} />;
    case 'ChefHat': return <ChefHat {...props} />;
    case 'IceCreamCone': return <IceCreamCone {...props} />;
    default: return <Sparkles {...props} />;
  }
}

export default function App() {
  const [theme, setTheme] = useState<'light' | 'dark'>(() => {
    const saved = localStorage.getItem(THEME_KEY);
    return saved === 'dark' ? 'dark' : 'light';
  });
  const [activeTab, setActiveTab] = useState<'discover' | 'genie' | 'orders'>('discover');

  // Auth & multi-user session state
  const [token, setToken] = useState<string | null>(() => localStorage.getItem(TOKEN_KEY));
  const [user, setUser] = useState<User | null>(null);
  const [demoUsers, setDemoUsers] = useState<User[]>([]);

  // Catalog state
  const [categories, setCategories] = useState<Category[]>([]);
  const [offers, setOffers] = useState<Offer[]>([]);
  const [restaurants, setRestaurants] = useState<Restaurant[]>([]);
  const [dishes, setDishes] = useState<MenuItem[]>([]);
  const [loadingCatalog, setLoadingCatalog] = useState(true);
  const [catalogError, setCatalogError] = useState<string | null>(null);

  // Filters
  const [selectedCuisine, setSelectedCuisine] = useState<string>('all');
  const [searchQuery, setSearchQuery] = useState('');
  const [sortBy, setSortBy] = useState('rating');
  const [openOnly, setOpenOnly] = useState(false);
  const [vegOnly, setVegOnly] = useState(false);

  // Restaurant modal
  const [selectedRestaurant, setSelectedRestaurant] = useState<Restaurant | null>(null);
  const [loadingModal, setLoadingModal] = useState(false);

  // Cart & Orders
  const [cart, setCart] = useState<Cart | null>(null);
  const [cartOpen, setCartOpen] = useState(false);
  const [cartBusy, setCartBusy] = useState(false);
  const [orders, setOrders] = useState<Order[]>([]);
  const [selectedOrderId, setSelectedOrderId] = useState<string | null>(null);
  const [replacePrompt, setReplacePrompt] = useState<{ item: MenuItem; message: string } | null>(null);

  // Genie AI & MCP
  const [messages, setMessages] = useState<ChatMessage[]>([]);
  const [isStreaming, setIsStreaming] = useState(false);
  const [genieStatus, setGenieStatus] = useState<GenieStatus | null>(null);
  const [mcpTools, setMcpTools] = useState<string[]>([]);
  const abortRef = useRef<AbortController | null>(null);

  // Toasts
  const [toasts, setToasts] = useState<ToastItem[]>([]);

  const pushToast = useCallback((type: ToastItem['type'], title: string, message?: string) => {
    const id = `${Date.now()}_${Math.random().toString(36).slice(2, 6)}`;
    setToasts((prev) => [...prev.slice(-3), { id, type, title, message }]);
    setTimeout(() => {
      setToasts((prev) => prev.filter((t) => t.id !== id));
    }, 4200);
  }, []);

  useEffect(() => {
    document.documentElement.setAttribute('data-theme', theme);
    localStorage.setItem(THEME_KEY, theme);
  }, [theme]);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        setCartOpen(false);
        setSelectedRestaurant(null);
        setReplacePrompt(null);
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, []);

  const refreshUserData = useCallback(async (activeToken: string) => {
    try {
      const [cartRes, ordersRes] = await Promise.all([
        api.getCart(activeToken),
        api.getOrders(activeToken),
      ]);
      setCart(cartRes.cart);
      setOrders(ordersRes.orders);
      if (ordersRes.orders.length > 0) {
        setSelectedOrderId((prev) => prev || ordersRes.orders[0].id);
      }
    } catch {
      // handled gracefully on user actions
    }
  }, []);

  // Bootstrap demo auth + catalog + MCP info
  useEffect(() => {
    let mounted = true;
    (async () => {
      try {
        setLoadingCatalog(true);
        setCatalogError(null);

        const [catRes, offerRes, restRes, dishRes, demoRes] = await Promise.all([
          api.getCategories(),
          api.getOffers(),
          api.getRestaurants(),
          api.getMenuItems({ trendingOnly: true, limit: 12 }),
          api.getDemoUsers(),
        ]);

        if (!mounted) return;
        setCategories(catRes.categories);
        setOffers(offerRes.offers);
        setRestaurants(restRes.restaurants);
        setDishes(dishRes.items);
        setDemoUsers(demoRes.users);

        // Fetch Genie & MCP info (non-blocking)
        api.getGenieStatus().then((s) => mounted && setGenieStatus(s)).catch(() => undefined);
        api.getMcpInfo().then((m) => mounted && setMcpTools(m.tools || [])).catch(() => undefined);

        // Establish valid authenticated session
        let activeToken = token;
        let currentUser: User | null = null;
        if (activeToken) {
          try {
            const me = await api.getMe(activeToken);
            currentUser = me.user;
          } catch {
            activeToken = null;
          }
        }
        if (!activeToken) {
          const demoSession = await api.createDemoSession('user_arjun');
          activeToken = demoSession.token;
          currentUser = demoSession.user;
          localStorage.setItem(TOKEN_KEY, activeToken);
        }
        if (!mounted) return;
        setToken(activeToken);
        setUser(currentUser);
        await refreshUserData(activeToken);
      } catch (err) {
        if (!mounted) return;
        const msg = err instanceof Error ? err.message : 'Unable to reach Twiggy Commerce API.';
        setCatalogError(msg);
      } finally {
        if (mounted) setLoadingCatalog(false);
      }
    })();
    return () => {
      mounted = false;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // Poll active orders every 4 seconds for live tracking updates
  const hasActiveOrder = useMemo(
    () => orders.some((o) => o.status !== 'DELIVERED' && o.status !== 'CANCELLED'),
    [orders]
  );

  useEffect(() => {
    if (!token || !hasActiveOrder) return;
    const interval = setInterval(() => {
      api.getOrders(token).then((res) => setOrders(res.orders)).catch(() => undefined);
    }, 4000);
    return () => clearInterval(interval);
  }, [token, hasActiveOrder]);

  // Filtered views derived cleanly from live catalog
  const filteredRestaurants = useMemo(() => {
    let list = [...restaurants];
    if (selectedCuisine !== 'all') {
      const c = selectedCuisine.toLowerCase();
      list = list.filter((r) => r.cuisine.some((rc) => rc.toLowerCase().includes(c)));
    }
    if (openOnly) list = list.filter((r) => r.isOpen);
    if (searchQuery.trim()) {
      const q = searchQuery.toLowerCase();
      list = list.filter(
        (r) =>
          r.name.toLowerCase().includes(q) ||
          r.cuisine.some((c) => c.toLowerCase().includes(q)) ||
          r.neighborhood.toLowerCase().includes(q)
      );
    }
    list.sort((a, b) => {
      if (sortBy === 'delivery_time') return a.deliveryTimeMinutes - b.deliveryTimeMinutes;
      if (sortBy === 'price_low') return a.priceForTwo - b.priceForTwo;
      if (a.isOpen !== b.isOpen) return a.isOpen ? -1 : 1;
      return b.rating - a.rating;
    });
    return list;
  }, [restaurants, selectedCuisine, openOnly, searchQuery, sortBy]);

  const filteredDishes = useMemo(() => {
    let list = [...dishes];
    if (selectedCuisine !== 'all') {
      const c = selectedCuisine.toLowerCase();
      list = list.filter(
        (d) =>
          d.category.toLowerCase().includes(c) ||
          d.restaurant?.cuisine?.some((rc) => rc.toLowerCase().includes(c))
      );
    }
    if (vegOnly) list = list.filter((d) => d.isVegetarian);
    if (searchQuery.trim()) {
      const q = searchQuery.toLowerCase();
      list = list.filter(
        (d) =>
          d.name.toLowerCase().includes(q) ||
          d.description.toLowerCase().includes(q) ||
          d.category.toLowerCase().includes(q)
      );
    }
    return list;
  }, [dishes, selectedCuisine, vegOnly, searchQuery]);

  const handleSwitchUser = async (userId: string) => {
    try {
      const res = await api.createDemoSession(userId);
      setToken(res.token);
      setUser(res.user);
      localStorage.setItem(TOKEN_KEY, res.token);
      setMessages([]);
      setSelectedOrderId(null);
      await refreshUserData(res.token);
      pushToast('info', `Switched to ${res.user.name}`, 'Cart and orders are strictly isolated per user.');
    } catch (err) {
      pushToast('error', 'Failed to switch account', err instanceof Error ? err.message : undefined);
    }
  };

  const handleOpenRestaurant = async (restId: string) => {
    setLoadingModal(true);
    setSelectedRestaurant(null);
    try {
      const res = await api.getRestaurantDetail(restId);
      setSelectedRestaurant(res.restaurant);
    } catch (err) {
      pushToast('error', 'Could not load menu', err instanceof Error ? err.message : undefined);
    } finally {
      setLoadingModal(false);
    }
  };

  const handleAddToCart = async (item: MenuItem, replaceCart = false) => {
    if (!token) return;
    setCartBusy(true);
    try {
      const res = await api.addToCart(token, { menuItemId: item.id, quantity: 1, replaceCart });
      setCart(res.cart);
      setReplacePrompt(null);
      pushToast('success', 'Added to cart', `${item.name} · ₹${item.priceInr}`);
    } catch (err) {
      if (err instanceof ApiError && err.code === 'MULTI_RESTAURANT_CONFLICT') {
        setReplacePrompt({ item, message: err.message });
      } else {
        pushToast('error', 'Could not add item', err instanceof Error ? err.message : undefined);
      }
    } finally {
      setCartBusy(false);
    }
  };

  const handleUpdateCartQty = async (menuItemId: string, qty: number) => {
    if (!token) return;
    setCartBusy(true);
    try {
      const res = await api.updateCartItem(token, menuItemId, qty);
      setCart(res.cart);
    } catch (err) {
      pushToast('error', 'Cart update failed', err instanceof Error ? err.message : undefined);
    } finally {
      setCartBusy(false);
    }
  };

  const handleRemoveCartItem = async (menuItemId: string) => {
    if (!token) return;
    setCartBusy(true);
    try {
      const res = await api.removeCartItem(token, menuItemId);
      setCart(res.cart);
      pushToast('info', 'Item removed from cart');
    } catch (err) {
      pushToast('error', 'Could not remove item', err instanceof Error ? err.message : undefined);
    } finally {
      setCartBusy(false);
    }
  };

  const handleApplyPromo = async (code: string | null) => {
    if (!token) return;
    setCartBusy(true);
    try {
      const res = await api.applyPromo(token, code);
      setCart(res.cart);
      if (code && res.cart.pricing.appliedOffer) {
        pushToast('success', `Promo ${code} applied!`, res.cart.pricing.appliedOffer.title);
      }
    } catch (err) {
      pushToast('error', 'Promo failed', err instanceof Error ? err.message : undefined);
    } finally {
      setCartBusy(false);
    }
  };

  const handleClearCart = async () => {
    if (!token) return;
    setCartBusy(true);
    try {
      const res = await api.clearCart(token);
      setCart(res.cart);
      pushToast('info', 'Cart cleared');
    } catch (err) {
      pushToast('error', 'Could not clear cart', err instanceof Error ? err.message : undefined);
    } finally {
      setCartBusy(false);
    }
  };

  const handleCheckout = async (address: string, instructions: string) => {
    if (!token || !cart) return;
    setCartBusy(true);
    try {
      const res = await api.placeOrder(token, {
        deliveryAddress: address,
        deliveryInstructions: instructions,
        confirmedByUser: true,
        expectedTotalInr: cart.pricing.totalInr,
      });
      setOrders((prev) => [res.order, ...prev]);
      setSelectedOrderId(res.order.id);
      setCart(null);
      await refreshUserData(token);
      setCartOpen(false);
      setActiveTab('orders');
      pushToast('success', `Order ${res.order.orderNumber} placed!`, 'Live status simulator started.');
    } catch (err) {
      pushToast('error', 'Checkout failed', err instanceof Error ? err.message : undefined);
    } finally {
      setCartBusy(false);
    }
  };

  const handleAdvanceOrder = async (orderId: string) => {
    if (!token) return;
    try {
      const res = await api.advanceOrder(token, orderId);
      setOrders((prev) => prev.map((o) => (o.id === res.order.id ? res.order : o)));
      pushToast('info', `Order ${res.order.orderNumber}`, `Updated to: ${res.order.statusLabel}`);
    } catch (err) {
      pushToast('error', 'Could not advance order', err instanceof Error ? err.message : undefined);
    }
  };

  // Real streaming Genie chat connected to remote MCP Server
  const sendGeniePrompt = useCallback(
    async (text: string, confirmedAction: Record<string, unknown> | null = null) => {
      if (!token || isStreaming) return;
      abortRef.current?.abort();
      const controller = new AbortController();
      abortRef.current = controller;

      const userMsgId = `u_${Date.now()}`;
      const botMsgId = `a_${Date.now() + 1}`;
      const historyPayload = messages
        .filter((m) => m.content && !m.error)
        .slice(-6)
        .map((m) => ({ role: m.role, content: m.content }));

      setMessages((prev) => [
        ...prev,
        { id: userMsgId, role: 'user', content: text, timestamp: new Date().toISOString() },
        {
          id: botMsgId,
          role: 'assistant',
          content: '',
          timestamp: new Date().toISOString(),
          isStreaming: true,
          thinkingText: 'Connecting to Twiggy MCP Server…',
          toolSteps: [],
        },
      ]);
      setIsStreaming(true);

      const updateBot = (updater: (m: ChatMessage) => ChatMessage) => {
        setMessages((prev) => prev.map((m) => (m.id === botMsgId ? updater(m) : m)));
      };

      try {
        await streamGenieChat({
          token,
          message: text,
          history: historyPayload,
          confirmedAction,
          signal: controller.signal,
          onEvent(event, data) {
            if (event === 'meta') {
              setGenieStatus({
                provider: String(data.provider || 'local'),
                model: String(data.model || 'local-nlp-v1'),
                configured: Boolean(data.configured),
                mcpServerUrl: String(data.mcpServerUrl || ''),
                notice: data.notice ? String(data.notice) : undefined,
              });
            } else if (event === 'thinking') {
              updateBot((m) => ({ ...m, thinkingText: String(data.text || 'Thinking…') }));
            } else if (event === 'tool_start') {
              const step: ToolExecutionStep = {
                id: String(data.id),
                name: String(data.name),
                args: (data.args as Record<string, unknown>) || {},
                status: 'running',
              };
              updateBot((m) => ({ ...m, toolSteps: [...(m.toolSteps || []), step] }));
            } else if (event === 'tool_result') {
              updateBot((m) => ({
                ...m,
                toolSteps: (m.toolSteps || []).map((s) =>
                  s.id === String(data.id)
                    ? {
                        ...s,
                        status: data.isError ? 'error' : 'done',
                        durationMs: typeof data.durationMs === 'number' ? data.durationMs : undefined,
                        summary: data.summary ? String(data.summary) : undefined,
                        data: data.data,
                      }
                    : s
                ),
              }));
            } else if (event === 'recommendations') {
              updateBot((m) => ({
                ...m,
                recommendations: (data.items as MenuItem[]) || [],
                excludedUnsafeSummary: data.excludedUnsafeSummary as ExcludedUnsafeSummary | undefined,
                appliedConstraints: data.appliedConstraints as Record<string, unknown> | undefined,
              }));
            } else if (event === 'token') {
              updateBot((m) => ({ ...m, content: m.content + String(data.delta || '') }));
            } else if (event === 'cart_updated') {
              if (data.cart) setCart(data.cart as Cart);
              else refreshUserData(token);
              pushToast('success', 'Live cart updated via MCP');
            } else if (event === 'order_placed' && data.order) {
              const placed = data.order as Order;
              setOrders((prev) => [placed, ...prev]);
              setSelectedOrderId(placed.id);
              pushToast('success', `Order ${placed.orderNumber} placed via Genie!`);
            } else if (event === 'error') {
              updateBot((m) => ({
                ...m,
                error: String(data.message || 'Genie encountered an error.'),
                isStreaming: false,
              }));
            } else if (event === 'done') {
              updateBot((m) => ({ ...m, isStreaming: false }));
            }
          },
        });
        updateBot((m) => ({ ...m, isStreaming: false }));
      } catch (err) {
        if ((err as Error).name !== 'AbortError') {
          updateBot((m) => ({
            ...m,
            error: err instanceof Error ? err.message : 'Unable to reach Genie right now.',
            isStreaming: false,
          }));
        }
      } finally {
        setIsStreaming(false);
      }
    },
    [token, isStreaming, messages, refreshUserData, pushToast]
  );

  const handleHeroAskGenie = (prompt: string) => {
    setActiveTab('genie');
    setTimeout(() => {
      sendGeniePrompt(prompt);
    }, 60);
  };

  const handleConfirmAddFromGenie = (item: MenuItem, appliedConstraints?: Record<string, unknown>) => {
    const safetyConstraints: Record<string, unknown> = {};
    if (appliedConstraints?.maxPriceInr) safetyConstraints.maxPriceInr = appliedConstraints.maxPriceInr;
    if (appliedConstraints?.maxDeliveryMinutes) safetyConstraints.maxDeliveryMinutes = appliedConstraints.maxDeliveryMinutes;
    if (appliedConstraints?.vegetarianOnly) safetyConstraints.vegetarianOnly = appliedConstraints.vegetarianOnly;
    if (appliedConstraints?.veganOnly) safetyConstraints.veganOnly = appliedConstraints.veganOnly;
    if (Array.isArray(appliedConstraints?.excludeAllergens) && appliedConstraints.excludeAllergens.length) {
      safetyConstraints.excludeAllergens = appliedConstraints.excludeAllergens;
    }

    sendGeniePrompt(`Yes, confirm adding ${item.name} (₹${item.priceInr}) to my cart.`, {
      type: 'add_to_cart',
      menuItemId: item.id,
      quantity: 1,
      ...(Object.keys(safetyConstraints).length ? { safetyConstraints } : {}),
    });
  };

  const getCartQty = (id: string) => cart?.items.find((i) => i.menuItemId === id)?.quantity ?? 0;
  const activeOrdersCount = orders.filter((o) => o.status !== 'DELIVERED').length;

  return (
    <div style={{ minHeight: '100vh', display: 'flex', flexDirection: 'column' }}>
      <Navbar
        activeTab={activeTab}
        onTabChange={setActiveTab}
        cart={cart}
        onOpenCart={() => setCartOpen(true)}
        user={user}
        demoUsers={demoUsers}
        onSwitchUser={handleSwitchUser}
        theme={theme}
        onToggleTheme={() => setTheme((t) => (t === 'light' ? 'dark' : 'light'))}
        activeOrdersCount={activeOrdersCount}
      />

      <main style={{ flex: 1 }}>
        {activeTab === 'discover' && (
          <>
            <LandingHero onAskGenie={handleHeroAskGenie} />

            {catalogError && (
              <div className="container" style={{ marginTop: 24 }}>
                <div
                  style={{
                    background: 'var(--danger-soft)',
                    color: 'var(--danger)',
                    padding: '16px 20px',
                    borderRadius: 18,
                    display: 'flex',
                    alignItems: 'center',
                    gap: 12,
                    border: '1px solid rgba(198,57,40,0.25)',
                  }}
                >
                  <AlertCircle size={20} />
                  <div>
                    <strong>Backend Connection Needed:</strong> {catalogError}. Start{' '}
                    <code>apps/commerce-api</code> on port 4000 and <code>apps/mcp-server</code> on port 4001.
                  </div>
                </div>
              </div>
            )}

            {/* Categories */}
            <section className="section container">
              <div className="section-header">
                <div>
                  <h2>Crave by Category</h2>
                  <p>Tap a mood to filter restaurants and trending dishes instantly.</p>
                </div>
                {selectedCuisine !== 'all' && (
                  <button className="btn-ghost" onClick={() => setSelectedCuisine('all')}>
                    Clear filter
                  </button>
                )}
              </div>

              <div className="category-grid">
                {categories.map((cat) => {
                  const key = cat.name.split(' ')[0];
                  const active = selectedCuisine.toLowerCase() === key.toLowerCase();
                  return (
                    <button
                      key={cat.id}
                      className={`category-card ${active ? 'active' : ''}`}
                      onClick={() => setSelectedCuisine(active ? 'all' : key)}
                    >
                      <div className="category-icon">
                        <CategoryIcon name={cat.icon} />
                      </div>
                      <strong>{cat.name}</strong>
                      <span>{cat.tagline}</span>
                    </button>
                  );
                })}
              </div>
            </section>

            {/* Special Offers */}
            {offers.length > 0 && (
              <section className="container" style={{ paddingBottom: 18 }}>
                <div className="offers-grid">
                  {offers.map((offer) => (
                    <div
                      key={offer.id}
                      className="offer-card"
                      style={{
                        background:
                          offer.accent === '#183D32'
                            ? 'linear-gradient(135deg, #183D32, #255E4D)'
                            : 'linear-gradient(135deg, #FF6B35, #E8501F)',
                      }}
                    >
                      <span className="offer-badge">{offer.badge}</span>
                      <h3 style={{ fontSize: '1.25rem' }}>{offer.title}</h3>
                      <p style={{ fontSize: '0.84rem', opacity: 0.9 }}>{offer.description}</p>
                      <button
                        className="offer-code-btn"
                        onClick={() => {
                          navigator.clipboard?.writeText(offer.code).catch(() => undefined);
                          if (cart?.items.length) handleApplyPromo(offer.code);
                          else pushToast('success', `Copied ${offer.code}`, 'Apply it in your cart at checkout.');
                        }}
                      >
                        CODE: {offer.code}
                      </button>
                    </div>
                  ))}
                </div>
              </section>
            )}

            {/* Popular Restaurants */}
            <section className="section container" id="restaurants">
              <div className="section-header">
                <div>
                  <h2>Popular Restaurants</h2>
                  <p>Curated kitchens with live delivery estimates and transparent allergen data.</p>
                </div>
              </div>

              <div className="toolbar">
                <div className="search-field">
                  <Search size={16} color="var(--text-soft)" />
                  <input
                    type="text"
                    value={searchQuery}
                    onChange={(e) => setSearchQuery(e.target.value)}
                    placeholder="Search restaurants, dishes, or neighborhoods..."
                  />
                </div>
                <select
                  className="filter-select"
                  value={sortBy}
                  onChange={(e) => setSortBy(e.target.value)}
                  aria-label="Sort restaurants"
                >
                  <option value="rating">Sort: Top Rated</option>
                  <option value="delivery_time">Sort: Fastest Delivery</option>
                  <option value="price_low">Sort: Price Low → High</option>
                </select>
                <button
                  className={`toggle-chip ${openOnly ? 'active' : ''}`}
                  onClick={() => setOpenOnly((v) => !v)}
                >
                  Open Now
                </button>
                <button
                  className={`toggle-chip ${vegOnly ? 'active' : ''}`}
                  onClick={() => setVegOnly((v) => !v)}
                >
                  <Leaf size={14} /> Veg Dishes
                </button>
              </div>

              {loadingCatalog ? (
                <CardSkeletonGrid count={4} />
              ) : (
                <div className="restaurant-grid">
                  {filteredRestaurants.map((rest) => (
                    <article
                      key={rest.id}
                      className={`rest-card ${rest.isOpen ? '' : 'closed'}`}
                      onClick={() => handleOpenRestaurant(rest.id)}
                    >
                      <div className="card-media">
                        <img src={rest.imageUrl} alt={rest.name} loading="lazy" />
                        <span className={`media-badge ${rest.isOpen ? '' : 'closed'}`}>
                          {rest.isOpen ? rest.badge || 'OPEN' : 'CLOSED'}
                        </span>
                        <span className="media-rating">
                          <Star size={12} fill="#FF6B35" color="#FF6B35" /> {rest.rating.toFixed(1)}
                        </span>
                      </div>
                      <div className="card-body">
                        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 8 }}>
                          <h3>{rest.name}</h3>
                          <span style={{ fontSize: '0.82rem', fontWeight: 700, color: 'var(--forest)' }}>
                            {rest.priceRange}
                          </span>
                        </div>
                        <p className="dish-desc">{rest.description}</p>
                        <div className="card-meta" style={{ marginTop: 'auto' }}>
                          <span>{rest.cuisine.join(' · ')}</span>
                          <span>
                            <Clock size={12} /> {rest.deliveryRange}
                          </span>
                          <span>{rest.neighborhood}</span>
                        </div>
                      </div>
                    </article>
                  ))}
                </div>
              )}
            </section>

            {/* Trending Dishes */}
            <section className="section container" id="dishes">
              <div className="section-header">
                <div>
                  <h2>Trending Dishes</h2>
                  <p>Chef favorites with verified allergen flags, spice meters, and instant cart sync.</p>
                </div>
                <button className="btn-forest" onClick={() => setActiveTab('genie')}>
                  Let Genie Pick <ArrowRight size={15} />
                </button>
              </div>

              {loadingCatalog ? (
                <CardSkeletonGrid count={4} />
              ) : filteredDishes.length === 0 ? (
                <div style={{ textAlign: 'center', padding: '40px 20px', color: 'var(--text-muted)' }}>
                  No dishes match those filters. Try clearing your search or asking Genie!
                </div>
              ) : (
                <div className="dish-grid">
                  {filteredDishes.map((item) => (
                    <DishCard
                      key={item.id}
                      item={item}
                      cartQty={getCartQty(item.id)}
                      onAdd={(d) => handleAddToCart(d)}
                      onUpdateQty={handleUpdateCartQty}
                    />
                  ))}
                </div>
              )}
            </section>

            {/* How Twiggy Works */}
            <section className="section container">
              <div className="section-header">
                <div>
                  <h2>How Twiggy Works</h2>
                  <p>Safe, deterministic commerce meets natural-language AI ordering.</p>
                </div>
              </div>
              <div className="steps-grid">
                {[
                  {
                    n: '01',
                    title: 'Tell Genie Your Mood',
                    desc: 'Type naturally: spice level, vegetarian/vegan, allergies, budget in INR, and delivery time.',
                    icon: <Sparkles size={18} />,
                  },
                  {
                    n: '02',
                    title: 'Verified MCP Filtering',
                    desc: 'Genie calls remote MCP tools that verify every dish against live menu & allergen records.',
                    icon: <ShieldCheck size={18} />,
                  },
                  {
                    n: '03',
                    title: 'Confirm Before Adding',
                    desc: 'Nothing lands in your cart or checks out silently. You always stay in control.',
                    icon: <UtensilsCrossed size={18} />,
                  },
                  {
                    n: '04',
                    title: 'Track Every Bite Live',
                    desc: 'Watch real-time progress across all 5 kitchen-to-doorstep stages.',
                    icon: <Clock size={18} />,
                  },
                ].map((step) => (
                  <div key={step.n} className="step-card">
                    <div className="step-num">{step.n}</div>
                    <h3 style={{ fontSize: '1.08rem' }}>{step.title}</h3>
                    <p style={{ fontSize: '0.86rem', color: 'var(--text-muted)' }}>{step.desc}</p>
                  </div>
                ))}
              </div>
            </section>
          </>
        )}

        {activeTab === 'genie' && (
          <GenieView
            messages={messages}
            isStreaming={isStreaming}
            genieStatus={genieStatus}
            mcpTools={mcpTools}
            onSendMessage={(text) => sendGeniePrompt(text)}
            onConfirmAddDish={handleConfirmAddFromGenie}
            onClearChat={() => setMessages([])}
            userName={user?.name}
          />
        )}

        {activeTab === 'orders' && (
          <OrderTracker
            orders={orders}
            selectedOrderId={selectedOrderId}
            onSelectOrder={setSelectedOrderId}
            onAdvanceOrder={handleAdvanceOrder}
            onGoDiscover={() => setActiveTab('discover')}
          />
        )}
      </main>

      <Footer onNavigate={setActiveTab} />

      <CartDrawer
        open={cartOpen}
        cart={cart}
        user={user}
        busy={cartBusy}
        onClose={() => setCartOpen(false)}
        onUpdateQty={handleUpdateCartQty}
        onRemoveItem={handleRemoveCartItem}
        onApplyPromo={handleApplyPromo}
        onClearCart={handleClearCart}
        onCheckout={handleCheckout}
        onOpenGenie={() => setActiveTab('genie')}
      />

      <RestaurantModal
        restaurant={selectedRestaurant}
        loading={loadingModal}
        cart={cart}
        onClose={() => setSelectedRestaurant(null)}
        onAdd={(item) => handleAddToCart(item)}
        onUpdateQty={handleUpdateCartQty}
      />

      {replacePrompt && (
        <div className="overlay center" onClick={() => setReplacePrompt(null)} role="dialog" aria-modal="true">
          <div className="modal-card" style={{ maxWidth: 420, padding: 24 }} onClick={(e) => e.stopPropagation()}>
            <h3 style={{ marginBottom: 10 }}>Replace cart items?</h3>
            <p style={{ color: 'var(--text-muted)', fontSize: '0.9rem', marginBottom: 20 }}>
              {replacePrompt.message}
            </p>
            <div style={{ display: 'flex', justifyContent: 'flex-end', gap: 10 }}>
              <button className="btn-ghost" onClick={() => setReplacePrompt(null)}>
                Keep Current Cart
              </button>
              <button
                className="btn-primary"
                onClick={() => handleAddToCart(replacePrompt.item, true)}
                disabled={cartBusy}
              >
                Replace Cart
              </button>
            </div>
          </div>
        </div>
      )}

      <ToastContainer
        toasts={toasts}
        onDismiss={(id) => setToasts((prev) => prev.filter((t) => t.id !== id))}
      />
    </div>
  );
}
