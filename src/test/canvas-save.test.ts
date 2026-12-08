import "fake-indexeddb/auto";
import { expect, it } from "vitest";
import { getProject, saveProject, deleteProject, type CanvasProject } from "@/lib/canvas-projects";

it("returns only after the canvas project commits and reads back the saved content", async () => {
  const project: CanvasProject = { id: "commit-test", name: "画布测试", updatedAt: 123,
    nodes: [{ id: "node", type: "gen", kind: "image", x: 10, y: 20 }], edges: [], outputs: {}, view: { x: 5, y: 6, scale: 1.5 } };
  await saveProject(project);
  expect(await getProject(project.id)).toEqual(project);
  await deleteProject(project.id);
  expect(await getProject(project.id)).toBeUndefined();
});

it("keeps reference edges when a generated result is saved and reopened", async () => {
  const project: CanvasProject = { id: "edges-result-test", name: "连线测试", updatedAt: 123,
    nodes: [{ id: "ref", type: "media", kind: "image", x: 10, y: 20, name: "参考图", url: "/reference.png" }, { id: "gen", type: "gen", kind: "video", x: 300, y: 20 }],
    edges: [{ from: "ref", to: "gen" }], outputs: {}, view: { x: 0, y: 0, scale: 1 } };
  await saveProject(project);
  await saveProject({ ...project, outputs: { gen: { kind: "video", url: "/video.mp4", taskId: "video-task" } } });
  const saved = await getProject(project.id);
  expect(saved?.edges).toEqual([{ from: "ref", to: "gen" }]);
  expect(saved?.outputs["gen"]?.taskId).toBe("video-task");
  await deleteProject(project.id);
});

it.each(["image", "video"] as const)("preserves editable %s drafts and edges while replacing only the current output", async (kind) => {
  const project: CanvasProject = { id: `edit-${kind}`, name: "再次编辑", updatedAt: 123,
    nodes: [{ id: "gen", type: "gen", kind, x: 100, y: 100, init: { prompt: "原描述", taskId: "old-task" } }],
    edges: [{ from: "reference", to: "gen" }], outputs: { gen: { kind, url: "/old-result", taskId: "old-task" } }, view: { x: 0, y: 0, scale: 1 } };
  await saveProject(project);
  await saveProject({ ...project, nodes: [{ id: "gen", type: "gen", kind, x: 100, y: 100, init: { prompt: "微调描述", taskId: "new-task" } }], outputs: { gen: { kind, url: "/new-result", taskId: "new-task" } } });
  const reopened = await getProject(project.id);
  expect(reopened?.nodes[0]).toMatchObject({ init: { prompt: "微调描述", taskId: "new-task" } });
  expect(reopened?.outputs["gen"]).toEqual({ kind, url: "/new-result", taskId: "new-task" });
  expect(reopened?.edges).toEqual([{ from: "reference", to: "gen" }]);
  await deleteProject(project.id);
});