import { t } from "../i18n";
import { useRouter } from "../router";
import { config, useSession } from "../services";
import { Button, Notice, Screen } from "./controls";

/** The first thing a visitor sees: the name of the game and a way in. */
export function TitleScreen() {
  const busy = useSession((state) => state.busy);
  const error = useSession((state) => state.error);
  const playAsGuest = useSession((state) => state.playAsGuest);
  const signInWithGoogle = useSession((state) => state.signInWithGoogle);
  const navigate = useRouter((state) => state.navigate);

  return (
    <Screen>
      <div className="text-center">
        <h1 className="text-5xl font-bold tracking-tight text-petal-2">{t("app.name")}</h1>
        <p className="mt-2 text-lg">{t("app.tagline")}</p>
        <div className="mt-6 flex flex-col gap-3">
          <Button autoFocus disabled={busy} onClick={() => void playAsGuest()}>
            {busy ? t("ui.common.loading") : t("ui.welcome.playAsGuest")}
          </Button>
          {config.googleSignIn && (
            <Button quiet disabled={busy} onClick={() => void signInWithGoogle()}>
              {t("ui.welcome.signInGoogle")}
            </Button>
          )}
          <Button quiet onClick={() => navigate({ screen: "local" })}>
            {t("ui.local.play")}
          </Button>
        </div>
        <p className="mt-4 text-ink-2">{t("ui.welcome.guestNote")}</p>
        <Notice message={error} />
      </div>
    </Screen>
  );
}
