import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  DndContext,
  DragOverlay,
  KeyboardSensor,
  PointerSensor,
  TouchSensor,
  closestCenter,
  pointerWithin,
  useSensor,
  useSensors,
} from '@dnd-kit/core';
import { arrayMove, sortableKeyboardCoordinates } from '@dnd-kit/sortable';
import { api, AuthError, getToken, setToken } from './api.js';
import { PAGES, newCard } from './schema.js';
import Inspector from './Inspector.jsx';
import { input } from './ui.js';
import { EditorContext, SECTION_PREFIX } from '../editor/EditorContext.js';
import { uploadFile, titleFromFile } from '../editor/files.js';
import { CardMedia } from '../components/PortalCard.jsx';
import { PAGE_COMPONENTS } from '../pages/index.js';
import { asset } from '../utils/asset.js';
import '../editor/editor.css';

const btn = 'rounded-md px-3 py-1.5 text-sm font-medium disabled:opacity-40 cursor-pointer disabled:cursor-default';

export default function Admin() {
  const [loggedIn, setLoggedIn] = useState(Boolean(getToken()));
  const [notice, setNotice] = useState('');

  useEffect(() => {
    // Dropping a file outside a drop zone shouldn't make the browser open it.
    const block = (e) => e.preventDefault();
    window.addEventListener('dragover', block);
    window.addEventListener('drop', block);
    return () => {
      window.removeEventListener('dragover', block);
      window.removeEventListener('drop', block);
    };
  }, []);

  const logout = (message = '') => {
    setToken(null);
    setLoggedIn(false);
    setNotice(message);
  };

  return loggedIn ? (
    <Editor onLogout={logout} />
  ) : (
    <Login
      notice={notice}
      onLogin={() => {
        setNotice('');
        setLoggedIn(true);
      }}
    />
  );
}

/* ---------------- Login ---------------- */

function Login({ onLogin, notice }) {
  const [password, setPassword] = useState('');
  const [error, setError] = useState(notice);
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    document.body.style.backgroundColor = '#f1f5f9';
    return () => (document.body.style.backgroundColor = '');
  }, []);

  const submit = async (e) => {
    e.preventDefault();
    setBusy(true);
    setError('');
    try {
      const { token } = await api.login(password);
      setToken(token);
      onLogin();
    } catch (err) {
      setError(err.message);
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="flex min-h-screen items-center justify-center p-4">
      <form onSubmit={submit} className="w-full max-w-sm rounded-xl bg-white p-8 shadow-lg">
        <img src={asset('logo.png')} alt="" className="mx-auto mb-4 h-16" />
        <h1 className="mb-1 text-center text-xl font-semibold text-slate-800">Admin login</h1>
        <p className="mb-6 text-center text-sm text-slate-500">Customise the KVS portal pages</p>
        <label className="mb-1 block text-sm font-medium text-slate-700" htmlFor="pw">Password</label>
        <input id="pw" type="password" className={input} value={password} onChange={(e) => setPassword(e.target.value)} autoFocus required />
        {error && <p className="mt-3 text-sm text-red-600">{error}</p>}
        <button className={`${btn} mt-6 w-full bg-teal-700 py-2 text-white hover:bg-teal-800`} disabled={busy}>
          {busy ? 'Signing in…' : 'Sign in'}
        </button>
        <Link to="/" className="mt-4 block text-center text-sm text-teal-700 hover:underline">← Back to site</Link>
      </form>
    </div>
  );
}

/* ---------------- Canvas editor ---------------- */

// Prefer the card under the pointer; fall back to the nearest one.
const collisionDetection = (args) => {
  const hits = pointerWithin(args);
  const cards = hits.filter((h) => !String(h.id).startsWith(SECTION_PREFIX));
  if (cards.length) return cards;
  if (hits.length) return hits;
  return closestCenter(args);
};

function Editor({ onLogout }) {
  const [content, setContentState] = useState(null);
  const contentRef = useRef(null);
  const savedRef = useRef(null); // last content known to be on the server
  const history = useRef({ past: [], future: [], lastPush: 0 });
  const [pageKey, setPageKey] = useState(PAGES[0].key);
  const [selectedId, setSelectedId] = useState(null);
  const [panelOpen, setPanelOpen] = useState(true);
  const [dirty, setDirty] = useState(false);
  const [status, setStatus] = useState({ type: '', text: '' });
  const [saving, setSaving] = useState(false);
  const [uploading, setUploading] = useState(new Set());
  const [activeId, setActiveId] = useState(null);
  const dragStart = useRef(null);

  const page = PAGES.find((p) => p.key === pageKey);
  const sectionKeys = page.sections.map((s) => s.key);

  const handleError = useCallback(
    (err) => {
      if (err instanceof AuthError) onLogout(err.message);
      else setStatus({ type: 'error', text: err.message });
    },
    [onLogout]
  );

  // Open with the last working layout: the autosaved draft if there is one, else what's published.
  useEffect(() => {
    Promise.all([api.getContent(), api.getDraft()])
      .then(([published, draft]) => {
        savedRef.current = published;
        const working = draft && JSON.stringify(draft) !== JSON.stringify(published) ? draft : published;
        contentRef.current = working;
        setContentState(working);
        setDirty(working !== published);
      })
      .catch(handleError);
  }, [handleError]);

  // Autosave the working copy to the server's disk shortly after every change,
  // so nothing is lost if the browser closes or the server restarts.
  const [draftState, setDraftState] = useState('idle'); // idle | pending | saved | error
  const draftSeq = useRef(0);
  useEffect(() => {
    if (!content || activeId) return; // wait until a drag finishes
    const seq = ++draftSeq.current;
    setDraftState(dirty ? 'pending' : 'idle');
    const t = setTimeout(async () => {
      try {
        if (dirty) await api.saveDraft(content);
        else await api.clearDraft();
        if (seq === draftSeq.current) setDraftState(dirty ? 'saved' : 'idle');
      } catch (err) {
        if (seq === draftSeq.current) setDraftState('error');
        if (err instanceof AuthError) handleError(err);
      }
    }, 600);
    return () => clearTimeout(t);
  }, [content, dirty, activeId, handleError]);

  useEffect(() => {
    if (draftState !== 'pending' && draftState !== 'error') return;
    const warn = (e) => e.preventDefault();
    window.addEventListener('beforeunload', warn);
    return () => window.removeEventListener('beforeunload', warn);
  }, [draftState]);

  /* ---- state changes with undo history ---- */

  // Every change goes through here; "unsaved" means different from what the server has.
  const setContent = (next) => {
    contentRef.current = next;
    setContentState(next);
    setDirty(next !== savedRef.current);
  };
  const markSaved = (c) => {
    savedRef.current = c;
    setContent(c);
  };

  // snapshot: 'auto' groups rapid edits (typing) into one undo step; false skips history (mid-drag).
  const apply = (fn, { snapshot = 'auto' } = {}) => {
    const prev = contentRef.current;
    const next = fn(prev);
    if (!next || next === prev) return;
    const h = history.current;
    const now = Date.now();
    if (snapshot === true || (snapshot === 'auto' && now - h.lastPush > 800)) {
      h.past.push(prev);
      if (h.past.length > 100) h.past.shift();
      h.future = [];
    }
    if (snapshot) h.lastPush = now;
    setContent(next);
    setStatus({ type: '', text: '' });
  };

  const applyPage = (fn, opts) =>
    apply((c) => {
      const nextPage = fn(c[pageKey]);
      return nextPage && nextPage !== c[pageKey] ? { ...c, [pageKey]: nextPage } : c;
    }, opts);

  const undo = () => {
    const h = history.current;
    if (!h.past.length) return;
    h.future.push(contentRef.current);
    setContent(h.past.pop());
    h.lastPush = 0;
  };
  const redo = () => {
    const h = history.current;
    if (!h.future.length) return;
    h.past.push(contentRef.current);
    setContent(h.future.pop());
    h.lastPush = 0;
  };

  /* ---- card helpers ---- */

  const findSection = (pageData, id) => {
    if (String(id).startsWith(SECTION_PREFIX)) return String(id).slice(SECTION_PREFIX.length);
    return sectionKeys.find((k) => pageData[k].some((c) => c.id === id));
  };

  const mapCards = (fn) =>
    applyPage((p) => {
      const next = { ...p };
      for (const k of sectionKeys) next[k] = fn(p[k], k);
      return next;
    });

  const markUploading = (id, on) =>
    setUploading((s) => {
      const n = new Set(s);
      on ? n.add(id) : n.delete(id);
      return n;
    });

  const editor = {
    selectedId,
    uploading,
    select: (id) => {
      setSelectedId(id);
      setPanelOpen(true);
    },
    sectionLabel: (key) => page.sections.find((s) => s.key === key)?.label ?? key,
    updateField: (field, value) => applyPage((p) => ({ ...p, [field]: value })),
    updateCard: (id, patch) => mapCards((list) => list.map((c) => (c.id === id ? { ...c, ...patch } : c))),
    removeCard: (id) => {
      mapCards((list) => list.filter((c) => c.id !== id));
      setSelectedId(null);
    },
    duplicateCard: (id) => {
      const copyId = crypto.randomUUID();
      mapCards((list) => list.flatMap((c) => (c.id === id ? [c, { ...c, id: copyId, title: `${c.title} (copy)` }] : [c])));
      setSelectedId(copyId);
    },
    moveCardTo: (id, to) =>
      applyPage((p) => {
        const from = findSection(p, id);
        if (!from || from === to) return p;
        const card = p[from].find((c) => c.id === id);
        return { ...p, [from]: p[from].filter((c) => c.id !== id), [to]: [...p[to], card] };
      }),
    addCard: (sectionKey) => {
      const card = newCard();
      applyPage((p) => ({ ...p, [sectionKey]: [...p[sectionKey], card] }));
      editor.select(card.id);
    },
    replaceMedia: async (id, file) => {
      markUploading(id, true);
      try {
        const media = await uploadFile(file);
        editor.updateCard(id, media);
      } catch (err) {
        handleError(err);
      } finally {
        markUploading(id, false);
      }
    },
    addFromFiles: async (sectionKey, files) => {
      for (const file of files) {
        try {
          const media = await uploadFile(file);
          const card = { ...newCard(), title: titleFromFile(file.name), ...media };
          applyPage((p) => ({ ...p, [sectionKey]: [...p[sectionKey], card] }), { snapshot: true });
          setSelectedId(card.id);
        } catch (err) {
          handleError(err);
        }
      }
    },
    replaceLogo: async (field, file) => {
      try {
        editor.updateField(field, (await uploadFile(file, ['image'])).mediaSrc);
      } catch (err) {
        handleError(err);
      }
    },
    onError: handleError,
  };

  /* ---- drag & drop ---- */

  const sensors = useSensors(
    useSensor(PointerSensor, { activationConstraint: { distance: 6 } }),
    useSensor(TouchSensor, { activationConstraint: { delay: 150, tolerance: 6 } }),
    useSensor(KeyboardSensor, { coordinateGetter: sortableKeyboardCoordinates })
  );

  const onDragStart = ({ active }) => {
    setActiveId(active.id);
    setSelectedId(active.id);
    dragStart.current = contentRef.current;
  };

  // The whole drag becomes one undo step (or nothing, if the card ended where it started).
  const finishDrag = () => {
    setActiveId(null);
    const start = dragStart.current;
    dragStart.current = null;
    if (start && start !== contentRef.current) {
      history.current.past.push(start);
      history.current.future = [];
      history.current.lastPush = 0;
    }
  };

  const cancelDrag = () => {
    setActiveId(null);
    if (dragStart.current) setContent(dragStart.current);
    dragStart.current = null;
  };

  // Move into another row while hovering so the teacher sees where it will land.
  const onDragOver = ({ active, over }) => {
    if (!over) return;
    applyPage(
      (p) => {
        const from = findSection(p, active.id);
        const to = findSection(p, over.id);
        if (!from || !to || from === to) return p;
        const card = p[from].find((c) => c.id === active.id);
        const overIndex = p[to].findIndex((c) => c.id === over.id);
        const at = overIndex === -1 ? p[to].length : overIndex;
        return { ...p, [from]: p[from].filter((c) => c.id !== active.id), [to]: [...p[to].slice(0, at), card, ...p[to].slice(at)] };
      },
      { snapshot: false }
    );
  };

  const onDragEnd = ({ active, over }) => {
    if (over && active.id !== over.id) moveWithinRow(active, over);
    finishDrag();
  };

  const moveWithinRow = (active, over) =>
    applyPage(
      (p) => {
        const from = findSection(p, active.id);
        if (!from || from !== findSection(p, over.id)) return p;
        const oldIndex = p[from].findIndex((c) => c.id === active.id);
        const newIndex = p[from].findIndex((c) => c.id === over.id);
        return newIndex === -1 ? p : { ...p, [from]: arrayMove(p[from], oldIndex, newIndex) };
      },
      { snapshot: false }
    );

  /* ---- keyboard shortcuts ---- */

  const shortcuts = useRef();
  shortcuts.current = (e) => {
    const typing = e.target.closest?.('input, textarea, select, [contenteditable="true"]');
    const mod = e.metaKey || e.ctrlKey;
    if (mod && e.key.toLowerCase() === 'z' && !typing) {
      e.preventDefault();
      e.shiftKey ? redo() : undo();
    } else if (mod && e.key.toLowerCase() === 'y' && !typing) {
      e.preventDefault();
      redo();
    } else if (mod && e.key.toLowerCase() === 's') {
      e.preventDefault();
      if (dirty) save();
    } else if (e.key === 'Escape' && !typing) {
      setSelectedId(null);
    } else if ((e.key === 'Delete' || e.key === 'Backspace') && selectedId && !typing && !activeId) {
      e.preventDefault();
      editor.removeCard(selectedId);
    }
  };
  useEffect(() => {
    const h = (e) => shortcuts.current(e);
    window.addEventListener('keydown', h);
    return () => window.removeEventListener('keydown', h);
  }, []);

  /* ---- save / reset ---- */

  const save = async () => {
    setSaving(true);
    try {
      markSaved(await api.saveContent(contentRef.current));
      setStatus({ type: 'ok', text: 'Saved — changes are live.' });
    } catch (err) {
      handleError(err);
    } finally {
      setSaving(false);
    }
  };

  const resetAll = async () => {
    if (!window.confirm('Reset ALL pages to the original content? Your saved changes will be lost.')) return;
    try {
      history.current.past.push(contentRef.current);
      markSaved(await api.resetContent());
      setSelectedId(null);
      setStatus({ type: 'ok', text: 'All pages reset to defaults.' });
    } catch (err) {
      handleError(err);
    }
  };

  const pageData = content?.[pageKey];
  const allCards = useMemo(() => (pageData ? sectionKeys.flatMap((k) => pageData[k].map((c) => ({ ...c, section: k }))) : []), [pageData, pageKey]); // eslint-disable-line react-hooks/exhaustive-deps
  const selectedCard = allCards.find((c) => c.id === selectedId) || null;
  const activeCard = allCards.find((c) => c.id === activeId);
  const Page = PAGE_COMPONENTS[pageKey];

  return (
    <EditorContext.Provider value={editor}>
      {/* ---- toolbar ---- */}
      <header className="fixed inset-x-0 top-0 z-50 flex h-14 items-center gap-3 bg-slate-900 px-4 text-slate-100 shadow-lg">
        <img src={asset('logo.png')} alt="" className="h-8 rounded bg-white p-0.5" />
        <span className="hidden font-semibold lg:inline">Portal Editor</span>

        <div className="ml-2 flex rounded-lg bg-slate-800 p-1">
          {PAGES.map((p) => (
            <button
              key={p.key}
              onClick={() => {
                setPageKey(p.key);
                setSelectedId(null);
              }}
              className={`${btn} ${p.key === pageKey ? 'bg-teal-600 text-white' : 'text-slate-300 hover:text-white'}`}
            >
              {p.label}
            </button>
          ))}
        </div>

        <div className="flex gap-1">
          <button className={`${btn} text-slate-200 hover:bg-slate-800`} onClick={undo} disabled={!history.current.past.length} title="Undo (Ctrl/⌘+Z)">
            ↶ Undo
          </button>
          <button className={`${btn} text-slate-200 hover:bg-slate-800`} onClick={redo} disabled={!history.current.future.length} title="Redo (Ctrl/⌘+Shift+Z)">
            ↷ Redo
          </button>
        </div>

        <div className="ml-auto flex items-center gap-2">
          {status.text ? (
            <span className={`text-sm ${status.type === 'error' ? 'text-red-300' : 'text-emerald-300'}`}>{status.text}</span>
          ) : (
            dirty && (
              <span className={`text-sm ${draftState === 'error' ? 'text-red-300' : 'text-amber-300'}`}>
                {draftState === 'error'
                  ? '● Draft not saved — check the server'
                  : draftState === 'saved'
                    ? '● Draft saved — click Save to publish'
                    : '● Saving draft…'}
              </span>
            )
          )}
          <a href={`#${page.route}`} target="_blank" rel="noreferrer" className={`${btn} text-slate-200 hover:bg-slate-800`}>
            View live ↗
          </a>
          <button
            className={`${btn} text-slate-200 hover:bg-slate-800 ${panelOpen ? 'bg-slate-800' : ''}`}
            onClick={() => setPanelOpen((o) => !o)}
            title="Show / hide the side panel"
          >
            ☰ Panel
          </button>
          <button className={`${btn} bg-teal-500 px-4 text-slate-900 hover:bg-teal-400`} onClick={save} disabled={!dirty || saving} title="Save (Ctrl/⌘+S)">
            {saving ? 'Saving…' : 'Save'}
          </button>
          <button className={`${btn} text-slate-300 hover:bg-slate-800`} onClick={() => onLogout()}>
            Log out
          </button>
        </div>
      </header>

      {/* ---- canvas: the real page, editable ---- */}
      {!content ? (
        <p className="pt-24 text-center text-slate-500">Loading…</p>
      ) : (
        <DndContext
          sensors={sensors}
          collisionDetection={collisionDetection}
          onDragStart={onDragStart}
          onDragOver={onDragOver}
          onDragEnd={onDragEnd}
          onDragCancel={cancelDrag}
        >
          <div className="edit-canvas" onClick={() => setSelectedId(null)}>
            <Page key={pageKey} data={pageData} />
          </div>
          <DragOverlay dropAnimation={null}>
            {activeCard ? (
              <div className="edit-ghost">
                <div>
                  <CardMedia card={activeCard} />
                </div>
                <span>{activeCard.title || '(no title)'}</span>
              </div>
            ) : null}
          </DragOverlay>
        </DndContext>
      )}

      {content && panelOpen && (
        <Inspector
          page={page}
          pageData={pageData}
          card={selectedCard}
          editor={editor}
          onClose={() => (selectedCard ? setSelectedId(null) : setPanelOpen(false))}
          onResetAll={resetAll}
        />
      )}
    </EditorContext.Provider>
  );
}
