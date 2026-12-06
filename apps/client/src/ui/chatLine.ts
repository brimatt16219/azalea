import type { ChatLine } from "@azalea/protocol";
import { t } from "../i18n";

/** A chat line as the log shows it: what was said, or who came or went. */
export function chatText(line: ChatLine): string {
  const name = line.from.name;
  if (line.about === "join") return t("ui.chat.joined", { name });
  if (line.about === "leave") return t("ui.chat.left", { name });
  return t("ui.chat.says", { name, text: line.text });
}
