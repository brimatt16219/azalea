import { balance } from "@azalea/content";
import { useState } from "react";
import { t } from "../i18n";
import { usePlay } from "../services";
import { Button, TextField } from "./controls";
import { Sheet } from "./Sheet";

/** The letters a code may hold (no 0, O, 1 or I), as the host draws them (6.7). */
const CODE = /^[A-HJ-NP-Z2-9]{8}$/;

/**
 * Our blueprints, a friend's code and the island's ghosts (v0.6, 11.1). Place
 * puts a blueprint in hand: the next tap on the ground in build mode sets its
 * middle there, turned the way build mode faces.
 */
export function BlueprintsScreen() {
  const close = usePlay((state) => state.close);
  const blueprints = usePlay((state) => state.blueprints);
  const ghosts = usePlay((state) => state.ghosts);
  const hold = usePlay((state) => state.holdBlueprint);
  const forget = usePlay((state) => state.forgetBlueprint);
  const removeGhost = usePlay((state) => state.removeGhost);
  const [code, setCode] = useState("");
  const typed = code.trim().toUpperCase();
  return (
    <Sheet title={t("ui.blueprint.title")} onClose={close}>
      <p className="mt-2 text-sm text-ink-2">{t("ui.blueprint.about")}</p>
      <h3 className="mt-3">{t("ui.blueprint.mine")}</h3>
      {blueprints.length === 0 && <p className="text-sm text-ink-2">{t("ui.blueprint.none")}</p>}
      <ul className="mt-1 flex flex-col gap-1" data-testid="blueprint-list">
        {blueprints.map((one) => (
          <li key={one.code} className="flex flex-wrap items-center gap-2">
            <span className="grow">
              {one.name} <span className="text-ink-2 select-all">{one.code}</span>
            </span>
            <Button onClick={() => hold(one)}>{t("ui.blueprint.place")}</Button>
            <Button quiet onClick={() => forget(one.code)}>
              {t("ui.blueprint.forget")}
            </Button>
          </li>
        ))}
      </ul>
      <div className="mt-3 flex flex-wrap items-end gap-2">
        <div className="grow">
          <TextField
            label={t("ui.blueprint.enterCode")}
            placeholder="ABCD2345"
            value={code}
            maxLength={8}
            onChange={setCode}
          />
        </div>
        <Button disabled={!CODE.test(typed)} onClick={() => hold({ code: typed, name: typed })}>
          {t("ui.blueprint.load")}
        </Button>
      </div>
      <h3 className="mt-3">{t("ui.blueprint.ghosts")}</h3>
      {ghosts.length === 0 && <p className="text-sm text-ink-2">{t("ui.blueprint.noGhosts")}</p>}
      <ul className="mt-1 flex flex-col gap-1" data-testid="ghost-list">
        {ghosts.map((ghost) => (
          <li key={ghost.id} className="flex flex-wrap items-center gap-2">
            <span className="grow">
              {ghost.name}{" "}
              <span className="text-ink-2">
                {ghost.filled
                  ? t("ui.blueprint.filled")
                  : t("ui.blueprint.missing", { count: ghost.missing.length })}
              </span>
            </span>
            <Button quiet onClick={() => removeGhost(ghost.id)}>
              {t("ui.blueprint.remove")}
            </Button>
          </li>
        ))}
      </ul>
    </Sheet>
  );
}

/** A box picked with the blueprint tool: how many layers up, and its name (11.1). */
export function BlueprintSaveScreen() {
  const panel = usePlay((state) => state.panel);
  const close = usePlay((state) => state.close);
  const save = usePlay((state) => state.saveBlueprint);
  const [height, setHeight] = useState(2);
  const [name, setName] = useState("");
  if (panel?.kind !== "blueprintSave") return null;
  const { from, to } = panel;
  const w = Math.abs(to.x - from.x) + 1;
  const d = Math.abs(to.y - from.y) + 1;
  const most = balance.blueprints.size[2];
  return (
    <Sheet title={t("ui.blueprint.save")} onClose={close}>
      <p className="mt-2 text-sm text-ink-2">{t("ui.blueprint.saveAbout", { w, d })}</p>
      <div className="mt-2 flex items-center gap-2">
        <span>{t("ui.blueprint.height")}</span>
        <Button quiet disabled={height <= 1} onClick={() => setHeight(height - 1)}>
          -
        </Button>
        <span data-testid="blueprint-height" className="w-6 text-center">
          {height}
        </span>
        <Button quiet disabled={height >= most} onClick={() => setHeight(height + 1)}>
          +
        </Button>
      </div>
      <div className="mt-3">
        <TextField
          label={t("ui.blueprint.name")}
          value={name}
          maxLength={balance.blueprints.nameLength}
          onChange={setName}
        />
      </div>
      <div className="mt-3 flex gap-2">
        <Button disabled={name.trim() === ""} onClick={() => save(height, name.trim())}>
          {t("ui.blueprint.save")}
        </Button>
        <Button quiet onClick={close}>
          {t("ui.rails.cancel")}
        </Button>
      </div>
    </Sheet>
  );
}
