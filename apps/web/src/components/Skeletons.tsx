export function CardSkeletonGrid({ count = 4 }: { count?: number }) {
  return (
    <div className="dish-grid">
      {Array.from({ length: count }).map((_, i) => (
        <div
          key={i}
          style={{
            background: 'var(--bg-elevated)',
            border: '1px solid var(--border)',
            borderRadius: '26px',
            overflow: 'hidden',
          }}
        >
          <div className="skeleton" style={{ height: 170, borderRadius: 0 }} />
          <div style={{ padding: 18, display: 'flex', flexDirection: 'column', gap: 10 }}>
            <div className="skeleton" style={{ height: 20, width: '72%' }} />
            <div className="skeleton" style={{ height: 14, width: '95%' }} />
            <div className="skeleton" style={{ height: 14, width: '58%' }} />
            <div style={{ display: 'flex', justifyContent: 'space-between', marginTop: 8 }}>
              <div className="skeleton" style={{ height: 24, width: 64 }} />
              <div className="skeleton" style={{ height: 34, width: 84, borderRadius: 12 }} />
            </div>
          </div>
        </div>
      ))}
    </div>
  );
}
