import { isPlaceholderName } from "@azalea/protocol";
import { useState, type FormEvent } from "react";
import { t } from "../i18n";
import { useSession } from "../services";
import { Button, Notice, Screen, TextField } from "./controls";

/** Pick or change your name. Shown on first launch, and from the worlds screen. */
export function NameScreen({ onDone, onCancel }: { onDone?: () => void; onCancel?: () => void }) {
  const current = useSession((state) => state.me?.displayName ?? "");
  const busy = useSession((state) => state.busy);
  const error = useSession((state) => state.error);
  const saveName = useSession((state) => state.saveName);
  const [name, setName] = useState(isPlaceholderName(current) ? "" : current);

  const submit = (event: FormEvent) => {
    event.preventDefault();
    void saveName(name).then((saved) => {
      if (saved) onDone?.();
    });
  };

  return (
    <Screen>
      <form onSubmit={submit}>
        <h1 className="text-2xl font-extrabold">{t("ui.name.title")}</h1>
        <TextField
          className="mt-4"
          label={t("ui.name.placeholder")}
          placeholder={t("ui.name.placeholder")}
          value={name}
          maxLength={16}
          autoFocus
          autoCapitalize="words"
          onChange={setName}
        />
        <p className="mt-2 text-ink-2">{t("ui.name.hint")}</p>
        <Notice message={error} />
        <div className="mt-5 flex flex-wrap gap-3">
          <Button type="submit" disabled={busy} className="flex-1">
            {busy ? t("ui.common.loading") : t("ui.name.save")}
          </Button>
          {onCancel && (
            <Button quiet onClick={onCancel}>
              {t("ui.common.cancel")}
            </Button>
          )}
        </div>
      </form>
    </Screen>
  );
}
