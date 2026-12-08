import { act, renderHook, waitFor } from "@testing-library/react";
import { expect, it, vi } from "vitest";

const state = vi.hoisted(() => ({ id: "existing-account", rows: new Map<string, { ai_label: boolean; ai_label_confirmed_at: string | null }>() }));
vi.mock("@/hooks/use-session", () => ({ useSession: () => ({ user: { id: state.id } }) }));
vi.mock("@/integrations/supabase/client", () => ({ supabase: {
  auth: { getSession: async () => ({ data: { session: { user: { id: state.id } } } }) },
  from: () => ({ select: () => ({ eq: (_: string, id: string) => ({ maybeSingle: async () => ({ data: state.rows.get(id), error: null }) }) }) }),
  rpc: async () => ({ error: null }),
} }));
import { useAiLabel, saveAiLabel } from "@/hooks/use-ai-label";

it("new account requires AI label confirmation even after another account confirmed in the same browser", async () => {
  state.rows.set("existing-account", { ai_label: false, ai_label_confirmed_at: "2026-11-19T00:00:00Z" });
  state.rows.set("new-account", { ai_label: true, ai_label_confirmed_at: null });
  const { result, rerender } = renderHook(() => useAiLabel());
  await waitFor(() => expect(result.current).toEqual({ enabled: false, confirmed: true }));
  state.id = "new-account";
  rerender();
  await waitFor(() => expect(result.current).toEqual({ enabled: true, confirmed: false }));
  await act(async () => saveAiLabel(true));
  expect(result.current).toEqual({ enabled: true, confirmed: true });
  state.id = "existing-account";
  rerender();
  await waitFor(() => expect(result.current).toEqual({ enabled: false, confirmed: true }));
});