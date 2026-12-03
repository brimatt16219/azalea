import { t } from "../i18n";
import { useRouter } from "../router";
import { Button, Panel } from "./controls";

/** The first thing a visitor sees. Sign-in and world buttons arrive with the server. */
export function TitleScreen() {
  const navigate = useRouter((state) => state.navigate);
  return (
    <main className="flex min-h-dvh items-center justify-center p-4">
      <Panel className="w-full max-w-sm text-center">
        <h1 className="text-5xl font-extrabold tracking-tight text-petal-2">{t("app.name")}</h1>
        <p className="mt-2 text-lg">{t("app.tagline")}</p>
        <p className="mt-6 text-ink-2">{t("ui.title.wakingUp")}</p>
        <div className="mt-6">
          <Button onClick={() => navigate({ screen: "sprites" })}>
            {t("ui.dev.sprites.open")}
          </Button>
        </div>
      </Panel>
    </main>
  );
}
