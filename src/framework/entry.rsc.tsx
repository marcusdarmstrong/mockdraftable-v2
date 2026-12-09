import { renderToReadableStream } from '@vitejs/plugin-rsc/rsc/server';
import { readOnly, runInRequestScope, unsafeGlobalEffect } from 'lifetimes';

import { Root } from '../app/Root.tsx';
import { resolveRoute } from '../app/router.tsx';
import { typeahead } from '../server/data.ts';
import { DataUnavailableError } from '../server/kv.ts';
import { canonicalRedirect } from './canonical.ts';
import type * as SsrEntry from './entry.ssr.tsx';
import { errorPage } from './error-page.ts';
import { RSC_CONTENT_TYPE, type RscPayload } from './shared.ts';

const securityHeaders = (isEmbed: boolean): Record<string, string> => ({
  'x-content-type-options': 'nosniff',
  'referrer-policy': 'strict-origin-when-cross-origin',
  // Embeds exist to be iframed by other sites; nothing else should be.
  'content-security-policy': isEmbed ? 'frame-ancestors *' : "frame-ancestors 'self'",
});

async function handleTypeahead(url: URL): Promise<Response> {
  const results = await typeahead(url.searchParams.get('q') ?? '');
  return Response.json(results, { headers: { 'cache-control': 'private, max-age=300' } });
}

async function handleRequest(request: Request, url: URL): Promise<Response> {
  // The site is read-only: all data entry happens offline through scripts/.
  if (request.method !== 'GET' && request.method !== 'HEAD') {
    return new Response('Method not allowed', { status: 405, headers: { allow: 'GET, HEAD' } });
  }
  const isRscRequest = request.headers.get('accept')?.includes(RSC_CONTENT_TYPE) ?? false;

  const route = await resolveRoute(url);
  if (route.kind === 'redirect') {
    return new Response(null, { status: route.status, headers: { location: route.location } });
  }

  const payload: RscPayload = { root: <Root route={route} /> };
  const rscStream = renderToReadableStream<RscPayload>(payload);

  const headers = new Headers({
    ...securityHeaders(route.layout === 'embed'),
    // Search reads live D1 data, so pages are revalidated on every request, and
    // only the browser may store them (no CDN or other shared caches).
    // no-transform: Cloudflare serves the HTML as the Worker wrote it, without
    // injecting scripts (Web Analytics) or rewriting markup.
    'cache-control': 'private, no-cache, no-transform',
    vary: 'accept',
  });

  if (isRscRequest) {
    headers.set('content-type', `${RSC_CONTENT_TYPE};charset=utf-8`);
    return new Response(rscStream, { status: route.status, headers });
  }

  const ssr = await import.meta.viteRsc.loadModule<typeof SsrEntry>('ssr', 'index');
  const htmlStream = await ssr.renderHtml(rscStream);
  headers.set('content-type', 'text/html;charset=utf-8');
  return new Response(htmlStream, { status: route.status, headers });
}

export default readOnly<ExportedHandler<Env>>({
  fetch: (request) =>
    // Gives requestLocal values from lifetimes one instance per request. Covers
    // the RSC environment only: the SSR environment bundles its own copy of
    // lifetimes, so requestLocal can't be used from code that only SSR runs.
    runInRequestScope(async (): Promise<Response> => {
      const url = new URL(request.url);
      const redirect = canonicalRedirect(url);
      if (redirect !== null) return redirect;
      try {
        if (url.pathname === '/api/typeahead') return await handleTypeahead(url);
        return await handleRequest(request, url);
      } catch (error) {
        console.error(error);
        const unavailable = error instanceof DataUnavailableError;
        return new Response(errorPage(unavailable ? 'Data is being updated. Try again shortly.' : 'Something broke!'), {
          status: unavailable ? 503 : 500,
          headers: { 'content-type': 'text/html;charset=utf-8' },
        });
      }
    }),
});

unsafeGlobalEffect(() => {
  if (import.meta.hot) import.meta.hot.accept();
});
