// Invoker commands (command/commandfor) for browsers that predate them. Only
// here: it touches the document on import, so it can't run during SSR.
import 'invokers-polyfill';
import { createFromFetch, createFromReadableStream } from '@vitejs/plugin-rsc/browser';
import { unsafeGlobalEffect } from 'lifetimes';
import { startTransition, StrictMode, useEffect, useLayoutEffect, useRef, useState } from 'react';
import { hydrateRoot } from 'react-dom/client';
import { rscStream } from 'rsc-html-stream/client';

import { RSC_CONTENT_TYPE, type RscPayload } from './shared.ts';

const fetchPayload = (url: string, init: RequestInit = {}) =>
  fetch(url, { ...init, headers: { accept: RSC_CONTENT_TYPE } });

// --- Root ----------------------------------------------------------------------
// The Navigation API intercepts every same-origin navigation (links, GET form
// submissions, back/forward, navigation.navigate()), so there's no <Link>
// component, popstate handler or manual history/scroll management. Until the
// root has hydrated, and in browsers without the API, navigations are full
// page loads, which the server renders identically.

function BrowserRoot({ initial }: { initial: RscPayload }) {
  const [payload, setPayload] = useState(initial);

  // Settles the render waiting for `payload` to reach the DOM. The Navigation
  // API restores scroll and focus once a navigation's handler settles, so that
  // has to wait for the commit; doing it in a layout effect lets it happen
  // before the browser paints the new page.
  const pending = useRef<{ payload: RscPayload; settle: () => void } | undefined>(undefined);
  useLayoutEffect(() => {
    if (pending.current?.payload !== payload) return;
    pending.current.settle();
    pending.current = undefined;
  }, [payload]);

  useEffect(() => {
    /** Renders a payload; resolves once it's committed, or once a later render supersedes it. */
    const render = (next: RscPayload) =>
      new Promise<void>((resolve) => {
        pending.current?.settle();
        pending.current = { payload: next, settle: resolve };
        startTransition(() => {
          setPayload(next);
        });
      });

    /** A URL whose client-side render failed, loaded as a full page instead. */
    let bypass: string | undefined;

    const onNavigate = (event: NavigateEvent) => {
      const url = new URL(event.destination.url);
      if (
        !event.canIntercept ||
        event.hashChange ||
        event.downloadRequest !== null ||
        // POSTed forms
        event.formData ||
        url.origin !== location.origin ||
        url.pathname.startsWith('/api/') ||
        bypass === url.href
      ) {
        return;
      }

      event.intercept({
        async handler() {
          try {
            const response = await fetchPayload(url.href, { signal: event.signal });
            if (response.headers.get('content-type')?.startsWith(RSC_CONTENT_TYPE) !== true) {
              throw new Error(`Unexpected ${response.status} response`);
            }
            await render(await createFromFetch<RscPayload>(Promise.resolve(response)));
            // A later navigation took over; the URL is now its business.
            if (event.signal.aborted) return;
            if (response.redirected) history.replaceState(history.state, '', response.url);
          } catch (error) {
            if (event.signal.aborted) return;
            // Fall back to a real page load rather than leaving the page half-updated.
            console.error(error);
            bypass = url.href;
            location.assign(url.href);
          }
        },
      });
    };

    const onServerUpdate = () => {
      // React's flight client returns thenables without .catch, so wrap them in real promises.
      Promise.resolve(createFromFetch<RscPayload>(fetchPayload(location.href)))
        .then(render)
        .catch(console.error);
    };

    if ('navigation' in window) navigation.addEventListener('navigate', onNavigate);
    import.meta.hot?.on('rsc:update', onServerUpdate);
    return () => {
      if ('navigation' in window) navigation.removeEventListener('navigate', onNavigate);
      import.meta.hot?.off('rsc:update', onServerUpdate);
    };
  }, []);

  return payload.root;
}

// --- Boot ----------------------------------------------------------------------

unsafeGlobalEffect(() => {
  // oxlint-disable-next-line typescript/no-unsafe-type-assertion -- rsc-html-stream declares rscStream as ReadableStream<any>; it yields bytes.
  Promise.resolve(createFromReadableStream<RscPayload>(rscStream as ReadableStream<Uint8Array>))
    .then((initial) =>
      hydrateRoot(
        document,
        <StrictMode>
          <BrowserRoot initial={initial} />
        </StrictMode>,
      ),
    )
    .catch(console.error);
});
