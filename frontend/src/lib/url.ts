/** Turns a stored URL into a safe external link; only http(s) is ever linkable. */
export const safeHref = (url: string): string | undefined => {
  const href = /^[a-z][a-z0-9+.-]*:\/\//i.test(url) ? url : `https://${url}`;
  return /^https?:\/\//i.test(href) ? href : undefined;
};
