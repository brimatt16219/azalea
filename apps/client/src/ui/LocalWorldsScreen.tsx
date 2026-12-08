import { useEffect, useState, type FormEvent } from "react";
import { t } from "../i18n";
import { useRouter } from "../router";
import { useLocalWorlds, useSession } from "../services";
import { Button, Notice, Screen, TextField, Waiting } from "./controls";
import { worldProgress } from "./worldProgress";

/**
 * Worlds on this device that play with no network (call 47): open one, start
 * one, or send one up to become an online world (call 46).
 */
export function LocalWorldsScreen() {
  const navigate = useRouter((state) => state.navigate);
  const signedIn = useSession((state) => state.status === "ready");
  const playAsGuest = useSession((state) => state.playAsGuest);
  const worlds = useLocalWorlds((state) => state.worlds);
  const busy = useLocalWorlds((state) => state.busy);
  const error = useLocalWorlds((state) => state.error);
  const load = useLocalWorlds((state) => state.load);
  const create = useLocalWorlds((state) => state.create);
  const upload = useLocalWorlds((state) => state.upload);
  const clearError = useLocalWorlds((state) => state.clearError);
  const [worldName, setWorldName] = useState("");

  useEffect(() => {
    void load();
    return clearError;
  }, [load, clearError]);

  const open = (worldId: string | null) => {
    if (worldId) navigate({ screen: "localWorld", worldId });
  };
  const onCreate = (event: FormEvent) => {
    event.preventDefault();
    void create(worldName).then(open);
  };
  const onUpload = async (worldId: string) => {
    // Upload needs an account; a guest is fine.
    if (!signedIn) await playAsGuest();
    const online = await upload(worldId);
    if (online) navigate({ screen: "world", worldId: online });
  };

  return (
    <Screen>
      <h1 className="text-2xl font-bold">{t("ui.local.title")}</h1>
      <p className="mt-1 text-ink-2">{t("ui.local.hint")}</p>
      {worlds === null && (
        <div className="mt-3">
          <Waiting />
        </div>
      )}
      {worlds?.length === 0 && <p className="mt-3">{t("ui.local.empty")}</p>}
      {worlds && worlds.length > 0 && (
        <ul className="mt-3 flex flex-col gap-3">
          {worlds.map((world) => (
            <li key={world.id} className="flex flex-wrap gap-2">
              <Button className="flex-1 basis-48 text-left" onClick={() => open(world.id)}>
                {world.name}
                <span className="block text-sm font-normal text-ink-2">{worldProgress(world)}</span>
              </Button>
              {world.uploadedAs ? (
                <Button
                  quiet
                  className="basis-32"
                  onClick={() => navigate({ screen: "world", worldId: world.uploadedAs ?? "" })}
                >
                  {t("ui.local.online")}
                </Button>
              ) : (
                <Button
                  quiet
                  className="basis-32"
                  disabled={busy}
                  onClick={() => void onUpload(world.id)}
                >
                  {busy ? t("ui.common.loading") : t("ui.local.upload")}
                </Button>
              )}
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
        <Button type="submit" className="flex-1 basis-40">
          {t("ui.local.create")}
        </Button>
      </form>

      <Button
        quiet
        className="mt-5 w-full"
        onClick={() => navigate({ screen: signedIn ? "worlds" : "title" })}
      >
        {t("ui.local.back")}
      </Button>
    </Screen>
  );
}
