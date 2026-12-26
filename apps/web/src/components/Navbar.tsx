import { Moon, ShoppingBag, Sparkles, Sun, Utensils, PackageCheck, UserRound } from 'lucide-react';
import type { Cart, User } from '../types';
import { formatInr } from '../lib/api';

interface NavbarProps {
  activeTab: 'discover' | 'genie' | 'orders';
  onTabChange: (tab: 'discover' | 'genie' | 'orders') => void;
  cart: Cart | null;
  onOpenCart: () => void;
  user: User | null;
  demoUsers: User[];
  onSwitchUser: (userId: string) => void;
  theme: 'light' | 'dark';
  onToggleTheme: () => void;
  activeOrdersCount: number;
}

export function Navbar({
  activeTab,
  onTabChange,
  cart,
  onOpenCart,
  user,
  demoUsers,
  onSwitchUser,
  theme,
  onToggleTheme,
  activeOrdersCount,
}: NavbarProps) {
  const itemCount = cart?.pricing.totalItems ?? 0;

  const handleCycleUser = () => {
    if (!demoUsers.length) return;
    const idx = demoUsers.findIndex((u) => u.id === user?.id);
    const next = demoUsers[(idx + 1) % demoUsers.length];
    if (next) onSwitchUser(next.id);
  };

  return (
    <header className="navbar">
      <div className="container navbar-inner">
        <button className="brand" onClick={() => onTabChange('discover')} aria-label="Twiggy home">
          <div className="brand-mark">
            <Sparkles size={20} strokeWidth={2.4} />
          </div>
          <div className="brand-text">
            <strong>TWIGGY</strong>
            <span>Your Food. Your Mood. Your AI.</span>
          </div>
        </button>

        <nav className="nav-links" aria-label="Primary navigation">
          <button
            className={`nav-pill ${activeTab === 'discover' ? 'active' : ''}`}
            onClick={() => onTabChange('discover')}
          >
            <Utensils size={15} /> Discover
          </button>
          <button
            className={`nav-pill ${activeTab === 'genie' ? 'active' : ''}`}
            onClick={() => onTabChange('genie')}
          >
            <Sparkles size={15} /> Genie AI
          </button>
          <button
            className={`nav-pill ${activeTab === 'orders' ? 'active' : ''}`}
            onClick={() => onTabChange('orders')}
          >
            <PackageCheck size={15} /> Orders
            {activeOrdersCount > 0 && (
              <span
                style={{
                  background: '#FF6B35',
                  color: '#fff',
                  borderRadius: '999px',
                  fontSize: '0.68rem',
                  padding: '1px 6px',
                  fontWeight: 800,
                }}
              >
                {activeOrdersCount}
              </span>
            )}
          </button>
        </nav>

        <div className="nav-actions">
          <button
            className="persona-btn"
            onClick={handleCycleUser}
            title="Switch demo user account to test isolated carts & orders"
          >
            <span className="persona-avatar">
              {user?.name ? user.name.charAt(0).toUpperCase() : <UserRound size={13} />}
            </span>
            <span className="persona-label">{user?.name?.split(' ')[0] || 'Demo'}</span>
          </button>

          <button
            className="icon-btn"
            onClick={onToggleTheme}
            aria-label={`Switch to ${theme === 'light' ? 'dark' : 'light'} mode`}
            title={`Switch to ${theme === 'light' ? 'dark' : 'light'} mode`}
          >
            {theme === 'light' ? <Moon size={17} /> : <Sun size={17} />}
          </button>

          <button className="cart-btn" onClick={onOpenCart} aria-label="Open shopping cart">
            <ShoppingBag size={16} />
            <span>{itemCount > 0 ? formatInr(cart?.pricing.totalInr ?? 0) : 'Cart'}</span>
            <span className="cart-badge">{itemCount}</span>
          </button>
        </div>
      </div>
    </header>
  );
}
