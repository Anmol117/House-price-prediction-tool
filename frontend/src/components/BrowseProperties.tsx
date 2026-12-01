import React, { useEffect, useState, useCallback } from 'react';
import { Search, SlidersHorizontal, RotateCcw, Loader2, Home, ChevronLeft, ChevronRight } from 'lucide-react';
import { PaginatedProperties, OptionsData } from '../types';
import { api, extractApiError } from '../utils/api';
import { PropertyCard } from './PropertyCard';
import { useToast } from '../context/ToastContext';

export const BrowseProperties: React.FC = () => {
  const { showToast } = useToast();

  const [data, setData] = useState<PaginatedProperties | null>(null);
  const [loading, setLoading] = useState(true);
  const [cities, setCities] = useState<string[]>([
    'Bengaluru',
    'Chennai',
    'Delhi NCR',
    'Hyderabad',
    'Kolkata',
    'Mumbai',
    'Pune',
  ]);

  // Filter & sort states
  const [keyword, setKeyword] = useState('');
  const [city, setCity] = useState('');
  const [minPrice, setMinPrice] = useState('');
  const [maxPrice, setMaxPrice] = useState('');
  const [bedrooms, setBedrooms] = useState('');
  const [statusFilter, setStatusFilter] = useState('available');
  const [sort, setSort] = useState('newest');
  const [page, setPage] = useState(1);

  useEffect(() => {
    api
      .get<OptionsData>('/options')
      .then((res) => {
        if (res.data?.cities?.length) {
          setCities(res.data.cities);
        }
      })
      .catch(() => {});
  }, []);

  const fetchProperties = useCallback(async () => {
    setLoading(true);
    try {
      const params: Record<string, string | number> = {
        page,
        limit: 9,
        sort,
        status: statusFilter,
      };
      if (keyword.trim()) params.q = keyword.trim();
      if (city) params.city = city;
      if (minPrice) params.min_price = Number(minPrice);
      if (maxPrice) params.max_price = Number(maxPrice);
      if (bedrooms === '4+') {
        params.min_bedrooms = 4;
      } else if (bedrooms) {
        params.bedrooms = Number(bedrooms);
      }

      const res = await api.get<PaginatedProperties>('/api/properties', { params });
      setData(res.data);
    } catch (err) {
      showToast(extractApiError(err, 'Failed to load properties.'), 'error');
    } finally {
      setLoading(false);
    }
  }, [page, sort, statusFilter, keyword, city, minPrice, maxPrice, bedrooms, showToast]);

  useEffect(() => {
    fetchProperties();
  }, [fetchProperties]);

  const handleResetFilters = () => {
    setKeyword('');
    setCity('');
    setMinPrice('');
    setMaxPrice('');
    setBedrooms('');
    setStatusFilter('available');
    setSort('newest');
    setPage(1);
  };

  const handleFavoriteToggle = (propertyId: number, isFavorited: boolean) => {
    setData((prev) => {
      if (!prev) return prev;
      return {
        ...prev,
        items: prev.items.map((item) =>
          item.id === propertyId ? { ...item, is_favorited: isFavorited } : item
        ),
      };
    });
  };

  return (
    <div className="browse-container">
      <div className="page-header-row">
        <div>
          <h1 className="page-title">Browse Indian Properties</h1>
          <p className="page-subtitle">
            Every listing compares asking price with our AI market estimate to highlight Fair Deals.
          </p>
        </div>
        {data && (
          <span className="results-count-badge">
            {data.total} {data.total === 1 ? 'Property' : 'Properties'} Found
          </span>
        )}
      </div>

      {/* Filters Bar */}
      <section className="filter-panel" aria-label="Filter Properties">
        <div className="filter-grid">
          <div className="filter-field filter-search">
            <label htmlFor="search-q">Keyword / Locality</label>
            <div className="input-with-icon">
              <Search size={16} />
              <input
                id="search-q"
                type="text"
                value={keyword}
                onChange={(e) => {
                  setKeyword(e.target.value);
                  setPage(1);
                }}
                placeholder="Search Wakad, Villa, metro..."
                className="form-input"
              />
            </div>
          </div>

          <div className="filter-field">
            <label htmlFor="filter-city">City</label>
            <select
              id="filter-city"
              value={city}
              onChange={(e) => {
                setCity(e.target.value);
                setPage(1);
              }}
              className="form-input"
            >
              <option value="">All Cities</option>
              {cities.map((c) => (
                <option key={c} value={c}>
                  {c}
                </option>
              ))}
            </select>
          </div>

          <div className="filter-field">
            <label htmlFor="filter-bhk">BHK</label>
            <select
              id="filter-bhk"
              value={bedrooms}
              onChange={(e) => {
                setBedrooms(e.target.value);
                setPage(1);
              }}
              className="form-input"
            >
              <option value="">Any BHK</option>
              <option value="1">1 BHK</option>
              <option value="2">2 BHK</option>
              <option value="3">3 BHK</option>
              <option value="4+">4+ BHK</option>
            </select>
          </div>

          <div className="filter-field">
            <label htmlFor="filter-min-price">Min Price (₹)</label>
            <input
              id="filter-min-price"
              type="number"
              min="0"
              step="500000"
              value={minPrice}
              onChange={(e) => {
                setMinPrice(e.target.value);
                setPage(1);
              }}
              placeholder="e.g. 5000000"
              className="form-input"
            />
          </div>

          <div className="filter-field">
            <label htmlFor="filter-max-price">Max Price (₹)</label>
            <input
              id="filter-max-price"
              type="number"
              min="0"
              step="500000"
              value={maxPrice}
              onChange={(e) => {
                setMaxPrice(e.target.value);
                setPage(1);
              }}
              placeholder="e.g. 25000000"
              className="form-input"
            />
          </div>

          <div className="filter-field">
            <label htmlFor="filter-sort">Sort By</label>
            <select
              id="filter-sort"
              value={sort}
              onChange={(e) => {
                setSort(e.target.value);
                setPage(1);
              }}
              className="form-input"
            >
              <option value="newest">Newest First</option>
              <option value="price_asc">Price: Low to High</option>
              <option value="price_desc">Price: High to Low</option>
              <option value="best_deal">Best AI Deal First</option>
            </select>
          </div>

          <div className="filter-field">
            <label htmlFor="filter-status">Availability</label>
            <select
              id="filter-status"
              value={statusFilter}
              onChange={(e) => {
                setStatusFilter(e.target.value);
                setPage(1);
              }}
              className="form-input"
            >
              <option value="available">Available Only</option>
              <option value="all">Include Sold</option>
            </select>
          </div>

          <div className="filter-actions">
            <button type="button" onClick={handleResetFilters} className="btn-secondary">
              <RotateCcw size={15} />
              <span>Reset</span>
            </button>
          </div>
        </div>
      </section>

      {/* Listings Grid */}
      {loading ? (
        <div className="center-state">
          <Loader2 size={36} className="spinner" />
          <p>Loading properties...</p>
        </div>
      ) : !data || data.items.length === 0 ? (
        <div className="empty-state-card">
          <Home size={42} />
          <h3>No matching properties found</h3>
          <p>Try adjusting your city, BHK, or price filters.</p>
          <button type="button" onClick={handleResetFilters} className="btn-secondary">
            <SlidersHorizontal size={15} />
            <span>Clear Filters</span>
          </button>
        </div>
      ) : (
        <>
          <div className="properties-grid">
            {data.items.map((prop) => (
              <PropertyCard
                key={prop.id}
                property={prop}
                onFavoriteToggle={handleFavoriteToggle}
              />
            ))}
          </div>

          {/* Pagination */}
          {data.total_pages > 1 && (
            <div className="pagination-bar">
              <button
                type="button"
                className="btn-page"
                disabled={data.page <= 1}
                onClick={() => setPage((p) => Math.max(1, p - 1))}
              >
                <ChevronLeft size={16} />
                <span>Previous</span>
              </button>
              <span className="page-indicator">
                Page {data.page} of {data.total_pages}
              </span>
              <button
                type="button"
                className="btn-page"
                disabled={data.page >= data.total_pages}
                onClick={() => setPage((p) => Math.min(data.total_pages, p + 1))}
              >
                <span>Next</span>
                <ChevronRight size={16} />
              </button>
            </div>
          )}
        </>
      )}
    </div>
  );
};
