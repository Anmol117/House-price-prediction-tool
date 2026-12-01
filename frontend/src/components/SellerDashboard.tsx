import React, { useEffect, useState, useCallback } from 'react';
import { Link } from 'react-router-dom';
import {
  PlusCircle,
  Edit3,
  Trash2,
  CheckCircle,
  RotateCcw,
  MessageSquare,
  Building2,
  Mail,
  Phone,
  Lock,
  Loader2,
  BarChart2,
} from 'lucide-react';
import { SellerDashboardData, PropertyListing } from '../types';
import { api, extractApiError, getImageUrl } from '../utils/api';
import { formatLakhCrore, formatNumber } from '../utils/formatting';
import { useAuth } from '../context/AuthContext';
import { useToast } from '../context/ToastContext';
import { getDealBadgeClass } from './PropertyCard';

/**
 * Clean native SVG scatter/comparison chart: Price (Lakhs) vs Area (sq ft)
 * comparing Seller Asking Price vs AI Predicted Price across seller listings.
 */
const PriceVsAreaChart: React.FC<{ properties: PropertyListing[] }> = ({ properties }) => {
  if (properties.length === 0) return null;

  const width = 680;
  const height = 260;
  const pad = { top: 24, right: 24, bottom: 42, left: 62 };
  const innerW = width - pad.left - pad.right;
  const innerH = height - pad.top - pad.bottom;

  const areas = properties.map((p) => p.area_sqft);
  const prices = properties.flatMap((p) => [p.asking_price, p.predicted_price]);

  const minArea = Math.max(0, Math.min(...areas) * 0.85);
  const maxArea = Math.max(...areas) * 1.1;
  const maxPrice = Math.max(...prices, 1000000) * 1.12;

  const xScale = (area: number) =>
    pad.left + ((area - minArea) / Math.max(1, maxArea - minArea)) * innerW;
  const yScale = (price: number) =>
    pad.top + innerH - (price / maxPrice) * innerH;

  const yTicks = [0, 0.25, 0.5, 0.75, 1].map((t) => maxPrice * t);

  return (
    <div className="dashboard-chart-card">
      <div className="chart-header">
        <div>
          <h3>
            <BarChart2 size={18} /> Price vs. Area Benchmark
          </h3>
          <p>Comparing your Asking Price against AI-Predicted market price across listings.</p>
        </div>
        <div className="chart-legend">
          <span className="legend-item">
            <span className="legend-dot dot-asking" /> Asking Price
          </span>
          <span className="legend-item">
            <span className="legend-dot dot-ai" /> AI Estimate
          </span>
        </div>
      </div>

      <div className="chart-svg-wrap">
        <svg viewBox={`0 0 ${width} ${height}`} className="chart-svg" role="img" aria-label="Price vs Area chart">
          {yTicks.map((val, idx) => {
            const y = yScale(val);
            return (
              <g key={idx}>
                <line x1={pad.left} y1={y} x2={width - pad.right} y2={y} stroke="#e2e8f0" strokeDasharray="3 3" />
                <text x={pad.left - 8} y={y + 4} textAnchor="end" fontSize="11" fill="#64748b">
                  {val === 0 ? '₹0' : `₹${(val / 100000).toFixed(0)}L`}
                </text>
              </g>
            );
          })}

          {/* Axis lines */}
          <line x1={pad.left} y1={pad.top} x2={pad.left} y2={height - pad.bottom} stroke="#94a3b8" />
          <line x1={pad.left} y1={height - pad.bottom} x2={width - pad.right} y2={height - pad.bottom} stroke="#94a3b8" />

          <text x={width / 2} y={height - 8} textAnchor="middle" fontSize="11" fill="#475569" fontWeight="600">
            Area (sq ft)
          </text>

          {properties.map((p) => {
            const x = xScale(p.area_sqft);
            const yAsk = yScale(p.asking_price);
            const yPred = yScale(p.predicted_price);
            return (
              <g key={p.id}>
                <line x1={x} y1={yAsk} x2={x} y2={yPred} stroke="#cbd5e1" strokeWidth="2" />
                <circle cx={x} cy={yPred} r="6" fill="#0d9488">
                  <title>{`${p.title} (${p.area_sqft} sq ft)\nAI Estimate: ${formatLakhCrore(p.predicted_price)}`}</title>
                </circle>
                <circle cx={x} cy={yAsk} r="6" fill="#1e3a8a">
                  <title>{`${p.title} (${p.area_sqft} sq ft)\nAsking Price: ${formatLakhCrore(p.asking_price)}`}</title>
                </circle>
                <text x={x} y={height - pad.bottom + 15} textAnchor="middle" fontSize="10" fill="#64748b">
                  {p.area_sqft}
                </text>
              </g>
            );
          })}
        </svg>
      </div>
    </div>
  );
};

export const SellerDashboard: React.FC = () => {
  const { user, loading: authLoading, hasRole } = useAuth();
  const { showToast } = useToast();

  const [data, setData] = useState<SellerDashboardData | null>(null);
  const [loading, setLoading] = useState(true);

  const loadDashboard = useCallback(async () => {
    if (!user || !hasRole('seller', 'admin')) {
      setLoading(false);
      return;
    }
    setLoading(true);
    try {
      const res = await api.get<SellerDashboardData>('/api/seller/dashboard');
      setData(res.data);
    } catch (err) {
      showToast(extractApiError(err, 'Failed to load seller dashboard.'), 'error');
    } finally {
      setLoading(false);
    }
  }, [user, hasRole, showToast]);

  useEffect(() => {
    if (!authLoading) {
      loadDashboard();
    }
  }, [authLoading, loadDashboard]);

  const handleToggleStatus = async (prop: PropertyListing) => {
    const nextStatus = prop.status === 'available' ? 'sold' : 'available';
    try {
      await api.patch(`/api/properties/${prop.id}/status`, { status: nextStatus });
      showToast(
        nextStatus === 'sold' ? 'Property marked as Sold!' : 'Property reopened as Available.',
        'success'
      );
      loadDashboard();
    } catch (err) {
      showToast(extractApiError(err, 'Could not update status.'), 'error');
    }
  };

  const handleDelete = async (prop: PropertyListing) => {
    if (!window.confirm(`Delete listing "${prop.title}"? This action cannot be undone.`)) {
      return;
    }
    try {
      await api.delete(`/api/properties/${prop.id}`);
      showToast('Property listing deleted.', 'info');
      loadDashboard();
    } catch (err) {
      showToast(extractApiError(err, 'Could not delete property.'), 'error');
    }
  };

  if (authLoading || loading) {
    return (
      <div className="center-state">
        <Loader2 size={36} className="spinner" />
        <p>Loading Seller Dashboard...</p>
      </div>
    );
  }

  if (!user || !hasRole('seller', 'admin')) {
    return (
      <div className="empty-state-card">
        <Lock size={40} />
        <h3>Seller Dashboard Restricted</h3>
        <p>Log in with a Seller account to manage your property listings and buyer inquiries.</p>
        <Link to="/login" className="btn-primary">
          Go to Login
        </Link>
      </div>
    );
  }

  return (
    <div className="dashboard-container">
      <div className="page-header-row">
        <div>
          <h1 className="page-title">Seller Dashboard</h1>
          <p className="page-subtitle">
            Welcome, {user.name}. Manage your listings, pricing insights, and buyer inquiries.
          </p>
        </div>
        <Link to="/sell" className="btn-primary-compact">
          <PlusCircle size={18} />
          <span>Add New Listing</span>
        </Link>
      </div>

      {/* Summary Stats */}
      {data && (
        <div className="dashboard-stats-grid">
          <div className="dash-stat-card">
            <span className="dash-stat-label">Total Listings</span>
            <strong className="dash-stat-value">{data.stats.total_listings}</strong>
          </div>
          <div className="dash-stat-card">
            <span className="dash-stat-label">Available</span>
            <strong className="dash-stat-value text-emerald-700">{data.stats.available_count}</strong>
          </div>
          <div className="dash-stat-card">
            <span className="dash-stat-label">Marked Sold</span>
            <strong className="dash-stat-value">{data.stats.sold_count}</strong>
          </div>
          <div className="dash-stat-card">
            <span className="dash-stat-label">Buyer Inquiries</span>
            <strong className="dash-stat-value text-blue-700">{data.stats.total_inquiries}</strong>
          </div>
        </div>
      )}

      {/* Price vs Area Chart */}
      {data && data.properties.length > 0 && <PriceVsAreaChart properties={data.properties} />}

      {/* Seller Properties List */}
      <section className="info-section">
        <div className="section-title-group">
          <Building2 size={20} />
          <h2 className="section-title">My Listed Properties</h2>
        </div>

        {!data || data.properties.length === 0 ? (
          <div className="empty-inline">
            <p>You haven&apos;t listed any properties yet.</p>
            <Link to="/sell" className="btn-secondary">
              Create Your First Listing
            </Link>
          </div>
        ) : (
          <div className="dashboard-listings">
            {data.properties.map((prop) => {
              const propInquiries = data.inquiries.filter((i) => i.property_id === prop.id);
              const imgSrc = getImageUrl(prop.image_path);
              return (
                <div key={prop.id} className="dash-property-row">
                  <div className="dash-prop-main">
                    <div className="dash-prop-thumb">
                      {imgSrc ? (
                        <img src={imgSrc} alt={prop.title} />
                      ) : (
                        <Building2 size={28} />
                      )}
                    </div>
                    <div className="dash-prop-info">
                      <div className="dash-prop-badges">
                        <span className={getDealBadgeClass(prop.deal_badge)}>
                          {prop.deal_badge}
                        </span>
                        <span
                          className={`status-pill ${
                            prop.status === 'sold' ? 'status-sold' : 'status-available'
                          }`}
                        >
                          {prop.status.toUpperCase()}
                        </span>
                      </div>
                      <Link to={`/properties/${prop.id}`} className="dash-prop-title">
                        {prop.title}
                      </Link>
                      <p className="dash-prop-meta">
                        {prop.locality}, {prop.city} • {formatNumber(prop.area_sqft)} sq ft •{' '}
                        {prop.bedrooms} BHK
                      </p>
                      <p className="dash-prop-prices">
                        Asking: <strong>{formatLakhCrore(prop.asking_price)}</strong> | AI Estimate:{' '}
                        <span>{formatLakhCrore(prop.predicted_price)}</span>
                      </p>
                    </div>

                    <div className="dash-prop-actions">
                      <Link to={`/sell/${prop.id}`} className="btn-action-sm">
                        <Edit3 size={14} />
                        <span>Edit</span>
                      </Link>
                      <button
                        type="button"
                        onClick={() => handleToggleStatus(prop)}
                        className="btn-action-sm"
                      >
                        {prop.status === 'available' ? (
                          <>
                            <CheckCircle size={14} />
                            <span>Mark Sold</span>
                          </>
                        ) : (
                          <>
                            <RotateCcw size={14} />
                            <span>Reopen</span>
                          </>
                        )}
                      </button>
                      <button
                        type="button"
                        onClick={() => handleDelete(prop)}
                        className="btn-action-sm btn-danger-sm"
                      >
                        <Trash2 size={14} />
                        <span>Delete</span>
                      </button>
                    </div>
                  </div>

                  {/* Inquiries for this property */}
                  {propInquiries.length > 0 && (
                    <div className="dash-inquiries-box">
                      <h4>
                        <MessageSquare size={15} /> Received Inquiries ({propInquiries.length})
                      </h4>
                      <div className="inquiries-list">
                        {propInquiries.map((inq) => (
                          <div key={inq.id} className="inquiry-item">
                            <div className="inquiry-sender">
                              <strong>{inq.buyer_name}</strong>
                              <span>
                                <Mail size={12} /> {inq.buyer_email}
                              </span>
                              {inq.buyer_phone && (
                                <span>
                                  <Phone size={12} /> {inq.buyer_phone}
                                </span>
                              )}
                            </div>
                            <p className="inquiry-msg">{inq.message}</p>
                            <small className="inquiry-date">
                              {new Date(inq.created_at).toLocaleString('en-IN')}
                            </small>
                          </div>
                        ))}
                      </div>
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        )}
      </section>
    </div>
  );
};
