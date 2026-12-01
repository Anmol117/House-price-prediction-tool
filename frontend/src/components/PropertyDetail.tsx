import React, { useEffect, useState } from 'react';
import { useParams, Link, useNavigate } from 'react-router-dom';
import {
  ArrowLeft,
  MapPin,
  Maximize2,
  Bed,
  Bath,
  Building2,
  Armchair,
  Heart,
  Send,
  Sparkles,
  User,
  Phone,
  Loader2,
  CheckCircle2,
} from 'lucide-react';
import { PropertyListing } from '../types';
import { api, getImageUrl, extractApiError } from '../utils/api';
import { formatINR, formatLakhCrore, formatNumber } from '../utils/formatting';
import { useAuth } from '../context/AuthContext';
import { useToast } from '../context/ToastContext';
import { getDealBadgeClass } from './PropertyCard';

export const PropertyDetail: React.FC = () => {
  const { id } = useParams<{ id: string }>();
  const { user } = useAuth();
  const { showToast } = useToast();
  const navigate = useNavigate();

  const [property, setProperty] = useState<PropertyListing | null>(null);
  const [loading, setLoading] = useState(true);
  const [message, setMessage] = useState('');
  const [sending, setSending] = useState(false);
  const [inquirySent, setInquirySent] = useState(false);

  useEffect(() => {
    const loadProperty = async () => {
      setLoading(true);
      try {
        const res = await api.get<PropertyListing>(`/api/properties/${id}`);
        setProperty(res.data);
      } catch (err) {
        showToast(extractApiError(err, 'Property not found.'), 'error');
      } finally {
        setLoading(false);
      }
    };
    if (id) loadProperty();
  }, [id, showToast]);

  const handleFavorite = async () => {
    if (!property) return;
    if (!user) {
      showToast('Please log in to bookmark properties.', 'info');
      navigate('/login');
      return;
    }

    try {
      if (property.is_favorited) {
        await api.delete(`/api/favorites/${property.id}`);
        setProperty({ ...property, is_favorited: false });
        showToast('Removed from Favorites', 'info');
      } else {
        await api.post(`/api/favorites/${property.id}`);
        setProperty({ ...property, is_favorited: true });
        showToast('Saved to Favorites!', 'success');
      }
    } catch (err) {
      showToast(extractApiError(err, 'Wishlist update failed.'), 'error');
    }
  };

  const handleSendInquiry = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!property) return;
    if (message.trim().length < 5) {
      showToast('Please write a message of at least 5 characters.', 'error');
      return;
    }

    setSending(true);
    try {
      await api.post(`/api/properties/${property.id}/inquiries`, {
        message: message.trim(),
      });
      setInquirySent(true);
      setMessage('');
      showToast('Inquiry sent! The seller will see it on their dashboard.', 'success');
    } catch (err) {
      showToast(extractApiError(err, 'Could not send inquiry.'), 'error');
    } finally {
      setSending(false);
    }
  };

  if (loading) {
    return (
      <div className="center-state">
        <Loader2 size={36} className="spinner" />
        <p>Loading property details...</p>
      </div>
    );
  }

  if (!property) {
    return (
      <div className="empty-state-card">
        <h3>Property not found</h3>
        <Link to="/properties" className="btn-secondary">
          Back to Browse
        </Link>
      </div>
    );
  }

  const imgSrc = getImageUrl(property.image_path);
  const isOwner = user && user.id === property.seller_id;
  const diffAbs = Math.abs(property.price_diff_percent);
  const diffDirection =
    property.price_diff_percent > 0 ? 'above' : property.price_diff_percent < 0 ? 'below' : 'matching';

  return (
    <div className="detail-container">
      <div className="detail-top-nav">
        <Link to="/properties" className="back-link">
          <ArrowLeft size={16} />
          <span>Back to Properties</span>
        </Link>
        <button
          type="button"
          onClick={handleFavorite}
          className={`btn-wishlist-detail ${property.is_favorited ? 'favorited' : ''}`}
        >
          <Heart size={17} fill={property.is_favorited ? 'currentColor' : 'none'} />
          <span>{property.is_favorited ? 'Saved in Favorites' : 'Save to Wishlist'}</span>
        </button>
      </div>

      <div className="detail-grid">
        {/* Left column: Image + Specs + Description */}
        <div className="detail-main">
          <div className="detail-image-box">
            {imgSrc ? (
              <img src={imgSrc} alt={property.title} className="detail-image" />
            ) : (
              <div className="detail-image-fallback">
                <Building2 size={64} />
                <span>{property.city}</span>
              </div>
            )}
            <div className="detail-overlay-badges">
              <span className={getDealBadgeClass(property.deal_badge)}>
                {property.deal_badge}
              </span>
              <span
                className={`status-pill ${
                  property.status === 'sold' ? 'status-sold' : 'status-available'
                }`}
              >
                {property.status.toUpperCase()}
              </span>
            </div>
          </div>

          <div className="detail-info-card">
            <h1 className="detail-title">{property.title}</h1>
            <p className="detail-location">
              <MapPin size={16} />
              <span>
                {property.locality}, {property.city}
              </span>
            </p>

            <div className="detail-specs-grid">
              <div className="spec-item">
                <Maximize2 size={18} />
                <div>
                  <span className="spec-label">Area</span>
                  <strong>{formatNumber(property.area_sqft)} sq ft</strong>
                </div>
              </div>
              <div className="spec-item">
                <Bed size={18} />
                <div>
                  <span className="spec-label">Configuration</span>
                  <strong>{property.bedrooms} BHK</strong>
                </div>
              </div>
              <div className="spec-item">
                <Bath size={18} />
                <div>
                  <span className="spec-label">Bathrooms</span>
                  <strong>{property.bathrooms}</strong>
                </div>
              </div>
              <div className="spec-item">
                <Building2 size={18} />
                <div>
                  <span className="spec-label">Property Type</span>
                  <strong>{property.property_type}</strong>
                </div>
              </div>
              <div className="spec-item">
                <Armchair size={18} />
                <div>
                  <span className="spec-label">Furnishing</span>
                  <strong>{property.furnishing}</strong>
                </div>
              </div>
            </div>

            <div className="detail-description">
              <h3>About this Property</h3>
              <p>{property.description}</p>
            </div>
          </div>
        </div>

        {/* Right column: AI Price Benchmark + Contact Seller */}
        <aside className="detail-sidebar">
          <div className="valuation-compare-card">
            <div className="compare-header">
              <span className="compare-kicker">
                <Sparkles size={15} /> AI Valuation Comparison
              </span>
              <span className={getDealBadgeClass(property.deal_badge)}>
                {property.deal_badge}
              </span>
            </div>

            <div className="price-compare-rows">
              <div className="compare-price-block">
                <span className="compare-label">Seller Asking Price</span>
                <div className="compare-main-price">
                  {formatLakhCrore(property.asking_price)}
                </div>
                <span className="compare-exact">{formatINR(property.asking_price)}</span>
              </div>

              <div className="compare-price-block ai-block">
                <span className="compare-label">AI-Predicted Benchmark</span>
                <div className="compare-ai-price">
                  {formatLakhCrore(property.predicted_price)}
                </div>
                <span className="compare-exact">{formatINR(property.predicted_price)}</span>
              </div>
            </div>

            <p className="compare-verdict-note">
              Asking price is{' '}
              <strong>
                {diffAbs === 0 ? 'equal to' : `${diffAbs}% ${diffDirection}`}
              </strong>{' '}
              the Random Forest ML estimate.
              {property.deal_badge === 'Fair Deal' && ' (Within ±10% = Fair Deal)'}
              {property.deal_badge === 'Underpriced' && ' (Great value below market estimate!)'}
              {property.deal_badge === 'Overpriced' && ' (Listed more than 10% above AI estimate)'}
            </p>
          </div>

          <div className="contact-seller-card">
            <h3>Contact Seller</h3>
            <div className="seller-mini-profile">
              <div className="seller-avatar">
                <User size={20} />
              </div>
              <div>
                <strong>{property.seller_name || 'Verified Seller'}</strong>
                {property.seller_phone && (
                  <p className="seller-phone">
                    <Phone size={13} /> {property.seller_phone}
                  </p>
                )}
              </div>
            </div>

            {isOwner ? (
              <div className="owner-notice">
                <p>This is your listing.</p>
                <Link to="/dashboard" className="btn-secondary">
                  Manage in Seller Dashboard
                </Link>
              </div>
            ) : !user ? (
              <div className="login-prompt-box">
                <p>Log in to send a direct inquiry to the property owner.</p>
                <Link to="/login" className="btn-primary">
                  Log In to Contact Seller
                </Link>
              </div>
            ) : property.status === 'sold' ? (
              <div className="owner-notice">
                <p>This property has been marked as sold by the seller.</p>
              </div>
            ) : (
              <form onSubmit={handleSendInquiry} className="property-form">
                {inquirySent && (
                  <div className="inquiry-success-banner">
                    <CheckCircle2 size={16} />
                    <span>Your inquiry has been delivered!</span>
                  </div>
                )}
                <div className="form-group">
                  <label htmlFor="inquiry-msg" className="form-label">
                    Message for Seller
                  </label>
                  <textarea
                    id="inquiry-msg"
                    rows={4}
                    required
                    value={message}
                    onChange={(e) => setMessage(e.target.value)}
                    placeholder="Hi, I am interested in this property. Could we schedule a visit?"
                    className="form-input form-textarea"
                    disabled={sending}
                  />
                </div>
                <button type="submit" className="btn-primary" disabled={sending}>
                  <Send size={16} />
                  <span>{sending ? 'Sending...' : 'Send Inquiry'}</span>
                </button>
              </form>
            )}
          </div>
        </aside>
      </div>
    </div>
  );
};
