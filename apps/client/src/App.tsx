import { useEffect } from "react";
import { startGamepadFocus } from "./input/gamepadFocus";
import { useRouter } from "./router";
import { SpriteGallery } from "./ui/SpriteGallery";
import { TitleScreen } from "./ui/TitleScreen";

export function App() {
  const route = useRouter((state) => state.route);
  const sync = useRouter((state) => state.sync);

  useEffect(() => {
    const onPopState = () => sync(window.location.pathname);
    window.addEventListener("popstate", onPopState);
    const stopGamepad = startGamepadFocus(() => window.history.back());
    return () => {
      window.removeEventListener("popstate", onPopState);
      stopGamepad();
    };
  }, [sync]);

  switch (route.screen) {
    case "sprites":
      return <SpriteGallery />;
    case "title":
      return <TitleScreen />;
  }
}
