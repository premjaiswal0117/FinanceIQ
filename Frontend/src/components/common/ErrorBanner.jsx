import React from 'react';
import { AlertTriangle, RefreshCw } from 'lucide-react';

export function ErrorBanner({ message, onRetry, isRefreshing, partial }) {
  return (
    <div
      role="alert"
      style={{
        background: 'linear-gradient(135deg, rgba(244, 63, 94, 0.12), rgba(225, 29, 72, 0.05))',
        border: '1px solid rgba(244, 63, 94, 0.3)',
        borderRadius: 'var(--radius-lg)',
        padding: '1.5rem 1.75rem',
        marginBottom: '2rem',
        display: 'flex',
        flexDirection: 'column',
        gap: '1rem',
        boxShadow: '0 8px 24px -6px rgba(244, 63, 94, 0.2)'
      }}
    >
      <div style={{ display: 'flex', alignItems: 'flex-start', justifyContent: 'space-between', gap: '1rem', flexWrap: 'wrap' }}>
        <div style={{ display: 'flex', alignItems: 'center', gap: '0.85rem' }}>
          <div
            style={{
              width: '40px',
              height: '40px',
              borderRadius: '12px',
              backgroundColor: 'rgba(244, 63, 94, 0.2)',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
              color: '#fb7185',
              flexShrink: 0
            }}
          >
            <AlertTriangle size={22} />
          </div>
          <div>
            <h3 style={{ fontSize: '1rem', fontWeight: 600, color: '#ffe4e6', marginBottom: '0.2rem' }}>
              {partial ? 'Dashboard refresh incomplete' : 'Dashboard refresh failed'}
            </h3>
            <p style={{ fontSize: '0.875rem', color: '#fda4af', margin: 0 }}>
              {message}. Affected sections may show older data or be unavailable.
            </p>
          </div>
        </div>

        {onRetry && (
          <button
            onClick={onRetry}
            disabled={isRefreshing}
            className="btn-primary"
            style={{
              background: 'linear-gradient(135deg, #e11d48, #be123c)',
              boxShadow: '0 4px 12px rgba(225, 29, 72, 0.35)',
              alignSelf: 'center'
            }}
          >
            <RefreshCw size={15} style={{ animation: isRefreshing ? 'spin 1s linear infinite' : 'none' }} />
            {isRefreshing ? 'Refreshing…' : 'Retry refresh'}
          </button>
        )}
      </div>

    </div>
  );
}
