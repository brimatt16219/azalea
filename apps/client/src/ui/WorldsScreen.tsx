import type { WorldSummary } from "@azalea/protocol";
import { useEffect, useState, type FormEvent } from "react";
import { t } from "../i18n";
import { useRouter } from "../router";
import { useSession, useWorlds } from "../services";
import { Button, Notice, Screen, TextField, Waiting } from "./controls";

/** Your worlds, with a way to start one and a way to join a friend's. */
export function WorldsScreen() {
  const navigate = useRouter((state) => state.navigate);
  const name = useSession((state) => state.me?.displayName ?? "");
  const worlds = useWorlds((state) => state.worlds);
  const busy = useWorlds((state) => state.busy);
  const error = useWorlds((state) => state.error);
  const load = useWorlds((state) => state.load);
  const create = useWorlds((state) => state.create);
  const redeem = useWorlds((state) => state.redeem);
  const clearError = useWorlds((state) => state.clearError);
  const [worldName, setWorldName] = useState("");
  const [code, setCode] = useState("");

  useEffect(() => {
    void load();
    return clearError;
  }, [load, clearError]);

  const open = (worldId: string | null) => {
    if (worldId) navigate({ screen: "world", worldId });
  };
  const onCreate = (event: FormEvent) => {
    event.preventDefault();
    void create(worldName).then(open);
  };
  const onJoin = (event: FormEvent) => {
    event.preventDefault();
    void redeem(code).then(open);
  };

  return (
    <Screen>
      <div className="flex flex-wrap items-center justify-between gap-2">
        <p className="text-ink-2">{t("ui.worlds.playingAs", { name })}</p>
        <Button quiet onClick={() => navigate({ screen: "name" })}>
          {t("ui.worlds.changeName")}
        </Button>
      </div>

      <h1 className="mt-4 text-2xl font-bold">{t("ui.worlds.title")}</h1>
      {worlds === null && !error && (
        <div className="mt-3">
          <Waiting />
        </div>
      )}
      {worlds?.length === 0 && <p className="mt-3">{t("ui.worlds.empty")}</p>}
      {worlds && worlds.length > 0 && (
        <ul className="mt-3 flex flex-col gap-3">
          {worlds.map((world) => (
            <li key={world.id}>
              <Button className="w-full text-left" onClick={() => open(world.id)}>
                {world.name}
                {world.role === "owner" && (
                  <span className="ml-2 font-normal text-ink-2">({t("ui.worlds.yours")})</span>
                )}
                <span className="block text-sm font-normal text-ink-2">{worldProgress(world)}</span>
              </Button>
            </li>
          ))}
        </ul>
      )}

      <Notice message={error} />

      <form onSubmit={onCreate} className="mt-6 flex flex-wrap gap-3">
        <TextField
          className="flex-1 basis-40"
          label={t("ui.worlds.namePlaceholder")}
          placeholder={t("ui.worlds.namePlaceholder")}
          value={worldName}
          maxLength={32}
          autoCapitalize="words"
          onChange={setWorldName}
        />
        <Button type="submit" disabled={busy} className="flex-1 basis-40">
          {t("ui.worlds.create")}
        </Button>
      </form>

      <form onSubmit={onJoin} className="mt-3 flex flex-wrap gap-3">
        <TextField
          className="flex-1 basis-40 uppercase placeholder:normal-case"
          label={t("ui.worlds.codePlaceholder")}
          placeholder={t("ui.worlds.codePlaceholder")}
          value={code}
          maxLength={12}
          autoCapitalize="characters"
          onChange={setCode}
        />
        <Button type="submit" quiet disabled={busy} className="flex-1 basis-40">
          {t("ui.worlds.join")}
        </Button>
      </form>
    </Screen>
  );
}

/** How far a world has come: its day and the Azalea's petals, as "Day 12, 1 petal open". */
export function worldProgress({ blooms, day }: Pick<WorldSummary, "blooms" | "day">): string {
  const petals =
    blooms === 0
      ? t("ui.worlds.bud")
      : blooms === 1
        ? t("ui.worlds.onePetal")
        : blooms >= 5
          ? t("ui.worlds.fullBloom")
          : t("ui.worlds.petals", { petals: blooms });
  return t("ui.worlds.progress", { day, petals });
}
