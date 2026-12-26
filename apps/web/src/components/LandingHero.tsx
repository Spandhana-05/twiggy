import { useState, type FormEvent } from 'react';
import { ArrowRight, Clock, Flame, ShieldCheck, Sparkles } from 'lucide-react';

interface LandingHeroProps {
  onAskGenie: (prompt: string) => void;
}

const HERO_PROMPTS = [
  "Order something spicy under ₹300 that arrives in 30 minutes, no peanuts, I'm vegetarian.",
  'Surprise me with something spicy.',
  'Find healthy vegetarian meals.',
  'Show meals under ₹200.',
  'I want something cheesy.',
];

export function LandingHero({ onAskGenie }: LandingHeroProps) {
  const [prompt, setPrompt] = useState('');

  const handleSubmit = (e: FormEvent) => {
    e.preventDefault();
    const cleaned = prompt.trim();
    onAskGenie(
      cleaned ||
        "Order something spicy under ₹300 that arrives in 30 minutes, no peanuts, I'm vegetarian."
    );
  };

  return (
    <section className="hero">
      <div className="container hero-grid">
        <div>
          <div className="eyebrow">
            <Sparkles size={13} /> Powered by Genie AI &amp; Verified MCP Tools
          </div>
          <h1>
            Hungry? Let <span className="accent">AI</span> Handle It.
          </h1>
          <p className="hero-subtitle">
            Tell us what you&apos;re craving. We&apos;ll find the perfect meal — verified against
            real restaurant menus, allergen records, budget limits, and live delivery ETAs.
          </p>

          <form className="hero-prompt-box" onSubmit={handleSubmit}>
            <Sparkles size={20} color="#FF6B35" style={{ flexShrink: 0 }} />
            <input
              type="text"
              value={prompt}
              onChange={(e) => setPrompt(e.target.value)}
              placeholder='Try: "Spicy veg under ₹300 in 30 min, no peanuts..."'
              aria-label="Ask Genie AI what you want to eat"
            />
            <button type="submit" className="btn-primary">
              Ask Genie <ArrowRight size={16} />
            </button>
          </form>

          <div className="prompt-chips">
            {HERO_PROMPTS.slice(0, 4).map((p, idx) => (
              <button
                key={p}
                type="button"
                className="prompt-chip"
                onClick={() => onAskGenie(p)}
              >
                <Flame size={12} color="#FF6B35" />
                {idx === 0 ? 'Spicy veg · ₹300 · no peanuts' : p.replace(/\.$/, '')}
              </button>
            ))}
          </div>

          <div className="hero-trust">
            <span>
              <ShieldCheck size={16} color="#167A54" /> Unknown allergens blocked
            </span>
            <span>
              <Clock size={16} color="#FF6B35" /> Live ETA verification
            </span>
            <span>
              <Sparkles size={16} color="#183D32" /> Confirm before ordering
            </span>
          </div>
        </div>

        <div className="hero-visual" aria-hidden="true">
          <div className="hero-float-badge">
            <div
              style={{
                width: 34,
                height: 34,
                borderRadius: 11,
                background: 'rgba(22,122,84,0.14)',
                display: 'grid',
                placeItems: 'center',
                color: '#167A54',
              }}
            >
              <ShieldCheck size={18} />
            </div>
            <div>
              <strong style={{ display: 'block', fontSize: '0.82rem' }}>Allergen Verified</strong>
              <span style={{ fontSize: '0.72rem', color: 'var(--text-soft)' }}>
                Peanut-free · Live menu check
              </span>
            </div>
          </div>

          <div className="hero-card tall">
            <img
              src="https://images.unsplash.com/photo-1631452180519-c014fe946bc7?auto=format&fit=crop&w=900&q=80"
              alt="Fiery Paneer Tikka Bowl"
            />
            <div className="hero-card-overlay">
              <strong>Fiery Paneer Tikka Bowl</strong>
              <span>₹269 · 24 min · Verified Peanut-Free</span>
            </div>
          </div>

          <div className="hero-card short">
            <img
              src="https://images.unsplash.com/photo-1574071318508-1cdbab80d002?auto=format&fit=crop&w=700&q=80"
              alt="Double Cheese Margherita"
            />
            <div className="hero-card-overlay">
              <strong>Sourdough Margherita</strong>
              <span>₹279 · 4.8★</span>
            </div>
          </div>

          <div className="hero-card short">
            <img
              src="https://images.unsplash.com/photo-1512621776951-a57141f2eefd?auto=format&fit=crop&w=700&q=80"
              alt="Quinoa Power Bowl"
            />
            <div className="hero-card-overlay">
              <strong>Quinoa Power Bowl</strong>
              <span>₹279 · High Fiber</span>
            </div>
          </div>
        </div>
      </div>
    </section>
  );
}
