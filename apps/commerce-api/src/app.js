import cors from 'cors';
import express from 'express';
import { config as defaultConfig } from './config.js';
import { JsonStore } from './db/store.js';
import { createAuthMiddleware } from './middleware/auth.js';
import { createAuthRoutes } from './routes/authRoutes.js';
import { createCartRoutes } from './routes/cartRoutes.js';
import { createGenieRoutes } from './routes/genieRoutes.js';
import { createMenuRoutes } from './routes/menuRoutes.js';
import { createOrderRoutes } from './routes/orderRoutes.js';
import { createRestaurantRoutes } from './routes/restaurantRoutes.js';
import { createCartService } from './services/cartService.js';
import { createCatalogService } from './services/catalogService.js';
import { createOrderService } from './services/orderService.js';
import { errorHandler, notFound } from './utils/errors.js';

export function createApp({
  cfg = defaultConfig,
  persist = true,
  enableSimulator = true,
} = {}) {
  const store = new JsonStore({
    seedFile: cfg.seedFile,
    dbFile: cfg.dbFile,
    persist,
  });
  store.load();

  const authMiddleware = createAuthMiddleware(store, cfg.jwtSecret);
  const catalogService = createCatalogService(store);
  const cartService = createCartService(store);
  const orderService = createOrderService(store, cartService, {
    stageIntervalMs: cfg.orderStageIntervalMs,
    enableSimulator,
  });
  orderService.resumeActiveSimulators();

  const allowedOrigins = new Set(
    (cfg.corsOrigins || []).filter((origin) => origin && origin !== '*')
  );
  const corsOptions = {
    origin(origin, callback) {
      // Allow non-browser requests (no Origin header) and explicitly listed origins only.
      if (!origin || allowedOrigins.has(origin)) {
        return callback(null, true);
      }
      return callback(null, false);
    },
    credentials: true,
    methods: ['GET', 'POST', 'PUT', 'PATCH', 'DELETE', 'OPTIONS'],
    allowedHeaders: ['Authorization', 'Content-Type'],
    optionsSuccessStatus: 204,
  };

  const app = express();
  app.disable('x-powered-by');
  app.use(cors(corsOptions));
  app.options('*', cors(corsOptions));
  app.use(express.json({ limit: '1mb' }));

  app.get('/health', (_req, res) => {
    const state = store.getState();
    res.json({
      status: 'ok',
      service: 'twiggy-commerce-api',
      timestamp: new Date().toISOString(),
      restaurants: state.restaurants.length,
      menuItems: state.menuItems.length,
    });
  });

  app.use(
    '/api/auth',
    createAuthRoutes(store, authMiddleware, {
      jwtSecret: cfg.jwtSecret,
      tokenTtlSeconds: cfg.tokenTtlSeconds,
    })
  );
  app.use('/api/restaurants', createRestaurantRoutes(catalogService));
  app.use('/api/menu', createMenuRoutes(catalogService));
  app.use('/api/cart', createCartRoutes(cartService, authMiddleware));
  app.use('/api/orders', createOrderRoutes(orderService, authMiddleware));
  app.use('/api/genie', createGenieRoutes(authMiddleware, cfg));

  app.use((_req, _res, next) => next(notFound('Endpoint not found.', 'ROUTE_NOT_FOUND')));
  app.use(errorHandler);

  return { app, store, catalogService, cartService, orderService };
}
