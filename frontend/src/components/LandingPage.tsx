import React, { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  Sparkles,
  Search,
  BrainCircuit,
  ShieldCheck,
  MessageSquare,
  TrendingUp,
  ArrowRight,
  Home,
  Calculator,
  CheckCircle,
} from 'lucide-react';
import { LandingStats } from '../types';
import { api } from '../utils/api';
import { PropertyCard } from './PropertyCard';

export const LandingPage: React.FC = () => {
  const [stats, setStats] = useState<LandingStats | null>(null);

  const loadStats = async () => {
    try {
      const res = await api.get<LandingStats>('/api/stats');
      setStats(res.data);
    } catch {
      // Fallback counts if backend is unreachable
      setStats({
        properties_listed: 0,
        available_properties: 0,
        predictions_made: 0,
        inquiries_count: 0,
        cities_covered: 7,
        featured_listings: [],
      });
    }
  };

  useEffect(() => {
    loadStats();
  }, []);

  const handleFavoriteToggle = (propertyId: number, isFavorited: boolean) => {
    setStats((prev) => {
      if (!prev) return prev;
      return {
        ...prev,
        featured_listings: prev.featured_listings.map((item) =>
          item.id === propertyId ? { ...item, is_favorited: isFavorited } : item
        ),
      };
    });
  };

  return (
    <div className="landing-page">
      {/* Hero Section */}
      <section className="hero-section">
        <div className="hero-content">
          <div className="hero-pill">
            <Sparkles size={15} />
            <span>AI-Powered Indian Real Estate Marketplace</span>
          </div>
          <h1 className="hero-headline">Know Your Home&apos;s True Value</h1>
          <p className="hero-subtext">
            Predict accurate property prices across 7 major Indian cities using Random Forest
            machine learning, benchmark asking prices in real time, and connect directly with
            verified buyers and sellers.
          </p>
          <div className="hero-cta-group">
            <Link to="/predict" className="btn-hero-primary">
              <Calculator size={18} />
              <span>Predict Price</span>
            </Link>
            <Link to="/properties" className="btn-hero-secondary">
              <Search size={18} />
              <span>Browse Properties</span>
            </Link>
          </div>
        </div>
      </section>

      {/* Live Stats Strip */}
      <section className="stats-strip" aria-label="Platform Statistics">
        <div className="stat-box">
          <span className="stat-number">{stats?.properties_listed ?? '—'}</span>
          <span className="stat-label">Properties Listed</span>
        </div>
        <div className="stat-box">
          <span className="stat-number">{stats?.predictions_made ?? '—'}</span>
          <span className="stat-label">Predictions Made</span>
        </div>
        <div className="stat-box">
          <span className="stat-number">{stats?.cities_covered ?? 7}</span>
          <span className="stat-label">Indian Metro Cities</span>
        </div>
        <div className="stat-box">
          <span className="stat-number">{stats?.inquiries_count ?? '—'}</span>
          <span className="stat-label">Buyer Inquiries</span>
        </div>
      </section>

      {/* Features Grid */}
      <section className="landing-section">
        <div className="section-heading-center">
          <h2>Why HomeValuate AI?</h2>
          <p>
            Combining real Indian housing data with transparent buyer-seller marketplace workflows.
          </p>
        </div>

        <div className="features-grid">
          <div className="feature-card">
            <div className="feature-icon feature-blue">
              <BrainCircuit size={24} />
            </div>
            <h3>ML-Based Prediction</h3>
            <p>
              Trained on 29,624 cleaned listings across Bengaluru, Mumbai, Pune, Delhi NCR,
              Hyderabad, Chennai &amp; Kolkata with empirical 90% price ranges.
            </p>
          </div>

          <div className="feature-card">
            <div className="feature-icon feature-teal">
              <ShieldCheck size={24} />
            </div>
            <h3>Verified Deal Badges</h3>
            <p>
              Every property listing compares seller asking price against our AI estimate and flags
              it as Underpriced, Fair Deal, or Overpriced.
            </p>
          </div>

          <div className="feature-card">
            <div className="feature-icon feature-indigo">
              <MessageSquare size={24} />
            </div>
            <h3>Easy Buyer-Seller Contact</h3>
            <p>
              Buyers save favorites and message sellers directly; sellers track all inquiries and
              manage availability in one dashboard.
            </p>
          </div>

          <div className="feature-card">
            <div className="feature-icon feature-amber">
              <TrendingUp size={24} />
            </div>
            <h3>Data-Driven Insights</h3>
            <p>
              Real-time Lakh &amp; Crore valuations, city/locality filtering, and visual Asking vs. AI
              price charts help both sides negotiate fairly.
            </p>
          </div>
        </div>
      </section>

      {/* How It Works */}
      <section className="landing-section how-it-works-bg">
        <div className="section-heading-center">
          <h2>How It Works</h2>
          <p>Three simple steps from instant valuation to closing a deal.</p>
        </div>

        <div className="steps-grid">
          <div className="step-card">
            <div className="step-badge">1</div>
            <Home size={28} className="step-icon" />
            <h3>Enter Property Details</h3>
            <p>
              Provide area in sq ft, BHK count, bathrooms, city, locality, property type, and
              furnishing status.
            </p>
          </div>

          <div className="step-card">
            <div className="step-badge">2</div>
            <Calculator size={28} className="step-icon" />
            <h3>Get AI Estimate</h3>
            <p>
              Our Random Forest pipeline computes an instant INR valuation along with a likely 90%
              market price interval.
            </p>
          </div>

          <div className="step-card">
            <div className="step-badge">3</div>
            <CheckCircle size={28} className="step-icon" />
            <h3>List or Buy Confidently</h3>
            <p>
              Sellers post properties with suggested pricing; buyers filter Fair Deals, bookmark
              favorites, and contact owners directly.
            </p>
          </div>
        </div>
      </section>

      {/* Featured Listings (Hidden automatically if there are none in DB) */}
      {stats && stats.featured_listings.length > 0 && (
        <section className="landing-section">
          <div className="featured-header">
            <div>
              <h2>Featured Properties</h2>
              <p>Latest available homes benchmarked by our AI pricing model.</p>
            </div>
            <Link to="/properties" className="btn-link-arrow">
              <span>View All Listings</span>
              <ArrowRight size={16} />
            </Link>
          </div>

          <div className="properties-grid">
            {stats.featured_listings.map((prop) => (
              <PropertyCard
                key={prop.id}
                property={prop}
                onFavoriteToggle={handleFavoriteToggle}
              />
            ))}
          </div>
        </section>
      )}
    </div>
  );
};
