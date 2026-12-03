import { useEffect, useRef } from "react";
import { t } from "../i18n";
import { useRouter } from "../router";
import { useWorlds } from "../services";
import { Button, Notice, Screen, Waiting } from "./controls";

/** Where an invite link lands: use the code, then go straight to the world. */
export function JoinScreen({ code }: { code: string }) {
  const navigate = useRouter((state) => state.navigate);
  const redeem = useWorlds((state) => state.redeem);
  const error = useWorlds((state) => state.error);
  const tried = useRef<string | null>(null);

  useEffect(() => {
    // Once per code, even when React runs effects twice in development.
    if (tried.current === code) return;
    tried.current = code;
    void redeem(code).then((worldId) => {
      if (worldId) navigate({ screen: "world", worldId }, { replace: true });
    });
  }, [code, redeem, navigate]);

  return (
    <Screen>
      {error ? (
        <>
          <Notice message={error} />
          <Button autoFocus className="mt-5 w-full" onClick={() => navigate({ screen: "worlds" })}>
            {t("ui.lobby.backToWorlds")}
          </Button>
        </>
      ) : (
        <Waiting message="ui.join.joining" />
      )}
    </Screen>
  );
}
