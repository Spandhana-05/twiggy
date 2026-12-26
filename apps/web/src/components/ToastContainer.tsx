import { AlertCircle, CheckCircle2, Info, X } from 'lucide-react';
import type { ToastItem } from '../types';

export function ToastContainer({
  toasts,
  onDismiss,
}: {
  toasts: ToastItem[];
  onDismiss: (id: string) => void;
}) {
  if (!toasts.length) return null;

  return (
    <div className="toast-stack" role="status" aria-live="polite">
      {toasts.map((toast) => (
        <div key={toast.id} className={`toast ${toast.type}`}>
          {toast.type === 'success' ? (
            <CheckCircle2 size={18} style={{ flexShrink: 0, marginTop: 1 }} />
          ) : toast.type === 'error' ? (
            <AlertCircle size={18} style={{ flexShrink: 0, marginTop: 1 }} />
          ) : (
            <Info size={18} style={{ flexShrink: 0, marginTop: 1 }} />
          )}
          <div style={{ flex: 1 }}>
            <strong style={{ display: 'block', fontSize: '0.86rem' }}>{toast.title}</strong>
            {toast.message && <span style={{ opacity: 0.88, fontSize: '0.78rem' }}>{toast.message}</span>}
          </div>
          <button
            onClick={() => onDismiss(toast.id)}
            aria-label="Dismiss notification"
            style={{ background: 'transparent', border: 'none', color: 'inherit', opacity: 0.75, padding: 0 }}
          >
            <X size={15} />
          </button>
        </div>
      ))}
    </div>
  );
}
