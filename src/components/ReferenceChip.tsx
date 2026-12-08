import { Node, mergeAttributes } from "@tiptap/core";
import { NodeViewWrapper, ReactNodeViewRenderer, type NodeViewProps } from "@tiptap/react";
import { X } from "lucide-react";
import { Button } from "@/components/ui/button";
import { ReferencePreview } from "@/components/ReferencePreview";

function ReferenceChip({ node, deleteNode }: NodeViewProps) {
  const { name, kind, preview, thumbnail } = node.attrs;
  return <NodeViewWrapper as="span" contentEditable={false} className="inline-flex max-w-full items-center gap-1 rounded-md border bg-muted px-1 align-middle text-sm leading-6" data-reference-chip="" data-reference-name={name}>
    <ReferencePreview kind={kind} name={name} preview={preview} thumbnail={thumbnail} className="h-4 w-4 shrink-0 rounded-sm object-cover text-muted-foreground" />
    <span className="min-w-0 break-all">@{name}</span>
    <Button type="button" variant="ghost" size="icon" title={`删除引用 ${name}`} aria-label={`删除引用 ${name}`} className="h-5 w-5 shrink-0 text-destructive hover:text-destructive" onMouseDown={(event) => event.preventDefault()} onClick={deleteNode}><X /></Button>
  </NodeViewWrapper>;
}

export const ReferenceNode = Node.create({
  name: "reference", group: "inline", inline: true, atom: true,
  addAttributes: () => ({ id: { default: "" }, name: { default: "" }, kind: { default: "image" }, preview: { default: "" }, thumbnail: { default: "" } }),
  parseHTML: () => [{ tag: "span[data-reference]" }],
  renderHTML: ({ HTMLAttributes }) => ["span", mergeAttributes(HTMLAttributes, { "data-reference": "" }), `@${HTMLAttributes['name'] ?? ""}`],
  renderText: ({ node }) => `@${node.attrs['name']}`,
  addNodeView: () => ReactNodeViewRenderer(ReferenceChip),
});