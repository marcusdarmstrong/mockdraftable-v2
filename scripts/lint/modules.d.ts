// Packages without their own type declarations.

declare module '@lifetimes/eslint-plugin' {
  const lifetimes: { plugin: unknown; configs: Record<string, unknown> };
  export default lifetimes;
}
