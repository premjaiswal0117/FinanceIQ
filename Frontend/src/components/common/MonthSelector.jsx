import React, { useEffect, useId, useRef, useState } from 'react';
import { Calendar, Check, ChevronDown, ChevronLeft, ChevronRight, Clock } from 'lucide-react';
import { MONTH_NAMES } from '../../utils/formatters';

const monthLabel = new Intl.DateTimeFormat('en', { month: 'long', timeZone: 'UTC' });

export function MonthSelector({ selectedYear, selectedMonth, onSelectMonth, availableMonths = [], disabled = false }) {
  const today = new Date();
  const currentYear = today.getFullYear();
  const currentMonth = today.getMonth() + 1;
  const year = Number(selectedYear) || currentYear;
  const month = Number(selectedMonth) || currentMonth;
  const [open, setOpen] = useState(false);
  const [displayYear, setDisplayYear] = useState(year);
  const root = useRef(null);
  const trigger = useRef(null);
  const panel = useRef(null);
  const panelId = useId();

  const records = availableMonths.map((item) => ({ ...item, year: Number(item.year), month: Number(item.month) }));
  const record = records.find((item) => item.year === year && item.month === month);
  const recorded = [...records];
  if (!record) recorded.push({ year, month, count: 0 });
  recorded.sort((a, b) => b.year - a.year || b.month - a.month);
  const index = recorded.findIndex((item) => item.year === year && item.month === month);
  const years = [...new Set(recorded.map((item) => item.year).concat(currentYear))].sort((a, b) => a - b);
  const yearIndex = years.indexOf(displayYear);

  useEffect(() => {
    if (!open || disabled) return;
    panel.current?.focus();
    const dismiss = (event) => {
      if (!root.current?.contains(event.target)) setOpen(false);
    };
    document.addEventListener('pointerdown', dismiss);
    return () => document.removeEventListener('pointerdown', dismiss);
  }, [open, disabled]);

  useEffect(() => {
    if (disabled) setOpen(false);
  }, [disabled]);

  const closePicker = () => {
    setOpen(false);
    trigger.current?.focus();
  };

  const select = (item) => {
    closePicker();
    onSelectMonth(item.year, item.month);
  };

  const currentMatch = year === currentYear && month === currentMonth;

  return (
    <div ref={root} className="period-picker" onBlur={(event) => {
      if (!event.currentTarget.contains(event.relatedTarget)) setOpen(false);
    }} onKeyDown={(event) => {
      if (open && event.key === 'Escape') {
        event.preventDefault();
        closePicker();
      }
    }}>
      <button type="button" ref={trigger} className="period-trigger" disabled={disabled}
        aria-expanded={open && !disabled} aria-controls={open && !disabled ? panelId : undefined}
        aria-haspopup="dialog" onClick={() => {
          if (!open) setDisplayYear(year);
          setOpen(!open);
        }}>
        <span className="period-calendar-icon"><Calendar size={17} aria-hidden="true" /></span>
        <span className="period-trigger-copy">
          <strong>{MONTH_NAMES[month - 1]} {year}</strong>
          <small>{record?.count ?? 0} {(record?.count ?? 0) === 1 ? 'transaction' : 'transactions'}</small>
        </span>
        <ChevronDown size={15} aria-hidden="true" />
      </button>

      <div className="period-navigation" aria-label="Recorded month navigation">
        <button type="button" className="period-icon-button" title="Previous recorded month" aria-label="Previous recorded month"
          disabled={disabled || !recorded[index + 1]} onClick={() => select(recorded[index + 1])}>
          <ChevronLeft size={17} aria-hidden="true" />
        </button>
        <button type="button" className="period-icon-button" title="Next recorded month" aria-label="Next recorded month"
          disabled={disabled || !recorded[index - 1]} onClick={() => select(recorded[index - 1])}>
          <ChevronRight size={17} aria-hidden="true" />
        </button>
      </div>

      {!currentMatch && (
        <button type="button" className="period-today" disabled={disabled} onClick={() => select({ year: currentYear, month: currentMonth })}>
          <Clock size={15} aria-hidden="true" /> This month
        </button>
      )}

      {open && !disabled && (
        <div id={panelId} ref={panel} className="period-panel" role="dialog" tabIndex={-1} aria-label="Choose a month">
          <div className="period-panel-heading">
            <button type="button" className="period-icon-button" aria-label="Previous available year"
              disabled={yearIndex <= 0} onClick={() => setDisplayYear(years[yearIndex - 1])}>
              <ChevronLeft size={17} aria-hidden="true" />
            </button>
            <strong aria-live="polite">{displayYear}</strong>
            <button type="button" className="period-icon-button" aria-label="Next available year"
              disabled={yearIndex >= years.length - 1} onClick={() => setDisplayYear(years[yearIndex + 1])}>
              <ChevronRight size={17} aria-hidden="true" />
            </button>
          </div>
          <div className="period-month-grid">
            {MONTH_NAMES.map((shortName, position) => {
              const tileMonth = position + 1;
              const date = { year: displayYear, month: tileMonth };
              const count = records.find((item) => item.year === displayYear && item.month === tileMonth)?.count;
              const active = displayYear === year && tileMonth === month;
              const isToday = displayYear === currentYear && tileMonth === currentMonth;
              const available = count !== undefined || active || isToday;
              const label = monthLabel.format(new Date(Date.UTC(2000, position, 1)));
              const countLabel = count ? `${count} ${count === 1 ? 'transaction' : 'transactions'}` : 'No transactions';
              return (
                <button type="button" key={shortName} className="period-month" disabled={!available}
                  aria-pressed={active} aria-label={`${label} ${displayYear}, ${countLabel}`} onClick={() => select(date)}>
                  <span>{shortName}{active && <Check size={13} aria-hidden="true" />}</span>
                  <small>{count ? countLabel : isToday ? 'This month' : 'No activity'}</small>
                </button>
              );
            })}
          </div>
        </div>
      )}
    </div>
  );
}
