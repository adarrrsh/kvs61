import { useState } from 'react';
import { api } from '../admin/api.js';

// Which media type a file becomes, or null if unsupported.
export const mediaTypeOf = (file) =>
  file.type.startsWith('image/') ? 'image' : file.type.startsWith('video/') ? 'video' : null;

export async function uploadFile(file, allowed = ['image', 'video']) {
  const type = mediaTypeOf(file);
  if (!type || !allowed.includes(type)) throw new Error(`"${file.name}" is not a supported ${allowed.join(' or ')} file.`);
  const { src } = await api.upload(file);
  return { mediaType: type, mediaSrc: src };
}

export const titleFromFile = (name) => name.replace(/\.[^.]+$/, '').replace(/[-_]+/g, ' ').trim() || 'New portal';

/** Lets an element accept files dragged in from the computer. */
export function useFileDrop(onFiles) {
  const [over, setOver] = useState(false);
  const hasFiles = (e) => Array.from(e.dataTransfer?.types || []).includes('Files');
  return {
    over,
    props: {
      onDragOver: (e) => {
        if (!hasFiles(e)) return;
        e.preventDefault();
        e.stopPropagation();
        setOver(true);
      },
      onDragLeave: (e) => {
        if (!e.currentTarget.contains(e.relatedTarget)) setOver(false);
      },
      onDrop: (e) => {
        if (!hasFiles(e)) return;
        e.preventDefault();
        e.stopPropagation();
        setOver(false);
        onFiles(Array.from(e.dataTransfer.files));
      },
    },
  };
}
