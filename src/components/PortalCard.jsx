import { useSortable } from '@dnd-kit/sortable';
import { CSS } from '@dnd-kit/utilities';
import { asset } from '../utils/asset.js';
import { useEditor } from '../editor/EditorContext.js';
import { useFileDrop } from '../editor/files.js';

const YT_ALLOW =
  'accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture; web-share';

/** Renders the media (image / video / YouTube embed) for a card. */
export function CardMedia({ card, style }) {
  if (card.mediaType === 'video')
    return (
      // key forces a reload when the source changes
      <video key={card.mediaSrc} muted loop autoPlay playsInline style={style}>
        <source src={asset(card.mediaSrc)} />
      </video>
    );
  if (card.mediaType === 'youtube')
    return <iframe src={card.mediaSrc} title={card.title} style={style} frameBorder="0" allow={YT_ALLOW} allowFullScreen />;
  return <img src={asset(card.mediaSrc)} alt={card.title} style={style} />;
}

/**
 * A clickable card that opens a portal in a new tab.
 * Inside the admin canvas it becomes draggable/selectable instead.
 */
export default function PortalCard(props) {
  const editor = useEditor();
  if (editor) return <EditableCard {...props} editor={editor} />;

  const { card, className = '', style, mediaStyle } = props;
  return (
    <div className={`card ${className}`} style={style} onClick={() => window.open(card.href, '_blank', 'noopener')}>
      <CardMedia card={card} style={mediaStyle} />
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
