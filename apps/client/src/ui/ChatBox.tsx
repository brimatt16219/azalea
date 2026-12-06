import { balance } from "@azalea/content";
import { useState, type FormEvent } from "react";
import { t } from "../i18n";
import { usePlay } from "../services";
import { Button, TextField } from "./controls";
import { chatText } from "./chatLine";
import { Sheet } from "./Sheet";

/** Writing a chat line (7.6). Enter sends and goes back to the island. */
export function ChatBox() {
  const chat = usePlay((state) => state.chat);
  const say = usePlay((state) => state.say);
  const close = usePlay((state) => state.close);
  const [text, setText] = useState("");

  const send = (event: FormEvent) => {
    event.preventDefault();
    say(text);
    close();
  };

  return (
    <Sheet title={t("ui.hud.chat")} onClose={close}>
      <ul className="mt-3 flex max-h-[40dvh] flex-col gap-1 overflow-y-auto">
        {chat.slice(-12).map((line, i) => (
          <li key={`${line.ts}-${i}`} className={`break-words ${line.about ? "text-ink-2" : ""}`}>
            {chatText(line)}
          </li>
        ))}
      </ul>
      <form className="mt-3 flex gap-2" onSubmit={send}>
        <TextField
          autoFocus
          label={t("ui.chat.placeholder")}
          placeholder={t("ui.chat.placeholder")}
          maxLength={balance.chat.maxLength}
          value={text}
          onChange={setText}
        />
        <Button type="submit">{t("ui.chat.send")}</Button>
      </form>
    </Sheet>
  );
}
