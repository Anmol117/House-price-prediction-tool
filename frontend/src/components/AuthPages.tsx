import React, { useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { LogIn, UserPlus, KeyRound, Mail, User, Phone } from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import { useToast } from '../context/ToastContext';
import { extractApiError } from '../utils/api';

export const LoginPage: React.FC = () => {
  const { login } = useAuth();
  const { showToast } = useToast();
  const navigate = useNavigate();

  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [errorMsg, setErrorMsg] = useState('');

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg('');
    setSubmitting(true);
    try {
      const loggedUser = await login(email, password);
      showToast(`Welcome back, ${loggedUser.name}!`, 'success');
      if (loggedUser.role === 'seller') {
        navigate('/dashboard');
      } else if (loggedUser.role === 'admin') {
        navigate('/admin');
      } else {
        navigate('/properties');
      }
    } catch (err) {
      const msg = extractApiError(err, 'Invalid email or password.');
      setErrorMsg(msg);
      showToast(msg, 'error');
    } finally {
      setSubmitting(false);
    }
  };

  const fillDemo = (demoEmail: string, demoPassword: string) => {
    setEmail(demoEmail);
    setPassword(demoPassword);
    setErrorMsg('');
  };

  return (
    <div className="auth-container">
      <div className="auth-card">
        <div className="auth-header">
          <div className="auth-icon-circle">
            <LogIn size={24} />
          </div>
          <h1>Sign In to HomeValuate</h1>
          <p>Access your buyer wishlist, seller listings, and direct property inquiries.</p>
        </div>

        <div className="demo-autofill-box">
          <span className="demo-label">Quick Demo Accounts:</span>
          <div className="demo-btn-row">
            <button
              type="button"
              className="btn-demo-chip"
              onClick={() => fillDemo('buyer@demo.com', 'Buyer@123')}
            >
              Demo Buyer
            </button>
            <button
              type="button"
              className="btn-demo-chip"
              onClick={() => fillDemo('seller@demo.com', 'Seller@123')}
            >
              Demo Seller
            </button>
            <button
              type="button"
              className="btn-demo-chip"
              onClick={() => fillDemo('admin@demo.com', 'Admin@123')}
            >
              Demo Admin
            </button>
          </div>
        </div>

        {errorMsg && (
          <div className="auth-alert" role="alert">
            {errorMsg}
          </div>
        )}

        <form onSubmit={handleSubmit} className="property-form">
          <div className="form-group">
            <label htmlFor="login-email" className="form-label">
              <Mail size={15} />
              <span>Email Address</span>
            </label>
            <input
              id="login-email"
              type="email"
              required
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              placeholder="you@example.com"
              className="form-input"
              disabled={submitting}
            />
          </div>

          <div className="form-group">
            <label htmlFor="login-password" className="form-label">
              <KeyRound size={15} />
              <span>Password</span>
            </label>
            <input
              id="login-password"
              type="password"
              required
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              placeholder="Enter password"
              className="form-input"
              disabled={submitting}
            />
          </div>

          <button type="submit" className="btn-primary" disabled={submitting}>
            <LogIn size={18} />
            <span>{submitting ? 'Signing in...' : 'Log In'}</span>
          </button>
        </form>

        <p className="auth-footer-link">
          Don&apos;t have an account? <Link to="/register">Register now</Link>
        </p>
      </div>
    </div>
  );
};

export const RegisterPage: React.FC = () => {
  const { register } = useAuth();
  const { showToast } = useToast();
  const navigate = useNavigate();

  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [phone, setPhone] = useState('');
  const [password, setPassword] = useState('');
  const [role, setRole] = useState<'buyer' | 'seller'>('buyer');
  const [submitting, setSubmitting] = useState(false);
  const [errorMsg, setErrorMsg] = useState('');

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg('');

    if (password.length < 6) {
      setErrorMsg('Password must be at least 6 characters.');
      return;
    }

    setSubmitting(true);
    try {
      const created = await register({ name, email, password, role, phone });
      showToast(`Account created! Welcome, ${created.name}.`, 'success');
      navigate(created.role === 'seller' ? '/sell' : '/properties');
    } catch (err) {
      const msg = extractApiError(err, 'Registration failed. Please verify your inputs.');
      setErrorMsg(msg);
      showToast(msg, 'error');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="auth-container">
      <div className="auth-card">
        <div className="auth-header">
          <div className="auth-icon-circle">
            <UserPlus size={24} />
          </div>
          <h1>Create Your Account</h1>
          <p>Join HomeValuate AI as a Property Buyer or Seller.</p>
        </div>

        {errorMsg && (
          <div className="auth-alert" role="alert">
            {errorMsg}
          </div>
        )}

        <form onSubmit={handleSubmit} className="property-form">
          <div className="form-group">
            <label className="form-label">I want to register as:</label>
            <div className="role-selector">
              <button
                type="button"
                className={`role-option ${role === 'buyer' ? 'selected' : ''}`}
                onClick={() => setRole('buyer')}
              >
                <strong>Buyer</strong>
                <span>Browse, shortlist &amp; contact sellers</span>
              </button>
              <button
                type="button"
                className={`role-option ${role === 'seller' ? 'selected' : ''}`}
                onClick={() => setRole('seller')}
              >
                <strong>Seller</strong>
                <span>List properties &amp; track inquiries</span>
              </button>
            </div>
          </div>

          <div className="form-group">
            <label htmlFor="reg-name" className="form-label">
              <User size={15} />
              <span>Full Name</span>
            </label>
            <input
              id="reg-name"
              type="text"
              required
              minLength={2}
              value={name}
              onChange={(e) => setName(e.target.value)}
              placeholder="e.g. Anmol Verma"
              className="form-input"
              disabled={submitting}
            />
          </div>

          <div className="form-row">
            <div className="form-group">
              <label htmlFor="reg-email" className="form-label">
                <Mail size={15} />
                <span>Email Address</span>
              </label>
              <input
                id="reg-email"
                type="email"
                required
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                placeholder="you@example.com"
                className="form-input"
                disabled={submitting}
              />
            </div>

            <div className="form-group">
              <label htmlFor="reg-phone" className="form-label">
                <Phone size={15} />
                <span>Phone (Optional)</span>
              </label>
              <input
                id="reg-phone"
                type="tel"
                value={phone}
                onChange={(e) => setPhone(e.target.value)}
                placeholder="+91 98XXX XXXXX"
                className="form-input"
                disabled={submitting}
              />
            </div>
          </div>

          <div className="form-group">
            <label htmlFor="reg-password" className="form-label">
              <KeyRound size={15} />
              <span>Password (min 6 chars)</span>
            </label>
            <input
              id="reg-password"
              type="password"
              required
              minLength={6}
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              placeholder="Choose a secure password"
              className="form-input"
              disabled={submitting}
            />
          </div>

          <button type="submit" className="btn-primary" disabled={submitting}>
            <UserPlus size={18} />
            <span>{submitting ? 'Creating Account...' : 'Create Account'}</span>
          </button>
        </form>

        <p className="auth-footer-link">
          Already registered? <Link to="/login">Sign in</Link>
        </p>
      </div>
    </div>
  );
};
