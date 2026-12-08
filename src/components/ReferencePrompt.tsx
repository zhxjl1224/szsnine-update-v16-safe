import { forwardRef, useEffect, useImperativeHandle, useRef, useState } from "react";
import { EditorContent, useEditor } from "@tiptap/react";
import { Extension } from "@tiptap/core";
import { Plugin } from "@tiptap/pm/state";
import StarterKit from "@tiptap/starter-kit";
import Placeholder from "@tiptap/extension-placeholder";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Label } from "@/components/ui/label";
import { mentionQuery, promptText, type PromptNode, type ReferenceMention } from "@/lib/reference-mentions";
import { ReferenceNode } from "@/components/ReferenceChip";
import { ReferencePreview } from "@/components/ReferencePreview";
import { createPortal } from "react-dom";

export type ReferencePromptHandle = { insert: (item: ReferenceMention) => void; replace: (oldId: string, item: ReferenceMention) => void; remove: (ids: string[]) => void; getDoc: () => PromptNode | null; setDoc: (doc: PromptNode) => void };

export const ReferencePrompt = forwardRef<ReferencePromptHandle, { value: string; onChange: (value: string) => void; materials: ReferenceMention[]; limit: number; bare?: boolean }>(
  function ReferencePrompt({ value, onChange, materials, limit, bare }, ref) {
    const [query, setQuery] = useState<ReturnType<typeof mentionQuery>>(null);
    const [active, setActive] = useState(0);
    const [position, setPosition] = useState({ left: 0, top: 0, width: 300, height: 240 });
    const pendingDoc = useRef<PromptNode | null>(null);
    const choices = materials.filter((item) => !query?.query || item.name.toLocaleLowerCase().includes(query.query.toLocaleLowerCase()));
    const editor = useEditor({
      immediatelyRender: false,
      extensions: [StarterKit.configure({ heading: false, bulletList: false, orderedList: false, blockquote: false, codeBlock: false, horizontalRule: false }), ReferenceNode,
        Placeholder.configure({ placeholder: bare ? "描述你的画面，输入 @ 引用素材" : "例如：清晨的湖面上，一只白鹭缓缓起飞，镜头平稳跟随，电影质感" }),
        Extension.create({ name: "promptLimit", addProseMirrorPlugins: () => [new Plugin({ filterTransaction: (transaction) => {
          if (!transaction.docChanged || promptText(transaction.doc.toJSON()).length <= limit) return true;
          toast.error("画面描述已达到字数上限"); return false;
        } })] }),
      ],
      content: { type: "doc", content: value.split("\n").map((text) => ({ type: "paragraph", content: text ? [{ type: "text", text }] : [] })) },
      editorProps: { attributes: { id: "prompt", role: "textbox", "aria-label": "画面描述", "aria-multiline": "true", class: bare ? "canvas-editor min-h-[7rem] max-h-[10.5rem] overflow-y-auto w-full rounded-md bg-transparent px-2 py-1 text-sm leading-7 outline-none break-words" : "min-h-40 max-h-64 overflow-y-auto w-full rounded-md border border-input bg-transparent px-3 py-2 text-sm leading-7 shadow-sm outline-none focus:ring-1 focus:ring-ring break-words" } },
      onUpdate: ({ editor: current }) => { onChange(promptText(current.getJSON())); updateQuery(current); },
      onSelectionUpdate: ({ editor: current }) => updateQuery(current),
      onBlur: () => setQuery(null),
    });
    function updateQuery(current: NonNullable<typeof editor>) {
      const { $from, empty } = current.state.selection;
      const before = $from.parent.textBetween(0, $from.parentOffset, "", "\ufffc");
      const match = empty ? mentionQuery(before, before.length) : null;
      setQuery(match ? { ...match, start: current.state.selection.from - match.query.length - 1 } : null);
      if (match) placePicker(current);
      setActive(0);
    }
    function placePicker(current: NonNullable<typeof editor>) {
      const caret = current.view.coordsAtPos(current.state.selection.from);
      const width = Math.min(300, window.innerWidth - 16);
      const height = Math.min(240, Math.max(72, window.innerHeight - 32));
      setPosition({ left: Math.max(8, Math.min(caret.left, window.innerWidth - width - 8)), top: caret.bottom + 6 + height <= window.innerHeight ? caret.bottom + 6 : Math.max(8, caret.top - height - 6), width, height });
    }
    useEffect(() => {
      if (!query || !editor) return;
      const place = () => placePicker(editor);
      window.addEventListener("scroll", place, true);
      window.addEventListener("resize", place);
      return () => { window.removeEventListener("scroll", place, true); window.removeEventListener("resize", place); };
    }, [query, editor]);
    useEffect(() => {
      if (editor && pendingDoc.current) {
        const doc = pendingDoc.current;
        pendingDoc.current = null;
        editor.commands.setContent(doc as never, { emitUpdate: false });
        onChange(promptText(editor.getJSON()));
        return;
      }
      if (!editor || promptText(editor.getJSON()) === value) return;
      editor.commands.setContent({ type: "doc", content: value.split("\n").map((text) => ({ type: "paragraph", content: text ? [{ type: "text", text }] : [] })) }, { emitUpdate: false });
      setQuery(null);
    }, [editor, value]);

    const insert = (item: ReferenceMention) => {
      if (!editor) return;
      const selection = editor.state.selection;
      editor.chain().focus().insertContentAt({ from: query?.start ?? selection.from, to: selection.to }, [
        { type: "reference", attrs: { id: item.id, name: item.name, kind: item.kind, preview: item.preview, thumbnail: item.thumbnail ?? "" } }, { type: "text", text: " " },
      ]).run();
      setQuery(null);
    };
    useImperativeHandle(ref, () => ({ insert, replace: (oldId, item) => {
      if (!editor) return;
      const transaction = editor.state.tr;
      editor.state.doc.descendants((node, pos) => {
        if (node.type.name === "reference" && node.attrs["id"] === oldId) transaction.setNodeMarkup(pos, undefined, { id: item.id, name: item.name, kind: item.kind, preview: item.preview, thumbnail: item.thumbnail ?? "" });
      });
      if (transaction.docChanged) editor.view.dispatch(transaction);
    }, remove: (ids) => {
      if (!editor || !ids.length) return;
      const transaction = editor.state.tr;
      const hits: number[] = [];
      editor.state.doc.descendants((node, pos) => { if (node.type.name === "reference" && ids.includes(String(node.attrs["id"]))) hits.push(pos); });
      for (const pos of hits.reverse()) transaction.delete(pos, pos + 1);
      if (transaction.docChanged) editor.view.dispatch(transaction);
    }, getDoc: () => (editor ? (editor.getJSON() as PromptNode) : null), setDoc: (doc) => {
      if (!editor) { pendingDoc.current = doc; onChange(promptText(doc)); return; }
      editor.commands.setContent(doc as never, { emitUpdate: false });
      onChange(promptText(editor.getJSON()));
    } }));

    return <div className="relative space-y-2">
      {!bare && <Label htmlFor="prompt">画面描述</Label>}
      <div onKeyDownCapture={(e) => {
          if (!query) return;
          if (e.key === "Escape") { e.preventDefault(); setQuery(null); }
          if (choices.length && (e.key === "ArrowDown" || e.key === "ArrowUp")) { e.preventDefault(); setActive((i) => (i + (e.key === "ArrowDown" ? 1 : -1) + choices.length) % choices.length); }
          if (choices.length && e.key === "Enter") { e.preventDefault(); const item = choices[active] ?? choices[0]; if (item) insert(item); }
        }}><EditorContent editor={editor} /></div>
      {query && createPortal(<div id="reference-options" role="listbox" aria-label="参考素材" style={{ left: position.left, top: position.top, width: position.width, maxHeight: position.height }} className="fixed z-50 overflow-y-auto rounded-lg border bg-popover p-1 shadow-md">
        {choices.length ? choices.map((item, index) => <Button key={`${item.kind}-${item.id}`} id={`reference-option-${index}`} role="option" aria-selected={active === index} variant="ghost" className={`h-auto w-full justify-start gap-3 py-2 ${active === index ? "bg-accent text-accent-foreground" : ""}`}
          onMouseDown={(e) => e.preventDefault()} onMouseEnter={() => setActive(index)} onClick={() => insert(item)}>
          <ReferencePreview kind={item.kind} name={item.name} preview={item.preview} thumbnail={item.thumbnail} className="h-5 w-5 shrink-0 rounded-sm object-cover text-muted-foreground" />
          <span className="min-w-0 break-all text-left text-sm">@{item.name}</span>
        </Button>) : <p className="px-3 py-2 text-sm text-muted-foreground">{materials.length ? "没有匹配的素材" : "暂无已上传素材"}</p>}
      </div>, document.body)}
    </div>;
  },
);
