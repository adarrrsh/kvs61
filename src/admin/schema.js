// Describes what the admin can edit on each public page.
export const PAGES = [
  {
    key: 'home',
    label: 'Home',
    route: '/',
    fields: [
      { key: 'title', label: 'Main heading', type: 'text' },
      { key: 'subtitle', label: 'Sub-heading', type: 'text' },
      { key: 'background', label: 'Background colour', type: 'color' },
      { key: 'leftLogo', label: 'Left logo', type: 'image' },
      { key: 'rightLogo', label: 'Right logo', type: 'image' },
    ],
    sections: [{ key: 'cards', label: 'Portal cards' }],
  },
  {
    key: 'main',
    label: 'Main',
    route: '/main',
    fields: [
      { key: 'subtitle', label: 'Heading', type: 'text' },
      { key: 'background', label: 'Background colour', type: 'color' },
      { key: 'leftLogo', label: 'Left logo', type: 'image' },
      { key: 'rightLogo', label: 'Right logo', type: 'image' },
    ],
    sections: [
      { key: 'topRow', label: 'Top row' },
      { key: 'center', label: 'Centre (large card)' },
      { key: 'bottomRow', label: 'Bottom row' },
    ],
  },
  {
    key: 'mainTriangle',
    label: 'Main (Triangle)',
    route: '/main-triangle',
    fields: [
      { key: 'background', label: 'Background colour', type: 'color' },
      { key: 'leftLogo', label: 'Left logo', type: 'image' },
      { key: 'rightLogo', label: 'Right logo', type: 'image' },
    ],
    sections: [
      { key: 'center', label: 'Centre (large card)' },
      { key: 'topRow', label: 'Middle row' },
      { key: 'bottomRow', label: 'Bottom row' },
    ],
  },
];

export const newCard = () => ({
  id: crypto.randomUUID(),
  title: 'New portal',
  href: 'https://',
  mediaType: 'image',
  mediaSrc: 'logo.png',
  visible: true,
});

// Accepts any common YouTube link and returns the embeddable URL.
export function toYoutubeEmbed(url) {
  const m = String(url).match(/(?:youtu\.be\/|[?&]v=|\/embed\/|\/live\/|\/shorts\/)([\w-]{6,})/);
  return m ? `https://www.youtube.com/embed/${m[1]}` : url;
}
