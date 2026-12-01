import React, { useEffect, useState, useCallback } from 'react';
import { Link } from 'react-router-dom';
import { Shield, Trash2, Users, Building2, Lock, Loader2 } from 'lucide-react';
import { User, PropertyListing } from '../types';
import { api, extractApiError } from '../utils/api';
import { formatLakhCrore } from '../utils/formatting';
import { useAuth } from '../context/AuthContext';
import { useToast } from '../context/ToastContext';

interface AdminOverview {
  users: User[];
  properties: PropertyListing[];
}

export const AdminPage: React.FC = () => {
  const { user, loading: authLoading, hasRole } = useAuth();
  const { showToast } = useToast();
  const [overview, setOverview] = useState<AdminOverview | null>(null);
  const [loading, setLoading] = useState(true);

  const loadAdmin = useCallback(async () => {
    if (!user || !hasRole('admin')) {
      setLoading(false);
      return;
    }
    setLoading(true);
    try {
      const res = await api.get<AdminOverview>('/api/admin/overview');
      setOverview(res.data);
    } catch (err) {
      showToast(extractApiError(err, 'Failed to load admin overview.'), 'error');
    } finally {
      setLoading(false);
    }
  }, [user, hasRole, showToast]);

  useEffect(() => {
    if (!authLoading) loadAdmin();
  }, [authLoading, loadAdmin]);

  const handleDeleteUser = async (target: User) => {
    if (!window.confirm(`Delete user ${target.name} (${target.email})?`)) return;
    try {
      await api.delete(`/api/admin/users/${target.id}`);
      showToast('User removed.', 'info');
      loadAdmin();
    } catch (err) {
      showToast(extractApiError(err, 'Could not remove user.'), 'error');
    }
  };

  const handleDeleteProperty = async (prop: PropertyListing) => {
    if (!window.confirm(`Remove listing "${prop.title}"?`)) return;
    try {
      await api.delete(`/api/admin/properties/${prop.id}`);
      showToast('Listing removed by admin.', 'info');
      loadAdmin();
    } catch (err) {
      showToast(extractApiError(err, 'Could not remove listing.'), 'error');
    }
  };

  if (authLoading || loading) {
    return (
      <div className="center-state">
        <Loader2 size={36} className="spinner" />
        <p>Loading Admin Panel...</p>
      </div>
    );
  }

  if (!user || !hasRole('admin')) {
    return (
      <div className="empty-state-card">
        <Lock size={40} />
        <h3>Administrator Access Required</h3>
        <p>Log in with an Admin account to moderate users and property listings.</p>
        <Link to="/login" className="btn-primary">
          Go to Login
        </Link>
      </div>
    );
  }

  return (
    <div className="dashboard-container">
      <div className="page-header-row">
        <div>
          <h1 className="page-title">
            <Shield size={24} /> Admin Moderation Console
          </h1>
          <p className="page-subtitle">View registered users and moderate property listings.</p>
        </div>
      </div>

      {/* Users Table */}
      <section className="info-section">
        <div className="section-title-group">
          <Users size={20} />
          <h2 className="section-title">Registered Users ({overview?.users.length ?? 0})</h2>
        </div>

        <div className="features-table-wrapper">
          <table className="features-table">
            <thead>
              <tr>
                <th>ID</th>
                <th>Name</th>
                <th>Email</th>
                <th>Role</th>
                <th>Phone</th>
                <th>Action</th>
              </tr>
            </thead>
            <tbody>
              {overview?.users.map((u) => (
                <tr key={u.id}>
                  <td>#{u.id}</td>
                  <td className="font-semibold">{u.name}</td>
                  <td>{u.email}</td>
                  <td>
                    <span className="type-tag">{u.role}</span>
                  </td>
                  <td>{u.phone || '—'}</td>
                  <td>
                    {u.role !== 'admin' ? (
                      <button
                        type="button"
                        onClick={() => handleDeleteUser(u)}
                        className="btn-action-sm btn-danger-sm"
                      >
                        <Trash2 size={14} /> Remove
                      </button>
                    ) : (
                      <span className="text-slate-400">Protected</span>
                    )}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>

      {/* All Listings Table */}
      <section className="info-section">
        <div className="section-title-group">
          <Building2 size={20} />
          <h2 className="section-title">All Listings ({overview?.properties.length ?? 0})</h2>
        </div>

        <div className="features-table-wrapper">
          <table className="features-table">
            <thead>
              <tr>
                <th>ID</th>
                <th>Title</th>
                <th>Location</th>
                <th>Seller</th>
                <th>Asking / AI</th>
                <th>Status</th>
                <th>Action</th>
              </tr>
            </thead>
            <tbody>
              {overview?.properties.map((p) => (
                <tr key={p.id}>
                  <td>#{p.id}</td>
                  <td>
                    <Link to={`/properties/${p.id}`} className="font-semibold">
                      {p.title}
                    </Link>
                  </td>
                  <td>
                    {p.locality}, {p.city}
                  </td>
                  <td>{p.seller_name}</td>
                  <td>
                    {formatLakhCrore(p.asking_price)} / {formatLakhCrore(p.predicted_price)}
                  </td>
                  <td>
                    <span className="type-tag">{p.status}</span>
                  </td>
                  <td>
                    <button
                      type="button"
                      onClick={() => handleDeleteProperty(p)}
                      className="btn-action-sm btn-danger-sm"
                    >
                      <Trash2 size={14} /> Delete
                    </button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>
    </div>
  );
};
