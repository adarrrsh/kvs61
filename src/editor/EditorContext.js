import { createContext, useContext } from 'react';

// Provided only inside the admin canvas. Public pages get null and render normally.
export const EditorContext = createContext(null);
export const useEditor = () => useContext(EditorContext);

export const SECTION_PREFIX = 'section:';
