// Validates content sent from the admin page against the shape of the default content.
// Pages and fields can't be invented; only the values change.

const MEDIA_TYPES = new Set(['image', 'video', 'youtube']);
const MAX_TEXT = 300;
const MAX_CARDS = 60;

const isHttpUrl = (v) => {
  try {
    const u = new URL(v);
    return u.protocol === 'https:' || u.protocol === 'http:';
  } catch {
    return false;
  }
};

// A file bundled in /public (e.g. "logo.png"), an uploaded file, or an https URL.
const isMediaPath = (v) =>
  /^[\w.-]+$/.test(v) || /^\/uploads\/[a-f0-9]+\.[a-z0-9]+$/.test(v) || (isHttpUrl(v) && v.startsWith('https://'));

const isYoutubeEmbed = (v) => /^https:\/\/(www\.)?youtube(-nocookie)?\.com\/embed\/[\w-]+/.test(v);

function sanitizeCard(card, where) {
  if (!card || typeof card !== 'object') throw new Error(`${where}: invalid card`);
  const title = String(card.title ?? '').slice(0, MAX_TEXT);
  const href = String(card.href ?? '').trim();
  const mediaType = String(card.mediaType ?? '');
  const mediaSrc = String(card.mediaSrc ?? '').trim();

  if (!isHttpUrl(href)) throw new Error(`"${title || 'Untitled'}": link must start with http:// or https://`);
  if (!MEDIA_TYPES.has(mediaType)) throw new Error(`"${title || 'Untitled'}": unknown media type`);
  if (mediaType === 'youtube' ? !isYoutubeEmbed(mediaSrc) : !isMediaPath(mediaSrc))
    throw new Error(`"${title || 'Untitled'}": invalid ${mediaType === 'youtube' ? 'YouTube link' : 'media file'}`);

  // Optional still image shown on a video card until it is tapped.
  const poster = mediaType === 'video' ? String(card.poster ?? '').trim() : '';
  if (poster && !isMediaPath(poster)) throw new Error(`"${title || 'Untitled'}": invalid cover image`);

  return {
    id: String(card.id ?? '').slice(0, 64) || Math.random().toString(36).slice(2),
    title,
    href,
    mediaType,
    mediaSrc,
    ...(poster && { poster }),
    visible: card.visible !== false,
  };
}

export function sanitizeContent(input, defaults) {
  try {
    if (!input || typeof input !== 'object') throw new Error('Invalid content');
    const out = {};
    for (const [pageKey, pageDefaults] of Object.entries(defaults)) {
      const page = input[pageKey] ?? {};
      out[pageKey] = {};
      for (const [field, def] of Object.entries(pageDefaults)) {
        const value = page[field] ?? def;
        if (Array.isArray(def)) {
          if (!Array.isArray(value) || value.length > MAX_CARDS) throw new Error(`${pageKey}.${field}: invalid list`);
          out[pageKey][field] = value.map((c) => sanitizeCard(c, `${pageKey}.${field}`));
        } else if (field === 'background') {
          if (!/^#[0-9a-f]{6}$/i.test(value)) throw new Error(`${pageKey}: background must be a colour like #009990`);
          out[pageKey][field] = value;
        } else if (field.endsWith('Logo')) {
          if (!isMediaPath(String(value))) throw new Error(`${pageKey}.${field}: invalid image`);
          out[pageKey][field] = String(value);
        } else {
          out[pageKey][field] = String(value).slice(0, MAX_TEXT);
        }
      }
    }
    return { content: out };
  } catch (e) {
    return { error: e.message };
  }
}
