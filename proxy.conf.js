// Dev-server proxy: forwards /api/* to the backend. Override with the BACKEND_URL environment variable,
// e.g.  set BACKEND_URL=http://localhost:8081 && npm start
module.exports = {
  '/api': {
    target: process.env.BACKEND_URL || 'http://localhost:8080',
    secure: false,
    changeOrigin: true,
    logLevel: 'debug'
  }
};
