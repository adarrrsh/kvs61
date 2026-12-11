import { useEffect, useRef, useState } from 'react';
import { useSortable } from '@dnd-kit/sortable';
import { CSS } from '@dnd-kit/utilities';
import { asset } from '../utils/asset.js';
import { useEditor } from '../editor/EditorContext.js';
import { useFileDrop } from '../editor/files.js';

const YT_ALLOW =
  'accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture; web-share';

// Without a cover image, "#t=0.1" makes browsers show the first frame instead of a black box.
const videoSrc = (card) => asset(card.mediaSrc) + (card.poster ? '' : '#t=0.1');

/** Renders the media (image / video / YouTube embed) for a card. Videos stay still until played. */
export function CardMedia({ card, style, videoRef }) {
  if (card.mediaType === 'video')
    return (
      // key forces a reload when the source changes
      <video
        key={card.mediaSrc}
        ref={videoRef}
        src={videoSrc(card)}
        poster={card.poster ? asset(card.poster) : undefined}
        preload="metadata"
        playsInline
        style={{ objectFit: 'cover', ...style }}
      />
    );
  if (card.mediaType === 'youtube')
    return <iframe src={card.mediaSrc} title={card.title} style={style} frameBorder="0" allow={YT_ALLOW} allowFullScreen />;
  return <img src={asset(card.mediaSrc)} alt={card.title} style={style} />;
}

const openLink = (href) => window.open(href, '_blank', 'noopener');

// Only one card plays at a time: activating a card tells the others to stop.
const ACTIVATE = 'portal-card:activate';

/**
 * A clickable card that opens a portal in a new tab.
 * Inside the admin canvas it becomes draggable/selectable instead.
 */
export default function PortalCard(props) {
  const editor = useEditor();
  if (editor) return <EditableCard {...props} editor={editor} />;

  if (props.card.mediaType === 'video') return <VideoCard {...props} />;

  const { card, className = '', style, mediaStyle } = props;
  return (
    <div className={`card ${className}`} style={style} onClick={() => openLink(card.href)}>
      <CardMedia card={card} style={mediaStyle} />
      <div className="textContainer">
        <h5>{card.title}</h5>
      </div>
    </div>
  );
}

/**
 * Video card: tapping it plays the video right there (with sound) and shows two
 * choices: open the website, or watch the video full screen.
 */
function VideoCard({ card, className = '', style, mediaStyle }) {
  const [active, setActive] = useState(false);
  const [paused, setPaused] = useState(true);
  const cardRef = useRef(null);
  const videoRef = useRef(null);

  const stop = () => {
    const v = videoRef.current;
    if (v) {
      v.pause();
      v.currentTime = 0;
      v.load(); // back to the cover image
    }
    setActive(false);
  };

  const play = (withSound = true) => {
    const v = videoRef.current;
    if (!v) return;
    v.muted = !withSound;
    v.play().catch(() => {
      // Some browsers refuse sound without permission: play muted instead.
      if (!v.muted) {
        v.muted = true;
        v.play().catch(() => {});
      }
    });
  };

  const activate = () => {
    window.dispatchEvent(new CustomEvent(ACTIVATE, { detail: card.id }));
    setActive(true);
    play();
  };

  // Stop when another card starts, or when the visitor taps somewhere else.
  useEffect(() => {
    if (!active) return;
    const onOther = (e) => e.detail !== card.id && stop();
    const onOutside = (e) => {
      if (!cardRef.current?.contains(e.target) && !document.fullscreenElement && !document.webkitFullscreenElement) stop();
    };
    const onKey = (e) => e.key === 'Escape' && !document.fullscreenElement && stop();
    window.addEventListener(ACTIVATE, onOther);
    document.addEventListener('pointerdown', onOutside);
    document.addEventListener('keydown', onKey);
    return () => {
      window.removeEventListener(ACTIVATE, onOther);
      document.removeEventListener('pointerdown', onOutside);
      document.removeEventListener('keydown', onKey);
    };
  }, [active]); // eslint-disable-line react-hooks/exhaustive-deps

  // Native controls only while full screen; leaving full screen keeps it playing in the card.
  useEffect(() => {
    const v = videoRef.current;
    if (!v) return;
    const onFs = () => {
      const fs = document.fullscreenElement === v || document.webkitFullscreenElement === v;
      v.controls = fs;
    };
    const onEndFs = () => (v.controls = false); // iPhone/iPad full screen player
    document.addEventListener('fullscreenchange', onFs);
    document.addEventListener('webkitfullscreenchange', onFs);
    v.addEventListener('webkitendfullscreen', onEndFs);
    return () => {
      document.removeEventListener('fullscreenchange', onFs);
      document.removeEventListener('webkitfullscreenchange', onFs);
      v.removeEventListener('webkitendfullscreen', onEndFs);
    };
  }, [card.mediaSrc]);

  const fullScreen = (e) => {
    e.stopPropagation();
    const v = videoRef.current;
    if (!v) return;
    play();
    if (v.requestFullscreen) v.requestFullscreen().catch(() => {});
    else if (v.webkitRequestFullscreen) v.webkitRequestFullscreen();
    else if (v.webkitEnterFullscreen) v.webkitEnterFullscreen(); // iPhone
  };

  const onCardClick = () => {
    if (!active) return activate();
    const v = videoRef.current;
    if (v?.paused) play(!v.muted);
    else v?.pause();
  };

  return (
    <div ref={cardRef} className={`card video-card ${active ? 'is-active' : ''} ${className}`} style={style} onClick={onCardClick}>
      <CardMedia
        card={card}
        style={mediaStyle}
        videoRef={(v) => {
          videoRef.current = v;
          if (v) {
            v.onplay = () => setPaused(false);
            v.onpause = () => setPaused(true);
            v.onended = stop;
          }
        }}
      />
      {!active && (
        <span className="play-hint" aria-hidden="true">
          ▶
        </span>
      )}
      {active && (
        <div className="video-actions" onClick={(e) => e.stopPropagation()}>
          <button
            type="button"
            className="video-action"
            onClick={() => {
              stop();
              openLink(card.href);
            }}
          >
            🌐 Open website
          </button>
          <button type="button" className="video-action" onClick={fullScreen}>
            ⛶ Full screen
          </button>
          <button type="button" className="video-close" title="Close" aria-label="Close" onClick={stop}>
            ✕
          </button>
        </div>
      )}
      {active && paused && (
        <span className="play-hint" aria-hidden="true">
          ▶
        </span>
      )}
      <div className="textContainer">
        <h5>{card.title}</h5>
      </div>
    </div>
  );
}

function EditableCard({ card, className = '', style, mediaStyle, editor }) {
  const { attributes, listeners, setNodeRef, transform, transition, isDragging } = useSortable({ id: card.id });
  const drop = useFileDrop((files) => files[0] && editor.replaceMedia(card.id, files[0]));
  const uploading = editor.uploading.has(card.id);

  const classes = [
    'card',
    className,
    'edit-card',
    editor.selectedId === card.id && 'is-selected',
    !card.visible && 'is-hidden',
    drop.over && 'is-file-over',
  ]
    .filter(Boolean)
    .join(' ');

  return (
    <div
      ref={setNodeRef}
      {...attributes}
      {...listeners}
      {...drop.props}
      className={classes}
      style={{ ...style, transform: CSS.Translate.toString(transform), transition, opacity: isDragging ? 0.35 : undefined }}
      onClick={(e) => {
        e.stopPropagation();
        editor.select(card.id);
      }}
      title="Drag to move · click to edit · drop a file to replace"
    >
      <CardMedia card={card} style={mediaStyle} />
      <div className="textContainer">
        <h5>{card.title}</h5>
      </div>
      {!card.visible && <span className="edit-badge">Hidden</span>}
      {(drop.over || uploading) && <div className="edit-overlay">{uploading ? 'Uploading…' : 'Drop to replace'}</div>}
    </div>
  );
}
