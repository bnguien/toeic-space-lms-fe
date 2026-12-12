import { useEffect } from "react";
import { EditorContent, useEditor } from "@tiptap/react";
import StarterKit from "@tiptap/starter-kit";
import { Markdown } from "@tiptap/markdown";
import { Bold, Italic, List, ListOrdered, Quote, Undo2, Redo2 } from "lucide-react";
import styles from "./PostRichText.module.css";

/** Markdown keeps the existing plain-string API contract without sending HTML. */
export function PostRichText({
  value,
  onChange,
  id,
  disabled = false,
  invalid = false,
}: {
  value: string;
  onChange?: (value: string) => void;
  id?: string;
  disabled?: boolean;
  invalid?: boolean;
}) {
  const editing = Boolean(onChange);
  const editor = useEditor({
    extensions: [StarterKit.configure({ heading: { levels: [2, 3] }, underline: false }), Markdown],
    content: value,
    contentType: "markdown",
    editable: editing && !disabled,
    immediatelyRender: false,
    shouldRerenderOnTransaction: true,
    editorProps: {
      attributes: {
        id: id ?? "",
        role: editing ? "textbox" : "document",
        "aria-label": "Nội dung bài đăng",
        "aria-multiline": "true",
        "aria-invalid": String(invalid),
      },
    },
    onUpdate: ({ editor: current }) => onChange?.(current.isEmpty ? "" : current.getMarkdown()),
  });
  useEffect(() => {
    editor?.setEditable(editing && !disabled);
  }, [editor, editing, disabled]);
  // Read-only feed updates may arrive from realtime events while the card remains mounted.
  useEffect(() => {
    if (editor && !editing && editor.getMarkdown() !== value)
      editor.commands.setContent(value, { contentType: "markdown", emitUpdate: false });
  }, [editor, editing, value]);

  return (
    <div className={editing ? styles.editor : styles.content} data-invalid={invalid || undefined}>
      {editing && (
        <div className={styles.toolbar} role="toolbar" aria-label="Định dạng nội dung">
          {[
            {
              label: "In đậm",
              Icon: Bold,
              active: editor?.isActive("bold"),
              run: () => editor?.chain().focus().toggleBold().run(),
            },
            {
              label: "In nghiêng",
              Icon: Italic,
              active: editor?.isActive("italic"),
              run: () => editor?.chain().focus().toggleItalic().run(),
            },
            {
              label: "Danh sách",
              Icon: List,
              active: editor?.isActive("bulletList"),
              run: () => editor?.chain().focus().toggleBulletList().run(),
            },
            {
              label: "Danh sách đánh số",
              Icon: ListOrdered,
              active: editor?.isActive("orderedList"),
              run: () => editor?.chain().focus().toggleOrderedList().run(),
            },
            {
              label: "Trích dẫn",
              Icon: Quote,
              active: editor?.isActive("blockquote"),
              run: () => editor?.chain().focus().toggleBlockquote().run(),
            },
            { label: "Hoàn tác", Icon: Undo2, run: () => editor?.chain().focus().undo().run() },
            { label: "Làm lại", Icon: Redo2, run: () => editor?.chain().focus().redo().run() },
          ].map(({ label, Icon, active, run }) => (
            <button
              key={label}
              type="button"
              title={label}
              aria-label={label}
              aria-pressed={active}
              disabled={!editor || disabled}
              onClick={run}
            >
              <Icon size={17} />
            </button>
          ))}
        </div>
      )}
      {editor ? <EditorContent editor={editor} /> : <p>{value}</p>}
      {editing && editor?.isEmpty && (
        <span className={styles.placeholder}>Chia sẻ thông tin với lớp…</span>
      )}
    </div>
  );
}
