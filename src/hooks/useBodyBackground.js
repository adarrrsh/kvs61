import { useEffect } from 'react';

// Sets the page background colour while the calling page is mounted.
export default function useBodyBackground(color) {
  useEffect(() => {
    document.body.style.backgroundColor = color || '';
    return () => {
      document.body.style.backgroundColor = '';
    };
  }, [color]);
}
