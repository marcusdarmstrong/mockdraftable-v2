import type { ReactNode } from 'react';

// Lives outside entry.rsc.tsx because workerd treats every named export of the
// Worker's main module as an entrypoint.

export const RSC_CONTENT_TYPE = 'text/x-component';

export interface RscPayload {
  root: ReactNode;
}
