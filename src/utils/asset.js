// Resolve a media path: bundled files in /public go through the base path;
// uploaded files (/uploads/...) and full URLs are used as-is.
export const asset = (src = '') =>
  /^https?:\/\//.test(src) || src.startsWith('/uploads/') ? src : `${import.meta.env.BASE_URL}${src}`;
