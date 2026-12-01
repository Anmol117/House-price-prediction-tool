import React from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { MapPin, Maximize2, Bed, Bath, Heart, Building2 } from 'lucide-react';
import { PropertyListing } from '../types';
import { formatLakhCrore, formatNumber } from '../utils/formatting';
import { api, getImageUrl, extractApiError } from '../utils/api';
import { useAuth } from '../context/AuthContext';
import { useToast } from '../context/ToastContext';

interface PropertyCardProps {
  property: PropertyListing;
  onFavoriteToggle?: (propertyId: number, isFavorited: boolean) => void;
}

export const getDealBadgeClass = (badge: string): string => {
  switch (badge) {
    case 'Underpriced':
      return 'deal-badge deal-underpriced';
    case 'Overpriced':
      return 'deal-badge deal-overpriced';
    case 'Fair Deal':
    default:
      return 'deal-badge deal-fair';
  }
};

export const PropertyCard: React.FC<PropertyCardProps> = ({ property, onFavoriteToggle }) => {
  const { user } = useAuth();
  const { showToast } = useToast();
  const navigate = useNavigate();

  const handleToggleFavorite = async (e: React.MouseEvent) => {
    e.preventDefault();
    e.stopPropagation();

    if (!user) {
      showToast('Please log in to save properties to your wishlist.', 'info');
      navigate('/login');
      return;
    }

    try {
      if (property.is_favorited) {
        await api.delete(`/api/favorites/${property.id}`);
        showToast('Removed from Favorites', 'info');
        onFavoriteToggle?.(property.id, false);
      } else {
        await api.post(`/api/favorites/${property.id}`);
        showToast('Saved to Favorites', 'success');
        onFavoriteToggle?.(property.id, true);
      }
    } catch (err) {
      showToast(extractApiError(err, 'Could not update wishlist.'), 'error');
    }
  };

  const imgSrc = getImageUrl(property.image_path);

  return (
    <article className="property-card">
      <Link to={`/properties/${property.id}`} className="property-card-media">
        {imgSrc ? (
          <img
            src={imgSrc}
            alt={property.title}
            className="property-card-img"
            loading="lazy"
          />
        ) : (
          <div className="property-card-img-fallback">
            <Building2 size={38} />
            <span>{property.city}</span>
          </div>
        )}

        <div className="property-card-badges">
          <span className={getDealBadgeClass(property.deal_badge)}>
            {property.deal_badge}
          </span>
          {property.status === 'sold' && (
            <span className="status-pill status-sold">SOLD</span>
          )}
        </div>

        <button
          type="button"
          className={`wishlist-btn ${property.is_favorited ? 'favorited' : ''}`}
          onClick={handleToggleFavorite}
          aria-label={property.is_favorited ? 'Remove from favorites' : 'Save to favorites'}
          title={property.is_favorited ? 'Remove from favorites' : 'Save to favorites'}
        >
          <Heart size={18} fill={property.is_favorited ? 'currentColor' : 'none'} />
        </button>
      </Link>

      <div className="property-card-body">
        <div className="property-price-row">
          <span className="property-asking-price">{formatLakhCrore(property.asking_price)}</span>
          <span className="property-ai-tag">
            AI Est: {formatLakhCrore(property.predicted_price)}
          </span>
        </div>

        <Link to={`/properties/${property.id}`} className="property-title-link">
          <h3 className="property-card-title">{property.title}</h3>
        </Link>

        <p className="property-card-location">
          <MapPin size={14} />
          <span>
            {property.locality}, {property.city}
          </span>
        </p>

        <div className="property-specs-strip">
          <span>
            <Maximize2 size={14} /> {formatNumber(property.area_sqft)} sq ft
          </span>
          <span>
            <Bed size={14} /> {property.bedrooms} BHK
          </span>
          <span>
            <Bath size={14} /> {property.bathrooms} Bath
          </span>
        </div>
      </div>
    </article>
  );
};
