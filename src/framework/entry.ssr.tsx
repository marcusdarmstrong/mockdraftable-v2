import { createFromReadableStream, getClientEntryUrl } from '@vitejs/plugin-rsc/ssr';
import { use } from 'react';
import { renderToReadableStream } from 'react-dom/server.edge';
import { injectRSCPayload } from 'rsc-html-stream/server';

import type { RscPayload } from './shared.ts';

export async function renderHtml(rscStream: ReadableStream<Uint8Array>): Promise<ReadableStream<Uint8Array>> {
  // One copy is deserialized for SSR; the other is inlined into the HTML so the
  // browser can hydrate without a second request.
  const [forSsr, forBrowser] = rscStream.tee();

  let payload: Promise<RscPayload> | undefined;
  function SsrRoot() {
    payload ??= createFromReadableStream<RscPayload>(forSsr);
    return use(payload).root;
  }

  const htmlStream = await renderToReadableStream(<SsrRoot />, {
    bootstrapModules: [getClientEntryUrl()],
    onError(error: unknown) {
      console.error(error);
    },
  });
  return htmlStream.pipeThrough(injectRSCPayload(forBrowser));
}
