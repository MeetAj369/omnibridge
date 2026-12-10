export const SERVER_BASE_URL = (import.meta.env.VITE_SERVER_URL || '').replace(/\/+$/, '');

export function apiUrl(path) {
  return `${SERVER_BASE_URL}${path}`;
}
