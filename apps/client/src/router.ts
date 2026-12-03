import { create } from "zustand";

/** Screens the app can show. Sign-in and world screens are added with the server. */
export type Route = { screen: "title" } | { screen: "sprites" };

/** Maps a URL path to a screen. Unknown paths go to the title screen, never to an error page. */
export function parseRoute(pathname: string): Route {
  const path = pathname.replace(/\/+$/, "") || "/";
  if (path === "/dev/sprites") return { screen: "sprites" };
  return { screen: "title" };
}

export function pathOf(route: Route): string {
  return route.screen === "sprites" ? "/dev/sprites" : "/";
}

interface RouterState {
  route: Route;
  navigate: (route: Route) => void;
  /** Called when the browser moves through history. */
  sync: (pathname: string) => void;
}

export const useRouter = create<RouterState>((set) => ({
  route: parseRoute(globalThis.location?.pathname ?? "/"),
  navigate: (route) => {
    globalThis.history?.pushState(null, "", pathOf(route));
    set({ route });
  },
  sync: (pathname) => set({ route: parseRoute(pathname) }),
}));
