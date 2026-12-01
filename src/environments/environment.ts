/**
 * UI configuration. Keep environment-specific values here, never in components/services.
 * apiBaseUrl is relative: in development the dev-server proxy forwards it to the backend
 * (proxy.conf.js, BACKEND_URL); in other environments the web server / ingress routes it.
 */
export const environment = {
  apiBaseUrl: '/api'
};
