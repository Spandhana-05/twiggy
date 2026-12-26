import { z } from 'zod';

export const safetyConstraintsSchema = z.object({
  maxPriceInr: z.number().positive().max(10000).optional(),
  maxDeliveryMinutes: z.number().positive().max(180).optional(),
  vegetarianOnly: z.boolean().optional(),
  veganOnly: z.boolean().optional(),
  excludeAllergens: z.array(z.string().min(1)).max(15).optional(),
});

export const searchRestaurantsInput = {
  query: z.string().max(120).optional().describe('Search keyword for restaurant name, dish style, or neighborhood'),
  cuisine: z.string().max(60).optional().describe('Cuisine filter, e.g. South Indian, North Indian, Healthy, Pizza'),
  maxDeliveryMinutes: z.number().positive().max(180).optional().describe('Maximum estimated delivery time in minutes'),
  priceRange: z.enum(['₹', '₹₹', '₹₹₹']).optional().describe('Price tier filter'),
  minRating: z.number().min(1).max(5).optional().describe('Minimum restaurant rating'),
  openOnly: z.boolean().optional().default(true).describe('Only include currently open restaurants'),
  sortBy: z.enum(['rating', 'delivery_time', 'price_low', 'price_high', 'popular']).optional().default('rating'),
};

export const getRestaurantMenuInput = {
  restaurantId: z.string().min(1).describe('Restaurant ID or slug'),
};

export const searchMenuItemsInput = {
  query: z.string().max(120).optional().describe('Food craving or dish keyword (e.g. paneer, dosa, cheesy, healthy)'),
  cuisine: z.string().max(60).optional().describe('Cuisine or category filter'),
  maxPriceInr: z.number().positive().max(10000).optional().describe('Strict maximum price per item in INR'),
  maxDeliveryMinutes: z.number().positive().max(180).optional().describe('Strict maximum delivery time in minutes'),
  vegetarianOnly: z.boolean().optional().describe('Return only verified vegetarian dishes'),
  veganOnly: z.boolean().optional().describe('Return only verified vegan dishes'),
  excludeAllergens: z
    .array(z.string().min(1))
    .max(15)
    .optional()
    .describe('Allergens to strictly exclude (e.g. peanuts, dairy, tree_nuts, gluten). Unknown allergen items are ALWAYS excluded.'),
  spiceLevels: z
    .array(z.enum(['mild', 'medium', 'hot', 'extra_hot']))
    .optional()
    .describe('Allowed spice levels'),
  openOnly: z.boolean().optional().default(true).describe('Only include items from currently open restaurants'),
  sortBy: z
    .enum(['recommended', 'price_low', 'price_high', 'delivery_time', 'spice_high', 'rating'])
    .optional()
    .default('recommended'),
  limit: z.number().int().min(1).max(20).optional().default(6),
};

export const getItemDetailsInput = {
  menuItemId: z.string().min(1).describe('Authoritative menu item ID'),
};

export const addToCartInput = {
  menuItemId: z.string().min(1).describe('ID of the menu item to add'),
  quantity: z.number().int().min(1).max(20).optional().default(1).describe('Quantity to add (1-20)'),
  confirmedByUser: z
    .boolean()
    .describe('MUST be true only after the user explicitly confirmed adding this specific item'),
  replaceCart: z.boolean().optional().default(false).describe('Set true only if user confirmed switching restaurants'),
  safetyConstraints: safetyConstraintsSchema
    .optional()
    .describe('Optional constraints to re-verify against live menu data before adding'),
};

export const updateCartItemInput = {
  menuItemId: z.string().min(1).describe('Menu item ID in user cart'),
  quantity: z.number().int().min(0).max(20).describe('New quantity (0 removes item)'),
};

export const removeFromCartInput = {
  menuItemId: z.string().min(1).describe('Menu item ID to remove from cart'),
};

export const placeOrderInput = {
  confirmedByUser: z
    .boolean()
    .describe('MUST be true only after the user explicitly confirmed placing the order'),
  deliveryAddress: z.string().min(8).max(300).optional().describe('Delivery address (defaults to user saved address)'),
  deliveryInstructions: z.string().max(240).optional().describe('Optional delivery instructions'),
  expectedTotalInr: z.number().nonnegative().optional().describe('Expected INR total for backend price-change protection'),
};

export const getOrderStatusInput = {
  orderId: z.string().min(1).describe('Order ID or order number (e.g. TWG-123456)'),
};
