import { useState } from 'react';
import { Clock, Flame, Minus, Plus, ShieldAlert, ShieldCheck, Star } from 'lucide-react';
import type { MenuItem } from '../types';
import { formatInr } from '../lib/api';

interface DishCardProps {
  item: MenuItem;
  cartQty: number;
  onAdd: (item: MenuItem) => void;
  onUpdateQty: (menuItemId: string, qty: number) => void;
  restaurantClosed?: boolean;
}

const SPICE_LABELS: Record<string, { label: string; flames: number }> = {
  mild: { label: 'Mild', flames: 1 },
  medium: { label: 'Medium', flames: 2 },
  hot: { label: 'Hot', flames: 3 },
  extra_hot: { label: 'Extra Hot', flames: 3 },
};

export function DishCard({ item, cartQty, onAdd, onUpdateQty, restaurantClosed }: DishCardProps) {
  const [imgFailed, setImgFailed] = useState(false);
  const spice = SPICE_LABELS[item.spiceLevel] || SPICE_LABELS.mild;
  const closed = restaurantClosed || (item.restaurant && !item.restaurant.isOpen) || !item.isAvailable;

  return (
    <article className="dish-card">
      <div className="card-media">
        {!imgFailed ? (
          <img
            src={item.imageUrl}
            alt={item.name}
            loading="lazy"
            onError={() => setImgFailed(true)}
          />
        ) : (
          <div
            style={{
              width: '100%',
              height: '100%',
              display: 'grid',
              placeItems: 'center',
              background: 'linear-gradient(135deg, #FFE5CC, #FFF2E2)',
              color: '#183D32',
              fontWeight: 700,
              fontSize: '0.9rem',
            }}
          >
            {item.category}
          </div>
        )}
        {item.isTrending && <span className="media-badge">Trending</span>}
        <span className="media-rating">
          <Star size={12} fill="#FF6B35" color="#FF6B35" /> {item.rating.toFixed(1)}
        </span>
      </div>

      <div className="card-body">
        <div className="dish-top-row">
          <div style={{ display: 'flex', alignItems: 'center', gap: 8, minWidth: 0 }}>
            <span
              className={`veg-dot ${item.isVegetarian ? '' : 'nonveg'}`}
              title={item.isVegetarian ? 'Vegetarian' : 'Non-Vegetarian'}
            />
            <h3 style={{ fontSize: '0.98rem' }}>{item.name}</h3>
          </div>
        </div>

        {item.restaurant && (
          <span style={{ fontSize: '0.76rem', color: 'var(--text-soft)', fontWeight: 600 }}>
            {item.restaurant.name} · {item.restaurant.deliveryRange}
          </span>
        )}

        <p className="dish-desc">{item.description}</p>

        <div className="pill-row">
          <span className="pill spice">
            <Flame size={11} /> {spice.label}
          </span>
          <span className="pill">
            <Clock size={11} /> {item.prepTimeMinutes} min
          </span>
          {item.allergenStatus === 'unknown' ? (
            <span className="pill warn" title="Allergen info not yet verified — excluded on allergy requests">
              <ShieldAlert size={11} /> Allergens unverified
            </span>
          ) : item.allergens.length > 0 ? (
            <span className="pill warn" title={`Contains: ${item.allergens.join(', ')}`}>
              {item.allergens.map((a) => a.replace('_', ' ')).join(', ')}
            </span>
          ) : (
            <span className="pill safe">
              <ShieldCheck size={11} /> Allergen-free
            </span>
          )}
        </div>

        <div className="dish-footer">
          <div>
            <span className="price">{formatInr(item.priceInr)}</span>
            <span style={{ display: 'block', fontSize: '0.7rem', color: 'var(--text-soft)' }}>
              {item.calories} kcal · {item.proteinGrams}g protein
            </span>
          </div>

          {closed ? (
            <button className="btn-ghost" disabled style={{ fontSize: '0.78rem', padding: '7px 12px' }}>
              Unavailable
            </button>
          ) : cartQty > 0 ? (
            <div className="qty-stepper" aria-label={`Quantity of ${item.name}`}>
              <button onClick={() => onUpdateQty(item.id, cartQty - 1)} aria-label="Decrease quantity">
                <Minus size={14} />
              </button>
              <span>{cartQty}</span>
              <button onClick={() => onUpdateQty(item.id, cartQty + 1)} aria-label="Increase quantity">
                <Plus size={14} />
              </button>
            </div>
          ) : (
            <button className="btn-forest" onClick={() => onAdd(item)} style={{ padding: '8px 15px', fontSize: '0.82rem' }}>
              <Plus size={14} /> Add
            </button>
          )}
        </div>
      </div>
    </article>
  );
}
