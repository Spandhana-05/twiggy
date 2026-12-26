export interface Category {
  id: string;
  name: string;
  tagline: string;
  icon: string;
  accent: string;
}

export interface Offer {
  id: string;
  code: string;
  title: string;
  description: string;
  discountType: 'flat' | 'percent' | 'free_delivery';
  discountValue: number;
  maxDiscountInr?: number;
  minOrderInr: number;
  badge: string;
  accent: string;
}

export interface Restaurant {
  id: string;
  name: string;
  slug: string;
  cuisine: string[];
  description: string;
  rating: number;
  reviewCount: number;
  deliveryTimeMinutes: number;
  deliveryRange: string;
  deliveryFeeInr: number;
  priceRange: '₹' | '₹₹' | '₹₹₹';
  priceForTwo: number;
  isOpen: boolean;
  neighborhood: string;
  imageUrl: string;
  badge?: string;
  dishCount?: number;
  hasVegetarianOptions?: boolean;
  menu?: MenuItem[];
}

export interface MenuItem {
  id: string;
  restaurantId: string;
  name: string;
  description: string;
  category: string;
  priceInr: number;
  isVegetarian: boolean;
  isVegan: boolean;
  spiceLevel: 'mild' | 'medium' | 'hot' | 'extra_hot';
  allergenStatus: 'verified' | 'unknown';
  allergens: string[];
  ingredients: string[];
  prepTimeMinutes: number;
  calories: number;
  proteinGrams: number;
  rating: number;
  isTrending: boolean;
  isAvailable: boolean;
  tags: string[];
  imageUrl: string;
  restaurant?: {
    id: string;
    name: string;
    rating: number;
    deliveryTimeMinutes: number;
    deliveryRange: string;
    deliveryFeeInr: number;
    isOpen: boolean;
    cuisine: string[];
    neighborhood: string;
  };
  matchReasons?: string[];
  safetyVerification?: {
    verifiedFromMenuData: boolean;
    allergenStatus: 'verified' | 'unknown';
    allergens: string[];
    excludedAllergensChecked: string[];
    isVegetarian: boolean;
    isVegan: boolean;
    withinBudget: boolean | null;
    withinDeliveryLimit: boolean | null;
  };
}

export interface UserPreferences {
  dietary: 'any' | 'vegetarian' | 'vegan';
  excludedAllergens: string[];
  spicePreference: 'mild' | 'medium' | 'hot' | 'extra_hot';
  budgetInr: number;
}

export interface User {
  id: string;
  name: string;
  email: string;
  defaultAddress: string;
  preferences: UserPreferences;
}

export interface CartItem {
  menuItemId: string;
  restaurantId: string;
  restaurantName: string;
  name: string;
  imageUrl: string;
  isVegetarian: boolean;
  isVegan: boolean;
  spiceLevel: string;
  allergenStatus: 'verified' | 'unknown';
  allergens: string[];
  prepTimeMinutes: number;
  isAvailable: boolean;
  unitPriceInr: number;
  quantity: number;
  lineTotalInr: number;
}

export interface CartPricing {
  currency: string;
  totalItems: number;
  subtotalInr: number;
  discountInr: number;
  deliveryFeeInr: number;
  freeDeliveryApplied: boolean;
  freeDeliveryThresholdInr: number;
  amountForFreeDeliveryInr: number;
  platformFeeInr: number;
  taxRate: number;
  taxInr: number;
  totalInr: number;
  appliedOffer: { code: string; title: string; discountInr: number } | null;
  promoError: string | null;
}

export interface Cart {
  userId: string;
  restaurant: {
    id: string;
    name: string;
    deliveryRange: string;
    deliveryTimeMinutes: number;
    isOpen: boolean;
  } | null;
  items: CartItem[];
  promoCode: string | null;
  pricing: CartPricing;
  updatedAt: string;
}

export interface OrderTimelineStep {
  key: string;
  label: string;
  description: string;
  timestamp: string;
}

export interface Order {
  id: string;
  orderNumber: string;
  userId: string;
  restaurant: {
    id: string;
    name: string;
    neighborhood: string;
    imageUrl: string;
  };
  items: CartItem[];
  pricing: CartPricing;
  deliveryAddress: string;
  deliveryInstructions: string;
  paymentMethod: string;
  status: string;
  statusLabel: string;
  stageIndex: number;
  estimatedMinutesTotal: number;
  estimatedMinutesRemaining: number;
  deliveryPartner: {
    name: string;
    vehicle: string;
    rating: number;
  };
  timeline: OrderTimelineStep[];
  createdAt: string;
  updatedAt: string;
}

export interface ToolExecutionStep {
  id: string;
  name: string;
  args: Record<string, unknown>;
  status: 'running' | 'done' | 'error';
  durationMs?: number;
  summary?: string;
  data?: unknown;
}

export interface ExcludedUnsafeSummary {
  containsExcludedAllergen?: Array<{ id: string; name: string; reason: string }>;
  unknownAllergenInfo?: Array<{ id: string; name: string; reason: string }>;
  overBudget?: number;
  tooSlow?: number;
  notVegetarian?: number;
  closedOrUnavailable?: number;
}

export interface ChatMessage {
  id: string;
  role: 'user' | 'assistant';
  content: string;
  timestamp: string;
  isStreaming?: boolean;
  thinkingText?: string;
  toolSteps?: ToolExecutionStep[];
  recommendations?: MenuItem[];
  excludedUnsafeSummary?: ExcludedUnsafeSummary;
  appliedConstraints?: Record<string, unknown>;
  error?: string;
}

export interface GenieStatus {
  provider: string;
  model: string;
  configured: boolean;
  mcpServerUrl: string;
  notice?: string;
}

export interface ToastItem {
  id: string;
  type: 'success' | 'error' | 'info';
  title: string;
  message?: string;
}
