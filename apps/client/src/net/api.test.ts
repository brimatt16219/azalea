import { describe, expect, test, vi } from "vitest";
import { createApi } from "./api";

const WORLD = {
  id: "00000000-0000-4000-8000-0000000000aa",
  name: "Petal Rock",
  role: "owner",
  blooms: 0,
  day: 1,
};

function reply(status: number, body: unknown): Response {
  return new Response(JSON.stringify(body), { status });
}

function setup(respond: () => Response | Promise<Response>, token: string | null = "access") {
  const fetchFn = vi.fn<typeof fetch>(() => Promise.resolve(respond()));
  const api = createApi({
    baseUrl: "https://server.test",
    getAccessToken: () => Promise.resolve(token),
    fetchFn,
  });
  return { api, fetchFn };
}

describe("api", () => {
  test("sends the access token and parses the reply", async () => {
    const { api, fetchFn } = setup(() => reply(200, { worlds: [WORLD] }));
    expect(await api.listWorlds()).toEqual({ ok: true, data: [WORLD] });
    const [url, init] = fetchFn.mock.calls[0] ?? [];
    expect(url).toBe("https://server.test/worlds");
    expect(new Headers(init?.headers).get("authorization")).toBe("Bearer access");
  });

  test("sends a JSON body when there is one", async () => {
    const { api, fetchFn } = setup(() => reply(200, { world: WORLD }));
    await api.createWorld("Petal Rock");
    const init = fetchFn.mock.calls[0]?.[1];
    expect(init?.method).toBe("POST");
    expect(init?.body).toBe(JSON.stringify({ name: "Petal Rock" }));
  });

  test("signed out: nothing is sent", async () => {
    const { api, fetchFn } = setup(() => reply(200, {}), null);
    expect(await api.me()).toEqual({ ok: false, error: "unauthorized" });
    expect(fetchFn).not.toHaveBeenCalled();
  });

  test("the server's error code comes through", async () => {
    const { api } = setup(() => reply(409, { error: "world_full" }));
    expect(await api.redeemInvite("ABCD2345")).toEqual({ ok: false, error: "world_full" });
  });

  test("an error the client does not know becomes a general one", async () => {
    const { api } = setup(() => reply(500, { error: "kaboom" }));
    expect(await api.me()).toEqual({ ok: false, error: "server_error" });
  });

  test("a reply in the wrong shape becomes an error, not a crash", async () => {
    const { api } = setup(() => reply(200, { worlds: [{ id: "nope" }] }));
    expect(await api.listWorlds()).toEqual({ ok: false, error: "server_error" });
  });

  test("no network, or a reply that is not JSON, reads as offline", async () => {
    const down = setup(() => {
      throw new TypeError("Failed to fetch");
    });
    expect(await down.api.me()).toEqual({ ok: false, error: "offline" });
    const html = setup(() => new Response("<html>502</html>", { status: 502 }));
    expect(await html.api.me()).toEqual({ ok: false, error: "offline" });
  });

  test("ids and codes are escaped in the path", async () => {
    const { api, fetchFn } = setup(() => reply(200, { worldId: WORLD.id }));
    await api.redeemInvite("AB/../CD");
    expect(fetchFn.mock.calls[0]?.[0]).toBe("https://server.test/invites/AB%2F..%2FCD/redeem");
  });
});
