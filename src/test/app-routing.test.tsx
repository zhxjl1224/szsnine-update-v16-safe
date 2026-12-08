import { QueryClient } from "@tanstack/react-query";
import { createRouter, rootRouteId } from "@tanstack/react-router";
import { describe, expect, it, vi } from "vitest";
import { Route as IndexRoute } from "@/routes/index";
import { supabase } from "@/integrations/supabase/client";

import { routeTree } from "@/routeTree.gen";

vi.mock("@/integrations/supabase/client", () => ({
  supabase: { auth: { getSession: vi.fn(), onAuthStateChange: vi.fn() } },
}));

// Match routes without running loaders or rendering: loaders may need a server or
// network the test run lacks, and jsdom never loads the stylesheets React waits on.
describe("App routing", () => {
  it.each([[false, "/auth"], [true, "/create"]] as const)(
    "opens the current entry for session=%s",
    async (signedIn, destination) => {
      vi.mocked(supabase.auth.getSession).mockResolvedValue({
        data: { session: signedIn ? { user: { id: "owner" } } : null }, error: null,
      } as Awaited<ReturnType<typeof supabase.auth.getSession>>);
      const beforeLoad = IndexRoute.options.beforeLoad;
      if (typeof beforeLoad !== "function") throw new Error("Missing entry redirect");
      await expect(beforeLoad({} as NonNullable<Parameters<typeof beforeLoad>[0]>)).rejects.toMatchObject({
        options: { to: destination, replace: true },
      });
    },
  );
  it("matches a page for / instead of falling back to not found", () => {
    const router = createRouter({ routeTree, context: { queryClient: new QueryClient() } });

    const matches = router.matchRoutes("/");

    expect(matches.at(-1)?.routeId).not.toBe(rootRouteId);
  });
});
