import React, { useState, useEffect } from 'react';
import { useNavigate, Link } from 'react-router-dom';
import { ArrowRight, CheckCircle2, RefreshCw, AlertCircle, Clock } from 'lucide-react';
import CodeSnippet from '../components/CodeSnippet';
import RegionSelector from '../components/RegionSelector';
import AiSpecButton from '../components/AiSpecButton';
import Seo from '../components/Seo';
import { getPersonNode, getPersonRef, getWebApiNode } from '../lib/identityLd';
import { API_BASE_URL, SITE_URL, SUPPORTED_STATES } from '../config';
import { ROUTES } from '../routes';
import { BLOG_POSTS } from '../blogRoutes';
import { formatIngestionTime, newestArrivalDate, isStaleArrival, formatArrivalDate } from '../utils';

const { title: PAGE_TITLE, description: PAGE_DESCRIPTION } = ROUTES.find((r) => r.path === '/');

const STRUCTURED_DATA = {
  '@context': 'https://schema.org',
  '@graph': [
    getPersonNode(),
    getWebApiNode(PAGE_DESCRIPTION),
    {
      '@type': 'WebSite',
      name: 'Mandi Price API',
      url: SITE_URL,
      description: PAGE_DESCRIPTION,
      publisher: getPersonRef(),
    },
    {
      '@type': 'SoftwareApplication',
      name: 'Mandi Price API',
      applicationCategory: 'DeveloperApplication',
      operatingSystem: 'Any',
      description: PAGE_DESCRIPTION,
      author: getPersonRef(),
      offers: { '@type': 'Offer', price: '0', priceCurrency: 'USD' },
      featureList: [
        'Daily Indian mandi wholesale crop prices',
        'No API key or authentication required',
        'Coverage across 5 Indian states',
        'Historical price trend data'
      ]
    }
  ]
};

export default function HomePage() {
  const navigate = useNavigate();
  const [selectedState, setSelectedState] = useState('Maharashtra');
  const [demoData, setDemoData] = useState(null);
  const [loading, setLoading] = useState(false);
  const [isWakingUp, setIsWakingUp] = useState(false);

  const fetchDemo = async (stateName) => {
    setLoading(true);
    setIsWakingUp(false);
    
    const timer = setTimeout(() => {
      setIsWakingUp(true);
    }, 2500);

    try {
      const res = await fetch(`${API_BASE_URL}/v1/prices?state=${encodeURIComponent(stateName)}`);
      clearTimeout(timer);
      const data = await res.json();
      setDemoData(data);
    } catch (err) {
      clearTimeout(timer);
      setDemoData({
        success: false,
        error: { code: 'DEMO_FETCH_ERROR', message: 'Could not connect to API server.' }
      });
    } finally {
      clearTimeout(timer);
      setLoading(false);
      setIsWakingUp(false);
    }
  };

  useEffect(() => {
    fetchDemo(selectedState);
  }, [selectedState]);

  const latestIngestTime = demoData?.meta?.latest_fetched_at ? formatIngestionTime(demoData.meta.latest_fetched_at) : null;
  const boardRows = demoData?.success ? demoData.data.slice(0, 6) : [];
  const recordCount = demoData?.success ? demoData.meta?.count ?? demoData.data.length : null;
  const newestArrival = demoData?.success ? newestArrivalDate(demoData.data) : null;
  const isStale = isStaleArrival(newestArrival);

  return (
    <div style={{ padding: '3rem 0' }}>
      <Seo title={PAGE_TITLE} description={PAGE_DESCRIPTION} path="/" structuredData={STRUCTURED_DATA} />

      {/* Hero: a live mandi rate board, not a marketing tagline */}
      <div style={{ maxWidth: '820px', margin: '0 auto 3rem auto', textAlign: 'center' }}>
        <div className="eyebrow" style={{ color: 'var(--accent-gold)', fontSize: '0.8rem', marginBottom: '1rem' }}>
          Today's Mandi Rates, Straight From an API Call
        </div>
        <h1 style={{ fontSize: 'clamp(1.9rem, 4vw + 1rem, 3rem)', lineHeight: 1.15, marginBottom: '1rem' }}>
          A Free API for Daily Indian Mandi Prices
        </h1>
        <p style={{ fontSize: '1.05rem', color: 'var(--text-secondary)' }}>
          Keyless REST access to wholesale crop prices from 5 Indian states, pulled daily from data.gov.in.
          What's below is real — fetched live from this API, not a mockup.
        </p>
      </div>

      {/* Live Rate Board */}
      <div className="rate-board" style={{ maxWidth: '820px', margin: '0 auto 2rem auto' }}>
        <div className="rate-board-header">
          <div style={{ display: 'flex', alignItems: 'center', gap: '0.6rem' }}>
            <span className="status-dot" style={{ width: 7, height: 7 }} />
            <span className="eyebrow" style={{ fontSize: '0.78rem' }}>Live Rate Board</span>
          </div>
          <div className="region-selector-wrap">
            <RegionSelector selectedState={selectedState} onSelectState={setSelectedState} />
          </div>
        </div>

        {isWakingUp && (
          <div style={{
            display: 'flex',
            alignItems: 'center',
            gap: '0.6rem',
            padding: '0.75rem 1.25rem',
            color: 'var(--status-warn)',
            fontSize: '0.85rem',
            borderBottom: '1px solid var(--border-subtle)'
          }}>
            <AlertCircle size={15} />
            <span>Waking up the backend server (first load can take ~30s)...</span>
          </div>
        )}

        {!loading && isStale && (
          <div style={{
            display: 'flex',
            alignItems: 'flex-start',
            gap: '0.6rem',
            padding: '0.75rem 1.25rem',
            color: 'var(--status-warn)',
            fontSize: '0.85rem',
            borderBottom: '1px solid var(--border-subtle)'
          }}>
            <AlertCircle size={15} style={{ flexShrink: 0, marginTop: '0.15rem' }} />
            <span>
              These are the latest prices available, from {formatArrivalDate(newestArrival)}.
              data.gov.in has not published newer prices since then; they will appear here once it does.
            </span>
          </div>
        )}

        {loading ? (
          <div style={{ textAlign: 'center', padding: '3rem 1rem' }}>
            <RefreshCw size={22} className="spin" color="var(--accent-gold)" style={{ margin: '0 auto 0.75rem auto', display: 'block' }} />
            <p style={{ color: 'var(--text-secondary)', fontSize: '0.88rem' }}>Reading today's rates for {selectedState}...</p>
          </div>
        ) : boardRows.length > 0 ? (
          boardRows.map((row) => (
            <div className="rate-board-row" key={row.id}>
              <div style={{ minWidth: 0, flex: '1 1 0%' }}>
                <div className="rate-board-commodity">{row.commodity}</div>
                <div className="rate-board-market">{row.market}, {row.district}</div>
              </div>
              <div className="rate-board-price">
                {row.modal_price != null ? `₹${Number(row.modal_price).toLocaleString('en-IN')}/qtl` : 'N/A'}
              </div>
            </div>
          ))
        ) : (
          <div style={{ textAlign: 'center', padding: '2rem 1rem', color: 'var(--text-muted)', fontSize: '0.88rem' }}>
            No rates available for {selectedState} right now.
          </div>
        )}

        {latestIngestTime && (
          <div style={{
            padding: '0.75rem 1.25rem',
            borderTop: isStale
              ? '1px solid rgba(232, 196, 104, 0.28)'
              : '1px solid rgba(74, 222, 128, 0.25)',
            background: isStale
              ? 'rgba(232, 196, 104, 0.08)'
              : 'rgba(74, 222, 128, 0.08)',
            color: 'var(--text-secondary)',
            fontSize: '0.8rem',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'space-between',
            gap: '0.6rem',
            flexWrap: 'wrap'
          }}>
            <div style={{ display: 'flex', alignItems: 'center', gap: '0.45rem', minWidth: 0 }}>
              <Clock size={13} color={isStale ? 'var(--status-warn)' : 'var(--status-online)'} style={{ flexShrink: 0 }} />
              <span style={{ minWidth: 0, wordBreak: 'break-word' }}>
                Ingested <strong style={{ color: 'var(--text-primary)', fontWeight: 600 }}>{latestIngestTime} IST</strong>
                {recordCount != null ? ` · ${recordCount} records returned for ${selectedState}` : ''}
              </span>
            </div>
            {newestArrival && (
              <span style={{
                display: 'inline-flex',
                alignItems: 'center',
                gap: '0.35rem',
                padding: '0.2rem 0.55rem',
                borderRadius: '9999px',
                fontSize: '0.74rem',
                fontWeight: 600,
                background: isStale ? 'rgba(232, 196, 104, 0.16)' : 'rgba(74, 222, 128, 0.14)',
                border: `1px solid ${isStale ? 'rgba(232, 196, 104, 0.4)' : 'rgba(74, 222, 128, 0.35)'}`,
                color: isStale ? 'var(--status-warn)' : 'var(--status-online)'
              }}>
                {isStale ? <AlertCircle size={12} /> : <CheckCircle2 size={12} />}
                {isStale ? `Latest ${formatArrivalDate(newestArrival)}` : `Current · ${formatArrivalDate(newestArrival)}`}
              </span>
            )}
          </div>
        )}
      </div>

      <div style={{ display: 'flex', gap: '1rem', justifyContent: 'center', flexWrap: 'wrap', marginBottom: '3rem' }}>
        <button className="btn btn-primary" onClick={() => navigate('/playground')}>
          Explore Playground <ArrowRight size={16} />
        </button>
        <button className="btn btn-secondary" onClick={() => navigate('/docs')}>
          Read API Docs
        </button>
      </div>

      {/* AI Spec Banner */}
      <div style={{ maxWidth: '900px', margin: '0 auto 3rem auto' }}>
        <AiSpecButton />
      </div>

      {/* Quick Start Code Section */}
      <div style={{ maxWidth: '900px', margin: '0 auto 4rem auto' }}>
        <h2 style={{ marginBottom: '1rem', fontSize: '1.1rem', color: 'var(--text-secondary)' }}>
          Quick Start Request
        </h2>
        <CodeSnippet path="/v1/prices?state=Maharashtra&commodity=Onion" />
      </div>

      {/* Coverage, in numbers rather than icon cards */}
      <div className="grid-3" style={{ marginBottom: '4rem' }}>
        <div className="glass-card" style={{ textAlign: 'center' }}>
          <div className="stat-tile-value">{recordCount ?? '—'}</div>
          <p style={{ color: 'var(--text-secondary)', fontSize: '0.88rem', marginTop: '0.4rem' }}>
            latest price records returned for {selectedState}
          </p>
        </div>

        <div className="glass-card" style={{ textAlign: 'center' }}>
          <div className="stat-tile-value">5</div>
          <p style={{ color: 'var(--text-secondary)', fontSize: '0.88rem', marginTop: '0.4rem' }}>
            Indian states covered: Maharashtra, UP, Punjab, MP, Karnataka
          </p>
        </div>

        <div className="glass-card" style={{ textAlign: 'center' }}>
          <div className="stat-tile-value">0</div>
          <p style={{ color: 'var(--text-secondary)', fontSize: '0.88rem', marginTop: '0.4rem' }}>
            API keys required — synced daily from data.gov.in
          </p>
        </div>
      </div>

      {/* Supported States Pill List */}
      <div className="glass-card" style={{ textAlign: 'center', padding: '2rem' }}>
        <h2 style={{ color: 'var(--text-secondary)', marginBottom: '1rem' }}>Supported States in v1</h2>
        <div style={{ display: 'flex', gap: '0.75rem', justifyContent: 'center', flexWrap: 'wrap' }}>
          {SUPPORTED_STATES.map(st => (
            <span key={st} style={{
              background: 'rgba(255, 255, 255, 0.05)',
              border: '1px solid var(--border-subtle)',
              padding: '0.4rem 1rem',
              borderRadius: '9999px',
              fontSize: '0.9rem',
              fontWeight: 600,
              color: '#fff',
              display: 'inline-flex',
              alignItems: 'center',
              gap: '0.4rem'
            }}>
              <CheckCircle2 size={14} color="var(--accent-gold)" /> {st}
            </span>
          ))}
        </div>
      </div>

      {/* Guides: crawlable links from the home page to every blog post */}
      <div className="glass-card" style={{ padding: '2rem', marginTop: '1.5rem' }}>
        <h2 style={{ color: 'var(--text-secondary)', marginBottom: '1rem' }}>Guides</h2>
        <ul style={{ listStyle: 'none', padding: 0, margin: 0, display: 'grid', gap: '0.75rem' }}>
          {BLOG_POSTS.map(post => (
            <li key={post.path}>
              <Link to={post.path} style={{ color: 'var(--accent-gold)', fontWeight: 600 }}>{post.title}</Link>
            </li>
          ))}
        </ul>
      </div>
    </div>
  );
}
