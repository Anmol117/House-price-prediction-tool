import axios from 'axios';

export const API_BASE_URL = (
  import.meta.env.VITE_API_URL ||
  import.meta.env.REACT_APP_API_URL ||
  'http://localhost:8000'
).replace(/\/+$/, '');

export const TOKEN_STORAGE_KEY = 'homevaluate_access_token';

/**
 * Shared Axios instance automatically attaching Bearer token when present.
 */
export const api = axios.create({
  baseURL: API_BASE_URL,
  timeout: 30000,
});

api.interceptors.request.use((config) => {
  const token = localStorage.getItem(TOKEN_STORAGE_KEY);
  if (token) {
    config.headers.Authorization = `Bearer ${token}`;
  }
  return config;
});

/**
 * Resolve stored image path (e.g. '/static/uploads/abc.png') to full URL.
 */
export function getImageUrl(imagePath?: string): string {
  if (!imagePath) return '';
  if (imagePath.startsWith('http://') || imagePath.startsWith('https://')) {
    return imagePath;
  }
  const cleanBase = API_BASE_URL.replace(/\/$/, '');
  const cleanPath = imagePath.startsWith('/') ? imagePath : `/${imagePath}`;
  return `${cleanBase}${cleanPath}`;
}

/**
 * Extract readable error message from Axios error responses.
 */
export function extractApiError(err: unknown, fallback = 'Something went wrong.'): string {
  if (axios.isAxiosError(err)) {
    const data = err.response?.data as { error?: string; detail?: string } | undefined;
    if (data?.error) return data.error;
    if (data?.detail) return data.detail;
    if (!err.response) {
      return 'Unable to connect to server. Please verify backend is running.';
    }
  }
  if (err instanceof Error && err.message) {
    return err.message;
  }
  return fallback;
}
