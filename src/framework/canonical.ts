import { readOnly } from 'lifetimes';

import { SITE_URL } from '../app/urls.ts';

// Hostnames the Worker serves as Custom Domains (wrangler.jsonc). Requests to
// any other host (the workers.dev URL, local dev) are served as they are.
const PUBLIC_HOSTS = readOnly(() => new Set(['www.mockdraftable.com', 'mockdraftable.com']));

/**
 * Sends the bare domain and plain HTTP to the one public origin, keeping the
 * path and query; null when the request is already there.
 */
export const canonicalRedirect = (url: URL): Response | null => {
  if (!PUBLIC_HOSTS.has(url.hostname) || url.origin === SITE_URL) return null;
  return Response.redirect(`${SITE_URL}${url.pathname}${url.search}`, 301);
};
