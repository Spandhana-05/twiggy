import { ShieldCheck, Sparkles, Terminal } from 'lucide-react';

export function Footer({ onNavigate }: { onNavigate: (tab: 'discover' | 'genie' | 'orders') => void }) {
  return (
    <footer className="footer">
      <div className="container">
        <div className="footer-grid">
          <div>
            <div style={{ display: 'flex', alignItems: 'center', gap: 10, marginBottom: 14 }}>
              <div
                style={{
                  width: 38,
                  height: 38,
                  borderRadius: 12,
                  background: '#FF6B35',
                  display: 'grid',
                  placeItems: 'center',
                }}
              >
                <Sparkles size={19} color="#FFF8EF" />
              </div>
              <div>
                <strong style={{ fontFamily: 'var(--font-display)', fontSize: '1.25rem' }}>TWIGGY</strong>
                <span style={{ display: 'block', fontSize: '0.72rem', opacity: 0.72 }}>
                  Your Food. Your Mood. Your AI.
                </span>
              </div>
            </div>
            <p style={{ fontSize: '0.86rem', opacity: 0.76, maxWidth: '38ch', lineHeight: 1.6 }}>
              A full-stack AI-powered food ordering platform built with Express Commerce API, a
              TypeScript remote Streamable HTTP MCP Server, and React + Vite Genie Web App.
            </p>
          </div>

          <div>
            <h4 style={{ marginBottom: 12, fontSize: '0.92rem' }}>Explore</h4>
            <button className="footer-link" onClick={() => onNavigate('discover')}>
              Restaurants &amp; Menus
            </button>
            <button className="footer-link" onClick={() => onNavigate('genie')}>
              Genie AI Assistant
            </button>
            <button className="footer-link" onClick={() => onNavigate('orders')}>
              Live Order Tracking
            </button>
          </div>

          <div>
            <h4 style={{ marginBottom: 12, fontSize: '0.92rem' }}>Safety Guarantees</h4>
            <span style={{ display: 'flex', alignItems: 'center', gap: 6, fontSize: '0.83rem', opacity: 0.76, marginBottom: 8 }}>
              <ShieldCheck size={14} color="#57D69F" /> Unknown allergens blocked
            </span>
            <span style={{ display: 'flex', alignItems: 'center', gap: 6, fontSize: '0.83rem', opacity: 0.76, marginBottom: 8 }}>
              <ShieldCheck size={14} color="#57D69F" /> Live menu veg verification
            </span>
            <span style={{ display: 'flex', alignItems: 'center', gap: 6, fontSize: '0.83rem', opacity: 0.76 }}>
              <ShieldCheck size={14} color="#57D69F" /> Explicit cart &amp; order consent
            </span>
          </div>

          <div>
            <h4 style={{ marginBottom: 12, fontSize: '0.92rem' }}>Developer Stack</h4>
            <span style={{ display: 'flex', alignItems: 'center', gap: 6, fontSize: '0.83rem', opacity: 0.76, marginBottom: 8 }}>
              <Terminal size={14} color="#FF9C73" /> MCP: /mcp (Streamable HTTP)
            </span>
            <span style={{ display: 'block', fontSize: '0.83rem', opacity: 0.76, marginBottom: 8 }}>
              Commerce API: Node.js + Express
            </span>
            <span style={{ display: 'block', fontSize: '0.83rem', opacity: 0.76 }}>
              Demo payments only — no real charges.
            </span>
          </div>
        </div>

        <div className="footer-bottom">
          <span>© 2026 TWIGGY AI Food-Tech Platform · Portfolio &amp; AI Engineer Challenge</span>
          <span>Built with verified tool-calling &amp; strict user isolation.</span>
        </div>
      </div>
    </footer>
  );
}
