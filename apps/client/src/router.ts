import { create } from "zustand";

/** Screens the app can show. */
export type Route =
  | { screen: "title" }
  | { screen: "worlds" }
  | { screen: "name" }
  | { screen: "world"; worldId: string }
  /** Offline worlds on this device (call 47), and one of them. */
  | { screen: "local" }
  | { screen: "localWorld"; worldId: string }
  | { screen: "join"; code: string }
  | { screen: "sprites" }
  | { screen: "terrain" }
  /** The terrain with a fight that never ends, for the draw-call check (v0.9 test 371). */
  | { screen: "fight" };

/** Maps a URL path to a screen. Unknown paths go to the title screen, never to an error page. */
export function parseRoute(pathname: string): Route {
  const path = pathname.replace(/\/+$/, "") || "/";
  if (path === "/dev/sprites") return { screen: "sprites" };
  if (path === "/dev/terrain") return { screen: "terrain" };
  if (path === "/dev/fight") return { screen: "fight" };
  if (path === "/worlds") return { screen: "worlds" };
  if (path === "/name") return { screen: "name" };
  if (path === "/local") return { screen: "local" };
  const local = /^\/local\/([0-9a-fA-F-]{36})$/.exec(path);
  if (local?.[1]) return { screen: "localWorld", worldId: local[1].toLowerCase() };
  const world = /^\/world\/([0-9a-fA-F-]{36})$/.exec(path);
  if (world?.[1]) return { screen: "world", worldId: world[1].toLowerCase() };
  // Invite links. The server decides whether the code is any good.
  const join = /^\/join\/([A-Za-z0-9]{1,12})$/.exec(path);
  if (join?.[1]) return { screen: "join", code: join[1].toUpperCase() };
  return { screen: "title" };
}

export function pathOf(route: Route): string {
  switch (route.screen) {
    case "title":
      return "/";
    case "worlds":
      return "/worlds";
    case "name":
      return "/name";
    case "world":
      return `/world/${route.worldId}`;
    case "local":
      return "/local";
    case "localWorld":
      return `/local/${route.worldId}`;
    case "join":
      return `/join/${route.code}`;
    case "sprites":
      return "/dev/sprites";
    case "terrain":
      return "/dev/terrain";
    case "fight":
      return "/dev/fight";
  }
}

interface RouterState {
  route: Route;
  /** `replace` swaps the current history entry, for redirects the Back button should skip. */
  navigate: (route: Route, options?: { replace?: boolean }) => void;
  /** Called when the browser moves through history. */
  sync: (pathname: string) => void;
}

export const useRouter = create<RouterState>((set) => ({
  route: parseRoute(globalThis.location?.pathname ?? "/"),
  navigate: (route, options) => {
    if (options?.replace) globalThis.history?.replaceState(null, "", pathOf(route));
    else globalThis.history?.pushState(null, "", pathOf(route));
    set({ route });
  },
  sync: (pathname) => set({ route: parseRoute(pathname) }),
}));
