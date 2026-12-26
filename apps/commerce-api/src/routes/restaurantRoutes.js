import { Router } from 'express';

export function createRestaurantRoutes(catalogService) {
  const router = Router();

  router.get('/', (req, res) => {
    const restaurants = catalogService.listRestaurants({
      query: req.query.q || req.query.query,
      cuisine: req.query.cuisine,
      openOnly: req.query.openOnly,
      maxDeliveryMinutes: req.query.maxDeliveryMinutes,
      priceRange: req.query.priceRange,
      minRating: req.query.minRating,
      sortBy: req.query.sortBy,
    });
    res.json({ count: restaurants.length, restaurants });
  });

  router.get('/:id', (req, res, next) => {
    try {
      const restaurant = catalogService.getRestaurantById(req.params.id);
      res.json({ restaurant });
    } catch (err) {
      next(err);
    }
  });

  router.get('/:id/menu', (req, res, next) => {
    try {
      const restaurant = catalogService.getRestaurantById(req.params.id);
      res.json({
        restaurant: {
          id: restaurant.id,
          name: restaurant.name,
          rating: restaurant.rating,
          deliveryRange: restaurant.deliveryRange,
          deliveryTimeMinutes: restaurant.deliveryTimeMinutes,
          isOpen: restaurant.isOpen,
        },
        items: restaurant.menu,
      });
    } catch (err) {
      next(err);
    }
  });

  return router;
}
