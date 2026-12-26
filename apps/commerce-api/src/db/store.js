import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';

export function hashPassword(password, salt = crypto.randomBytes(16).toString('hex')) {
  const hash = crypto.scryptSync(String(password), salt, 64).toString('hex');
  return `${salt}:${hash}`;
}

export function verifyPassword(password, stored) {
  if (!stored || !stored.includes(':')) return false;
  const [salt, expectedHex] = stored.split(':');
  const actualBuf = crypto.scryptSync(String(password), salt, 64);
  const expectedBuf = Buffer.from(expectedHex, 'hex');
  if (actualBuf.length !== expectedBuf.length) return false;
  return crypto.timingSafeEqual(actualBuf, expectedBuf);
}

function buildInitialState(seedData) {
  const users = (seedData.demoUsers || []).map((u) => ({
    id: u.id,
    name: u.name,
    email: u.email.toLowerCase(),
    passwordHash: hashPassword(u.password),
    defaultAddress: u.defaultAddress || '',
    preferences: u.preferences || {
      dietary: 'any',
      excludedAllergens: [],
      spicePreference: 'medium',
      budgetInr: 400,
    },
    createdAt: new Date().toISOString(),
  }));

  return {
    meta: {
      version: seedData.version || '1.0.0',
      seededAt: new Date().toISOString(),
      currency: seedData.currency || 'INR',
      taxRate: seedData.taxRate ?? 0.05,
      platformFeeInr: seedData.platformFeeInr ?? 6,
      freeDeliveryThresholdInr: seedData.freeDeliveryThresholdInr ?? 399,
      defaultDeliveryFeeInr: seedData.defaultDeliveryFeeInr ?? 35,
    },
    categories: seedData.categories || [],
    offers: seedData.offers || [],
    restaurants: seedData.restaurants || [],
    menuItems: seedData.menuItems || [],
    users,
    carts: {},
    orders: [],
  };
}

export class JsonStore {
  constructor({ seedFile, dbFile, persist = true }) {
    this.seedFile = seedFile;
    this.dbFile = dbFile;
    this.persist = persist;
    this.state = null;
  }

  load() {
    if (this.persist && fs.existsSync(this.dbFile)) {
      const raw = fs.readFileSync(this.dbFile, 'utf8');
      this.state = JSON.parse(raw);
      return this.state;
    }
    return this.resetFromSeed();
  }

  resetFromSeed() {
    const seedRaw = fs.readFileSync(this.seedFile, 'utf8');
    const seedData = JSON.parse(seedRaw);
    this.state = buildInitialState(seedData);
    this.save();
    return this.state;
  }

  save() {
    if (!this.persist) return;
    const dir = path.dirname(this.dbFile);
    fs.mkdirSync(dir, { recursive: true });
    const tmpFile = `${this.dbFile}.tmp-${process.pid}`;
    fs.writeFileSync(tmpFile, JSON.stringify(this.state, null, 2), 'utf8');
    fs.renameSync(tmpFile, this.dbFile);
  }

  getState() {
    if (!this.state) this.load();
    return this.state;
  }

  getRestaurantById(id) {
    return this.getState().restaurants.find((r) => r.id === id) || null;
  }

  getMenuItemById(id) {
    return this.getState().menuItems.find((i) => i.id === id) || null;
  }

  getUserById(id) {
    return this.getState().users.find((u) => u.id === id) || null;
  }

  getUserByEmail(email) {
    const lower = String(email || '').trim().toLowerCase();
    return this.getState().users.find((u) => u.email === lower) || null;
  }

  sanitizeUser(user) {
    if (!user) return null;
    const { passwordHash, ...safe } = user;
    return safe;
  }
}
