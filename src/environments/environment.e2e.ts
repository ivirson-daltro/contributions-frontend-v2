// Testes de ponta a ponta (e2e/): API e Supabase falsos locais, subidos por backend/test/e2e-server.cjs
export const environment = {
  production: false,
  apiUrl: 'http://127.0.0.1:3999',
  supabase: {
    url: 'http://127.0.0.1:54399',
    anonKey: 'e2e-anon-key',
  },
};
