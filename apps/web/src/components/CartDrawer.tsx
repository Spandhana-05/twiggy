import { useState, type FormEvent } from 'react';
import {
  CheckCircle2,
  Loader2,
  Minus,
  Plus,
  ShieldCheck,
  ShoppingBag,
  Tag,
  Trash2,
  X,
} from 'lucide-react';
import type { Cart, User } from '../types';
import { formatInr } from '../lib/api';

interface CartDrawerProps {
  open: boolean;
  cart: Cart | null;
  user: User | null;
  busy: boolean;
  onClose: () => void;
  onUpdateQty: (menuItemId: string, qty: number) => void;
  onRemoveItem: (menuItemId: string) => void;
  onApplyPromo: (code: string | null) => void;
  onClearCart: () => void;
  onCheckout: (address: string, instructions: string) => Promise<void>;
  onOpenGenie: () => void;
}

export function CartDrawer({
  open,
  cart,
  user,
  busy,
  onClose,
  onUpdateQty,
  onRemoveItem,
  onApplyPromo,
  onClearCart,
  onCheckout,
  onOpenGenie,
}: CartDrawerProps) {
  const [promoInput, setPromoInput] = useState('');
  const [confirming, setConfirming] = useState(false);
  const [address, setAddress] = useState(user?.defaultAddress || '');
  const [instructions, setInstructions] = useState('');

  if (!open) return null;

  const items = cart?.items ?? [];
  const pricing = cart?.pricing;
  const freePct = pricing
    ? Math.min(100, Math.round((pricing.subtotalInr / pricing.freeDeliveryThresholdInr) * 100))
    : 0;

  const handlePromoSubmit = (e: FormEvent) => {
    e.preventDefault();
    if (!promoInput.trim()) return;
    onApplyPromo(promoInput.trim().toUpperCase());
  };

  const handleStartCheckout = () => {
    setAddress(user?.defaultAddress || 'Flat 402, Palm Grove Residency, Indiranagar, Bengaluru');
    setConfirming(true);
  };

  const handlePlaceConfirmedOrder = async () => {
    await onCheckout(address.trim(), instructions.trim());
    setConfirming(false);
    setInstructions('');
  };

  return (
    <div className="overlay" onClick={onClose} role="dialog" aria-modal="true" aria-label="Shopping cart">
      <div className="drawer" onClick={(e) => e.stopPropagation()}>
        <div className="drawer-header">
          <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
            <ShoppingBag size={20} color="#FF6B35" />
            <div>
              <h3 style={{ fontSize: '1.15rem' }}>Your Live Cart</h3>
              {cart?.restaurant && (
                <span style={{ fontSize: '0.75rem', color: 'var(--text-soft)', fontWeight: 600 }}>
                  From {cart.restaurant.name} · {cart.restaurant.deliveryRange}
                </span>
              )}
            </div>
          </div>
          <button className="icon-btn" onClick={onClose} aria-label="Close cart" style={{ width: 34, height: 34 }}>
            <X size={16} />
          </button>
        </div>

        <div className="drawer-body">
          {!items.length ? (
            <div style={{ margin: 'auto', textAlign: 'center', padding: '32px 16px' }}>
              <svg width="160" height="130" viewBox="0 0 160 130" fill="none" style={{ margin: '0 auto 14px' }}>
                <ellipse cx="80" cy="112" rx="52" ry="11" fill="#FFE5CC" />
                <path
                  d="M36 52C36 45 42 40 49 40H111C118 40 124 45 124 52L116 96C115 102 109 107 103 107H57C51 107 45 102 44 96L36 52Z"
                  fill="#FFF2E2"
                  stroke="#183D32"
                  strokeWidth="3"
                />
                <path
                  d="M56 40C56 26 66 18 80 18C94 18 104 26 104 40"
                  stroke="#FF6B35"
                  strokeWidth="4"
                  strokeLinecap="round"
                />
                <circle cx="67" cy="70" r="4" fill="#183D32" />
                <circle cx="93" cy="70" r="4" fill="#183D32" />
                <path d="M68 85C72 90 88 90 92 85" stroke="#FF6B35" strokeWidth="3.2" strokeLinecap="round" />
              </svg>
              <h4 style={{ fontSize: '1.15rem', marginBottom: 6 }}>Your cart is feeling light</h4>
              <p style={{ color: 'var(--text-muted)', fontSize: '0.86rem', marginBottom: 18 }}>
                Explore menus or tell Genie what you&apos;re craving for personalized, allergen-safe picks.
              </p>
              <button
                className="btn-primary"
                onClick={() => {
                  onClose();
                  onOpenGenie();
                }}
              >
                Ask Genie for Ideas
              </button>
            </div>
          ) : (
            <>
              {pricing && (
                <div
                  style={{
                    background: 'var(--bg-subtle)',
                    border: '1px solid var(--border)',
                    borderRadius: 14,
                    padding: '10px 13px',
                  }}
                >
                  <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: '0.78rem', fontWeight: 600, marginBottom: 6 }}>
                    {pricing.freeDeliveryApplied ? (
                      <span style={{ color: 'var(--mint-safe)', display: 'inline-flex', alignItems: 'center', gap: 5 }}>
                        <CheckCircle2 size={14} /> Free delivery unlocked!
                      </span>
                    ) : (
                      <span>
                        Add <strong>{formatInr(pricing.amountForFreeDeliveryInr)}</strong> for free delivery
                      </span>
                    )}
                    <span>{freePct}%</span>
                  </div>
                  <div className="progress-track">
                    <div className="progress-fill" style={{ width: `${freePct}%` }} />
                  </div>
                </div>
              )}

              {items.map((item) => (
                <div key={item.menuItemId} className="cart-item">
                  <img src={item.imageUrl} alt={item.name} />
                  <div style={{ flex: 1, minWidth: 0 }}>
                    <div style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
                      <span className={`veg-dot ${item.isVegetarian ? '' : 'nonveg'}`} style={{ width: 13, height: 13 }} />
                      <strong style={{ fontSize: '0.86rem', whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>
                        {item.name}
                      </strong>
                    </div>
                    <span style={{ fontSize: '0.75rem', color: 'var(--text-soft)', display: 'block', marginTop: 2 }}>
                      {formatInr(item.unitPriceInr)} each
                    </span>
                    <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginTop: 8 }}>
                      <div className="qty-stepper" style={{ padding: '3px 6px', gap: 8, fontSize: '0.8rem' }}>
                        <button onClick={() => onUpdateQty(item.menuItemId, item.quantity - 1)} disabled={busy} aria-label="Decrease">
                          <Minus size={12} />
                        </button>
                        <span>{item.quantity}</span>
                        <button onClick={() => onUpdateQty(item.menuItemId, item.quantity + 1)} disabled={busy} aria-label="Increase">
                          <Plus size={12} />
                        </button>
                      </div>
                      <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                        <strong style={{ fontSize: '0.88rem' }}>{formatInr(item.lineTotalInr)}</strong>
                        <button
                          onClick={() => onRemoveItem(item.menuItemId)}
                          disabled={busy}
                          aria-label={`Remove ${item.name}`}
                          style={{ background: 'transparent', border: 'none', color: 'var(--danger)', padding: 4 }}
                        >
                          <Trash2 size={14} />
                        </button>
                      </div>
                    </div>
                  </div>
                </div>
              ))}

              <form onSubmit={handlePromoSubmit} style={{ display: 'flex', gap: 8 }}>
                <div className="search-field" style={{ borderRadius: 12, padding: '6px 11px', minWidth: 0 }}>
                  <Tag size={14} color="#FF6B35" />
                  <input
                    type="text"
                    value={promoInput}
                    onChange={(e) => setPromoInput(e.target.value)}
                    placeholder="Promo code (GENIE50 / SPICE20)"
                    style={{ fontSize: '0.82rem' }}
                  />
                </div>
                <button type="submit" className="btn-forest" disabled={busy} style={{ padding: '8px 14px', fontSize: '0.8rem' }}>
                  Apply
                </button>
              </form>

              {pricing?.appliedOffer && (
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', fontSize: '0.78rem', color: 'var(--mint-safe)', fontWeight: 600 }}>
                  <span>
                    Code <strong>{pricing.appliedOffer.code}</strong> applied!
                  </span>
                  <button
                    onClick={() => onApplyPromo(null)}
                    style={{ background: 'transparent', border: 'none', color: 'var(--text-soft)', textDecoration: 'underline', fontSize: '0.74rem' }}
                  >
                    Remove
                  </button>
                </div>
              )}

              {pricing?.promoError && (
                <span style={{ fontSize: '0.76rem', color: 'var(--danger)', fontWeight: 600 }}>
                  {pricing.promoError}
                </span>
              )}

              {confirming && (
                <div
                  style={{
                    background: 'var(--orange-soft)',
                    border: '1.5px solid var(--orange)',
                    borderRadius: 16,
                    padding: 14,
                    display: 'flex',
                    flexDirection: 'column',
                    gap: 10,
                  }}
                >
                  <strong style={{ fontSize: '0.9rem', display: 'flex', alignItems: 'center', gap: 6 }}>
                    <ShieldCheck size={16} color="#167A54" /> Confirm Your Order Details
                  </strong>
                  <label style={{ fontSize: '0.76rem', fontWeight: 600 }}>
                    Delivery Address
                    <textarea
                      rows={2}
                      value={address}
                      onChange={(e) => setAddress(e.target.value)}
                      style={{
                        width: '100%',
                        marginTop: 4,
                        padding: '8px 10px',
                        borderRadius: 10,
                        border: '1px solid var(--border-strong)',
                        background: 'var(--bg-elevated)',
                        fontSize: '0.82rem',
                        resize: 'none',
                      }}
                    />
                  </label>
                  <label style={{ fontSize: '0.76rem', fontWeight: 600 }}>
                    Kitchen / Delivery Note (optional)
                    <input
                      type="text"
                      value={instructions}
                      onChange={(e) => setInstructions(e.target.value)}
                      placeholder="e.g. Ring bell twice, extra napkins"
                      style={{
                        width: '100%',
                        marginTop: 4,
                        padding: '8px 10px',
                        borderRadius: 10,
                        border: '1px solid var(--border-strong)',
                        background: 'var(--bg-elevated)',
                        fontSize: '0.82rem',
                      }}
                    />
                  </label>
                  <p style={{ fontSize: '0.73rem', color: 'var(--text-muted)' }}>
                    Payment: Demo Cash/UPI on Delivery. No real charge will be made.
                  </p>
                </div>
              )}

              <button
                onClick={onClearCart}
                disabled={busy}
                style={{ alignSelf: 'flex-start', background: 'transparent', border: 'none', color: 'var(--text-soft)', fontSize: '0.76rem', textDecoration: 'underline', padding: 0 }}
              >
                Clear cart
              </button>
            </>
          )}
        </div>

        {items.length > 0 && pricing && (
          <div className="drawer-footer">
            <div style={{ display: 'flex', flexDirection: 'column', gap: 6 }}>
              <div className="bill-row">
                <span>Item Subtotal</span>
                <span>{formatInr(pricing.subtotalInr)}</span>
              </div>
              {pricing.discountInr > 0 && (
                <div className="bill-row" style={{ color: 'var(--mint-safe)', fontWeight: 600 }}>
                  <span>Promo Discount</span>
                  <span>−{formatInr(pricing.discountInr)}</span>
                </div>
              )}
              <div className="bill-row">
                <span>Delivery Fee</span>
                <span>{pricing.deliveryFeeInr === 0 ? 'FREE' : formatInr(pricing.deliveryFeeInr)}</span>
              </div>
              <div className="bill-row">
                <span>Platform Fee</span>
                <span>{formatInr(pricing.platformFeeInr)}</span>
              </div>
              <div className="bill-row">
                <span>GST (5%)</span>
                <span>{formatInr(pricing.taxInr)}</span>
              </div>
              <div className="bill-row total">
                <span>Grand Total</span>
                <span>{formatInr(pricing.totalInr)}</span>
              </div>
            </div>

            {!confirming ? (
              <button className="btn-primary" onClick={handleStartCheckout} disabled={busy} style={{ width: '100%' }}>
                Proceed to Checkout · {formatInr(pricing.totalInr)}
              </button>
            ) : (
              <div style={{ display: 'flex', gap: 8 }}>
                <button className="btn-ghost" onClick={() => setConfirming(false)} disabled={busy}>
                  Back
                </button>
                <button
                  className="btn-primary"
                  onClick={handlePlaceConfirmedOrder}
                  disabled={busy || address.trim().length < 8}
                  style={{ flex: 1 }}
                >
                  {busy ? <Loader2 size={16} className="spin" /> : <CheckCircle2 size={16} />}
                  Confirm &amp; Place Order
                </button>
              </div>
            )}
          </div>
        )}
      </div>
    </div>
  );
}
