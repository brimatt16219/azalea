import { balance, type StringKey } from "@azalea/content";
import { BugCategorySchema, type BugCategory } from "@azalea/protocol";
import { useEffect, useRef, useState, type FormEvent } from "react";
import { t } from "../i18n";
import { captureBugShot, pendingBugReports, sendBugReport } from "../services";
import { Button, Notice, Screen } from "./controls";

type Status = "editing" | "sending" | "sent" | "queued";

/**
 * Report a bug (issue 241, D-300), from the world menu or the title screen.
 * A text, a category and, in a world, a screenshot of the island as it was
 * when the screen opened. Everything is a button or a text box, so it works
 * with a mouse, a finger and a gamepad's focus; Esc goes back.
 */
export function BugReportScreen({
  world,
  onClose,
}: {
  /** The world it is written in, or null on the title screen. */
  world: { id: string; local: boolean } | null;
  onClose: () => void;
}) {
  const [text, setText] = useState("");
  const [category, setCategory] = useState<BugCategory>("other");
  const [shot, setShot] = useState<string | null>(null);
  const [withShot, setWithShot] = useState(true);
  const [status, setStatus] = useState<Status>("editing");
  const [error, setError] = useState<StringKey | null>(null);
  const [waiting, setWaiting] = useState(0);
  // Once per screen: the parent hands a fresh world object on every render.
  const inWorld = world !== null;
  const cancelRef = useRef<HTMLButtonElement>(null);

  useEffect(() => {
    let live = true;
    // Taken now, so it shows the island as it was, not this screen.
    if (inWorld) {
      void captureBugShot().then((png) => {
        if (live) setShot(png);
      });
    }
    void pendingBugReports().then((count) => {
      if (live) setWaiting(count);
    });
    return () => {
      live = false;
    };
  }, [inWorld]);

  useEffect(() => {
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.code !== "Escape") return;
      event.preventDefault();
      // Esc in the text box only steps out to Cancel, so a half-written report is not lost.
      if (event.target instanceof HTMLTextAreaElement) cancelRef.current?.focus();
      else onClose();
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [onClose]);

  const submit = async (event: FormEvent) => {
    event.preventDefault();
    if (!text.trim() || status === "sending") return;
    setStatus("sending");
    setError(null);
    const outcome = await sendBugReport(text, category, world, withShot ? shot : null);
    if (outcome === "sent" || outcome === "queued") {
      setStatus(outcome);
      return;
    }
    setStatus("editing");
    setError(outcome === "too_many" ? "error.bug.tooMany" : "error.generic");
  };

  if (status === "sent" || status === "queued") {
    return (
      <Screen>
        <h1 className="text-2xl font-bold">{t("ui.bug.title")}</h1>
        <p role="status" className="mt-4 text-lg">
          {t(status === "sent" ? "ui.bug.thanks" : "ui.bug.queued")}
        </p>
        <Button autoFocus className="mt-5 w-full" onClick={onClose}>
          {t("ui.bug.done")}
        </Button>
      </Screen>
    );
  }

  return (
    <Screen>
      <form onSubmit={(event) => void submit(event)}>
        <h1 className="text-2xl font-bold">{t("ui.bug.title")}</h1>
        <p className="mt-2 text-ink-2">{t("ui.bug.hint")}</p>

        <textarea
          aria-label={t("ui.bug.text")}
          placeholder={t("ui.bug.text")}
          value={text}
          maxLength={balance.bugReports.textMax}
          rows={5}
          autoFocus
          onChange={(event) => setText(event.target.value)}
          className="px-frame px-focus mt-4 w-full min-w-0 resize-none bg-sky-4 px-3 py-2 text-base text-ink-1 placeholder:text-ink-3"
        />
        <p className="text-right text-sm text-ink-3">
          {t("ui.bug.count", { count: text.length, max: balance.bugReports.textMax })}
        </p>

        <h2 className="mt-3 text-lg font-bold">{t("ui.bug.category")}</h2>
        <div className="mt-2 flex flex-wrap gap-2">
          {BugCategorySchema.options.map((each) => (
            <Button key={each} quiet active={category === each} onClick={() => setCategory(each)}>
              {t(`ui.bug.category.${each}`)}
            </Button>
          ))}
        </div>

        {shot && (
          <>
            <h2 className="mt-4 text-lg font-bold">{t("ui.bug.screenshot")}</h2>
            <img
              src={`data:image/png;base64,${shot}`}
              alt={t("ui.bug.screenshot.alt")}
              className={`px-frame mt-2 w-full [image-rendering:pixelated] ${withShot ? "" : "opacity-40"}`}
            />
            <div className="mt-2 flex gap-2">
              {([true, false] as const).map((on) => (
                <Button
                  key={String(on)}
                  quiet
                  active={withShot === on}
                  className="flex-1"
                  onClick={() => setWithShot(on)}
                >
                  {t(on ? "ui.bug.screenshot.on" : "ui.bug.screenshot.off")}
                </Button>
              ))}
            </div>
          </>
        )}

        <p className="mt-4 text-sm text-ink-2">{t("ui.bug.private")}</p>
        {waiting > 0 && (
          <p className="mt-1 text-sm text-ink-2">{t("ui.bug.waiting", { count: waiting })}</p>
        )}
        <Notice message={error} />

        <div className="mt-5 flex flex-wrap gap-3">
          <Button type="submit" className="flex-1" disabled={!text.trim() || status === "sending"}>
            {status === "sending" ? t("ui.bug.sending") : t("ui.bug.send")}
          </Button>
          <Button ref={cancelRef} quiet onClick={onClose}>
            {t("ui.common.cancel")}
          </Button>
        </div>
      </form>
    </Screen>
  );
}
