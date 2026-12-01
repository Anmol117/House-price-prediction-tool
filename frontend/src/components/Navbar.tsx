import React, { useState } from 'react';
import { Link, useLocation, useNavigate } from 'react-router-dom';
import {
  Home,
  Calculator,
  Search,
  PlusCircle,
  LayoutDashboard,
  Heart,
  LogIn,
  UserPlus,
  LogOut,
  Building2,
  Shield,
  Menu,
  X,
  Info,
} from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import { useToast } from '../context/ToastContext';

export const Navbar: React.FC = () => {
  const location = useLocation();
  const navigate = useNavigate();
  const { user, logout, hasRole } = useAuth();
  const { showToast } = useToast();
  const [mobileOpen, setMobileOpen] = useState(false);

  const closeMenu = () => setMobileOpen(false);

  const handleLogout = () => {
    logout();
    closeMenu();
    showToast('Logged out successfully.', 'info');
    navigate('/');
  };

  const isActive = (path: string) =>
    path === '/' ? location.pathname === '/' : location.pathname.startsWith(path);

  return (
    <header className="navbar">
      <div className="navbar-container">
        <Link to="/" className="navbar-brand" onClick={closeMenu}>
          <div className="navbar-logo">
            <Building2 size={22} />
          </div>
          <div className="navbar-title-group">
            <span className="navbar-title">HomeValuate</span>
            <span className="navbar-subtitle">AI Real Estate</span>
          </div>
        </Link>

        <button
          type="button"
          className="mobile-menu-toggle"
          onClick={() => setMobileOpen((prev) => !prev)}
          aria-label="Toggle navigation menu"
          aria-expanded={mobileOpen}
        >
          {mobileOpen ? <X size={22} /> : <Menu size={22} />}
        </button>

        <nav className={`navbar-menu ${mobileOpen ? 'open' : ''}`}>
          <div className="navbar-nav">
            <Link
              to="/"
              onClick={closeMenu}
              className={`nav-link ${isActive('/') ? 'active' : ''}`}
            >
              <Home size={16} />
              <span>Home</span>
            </Link>
            <Link
              to="/predict"
              onClick={closeMenu}
              className={`nav-link ${isActive('/predict') ? 'active' : ''}`}
            >
              <Calculator size={16} />
              <span>Predict Price</span>
            </Link>
            <Link
              to="/properties"
              onClick={closeMenu}
              className={`nav-link ${isActive('/properties') ? 'active' : ''}`}
            >
              <Search size={16} />
              <span>Buy</span>
            </Link>
            <Link
              to="/sell"
              onClick={closeMenu}
              className={`nav-link ${isActive('/sell') ? 'active' : ''}`}
            >
              <PlusCircle size={16} />
              <span>Sell</span>
            </Link>
            <Link
              to="/about"
              onClick={closeMenu}
              className={`nav-link ${isActive('/about') ? 'active' : ''}`}
            >
              <Info size={16} />
              <span>Model</span>
            </Link>
          </div>

          <div className="navbar-auth">
            {user ? (
              <>
                <Link
                  to="/favorites"
                  onClick={closeMenu}
                  className={`nav-link ${isActive('/favorites') ? 'active' : ''}`}
                >
                  <Heart size={16} />
                  <span>Favorites</span>
                </Link>

                {hasRole('seller', 'admin') && (
                  <Link
                    to="/dashboard"
                    onClick={closeMenu}
                    className={`nav-link ${isActive('/dashboard') ? 'active' : ''}`}
                  >
                    <LayoutDashboard size={16} />
                    <span>Dashboard</span>
                  </Link>
                )}

                {hasRole('admin') && (
                  <Link
                    to="/admin"
                    onClick={closeMenu}
                    className={`nav-link ${isActive('/admin') ? 'active' : ''}`}
                  >
                    <Shield size={16} />
                    <span>Admin</span>
                  </Link>
                )}

                <div className="user-chip">
                  <span className="user-name">{user.name.split(' ')[0]}</span>
                  <span className="user-role-tag">{user.role}</span>
                </div>

                <button
                  type="button"
                  onClick={handleLogout}
                  className="btn-nav-logout"
                >
                  <LogOut size={15} />
                  <span>Logout</span>
                </button>
              </>
            ) : (
              <>
                <Link
                  to="/login"
                  onClick={closeMenu}
                  className={`nav-link ${isActive('/login') ? 'active' : ''}`}
                >
                  <LogIn size={16} />
                  <span>Login</span>
                </Link>
                <Link
                  to="/register"
                  onClick={closeMenu}
                  className="btn-nav-register"
                >
                  <UserPlus size={16} />
                  <span>Register</span>
                </Link>
              </>
            )}
          </div>
        </nav>
      </div>
    </header>
  );
};
