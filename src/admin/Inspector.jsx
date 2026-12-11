import { useState } from 'react';
import { toYoutubeEmbed } from './schema.js';
import { input } from './ui.js';
import { CardMedia } from '../components/PortalCard.jsx';
import { uploadFile } from '../editor/files.js';
import { asset } from '../utils/asset.js';

const label = 'mb-1 block text-xs font-semibold uppercase tracking-wide text-slate-500';
const smallBtn = 'cursor-pointer rounded-md border border-slate-300 bg-white px-3 py-1.5 text-sm font-medium text-slate-700 hover:bg-slate-50';

/** Floating side panel: edits the selected card, or the page settings when nothing is selected. */
export default function Inspector({ page, pageData, card, editor, onClose, onResetAll }) {
  return (
    <aside
      className="fixed bottom-3 right-3 top-[68px] z-40 flex w-[340px] flex-col overflow-hidden rounded-xl bg-white text-slate-800 shadow-2xl ring-1 ring-black/10"
      onClick={(e) => e.stopPropagation()}
    >
      <div className="flex items-center justify-between border-b border-slate-100 px-4 py-3">
        <h2 className="font-semibold">{card ? 'Edit card' : `${page.label} page`}</h2>
        <button className="cursor-pointer rounded px-2 text-xl leading-none text-slate-400 hover:text-slate-700" onClick={onClose} title="Close">
          ×
        </button>
      </div>
      <div className="flex-1 space-y-4 overflow-y-auto p-4">
        {card ? <CardPanel key={card.id} card={card} page={page} editor={editor} /> : <PagePanel page={page} data={pageData} editor={editor} onResetAll={onResetAll} />}
      </div>
    </aside>
  );
}

function CardPanel({ card, page, editor }) {
  const [busy, setBusy] = useState(false);
  const isYoutube = card.mediaType === 'youtube';
  const set = (patch) => editor.updateCard(card.id, patch);

  const pick = async (file) => {
    setBusy(true);
    await editor.replaceMedia(card.id, file);
    setBusy(false);
  };

  return (
    <>
      <div className="relative h-36 overflow-hidden rounded-lg bg-slate-200 [&>*]:pointer-events-none [&>*]:h-full [&>*]:w-full [&>img]:object-contain [&>video]:object-cover">
        <CardMedia card={card} />
      </div>

      <label className="flex cursor-pointer items-center justify-between rounded-lg bg-slate-50 px-3 py-2">
        <span className="text-sm font-medium">{card.visible ? 'Shown on the page' : 'Hidden from the page'}</span>
        <span className={`relative inline-block h-6 w-11 rounded-full transition ${card.visible ? 'bg-teal-600' : 'bg-slate-300'}`}>
          <span className={`absolute top-0.5 h-5 w-5 rounded-full bg-white shadow transition-all ${card.visible ? 'left-5.5' : 'left-0.5'}`} />
        </span>
        <input type="checkbox" className="sr-only" checked={card.visible} onChange={(e) => set({ visible: e.target.checked })} />
      </label>

      <div>
        <label className={label}>Title</label>
        <input className={input} value={card.title} onChange={(e) => set({ title: e.target.value })} />
      </div>

      <div>
        <label className={label}>Opens this link</label>
        <input className={input} value={card.href} onChange={(e) => set({ href: e.target.value })} />
      </div>

      <div>
        <label className={label}>Shows</label>
        <div className="grid grid-cols-3 gap-1 rounded-lg bg-slate-100 p-1">
          {[
            ['image', 'Image'],
            ['video', 'Video'],
            ['youtube', 'YouTube'],
          ].map(([value, text]) => (
            <button
              key={value}
              className={`cursor-pointer rounded-md py-1.5 text-sm font-medium ${card.mediaType === value ? 'bg-white shadow' : 'text-slate-500'}`}
              onClick={() => set({ mediaType: value, mediaSrc: value === 'youtube' ? (isYoutube ? card.mediaSrc : '') : isYoutube ? 'logo.png' : card.mediaSrc })}
            >
              {text}
            </button>
          ))}
        </div>
      </div>

      {isYoutube ? (
        <div>
          <label className={label}>YouTube link</label>
          <input className={input} value={card.mediaSrc} placeholder="Paste any YouTube link" onChange={(e) => set({ mediaSrc: toYoutubeEmbed(e.target.value) })} />
        </div>
      ) : (
        <div>
          <label className={label}>{card.mediaType === 'video' ? 'Video' : 'Image'} file</label>
          <div className="flex gap-2">
            <input className={input} value={card.mediaSrc} onChange={(e) => set({ mediaSrc: e.target.value })} />
            <FilePicker accept="image/*,video/*" busy={busy} onFile={pick} />
          </div>
          <p className="mt-1 text-xs text-slate-400">Tip: you can also drop a file straight onto the card.</p>
        </div>
      )}

      {card.mediaType === 'video' && (
        <div>
          <label className={label}>Cover image (shown until tapped)</label>
          <LogoField value={card.poster || ''} onChange={(poster) => set({ poster })} onError={editor.onError} />
          <p className="mt-1 text-xs text-slate-400">Leave empty to show the video's first frame.</p>
        </div>
      )}

      {page.sections.length > 1 && (
        <div>
          <label className={label}>Row</label>
          <select className={input} value={card.section} onChange={(e) => editor.moveCardTo(card.id, e.target.value)}>
            {page.sections.map((s) => (
              <option key={s.key} value={s.key}>
                {s.label}
              </option>
            ))}
          </select>
        </div>
      )}

      <div className="flex gap-2 border-t border-slate-100 pt-4">
        <button className={smallBtn} onClick={() => editor.duplicateCard(card.id)}>
          Duplicate
        </button>
        <button className={`${smallBtn} ml-auto border-red-200 text-red-600 hover:bg-red-50`} onClick={() => editor.removeCard(card.id)}>
          Delete
        </button>
      </div>
    </>
  );
}

function PagePanel({ page, data, editor, onResetAll }) {
  return (
    <>
      <div className="rounded-lg bg-teal-50 p-3 text-sm leading-relaxed text-teal-900">
        <b>How to edit</b>
        <ul className="mt-1 list-disc space-y-0.5 pl-4">
          <li>Drag cards to move them, even between rows</li>
          <li>Click a card to edit it</li>
          <li>Click any heading and type</li>
          <li>Drop a picture/video on a card or logo to replace it, or on a row to add a card</li>
          <li>
            <b>Save</b> when done · <b>Undo</b> anytime
          </li>
        </ul>
      </div>

      {page.fields.map((f) => (
        <div key={f.key}>
          <label className={label}>{f.label}</label>
          {f.type === 'text' && <input className={input} value={data[f.key]} onChange={(e) => editor.updateField(f.key, e.target.value)} />}
          {f.type === 'color' && (
            <div className="flex items-center gap-2">
              <input
                type="color"
                className="h-9 w-12 shrink-0 cursor-pointer rounded border border-slate-300"
                value={data[f.key]}
                onChange={(e) => editor.updateField(f.key, e.target.value)}
              />
              <input className={input} value={data[f.key]} onChange={(e) => editor.updateField(f.key, e.target.value)} />
            </div>
          )}
          {f.type === 'image' && <LogoField value={data[f.key]} onChange={(v) => editor.updateField(f.key, v)} onError={editor.onError} />}
        </div>
      ))}

      <div className="border-t border-slate-100 pt-4">
        <button className={`${smallBtn} border-red-200 text-red-600 hover:bg-red-50`} onClick={onResetAll}>
          Reset all pages to defaults
        </button>
      </div>
    </>
  );
}

function LogoField({ value, onChange, onError }) {
  const [busy, setBusy] = useState(false);
  const pick = async (file) => {
    setBusy(true);
    try {
      onChange((await uploadFile(file, ['image'])).mediaSrc);
    } catch (err) {
      onError(err);
    } finally {
      setBusy(false);
    }
  };
  return (
    <div className="flex items-center gap-2">
      <img src={value ? asset(value) : undefined} alt="" className="h-10 w-10 shrink-0 rounded border border-slate-200 bg-slate-50 object-contain" />
      <input className={input} value={value} onChange={(e) => onChange(e.target.value)} />
      <FilePicker accept="image/*" busy={busy} onFile={pick} />
    </div>
  );
}

function FilePicker({ accept, busy, onFile }) {
  return (
    <label className={`${smallBtn} shrink-0 whitespace-nowrap ${busy ? 'pointer-events-none opacity-50' : ''}`}>
      {busy ? '…' : 'Browse'}
      <input
        type="file"
        accept={accept}
        className="hidden"
        onChange={(e) => {
          const f = e.target.files?.[0];
          e.target.value = '';
          if (f) onFile(f);
        }}
      />
    </label>
  );
}
