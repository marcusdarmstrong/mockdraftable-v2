// HTML attributes React passes through but @types/react doesn't declare yet.
// Spelled in lowercase, as React only forwards unknown attributes verbatim.

/** What an invoker button does to its commandfor target; custom commands start with "--". */
export type InvokerCommand =
  | 'show-modal'
  | 'close'
  | 'request-close'
  | 'show-popover'
  | 'hide-popover'
  | 'toggle-popover'
  | `--${string}`;

declare module 'react' {
  interface ButtonHTMLAttributes<T> {
    command?: InvokerCommand | undefined;
    /** The id of the element the command acts on. */
    commandfor?: string | undefined;
  }
}
