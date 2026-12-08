type GraphNode = { id: string; x: number; y: number; type: "media" | "gen" };
type Edge = { from: string; to: string };

export function upstreamPosition(node: GraphNode) {
  return { x: node.x - 460, y: node.y };
}

/** Media remains a source; generation links follow left-to-right dependency order. */
export function directedCanvasEdge(a: GraphNode, b: GraphNode): Edge | null {
  if (a.id === b.id) return null;
  if (a.type === "gen" && b.type === "gen") {
    if (a.x === b.x) return null;
    return a.x < b.x ? { from: a.id, to: b.id } : { from: b.id, to: a.id };
  }
  return b.type === "gen" ? { from: a.id, to: b.id } : null;
}

export function pendingCanvasReferences(refs: { url: string }[]) {
  return refs.some((ref) => !ref.url);
}