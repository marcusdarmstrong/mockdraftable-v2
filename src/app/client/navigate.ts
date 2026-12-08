/**
 * Client-side navigation through the Navigation API (which the browser entry
 * intercepts and renders via RSC), or a full page load where it's unsupported.
 */
export const navigateTo = (href: string) => {
  if (!('navigation' in window)) {
    location.assign(href);
    return;
  }
  navigation.navigate(href).finished?.catch((error: unknown) => {
    // A newer navigation superseding this one is expected; anything else isn't.
    if (!(error instanceof DOMException && error.name === 'AbortError')) console.error(error);
  });
};
