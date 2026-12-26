import { Clock, MapPin, Star, X } from 'lucide-react';
import type { Cart, MenuItem, Restaurant } from '../types';
import { DishCard } from './DishCard';

interface RestaurantModalProps {
  restaurant: Restaurant | null;
  loading: boolean;
  cart: Cart | null;
  onClose: () => void;
  onAdd: (item: MenuItem) => void;
  onUpdateQty: (menuItemId: string, qty: number) => void;
}

export function RestaurantModal({
  restaurant,
  loading,
  cart,
  onClose,
  onAdd,
  onUpdateQty,
}: RestaurantModalProps) {
  if (!restaurant && !loading) return null;

  const getQty = (id: string) => cart?.items.find((i) => i.menuItemId === id)?.quantity ?? 0;

  return (
    <div className="overlay center" onClick={onClose} role="dialog" aria-modal="true">
      <div className="modal-card" onClick={(e) => e.stopPropagation()}>
        {loading || !restaurant ? (
          <div style={{ padding: 32 }}>
            <div className="skeleton" style={{ height: 180, marginBottom: 16 }} />
            <div className="skeleton" style={{ height: 28, width: '50%', marginBottom: 12 }} />
            <div className="skeleton" style={{ height: 18, width: '80%' }} />
          </div>
        ) : (
          <>
            <div style={{ position: 'relative', height: 210, flexShrink: 0 }}>
              <img
                src={restaurant.imageUrl}
                alt={restaurant.name}
                style={{ width: '100%', height: '100%', objectFit: 'cover' }}
              />
              <div
                style={{
                  position: 'absolute',
                  inset: 0,
                  background: 'linear-gradient(to top, rgba(16,24,21,0.88), rgba(16,24,21,0.18))',
                }}
              />
              <button
                className="icon-btn"
                onClick={onClose}
                aria-label="Close menu"
                style={{ position: 'absolute', top: 16, right: 16 }}
              >
                <X size={18} />
              </button>
              <div style={{ position: 'absolute', left: 24, bottom: 20, right: 24, color: '#FFF8EF' }}>
                <div style={{ display: 'flex', alignItems: 'center', gap: 10, marginBottom: 6 }}>
                  <span
                    className={`media-badge ${restaurant.isOpen ? '' : 'closed'}`}
                    style={{ position: 'static' }}
                  >
                    {restaurant.isOpen ? 'OPEN NOW' : 'CLOSED'}
                  </span>
                  <span style={{ fontSize: '0.82rem', fontWeight: 600 }}>
                    {restaurant.cuisine.join(' · ')} · {restaurant.priceRange}
                  </span>
                </div>
                <h2 style={{ fontSize: '1.85rem' }}>{restaurant.name}</h2>
                <div
                  style={{
                    display: 'flex',
                    flexWrap: 'wrap',
                    gap: 16,
                    fontSize: '0.84rem',
                    marginTop: 8,
                    opacity: 0.92,
                  }}
                >
                  <span style={{ display: 'inline-flex', alignItems: 'center', gap: 4 }}>
                    <Star size={14} fill="#FF6B35" color="#FF6B35" /> {restaurant.rating} ({restaurant.reviewCount})
                  </span>
                  <span style={{ display: 'inline-flex', alignItems: 'center', gap: 4 }}>
                    <Clock size={14} /> {restaurant.deliveryRange}
                  </span>
                  <span style={{ display: 'inline-flex', alignItems: 'center', gap: 4 }}>
                    <MapPin size={14} /> {restaurant.neighborhood}
                  </span>
                </div>
              </div>
            </div>

            <div className="modal-body">
              <p style={{ color: 'var(--text-muted)', marginBottom: 20 }}>{restaurant.description}</p>
              <div className="dish-grid">
                {(restaurant.menu || []).map((item) => (
                  <DishCard
                    key={item.id}
                    item={{
                      ...item,
                      restaurant: {
                        id: restaurant.id,
                        name: restaurant.name,
                        rating: restaurant.rating,
                        deliveryTimeMinutes: restaurant.deliveryTimeMinutes,
                        deliveryRange: restaurant.deliveryRange,
                        deliveryFeeInr: restaurant.deliveryFeeInr,
                        isOpen: restaurant.isOpen,
                        cuisine: restaurant.cuisine,
                        neighborhood: restaurant.neighborhood,
                      },
                    }}
                    cartQty={getQty(item.id)}
                    onAdd={onAdd}
                    onUpdateQty={onUpdateQty}
                    restaurantClosed={!restaurant.isOpen}
                  />
                ))}
              </div>
            </div>
          </>
        )}
      </div>
    </div>
  );
}
