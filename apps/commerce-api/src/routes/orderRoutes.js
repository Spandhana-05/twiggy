import { Router } from 'express';
import { z } from 'zod';

const createOrderSchema = z.object({
  deliveryAddress: z.string().min(8).max(300).optional(),
  deliveryInstructions: z.string().max(240).optional().default(''),
  confirmedByUser: z.boolean(),
  expectedTotalInr: z.number().nonnegative().optional(),
});

export function createOrderRoutes(orderService, authMiddleware) {
  const router = Router();
  router.use(authMiddleware.requireAuth);

  router.get('/stages', (_req, res) => {
    res.json({ stages: orderService.ORDER_STAGES });
  });

  router.get('/', (req, res) => {
    const orders = orderService.listOrders(req.user.id);
    res.json({ count: orders.length, orders });
  });

  router.post('/', (req, res, next) => {
    try {
      const parsed = createOrderSchema.parse(req.body);
      const order = orderService.placeOrder(req.user.id, parsed);
      res.status(201).json({ order });
    } catch (err) {
      next(err);
    }
  });

  router.get('/:id', (req, res, next) => {
    try {
      const order = orderService.getOrderById(req.user.id, req.params.id);
      res.json({ order });
    } catch (err) {
      next(err);
    }
  });

  // Allow demo users to step forward through the live delivery simulator manually
  router.post('/:id/advance', (req, res, next) => {
    try {
      const order = orderService.advanceOrder(req.user.id, req.params.id);
      res.json({ order });
    } catch (err) {
      next(err);
    }
  });

  return router;
}
