/**
 * Production environment.
 *
 * PRODUCTION_API_URL is the single place to change the backend address used by
 * `ng build` (the default, production configuration). It is a placeholder until
 * the new backend's production URL is known.
 */
export const PRODUCTION_API_URL = 'https://formify-api-three.vercel.app/api';

export const environment = {
  production: true,
  apiUrl: PRODUCTION_API_URL,
};
