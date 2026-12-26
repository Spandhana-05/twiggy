import { Router } from 'express';
import { z } from 'zod';
import { resolveGenieProvider } from '../config.js';
import { runGenieStream } from '../services/genieOrchestrator.js';

const chatSchema = z.object({
  message: z.string().max(1000).optional().default(''),
  history: z
    .array(
      z.object({
        role: z.enum(['user', 'assistant']),
        content: z.string().max(4000),
      })
    )
    .optional()
    .default([]),
  confirmedAction: z
    .object({
      type: z.enum(['add_to_cart', 'place_order']),
      menuItemId: z.string().optional(),
      quantity: z.number().int().min(1).max(20).optional(),
      replaceCart: z.boolean().optional(),
      safetyConstraints: z.record(z.unknown()).optional(),
      deliveryAddress: z.string().optional(),
      deliveryInstructions: z.string().optional(),
      expectedTotalInr: z.number().optional(),
    })
    .nullable()
    .optional()
    .default(null),
});

export function createGenieRoutes(authMiddleware, cfg) {
  const router = Router();

  router.get('/status', (_req, res) => {
    const info = resolveGenieProvider(cfg);
    res.json({
      ...info,
      mcpServerUrl: cfg.mcpServerUrl,
    });
  });

  router.post('/chat', authMiddleware.requireAuth, async (req, res, next) => {
    let parsed;
    try {
      parsed = chatSchema.parse(req.body);
    } catch (err) {
      return next(err);
    }

    res.setHeader('Content-Type', 'text/event-stream; charset=utf-8');
    res.setHeader('Cache-Control', 'no-cache, no-transform');
    res.setHeader('Connection', 'keep-alive');
    res.setHeader('X-Accel-Buffering', 'no');
    res.flushHeaders?.();

    const emit = (event, data) => {
      if (res.writableEnded) return;
      res.write(`event: ${event}\n`);
      res.write(`data: ${JSON.stringify(data)}\n\n`);
    };

    try {
      await runGenieStream({
        message: parsed.message || (parsed.confirmedAction ? 'Confirm action' : 'Recommend something tasty'),
        history: parsed.history,
        confirmedAction: parsed.confirmedAction,
        userToken: req.token,
        user: req.user,
        emit,
        cfg,
      });
    } catch (err) {
      emit('error', { code: 'GENIE_ERROR', message: err.message || 'Genie encountered an error.' });
    } finally {
      if (!res.writableEnded) res.end();
    }
  });

  return router;
}
