import React, { useEffect, useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import {
  Sparkles,
  Upload,
  Building2,
  CheckCircle2,
  Lock,
  IndianRupee,
} from 'lucide-react';
import { OptionsData, PredictionResult, PropertyListing } from '../types';
import { api, extractApiError, getImageUrl } from '../utils/api';
import { formatINR, formatLakhCrore } from '../utils/formatting';
import { useAuth } from '../context/AuthContext';
import { useToast } from '../context/ToastContext';

const fallbackOptions: OptionsData = {
  cities: ['Bengaluru', 'Chennai', 'Delhi NCR', 'Hyderabad', 'Kolkata', 'Mumbai', 'Pune'],
  localities: {
    Pune: ['Wakad', 'Baner', 'Hinjewadi', 'Kothrud', 'Viman Nagar', 'Other'],
    Bengaluru: ['Whitefield', 'Electronic City', 'Indiranagar', 'HSR Layout', 'Other'],
    Mumbai: ['Andheri West', 'Bandra West', 'Thane West', 'Powai', 'Other'],
    'Delhi NCR': ['Sector 62 Noida', 'Dwarka', 'Sector 57 Gurgaon', 'Other'],
    Hyderabad: ['Gachibowli', 'Hitech City', 'Madhapur', 'Other'],
    Chennai: ['Velachery', 'OMR', 'Anna Nagar', 'Other'],
    Kolkata: ['New Town', 'Rajarhat', 'Salt Lake', 'Other'],
  },
  property_types: ['Apartment', 'Builder Floor', 'Independent House', 'Villa'],
  furnishing_types: ['Furnished', 'Semi-furnished', 'Unfurnished'],
};

export const AddEditProperty: React.FC = () => {
  const { id } = useParams<{ id?: string }>();
  const isEditMode = Boolean(id);
  const { user, loading: authLoading, hasRole } = useAuth();
  const { showToast } = useToast();
  const navigate = useNavigate();

  const [options, setOptions] = useState<OptionsData>(fallbackOptions);
  const [title, setTitle] = useState('');
  const [description, setDescription] = useState('');
  const [areaSqft, setAreaSqft] = useState('1150');
  const [bedrooms, setBedrooms] = useState('2');
  const [bathrooms, setBathrooms] = useState('2');
  const [city, setCity] = useState('Pune');
  const [locality, setLocality] = useState('Wakad');
  const [propertyType, setPropertyType] = useState('Apartment');
  const [furnishing, setFurnishing] = useState('Semi-furnished');
  const [askingPrice, setAskingPrice] = useState('');
  const [predictedInfo, setPredictedInfo] = useState<PredictionResult | null>(null);
  const [existingImage, setExistingImage] = useState('');
  const [imageFile, setImageFile] = useState<File | null>(null);
  const [imagePreview, setImagePreview] = useState('');

  const [predicting, setPredicting] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [loadingListing, setLoadingListing] = useState(isEditMode);

  useEffect(() => {
    api
      .get<OptionsData>('/options')
      .then((res) => {
        if (res.data?.cities?.length) {
          setOptions(res.data);
        }
      })
      .catch(() => {});
  }, []);

  useEffect(() => {
    if (!isEditMode || !id) return;
    setLoadingListing(true);
    api
      .get<PropertyListing>(`/api/properties/${id}`)
      .then((res) => {
        const p = res.data;
        setTitle(p.title);
        setDescription(p.description);
        setAreaSqft(String(p.area_sqft));
        setBedrooms(String(p.bedrooms));
        setBathrooms(String(p.bathrooms));
        setCity(p.city);
        setLocality(p.locality);
        setPropertyType(p.property_type);
        setFurnishing(p.furnishing);
        setAskingPrice(String(p.asking_price));
        setExistingImage(p.image_path);
        setPredictedInfo({
          predicted_price: p.predicted_price,
          price_range: {
            lower: Math.round(p.predicted_price * 0.409),
            upper: Math.round(p.predicted_price * 2.861),
          },
          currency: 'INR',
        });
      })
      .catch((err) => {
        showToast(extractApiError(err, 'Failed to load listing for editing.'), 'error');
      })
      .finally(() => setLoadingListing(false));
  }, [id, isEditMode, showToast]);

  const handleCityChange = (newCity: string) => {
    setCity(newCity);
    const locs = options.localities[newCity] || ['Other'];
    if (!locs.includes(locality)) {
      setLocality(locs[0] || 'Other');
    }
  };

  const handleFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    if (file.size > 5 * 1024 * 1024) {
      showToast('Image must be 5 MB or smaller.', 'error');
      return;
    }
    setImageFile(file);
    setImagePreview(URL.createObjectURL(file));
  };

  const handleGetSuggestedPrice = async () => {
    if (!areaSqft || !bedrooms || !bathrooms || !city || !locality) {
      showToast('Please fill Area, BHK, Bathrooms, City, and Locality first.', 'error');
      return;
    }
    setPredicting(true);
    try {
      const res = await api.post<PredictionResult>('/predict', {
        area_sqft: Number(areaSqft),
        bhk: Number(bedrooms),
        bathrooms: Number(bathrooms),
        city,
        locality,
        property_type: propertyType,
        furnishing,
      });
      setPredictedInfo(res.data);
      if (!askingPrice) {
        setAskingPrice(String(Math.round(res.data.predicted_price)));
      }
      showToast('AI suggested price calculated!', 'success');
    } catch (err) {
      showToast(extractApiError(err, 'Could not calculate suggested price.'), 'error');
    } finally {
      setPredicting(false);
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!askingPrice || Number(askingPrice) <= 0) {
      showToast('Please enter a valid asking price in INR.', 'error');
      return;
    }

    setSubmitting(true);
    try {
      const fd = new FormData();
      fd.append('title', title.trim());
      fd.append('description', description.trim());
      fd.append('city', city);
      fd.append('locality', locality);
      fd.append('area_sqft', areaSqft);
      fd.append('bedrooms', bedrooms);
      fd.append('bathrooms', bathrooms);
      fd.append('property_type', propertyType);
      fd.append('furnishing', furnishing);
      fd.append('asking_price', askingPrice);
      if (predictedInfo?.predicted_price) {
        fd.append('predicted_price', String(predictedInfo.predicted_price));
      }
      if (imageFile) {
        fd.append('image', imageFile);
      }

      if (isEditMode && id) {
        await api.put(`/api/properties/${id}`, fd, {
          headers: { 'Content-Type': 'multipart/form-data' },
        });
        showToast('Property listing updated!', 'success');
      } else {
        await api.post('/api/properties', fd, {
          headers: { 'Content-Type': 'multipart/form-data' },
        });
        showToast('Property listed successfully!', 'success');
      }
      navigate('/dashboard');
    } catch (err) {
      showToast(extractApiError(err, 'Failed to save listing.'), 'error');
    } finally {
      setSubmitting(false);
    }
  };

  if (authLoading || loadingListing) {
    return (
      <div className="center-state">
        <p>Loading...</p>
      </div>
    );
  }

  if (!user) {
    return (
      <div className="empty-state-card">
        <Lock size={40} />
        <h3>Seller Login Required</h3>
        <p>Please log in with a Seller account to publish and manage property listings.</p>
        <div className="hero-cta-group">
          <Link to="/login" className="btn-primary">
            Go to Login
          </Link>
          <Link to="/register" className="btn-secondary">
            Register as Seller
          </Link>
        </div>
      </div>
    );
  }

  if (!hasRole('seller', 'admin')) {
    return (
      <div className="empty-state-card">
        <Lock size={40} />
        <h3>Seller Account Required</h3>
        <p>
          You are logged in as a <strong>Buyer</strong>. Please log in with a Seller account (e.g.{' '}
          <code>seller@demo.com</code>) or register as a Seller to post listings.
        </p>
        <Link to="/properties" className="btn-secondary">
          Browse Properties Instead
        </Link>
      </div>
    );
  }

  const currentLocalities = options.localities[city] || ['Other'];

  return (
    <div className="sell-container">
      <div className="page-header-row">
        <div>
          <h1 className="page-title">
            {isEditMode ? 'Edit Property Listing' : 'List Your Property for Sale'}
          </h1>
          <p className="page-subtitle">
            Enter your home specs, get an AI-suggested market price, and publish directly to buyers.
          </p>
        </div>
      </div>

      <form onSubmit={handleSubmit} className="sell-form-card">
        <div className="sell-grid">
          <div className="sell-col">
            <h3 className="sell-section-title">1. Property Overview</h3>

            <div className="form-group">
              <label htmlFor="sell-title" className="form-label">
                Listing Title <span className="required-star">*</span>
              </label>
              <input
                id="sell-title"
                type="text"
                required
                minLength={3}
                value={title}
                onChange={(e) => setTitle(e.target.value)}
                placeholder="e.g. Sunlit 2 BHK Apartment near IT Park"
                className="form-input"
              />
            </div>

            <div className="form-group">
              <label htmlFor="sell-desc" className="form-label">
                Description <span className="required-star">*</span>
              </label>
              <textarea
                id="sell-desc"
                rows={4}
                required
                minLength={5}
                value={description}
                onChange={(e) => setDescription(e.target.value)}
                placeholder="Highlight amenities, society features, floor, connectivity..."
                className="form-input form-textarea"
              />
            </div>

            <div className="form-group">
              <label htmlFor="sell-image" className="form-label">
                <Upload size={15} />
                <span>Property Photo (JPG, PNG, WEBP — max 5 MB)</span>
              </label>
              <input
                id="sell-image"
                type="file"
                accept=".jpg,.jpeg,.png,.webp"
                onChange={handleFileChange}
                className="form-input"
              />
              {(imagePreview || existingImage) && (
                <div className="upload-preview-box">
                  <img
                    src={imagePreview || getImageUrl(existingImage)}
                    alt="Property preview"
                    className="upload-preview-img"
                  />
                </div>
              )}
            </div>
          </div>

          <div className="sell-col">
            <h3 className="sell-section-title">2. Specifications &amp; AI Pricing</h3>

            <div className="form-row">
              <div className="form-group">
                <label htmlFor="sell-area" className="form-label">
                  Area (sq ft) <span className="required-star">*</span>
                </label>
                <input
                  id="sell-area"
                  type="number"
                  required
                  min="200"
                  max="20000"
                  value={areaSqft}
                  onChange={(e) => setAreaSqft(e.target.value)}
                  className="form-input"
                />
              </div>

              <div className="form-group">
                <label htmlFor="sell-bhk" className="form-label">
                  BHK / Bedrooms <span className="required-star">*</span>
                </label>
                <input
                  id="sell-bhk"
                  type="number"
                  required
                  min="1"
                  max="10"
                  value={bedrooms}
                  onChange={(e) => setBedrooms(e.target.value)}
                  className="form-input"
                />
              </div>
            </div>

            <div className="form-row">
              <div className="form-group">
                <label htmlFor="sell-bath" className="form-label">
                  Bathrooms <span className="required-star">*</span>
                </label>
                <input
                  id="sell-bath"
                  type="number"
                  required
                  min="1"
                  max="10"
                  step="0.5"
                  value={bathrooms}
                  onChange={(e) => setBathrooms(e.target.value)}
                  className="form-input"
                />
              </div>

              <div className="form-group">
                <label htmlFor="sell-type" className="form-label">
                  Property Type <span className="required-star">*</span>
                </label>
                <select
                  id="sell-type"
                  value={propertyType}
                  onChange={(e) => setPropertyType(e.target.value)}
                  className="form-input"
                >
                  {options.property_types.map((t) => (
                    <option key={t} value={t}>
                      {t}
                    </option>
                  ))}
                </select>
              </div>
            </div>

            <div className="form-row">
              <div className="form-group">
                <label htmlFor="sell-city" className="form-label">
                  City <span className="required-star">*</span>
                </label>
                <select
                  id="sell-city"
                  value={city}
                  onChange={(e) => handleCityChange(e.target.value)}
                  className="form-input"
                >
                  {options.cities.map((c) => (
                    <option key={c} value={c}>
                      {c}
                    </option>
                  ))}
                </select>
              </div>

              <div className="form-group">
                <label htmlFor="sell-locality" className="form-label">
                  Locality <span className="required-star">*</span>
                </label>
                <select
                  id="sell-locality"
                  value={locality}
                  onChange={(e) => setLocality(e.target.value)}
                  className="form-input"
                >
                  {currentLocalities.map((loc) => (
                    <option key={loc} value={loc}>
                      {loc}
                    </option>
                  ))}
                </select>
              </div>
            </div>

            <div className="form-group">
              <label htmlFor="sell-furnishing" className="form-label">
                Furnishing <span className="required-star">*</span>
              </label>
              <select
                id="sell-furnishing"
                value={furnishing}
                onChange={(e) => setFurnishing(e.target.value)}
                className="form-input"
              >
                {options.furnishing_types.map((f) => (
                  <option key={f} value={f}>
                    {f}
                  </option>
                ))}
              </select>
            </div>

            {/* AI Suggested Price Box */}
            <div className="ai-suggest-box">
              <div className="ai-suggest-header">
                <div>
                  <strong>Need a pricing benchmark?</strong>
                  <p>Run our Random Forest model on the specs above.</p>
                </div>
                <button
                  type="button"
                  onClick={handleGetSuggestedPrice}
                  disabled={predicting}
                  className="btn-suggest"
                >
                  <Sparkles size={16} />
                  <span>{predicting ? 'Calculating...' : 'Get Suggested Price'}</span>
                </button>
              </div>

              {predictedInfo && (
                <div className="ai-suggest-result">
                  <div>
                    <span className="suggest-label">AI Suggested Price:</span>
                    <div className="suggest-value">
                      {formatLakhCrore(predictedInfo.predicted_price)}{' '}
                      <small>({formatINR(predictedInfo.predicted_price)})</small>
                    </div>
                  </div>
                  <button
                    type="button"
                    className="btn-use-suggested"
                    onClick={() =>
                      setAskingPrice(String(Math.round(predictedInfo.predicted_price)))
                    }
                  >
                    <CheckCircle2 size={14} />
                    <span>Use Suggested Price</span>
                  </button>
                </div>
              )}
            </div>

            <div className="form-group">
              <label htmlFor="sell-asking" className="form-label">
                <IndianRupee size={15} />
                <span>Your Asking Price (INR ₹)</span>
                <span className="required-star">*</span>
              </label>
              <input
                id="sell-asking"
                type="number"
                required
                min="100000"
                step="10000"
                value={askingPrice}
                onChange={(e) => setAskingPrice(e.target.value)}
                placeholder="e.g. 8200000"
                className="form-input"
              />
              {askingPrice && Number(askingPrice) > 0 && (
                <small className="price-hint">
                  Formatted: {formatLakhCrore(askingPrice)} ({formatINR(askingPrice)})
                </small>
              )}
            </div>
          </div>
        </div>

        <div className="sell-submit-bar">
          <Link to="/dashboard" className="btn-secondary">
            Cancel
          </Link>
          <button type="submit" className="btn-primary" disabled={submitting}>
            <Building2 size={18} />
            <span>
              {submitting
                ? 'Saving Listing...'
                : isEditMode
                ? 'Save Changes'
                : 'Publish Property Listing'}
            </span>
          </button>
        </div>
      </form>
    </div>
  );
};
