import React, { useEffect, useState, useCallback } from 'react';
import { Link } from 'react-router-dom';
import { Heart, Loader2, Lock } from 'lucide-react';
import { PropertyListing } from '../types';
import { api, extractApiError } from '../utils/api';
import { useAuth } from '../context/AuthContext';
import { useToast } from '../context/ToastContext';
import { PropertyCard } from './PropertyCard';

export const FavoritesPage: React.FC = () => {
  const { user, loading: authLoading } = useAuth();
  const { showToast } = useToast();
  const [items, setItems] = useState<PropertyListing[]>([]);
  const [loading, setLoading] = useState(true);

  const loadFavorites = useCallback(async () => {
    if (!user) {
      setLoading(false);
      return;
    }
    setLoading(true);
    try {
      const res = await api.get<PropertyListing[]>('/api/favorites');
      setItems(res.data);
    } catch (err) {
      showToast(extractApiError(err, 'Failed to load favorites.'), 'error');
    } finally {
      setLoading(false);
    }
  }, [user, showToast]);

  useEffect(() => {
    if (!authLoading) {
      loadFavorites();
    }
  }, [authLoading, loadFavorites]);

  const handleFavoriteToggle = (propertyId: number, isFavorited: boolean) => {
    if (!isFavorited) {
      setItems((prev) => prev.filter((item) => item.id !== propertyId));
    }
  };

  if (authLoading || loading) {
    return (
      <div className="center-state">
        <Loader2 size={36} className="spinner" />
        <p>Loading your saved homes...</p>
      </div>
    );
  }

  if (!user) {
    return (
      <div className="empty-state-card">
        <Lock size={40} />
        <h3>Sign In to View Favorites</h3>
        <p>Log in to view and manage your saved property wishlist.</p>
        <Link to="/login" className="btn-primary">
          Go to Login
        </Link>
      </div>
    );
  }

  return (
    <div className="browse-container">
      <div className="page-header-row">
        <div>
          <h1 className="page-title">My Saved Properties</h1>
          <p className="page-subtitle">
            Properties you have bookmarked while comparing asking prices against AI estimates.
          </p>
        </div>
        <span className="results-count-badge">{items.length} Saved</span>
      </div>

      {items.length === 0 ? (
        <div className="empty-state-card">
          <Heart size={42} />
          <h3>Your wishlist is empty</h3>
          <p>Click the heart icon on any listing while browsing to shortlist it here.</p>
          <Link to="/properties" className="btn-primary">
            Browse Properties
          </Link>
        </div>
      ) : (
        <div className="properties-grid">
          {items.map((prop) => (
            <PropertyCard
              key={prop.id}
              property={prop}
              onFavoriteToggle={handleFavoriteToggle}
            />
          ))}
        </div>
      )}
    </div>
  );
};
