import { config } from '../config.js';
import { JsonStore } from '../db/store.js';

const store = new JsonStore({
  seedFile: config.seedFile,
  dbFile: config.dbFile,
  persist: true,
});

const state = store.resetFromSeed();
console.log(
  `Seeded Twiggy store at ${config.dbFile}: ${state.restaurants.length} restaurants, ${state.menuItems.length} dishes, ${state.users.length} demo users.`
);
