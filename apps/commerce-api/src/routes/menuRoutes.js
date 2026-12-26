import { Router } from 'express';

function parseList(val) {
  if (!val) return [];
  if (Array.isArray(val)) return val.flatMap((v) => String(v).split(',')).map((s) => s.trim()).filter(Boolean);
  return String(val).split(',').map((s) => s.trim()).filter(Boolean);
}

export function createMenuRoutes(catalogService) {
  const router = Router();

  router.get('/categories', (_req, res) => {
    res.json({ categories: catalogService.listCategories() });
  });

  router.get('/offers', (_req, res) => {
    res.json({ offers: catalogService.listOffers() });
  });

  router.get('/items', (req, res) => {
    const result = catalogService.searchMenuItems({
      query: req.query.q || req.query.query,
      cuisine: req.query.cuisine,
      restaurantId: req.query.restaurantId,
      maxPriceInr: req.query.maxPriceInr !== undefined ? Number(req.query.maxPriceInr) : undefined,
      maxDeliveryMinutes: req.query.maxDeliveryMinutes !== undefined ? Number(req.query.maxDeliveryMinutes) : undefined,
      vegetarianOnly: req.query.vegetarianOnly === 'true',
      veganOnly: req.query.veganOnly === 'true',
      excludeAllergens: parseList(req.query.excludeAllergens),
      spiceLevels: parseList(req.query.spiceLevels),
      trendingOnly: req.query.trendingOnly === 'true',
      openOnly: req.query.openOnly === 'true',
      requireAvailable: req.query.requireAvailable === 'true',
      sortBy: req.query.sortBy,
      limit: req.query.limit !== undefined ? Number(req.query.limit) : undefined,
    });
    res.json(result);
  });

  router.get('/items/:id', (req, res, next) => {
    try {
      const item = catalogService.getMenuItemById(req.params.id);
      res.json({ item });
    } catch (err) {
      next(err);
    }
  });

  return router;
}
