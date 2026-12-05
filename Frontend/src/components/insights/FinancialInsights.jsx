import React from 'react';
import {
  Lightbulb,
  CheckCircle2,
  AlertCircle,
  Info
} from 'lucide-react';
import { generateInsights } from '../../utils/calculations';

export function FinancialInsights({
  summary,
  categories,
  monthly,
  loading,
  currency
}) {
  const insights = loading ? [] : generateInsights(summary ?? undefined, categories, monthly, { currency });

  const getCardTheme = (type) => {
    switch (type) {
      case 'positive':
        return {
          border: 'rgba(16, 185, 129, 0.25)',
          bg: 'linear-gradient(135deg, rgba(16, 185, 129, 0.08) 0%, rgba(15, 23, 42, 0.6) 100%)',
          iconColor: '#34d399',
          badgeBg: 'rgba(16, 185, 129, 0.15)',
          badgeColor: '#34d399',
          icon: CheckCircle2
        };
      case 'warning':
        return {
          border: 'rgba(244, 63, 94, 0.25)',
          bg: 'linear-gradient(135deg, rgba(244, 63, 94, 0.08) 0%, rgba(15, 23, 42, 0.6) 100%)',
          iconColor: '#fb7185',
          badgeBg: 'rgba(244, 63, 94, 0.15)',
          badgeColor: '#fb7185',
          icon: AlertCircle
        };
      case 'info':
      default:
        return {
          border: 'rgba(99, 102, 241, 0.25)',
          bg: 'linear-gradient(135deg, rgba(99, 102, 241, 0.08) 0%, rgba(15, 23, 42, 0.6) 100%)',
          iconColor: '#a5b4fc',
          badgeBg: 'rgba(99, 102, 241, 0.15)',
          badgeColor: '#a5b4fc',
          icon: Info
        };
    }
  };

  return (
    <div style={{ marginBottom: '2rem' }}>
      <div style={{ display: 'flex', alignItems: 'center', gap: '0.6rem', marginBottom: '1.25rem' }}>
        <div
          style={{
            width: '32px',
            height: '32px',
            borderRadius: '8px',
            backgroundColor: 'rgba(245, 158, 11, 0.15)',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            color: '#fbbf24'
          }}
        >
          <Lightbulb size={18} />
        </div>
        <div>
          <h2 style={{ fontSize: '1.15rem', fontWeight: 700, color: '#ffffff', margin: 0 }}>
            Patterns Across Your Recorded History
          </h2>
        </div>
      </div>

      {insights.length === 0 && (
        <p role="status" className="insights-history-status">
          {loading ? 'Loading your recorded history…' : 'No historical insights are available yet.'}
        </p>
      )}
      <div
        style={{
          display: 'grid',
          gridTemplateColumns: 'repeat(auto-fit, minmax(min(100%, 260px), 1fr))',
          gap: '1.25rem'
        }}
      >
        {insights.map((item) => {
          const theme = getCardTheme(item.type);
          const Icon = theme.icon;

          return (
            <div
              key={item.id}
              className="glass-card"
              style={{
                background: theme.bg,
                borderColor: theme.border,
                padding: '1.4rem 1.5rem',
                display: 'flex',
                flexDirection: 'column',
                justifyContent: 'space-between',
                gap: '1rem'
              }}
            >
              <div style={{ display: 'flex', flexDirection: 'column', gap: '0.5rem' }}>
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                  <span
                    style={{
                      display: 'inline-flex',
                      alignItems: 'center',
                      gap: '4px',
                      fontSize: '0.72rem',
                      fontWeight: 700,
                      padding: '2px 8px',
                      borderRadius: '999px',
                      backgroundColor: theme.badgeBg,
                      color: theme.badgeColor
                    }}
                  >
                    <Icon size={12} />
                    {item.badge}
                  </span>
                  <span style={{ fontSize: '0.8rem', fontWeight: 700, color: '#ffffff' }} className="tabular-nums">
                    {item.metric}
                  </span>
                </div>

                <h3 style={{ fontSize: '0.98rem', fontWeight: 700, color: '#f8fafc', margin: 0 }}>
                  {item.title}
                </h3>

                <p style={{ fontSize: '0.82rem', color: '#cbd5e1', lineHeight: 1.55, margin: 0 }}>
                  {item.description}
                </p>
              </div>

            </div>
          );
        })}
      </div>
    </div>
  );
}
