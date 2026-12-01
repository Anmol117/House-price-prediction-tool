/**
 * Type definitions for the HomeValuate AI Indian Real Estate Platform.
 */

export interface FormData {
  area_sqft: string;
  bhk: string;
  bathrooms: string;
  city: string;
  locality: string;
  property_type: string;
  furnishing: string;
}

export type ValidationErrors = Partial<Record<keyof FormData, string>>;

export interface PriceRange {
  lower: number;
  upper: number;
}

export interface ConfidenceInterval {
  lower_bound: number;
  upper_bound: number;
}

export interface ConfidenceMetrics {
  confidence_interval: ConfidenceInterval;
}

export interface PredictionResult {
  predicted_price: number;
  price_range: PriceRange;
  currency: string;
  confidence_metrics?: ConfidenceMetrics;
}

export interface OptionsData {
  cities: string[];
  localities: Record<string, string[]>;
  property_types: string[];
  furnishing_types: string[];
}

export type ErrorType = 'validation' | 'network' | 'server' | 'timeout';

export interface ErrorObject {
  type: ErrorType;
  message: string;
}

export interface BenchmarkItem {
  model: string;
  r2: number;
  mae: number;
  rmse: number;
}

export interface ModelInfoData {
  best_model: string;
  features: string[];
  benchmark: BenchmarkItem[];
  interval_ratios: {
    lower: number;
    upper: number;
  };
  dataset_summary: {
    total_records: number;
    train_records?: number;
    test_records?: number;
    cities_count?: number;
    source?: string;
  };
}

// =====================================================================
// Buyer-Seller Platform Types
// =====================================================================

export type UserRole = 'buyer' | 'seller' | 'admin';

export interface User {
  id: number;
  name: string;
  email: string;
  role: UserRole;
  phone: string;
  created_at: string;
}

export interface AuthResponse {
  access_token: string;
  token_type: string;
  user: User;
}

export type DealBadgeType = 'Fair Deal' | 'Underpriced' | 'Overpriced';

export interface PropertyListing {
  id: number;
  seller_id: number;
  seller_name?: string;
  seller_phone?: string;
  seller_email?: string;
  title: string;
  description: string;
  city: string;
  locality: string;
  area_sqft: number;
  bedrooms: number;
  bathrooms: number;
  property_type: string;
  furnishing: string;
  asking_price: number;
  predicted_price: number;
  deal_badge: DealBadgeType;
  price_diff_percent: number;
  image_path: string;
  status: 'available' | 'sold';
  created_at: string;
  is_favorited: boolean;
}

export interface PaginatedProperties {
  items: PropertyListing[];
  total: number;
  page: number;
  limit: number;
  total_pages: number;
}

export interface Inquiry {
  id: number;
  property_id: number;
  property_title?: string;
  buyer_id: number;
  buyer_name: string;
  buyer_email: string;
  buyer_phone: string;
  message: string;
  created_at: string;
}

export interface LandingStats {
  properties_listed: number;
  available_properties: number;
  predictions_made: number;
  inquiries_count: number;
  cities_covered: number;
  featured_listings: PropertyListing[];
}

export interface SellerDashboardData {
  properties: PropertyListing[];
  inquiries: Inquiry[];
  stats: {
    total_listings: number;
    available_count: number;
    sold_count: number;
    total_inquiries: number;
    avg_diff_percent: number;
  };
}
