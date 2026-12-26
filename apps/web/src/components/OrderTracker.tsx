import {
  Bike,
  CheckCircle2,
  ChefHat,
  Clock,
  FastForward,
  MapPin,
  PackageCheck,
  Receipt,
  Star,
  Store,
} from 'lucide-react';
import type { Order } from '../types';
import { formatInr } from '../lib/api';

interface OrderTrackerProps {
  orders: Order[];
  selectedOrderId: string | null;
  onSelectOrder: (id: string) => void;
  onAdvanceOrder: (id: string) => void;
  onGoDiscover: () => void;
}

const STAGES = [
  { key: 'ORDER_PLACED', label: 'Order Placed', Icon: Receipt },
  { key: 'RESTAURANT_CONFIRMED', label: 'Restaurant Confirmed', Icon: Store },
  { key: 'PREPARING_FOOD', label: 'Preparing Food', Icon: ChefHat },
  { key: 'OUT_FOR_DELIVERY', label: 'Out for Delivery', Icon: Bike },
  { key: 'DELIVERED', label: 'Delivered', Icon: PackageCheck },
];

export function OrderTracker({
  orders,
  selectedOrderId,
  onSelectOrder,
  onAdvanceOrder,
  onGoDiscover,
}: OrderTrackerProps) {
  if (!orders.length) {
    return (
      <section className="section container" style={{ minHeight: '60vh', display: 'grid', placeItems: 'center' }}>
        <div style={{ textAlign: 'center', maxWidth: 420 }}>
          <div
            style={{
              width: 72,
              height: 72,
              borderRadius: 24,
              background: 'var(--orange-soft)',
              color: 'var(--orange)',
              display: 'grid',
              placeItems: 'center',
              margin: '0 auto 18px',
            }}
          >
            <PackageCheck size={34} />
          </div>
          <h2 style={{ marginBottom: 10 }}>No orders to track yet</h2>
          <p style={{ color: 'var(--text-muted)', marginBottom: 22 }}>
            Place an order from your cart to watch Twiggy&apos;s live 5-stage order status simulator in action.
          </p>
          <button className="btn-primary" onClick={onGoDiscover}>
            Browse Restaurants
          </button>
        </div>
      </section>
    );
  }

  const active = orders.find((o) => o.id === selectedOrderId) || orders[0];
  const currentIdx = Math.max(
    0,
    STAGES.findIndex((s) => s.key === active.status)
  );
  const isDelivered = active.status === 'DELIVERED';

  return (
    <section className="section container" style={{ minHeight: '70vh' }}>
      <div className="section-header">
        <div>
          <h2>Live Order Tracking</h2>
          <p>Real-time updates synced with the Twiggy Commerce API simulator.</p>
        </div>
      </div>

      <div style={{ display: 'grid', gridTemplateColumns: 'minmax(0, 1fr)', gap: 22 }}>
        {orders.length > 1 && (
          <div style={{ display: 'flex', flexWrap: 'wrap', gap: 10 }}>
            {orders.map((order) => (
              <button
                key={order.id}
                className={`toggle-chip ${order.id === active.id ? 'active' : ''}`}
                onClick={() => onSelectOrder(order.id)}
              >
                <strong>{order.orderNumber}</strong> · {order.restaurant.name} · {order.statusLabel}
              </button>
            ))}
          </div>
        )}

        <div className="tracker-card">
          <div style={{ display: 'flex', flexWrap: 'wrap', justifyContent: 'space-between', alignItems: 'center', gap: 16 }}>
            <div style={{ display: 'flex', alignItems: 'center', gap: 14 }}>
              <img
                src={active.restaurant.imageUrl}
                alt={active.restaurant.name}
                style={{ width: 64, height: 64, borderRadius: 16, objectFit: 'cover' }}
              />
              <div>
                <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                  <span className="pill spice">{active.orderNumber}</span>
                  <span className={`pill ${isDelivered ? 'safe' : ''}`}>
                    {active.statusLabel}
                  </span>
                </div>
                <h3 style={{ fontSize: '1.3rem', marginTop: 4 }}>{active.restaurant.name}</h3>
                <span style={{ fontSize: '0.82rem', color: 'var(--text-muted)', display: 'inline-flex', alignItems: 'center', gap: 5 }}>
                  <MapPin size={13} /> {active.deliveryAddress}
                </span>
              </div>
            </div>

            <div style={{ textAlign: 'right' }}>
              <div style={{ fontSize: '0.78rem', color: 'var(--text-soft)', fontWeight: 600 }}>
                {isDelivered ? 'STATUS' : 'ESTIMATED ARRIVAL'}
              </div>
              <div style={{ fontFamily: 'var(--font-display)', fontSize: '1.8rem', fontWeight: 800, color: isDelivered ? 'var(--mint-safe)' : 'var(--orange)' }}>
                {isDelivered ? 'Delivered!' : `${active.estimatedMinutesRemaining} min`}
              </div>
              {!isDelivered && (
                <button
                  className="btn-ghost"
                  onClick={() => onAdvanceOrder(active.id)}
                  style={{ marginTop: 6, fontSize: '0.76rem', padding: '6px 12px' }}
                >
                  <FastForward size={13} /> Advance Stage (Simulate)
                </button>
              )}
            </div>
          </div>

          <div className="stage-stepper">
            {STAGES.map(({ key, label, Icon }, idx) => {
              const done = idx < currentIdx || isDelivered;
              const isCurrent = idx === currentIdx && !isDelivered;
              return (
                <div key={key} className={`stage-node ${done ? 'done' : ''} ${isCurrent ? 'active' : ''}`}>
                  <div className="stage-circle">
                    {done ? <CheckCircle2 size={20} /> : <Icon size={20} />}
                  </div>
                  <div>
                    <strong style={{ display: 'block', fontSize: '0.82rem' }}>{label}</strong>
                    {active.timeline.find((t) => t.key === key) && (
                      <span style={{ fontSize: '0.7rem', color: 'var(--text-soft)' }}>
                        {new Date(active.timeline.find((t) => t.key === key)!.timestamp).toLocaleTimeString([], {
                          hour: '2-digit',
                          minute: '2-digit',
                          second: '2-digit',
                        })}
                      </span>
                    )}
                  </div>
                </div>
              );
            })}
          </div>

          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(260px, 1fr))', gap: 18 }}>
            <div style={{ background: 'var(--bg-subtle)', borderRadius: 18, padding: 18, border: '1px solid var(--border)' }}>
              <h4 style={{ fontSize: '0.94rem', marginBottom: 12 }}>Order Summary</h4>
              <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
                {active.items.map((item) => (
                  <div key={item.menuItemId} className="bill-row">
                    <span>
                      {item.quantity} × {item.name}
                    </span>
                    <strong>{formatInr(item.lineTotalInr)}</strong>
                  </div>
                ))}
                <div className="bill-row total" style={{ marginTop: 6 }}>
                  <span>Total Paid (Demo)</span>
                  <span>{formatInr(active.pricing.totalInr)}</span>
                </div>
              </div>
            </div>

            <div style={{ background: 'var(--bg-subtle)', borderRadius: 18, padding: 18, border: '1px solid var(--border)' }}>
              <h4 style={{ fontSize: '0.94rem', marginBottom: 12 }}>Delivery Partner</h4>
              <div style={{ display: 'flex', alignItems: 'center', gap: 12, marginBottom: 14 }}>
                <div
                  style={{
                    width: 44,
                    height: 44,
                    borderRadius: 14,
                    background: 'var(--forest)',
                    color: '#fff8ef',
                    display: 'grid',
                    placeItems: 'center',
                    fontWeight: 800,
                  }}
                >
                  <Bike size={20} />
                </div>
                <div>
                  <strong style={{ display: 'block', fontSize: '0.95rem' }}>{active.deliveryPartner.name}</strong>
                  <span style={{ fontSize: '0.78rem', color: 'var(--text-muted)' }}>
                    {active.deliveryPartner.vehicle} · <Star size={11} fill="#FF6B35" color="#FF6B35" style={{ display: 'inline' }} />{' '}
                    {active.deliveryPartner.rating}
                  </span>
                </div>
              </div>

              <div style={{ display: 'flex', alignItems: 'center', gap: 7, fontSize: '0.78rem', color: 'var(--text-muted)' }}>
                <Clock size={14} color="#FF6B35" />
                <span>
                  {isDelivered
                    ? 'Delivered! Enjoy your meal.'
                    : 'Auto-advances every ~12 seconds — or use Advance Stage to step immediately.'}
                </span>
              </div>
            </div>
          </div>
        </div>
      </div>
    </section>
  );
}
