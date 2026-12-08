import { QueryClient } from "@tanstack/react-query";
import { createRouter } from "@tanstack/react-router";
import { routeTree } from "./routeTree.gen";

export const getRouter = () => {
  const queryClient = new QueryClient();

  const router = createRouter({
    routeTree,
    context: { queryClient },
    scrollRestoration: true,
    defaultPreloadStaleTime: 0,
    defaultPreload: "intent",
    defaultPreloadDelay: 30,
    defaultPendingMs: 0,
    defaultPendingComponent: () => (
      <div className="flex min-h-[50vh] items-center justify-center text-sm text-muted-foreground">加载中…</div>
    ),
  });

  return router;
};
