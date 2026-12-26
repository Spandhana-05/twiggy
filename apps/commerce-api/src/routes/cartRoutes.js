import { Router } from 'express';
import { z } from 'zod';

const addItemSchema = z.object({
  menuItemId: z.string().min(1),
  quantity: z.number().int().min(1).max(20).optional().default(1),
  replaceCart: z.boolean().optional().default(false),
  safetyConstraints: z
    .object({
      maxPriceInr: z.number().positive().optional(),
      maxDeliveryMinutes: z.number().positive().optional(),
      vegetarianOnly: z.boolean().optional(),
      veganOnly: z.boolean().optional(),
      excludeAllergens: z.array(z.string()).optional(),
    })
    .optional(),
});

const updateItemSchema = z.object({
  quantity: z.number().int().min(0).max(20),
});

const promoSchema = z.object({
  promoCode: z.string().max(40).nullable(),
});

export function createCartRoutes(cartService, authMiddleware) {
  const router = Router();
  router.use(authMiddleware.requireAuth);

  router.get('/', (req, res) => {
    res.json({ cart: cartService.getCart(req.user.id) });
  });

  router.post('/items', (req, res, next) => {
    try {
      const parsed = addItemSchema.parse(req.body);
      const cart = cartService.addItem(req.user.id, parsed);
      res.status(201).json({ cart });
    } catch (err) {
      next(err);
    }
  });

  router.patch('/items/:menuItemId', (req, res, next) => {
    try {
      const parsed = updateItemSchema.parse(req.body);
      const cart = cartService.updateItemQuantity(req.user.id, req.params.menuItemId, parsed.quantity);
      res.json({ cart });
    } catch (err) {
      next(err);
    }
  });

  router.delete('/items/:menuItemId', (req, res, next) => {
    try {
      const cart = cartService.removeItem(req.user.id, req.params.menuItemId);
      res.json({ cart });
    } catch (err) {
      next(err);
    }
  });

  router.post('/promo', (req, res, next) => {
    try {
      const parsed = promoSchema.parse(req.body);
      const cart = cartService.applyPromo(req.user.id, parsed.promoCode);
      res.json({ cart });
    } catch (err) {
      next(err);
    }
  });

  router.delete('/', (req, res) => {
    const cart = cartService.clearCart(req.user.id);
    res.json({ cart });
  });

  return router;
}
