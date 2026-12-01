import React from 'react';
import { Routes, Route, Link } from 'react-router-dom';
import { Navbar } from './components/Navbar';
import { LandingPage } from './components/LandingPage';
import { PredictionForm } from './components/PredictionForm';
import { BrowseProperties } from './components/BrowseProperties';
import { PropertyDetail } from './components/PropertyDetail';
import { AddEditProperty } from './components/AddEditProperty';
import { SellerDashboard } from './components/SellerDashboard';
import { FavoritesPage } from './components/FavoritesPage';
import { LoginPage, RegisterPage } from './components/AuthPages';
import { AdminPage } from './components/AdminPage';
import { ModelInfo } from './components/ModelInfo';

export const App: React.FC = () => {
  return (
    <div className="app-layout">
      <Navbar />
      <main className="main-content">
        <Routes>
          <Route path="/" element={<LandingPage />} />
          <Route path="/predict" element={<PredictionForm />} />
          <Route path="/properties" element={<BrowseProperties />} />
          <Route path="/properties/:id" element={<PropertyDetail />} />
          <Route path="/sell" element={<AddEditProperty />} />
          <Route path="/sell/:id" element={<AddEditProperty />} />
          <Route path="/dashboard" element={<SellerDashboard />} />
          <Route path="/favorites" element={<FavoritesPage />} />
          <Route path="/login" element={<LoginPage />} />
          <Route path="/register" element={<RegisterPage />} />
          <Route path="/admin" element={<AdminPage />} />
          <Route path="/about" element={<ModelInfo />} />
        </Routes>
      </main>
      <footer className="footer">
        <div className="footer-container footer-flex">
          <div className="footer-brand-col">
            <strong>HomeValuate AI</strong> — Indian House Price Prediction &amp; Property Marketplace
          </div>
          <nav className="footer-links" aria-label="Footer Links">
            <Link to="/">Home</Link>
            <Link to="/predict">Predict Price</Link>
            <Link to="/properties">Buy</Link>
            <Link to="/sell">Sell</Link>
            <Link to="/about">About Model</Link>
          </nav>
          <p className="footer-subtext">
            Made by Anmol • Powered by FastAPI, scikit-learn, SQLite &amp; React
          </p>
        </div>
      </footer>
    </div>
  );
};

export default App;
