import React, { useState, useEffect } from 'react';
import { NavLink } from 'react-router-dom';
import { API_BASE_URL } from '../config';
import { newestArrivalDate, isStaleArrival, formatArrivalDate, STALE_AFTER_DAYS } from '../utils';

// Shows latest dataset freshness in the navbar (green when within STALE_AFTER_DAYS, amber when older).
// Hidden while loading or on fetch error so it never shows an invented date.
export default function DataFreshness() {
  const [newestDate, setNewestDate] = useState(null);

  useEffect(() => {
    let isMounted = true;

    async function checkFreshness() {
      try {
        const res = await fetch(`${API_BASE_URL}/v1/prices?state=Maharashtra`);
        const data = await res.json();
        if (isMounted && data?.success) setNewestDate(newestArrivalDate(data.data));
      } catch (err) {
        // Stay hidden: StatusBadge already reports an unreachable API
      }
    }

    checkFreshness();
    return () => { isMounted = false; };
  }, []);

  if (!newestDate) return null;

  const stale = isStaleArrival(newestDate);
  const formattedDate = formatArrivalDate(newestDate);
  const shortDate = formatArrivalDate(newestDate, { withYear: false });

  const label = stale ? `Prices as of ${formattedDate}` : `Updated ${formattedDate}`;
  const shortLabel = stale ? `Prices ${shortDate}` : `Updated ${shortDate}`;

  const palette = stale
    ? {
        bg: 'rgba(232, 196, 104, 0.15)',
        border: 'rgba(232, 196, 104, 0.4)',
        color: 'var(--status-warn)',
        title: `No new prices from data.gov.in for more than ${STALE_AFTER_DAYS} days. ${label}.`,
        ariaLabel: `${label}. No new prices for more than ${STALE_AFTER_DAYS} days. View status.`,
      }
    : {
        bg: 'rgba(74, 222, 128, 0.1)',
        border: 'rgba(74, 222, 128, 0.3)',
        color: 'var(--status-online)',
        title: `Prices up to date (${formattedDate}). View status.`,
        ariaLabel: `${label}. Dataset is current. View status.`,
      };

  return (
    <NavLink
      to="/status"
      className="status-pill data-freshness-pill"
      title={palette.title}
      aria-label={palette.ariaLabel}
      style={{
        background: palette.bg,
        border: `1px solid ${palette.border}`,
        color: palette.color,
      }}
    >
      <div
        className="status-dot"
        style={{
          backgroundColor: palette.color,
          boxShadow: stale ? 'none' : `0 0 8px ${palette.color}`,
          animation: stale ? 'none' : undefined,
        }}
      />
      {/* index.css shows one label, picked by the navbar's fit mode */}
      <span className="freshness-long" style={{ fontSize: '0.85rem', fontWeight: 600 }}>{label}</span>
      <span className="freshness-short" style={{ fontSize: '0.8rem', fontWeight: 600 }}>{shortLabel}</span>
      <span className="freshness-date" style={{ fontSize: '0.8rem', fontWeight: 600 }}>{shortDate}</span>
    </NavLink>
  );
}
