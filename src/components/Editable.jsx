import { useEditor } from '../editor/EditorContext.js';
import { useFileDrop } from '../editor/files.js';
import { asset } from '../utils/asset.js';

/** Text that teachers can click and type over in the admin canvas. */
export function EditableText({ as: Tag = 'span', field, value, className = '', ...rest }) {
  const editor = useEditor();
  if (!editor)
    return (
      <Tag className={className} {...rest}>
        {value}
      </Tag>
    );

  return (
    <Tag
      {...rest}
      // key re-mounts the element when the value changes from outside (undo, reset)
      key={value}
      className={`${className} edit-text`}
      contentEditable
      suppressContentEditableWarning
      spellCheck
      title="Click to edit text"
      onClick={(e) => e.stopPropagation()}
      onBlur={(e) => {
        const text = e.currentTarget.textContent.trim();
        if (text !== value) editor.updateField(field, text);
      }}
      onKeyDown={(e) => {
        if (e.key === 'Enter' || e.key === 'Escape') {
          e.preventDefault();
          e.currentTarget.blur();
        }
      }}
    >
      {value}
    </Tag>
  );
}

/** A logo/image that accepts a dropped file in the admin canvas. */
export function EditableImage({ field, src, className = '', ...rest }) {
  const editor = useEditor();
  const drop = useFileDrop((files) => files[0] && editor?.replaceLogo(field, files[0]));
  if (!editor) return <img src={asset(src)} className={className} {...rest} />;

  return (
    <img
      src={asset(src)}
      {...rest}
      {...drop.props}
      className={`${className} edit-img ${drop.over ? 'is-file-over' : ''}`}
      title="Drop an image here to replace it"
      onClick={(e) => {
        e.stopPropagation();
        editor.select(null);
      }}
    />
  );
}
