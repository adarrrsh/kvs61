import { useEffect, useState } from 'react';
import defaultContent from '../data/defaultContent.json';

// Loads site content from the backend. Falls back to the bundled defaults
// (e.g. when the site is hosted statically without the server).
export default function useContent() {
  const [content, setContent] = useState(defaultContent);

  useEffect(() => {
    let cancelled = false;
    fetch('/api/content')
      .then((r) => (r.ok ? r.json() : Promise.reject()))
      .then((data) => !cancelled && setContent(data))
      .catch(() => {});
    return () => {
      cancelled = true;
    };
  }, []);

  return content;
}

export const visible = (cards = []) => cards.filter((c) => c.visible !== false);
