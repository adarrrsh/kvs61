import { useDroppable } from '@dnd-kit/core';
import { SortableContext, rectSortingStrategy } from '@dnd-kit/sortable';
import { useEditor, SECTION_PREFIX } from '../editor/EditorContext.js';
import { useFileDrop } from '../editor/files.js';
import { visible } from '../hooks/useContent.js';

/**
 * A row/area of cards. On the public site it renders the visible cards;
 * in the admin canvas it becomes a drop zone with a label and "+ Add" button.
 *
 * children: (card) => element
 */
export default function Section({ sectionKey, cards, className = '', style, children }) {
  const editor = useEditor();
  if (!editor)
    return (
      <div className={className} style={style}>
        {visible(cards).map(children)}
      </div>
    );
  return (
    <EditableSection sectionKey={sectionKey} cards={cards} className={className} style={style} editor={editor}>
      {children}
    </EditableSection>
  );
}

function EditableSection({ sectionKey, cards, className, style, editor, children }) {
  const { setNodeRef, isOver } = useDroppable({ id: SECTION_PREFIX + sectionKey });
  const drop = useFileDrop((files) => editor.addFromFiles(sectionKey, files));
  const empty = cards.length === 0;

  return (
    <SortableContext items={cards.map((c) => c.id)} strategy={rectSortingStrategy}>
      <div
        ref={setNodeRef}
        {...drop.props}
        className={`${className} edit-section ${isOver || drop.over ? 'is-over' : ''} ${empty ? 'is-empty' : ''}`}
        style={style}
      >
        <span className="edit-section-label">{editor.sectionLabel(sectionKey)}</span>
        <button
          type="button"
          className="edit-add"
          onClick={(e) => {
            e.stopPropagation();
            editor.addCard(sectionKey);
          }}
        >
          + Add card
        </button>
        {cards.map(children)}
        {empty && <span className="edit-empty-hint">Drag a card here, or drop a picture/video</span>}
      </div>
    </SortableContext>
  );
}
