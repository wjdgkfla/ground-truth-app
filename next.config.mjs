const config = {
  poweredByHeader: false,
  serverExternalPackages: ['node:sqlite'],
  outputFileTracingIncludes: {'/*': ['./data/demo.json', './data/knowledge.json', './data/knowledge.embeddings.json', './public/data/meridian.db']},
  // The landing page lives in public/landing.html and is the site's front door; the dashboard is at /dashboard.
  async rewrites() {
    return {beforeFiles: [{source: '/', destination: '/landing.html'}, {source: '/login', destination: '/login.html'}]};
  },
  async headers() {
    return [{source: '/(.*)', headers: [
      {key: 'X-Content-Type-Options', value: 'nosniff'},
      {key: 'Referrer-Policy', value: 'strict-origin-when-cross-origin'},
      {key: 'X-Frame-Options', value: 'DENY'},
    ]}];
  }
};
export default config;
