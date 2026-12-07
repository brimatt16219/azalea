import { content, type StringKey } from "@azalea/content";
import { t } from "../i18n";
import { usePlay } from "../services";
import type { BoardTab } from "../stores/play";
import { looksProposed, orderGiven, projectNeeds } from "./board";
import { Button } from "./controls";
import { itemName } from "./ItemSlot";
import { MeritTab } from "./MeritTab";
import { Sheet } from "./Sheet";
import { Sprite } from "./sprites";
import { nameOf, requestText } from "./TalkScreen";

const TABS: readonly BoardTab[] = ["requests", "orders", "projects", "merit"];

/** The day's requests from every villager, open or done (5.4). */
function RequestsTab() {
  const requests = usePlay((state) => state.requests);
  if (requests.length === 0) return <p className="mt-3 text-ink-2">{t("ui.board.noRequests")}</p>;
  return (
    <>
      <ul className="mt-3 flex flex-col gap-2">
        {requests.map((request) => (
          <li
            key={`${request.villager}.${request.kind}.${JSON.stringify(request.ref)}`}
            className={`flex items-center gap-2 ${request.doneBy ? "text-ink-2" : ""}`}
          >
            {"item" in request.ref && <Sprite id={request.ref.item} scale={2} />}
            <span className="min-w-0 flex-1">
              <span className="font-bold">{nameOf(request.villager).name}</span>{" "}
              {requestText(request)}
            </span>
            {request.doneBy && <span>{t("ui.board.done")}</span>}
          </li>
        ))}
      </ul>
      <p className="mt-2 text-sm text-ink-2">{t("ui.board.requestHint")}</p>
    </>
  );
}

/** The orders, how far each is, and the held stack to give (5.4). */
function OrdersTab() {
  const orders = usePlay((state) => state.orders);
  const day = usePlay((state) => state.sky.day);
  const held = usePlay((state) => state.inventory[state.selected]);
  const fillOrder = usePlay((state) => state.fillOrder);
  if (orders.length === 0) return <p className="mt-3 text-ink-2">{t("ui.board.noOrders")}</p>;
  return (
    <>
      <ul className="mt-3 flex flex-col gap-2">
        {orders.map((order) => {
          const given = orderGiven(order);
          const fits = held?.item === order.item;
          return (
            <li key={order.id} className="flex flex-wrap items-center gap-2">
              <Sprite id={order.item} scale={2} />
              <span className="min-w-0 flex-1">
                <span className="font-bold">{itemName(order.item)}</span>{" "}
                {t("ui.board.orderProgress", { given, count: order.count })}{" "}
                <span className="text-sm text-ink-2">
                  {t("ui.board.daysLeft", { days: Math.max(0, order.lastDay - day + 1) })}
                </span>
              </span>
              {fits && <Button onClick={fillOrder}>{t("ui.board.give")}</Button>}
            </li>
          );
        })}
      </ul>
      <p className="mt-2 text-sm text-ink-2">{t("ui.board.orderHint")}</p>
    </>
  );
}

/** The projects: placed ones with what they still ask, and the ones proposed (5.6). */
function ProjectsTab() {
  const projects = usePlay((state) => state.projects);
  const flags = usePlay((state) => state.flags);
  const friendship = usePlay((state) => state.friendship);
  const met = Object.keys(friendship);
  const shown = content.projects.filter(
    (def) => projects[def.id] !== undefined || looksProposed(def, flags, met),
  );
  if (shown.length === 0) return <p className="mt-3 text-ink-2">{t("ui.board.noProjects")}</p>;
  return (
    <ul className="mt-3 flex flex-col gap-3">
      {shown.map((def) => {
        const state = projects[def.id];
        const status = !state
          ? "ui.board.proposed"
          : state.done
            ? "ui.board.opened"
            : state.full
              ? "ui.board.opensTomorrow"
              : "ui.board.building";
        return (
          <li key={def.id} className="px-frame bg-sky-4 px-3 py-2 [--frame:var(--color-wood-4)]">
            <p className="flex items-center gap-2">
              <Sprite id={def.icon} scale={2} />
              <span className="font-bold">{t(def.name as StringKey)}</span>
              <span className="text-sm text-ink-2">{t(status)}</span>
            </p>
            <p className="text-sm">{t(def.text as StringKey)}</p>
            {!state?.done && (
              <ul className="mt-1 grid grid-cols-1 gap-x-4 text-sm sm:grid-cols-2">
                {projectNeeds(def, state).map((line) => (
                  <li key={line.id} className={line.given >= line.need ? "text-ink-2" : ""}>
                    {t(line.fluid ? "ui.board.needFluid" : "ui.board.need", {
                      name: line.fluid
                        ? t(`fluid.${line.id.split(".")[1] ?? ""}.name` as StringKey)
                        : itemName(line.id),
                      given: Math.min(line.given, line.need),
                      need: line.need,
                    })}
                  </li>
                ))}
              </ul>
            )}
          </li>
        );
      })}
      <p className="text-sm text-ink-2">{t("ui.board.projectHint")}</p>
    </ul>
  );
}

/** The notice board (11.1): the town's to-do list on four tabs. */
export function BoardScreen() {
  const panel = usePlay((state) => state.panel);
  const open = usePlay((state) => state.open);
  const close = usePlay((state) => state.close);
  if (panel?.kind !== "board") return null;
  return (
    <Sheet title={t("te.notice_board.name")} onClose={close}>
      <div className="mt-3 flex flex-wrap gap-2">
        {TABS.map((tab) => (
          <Button
            key={tab}
            quiet
            active={panel.tab === tab}
            onClick={() => open({ ...panel, tab })}
          >
            {t(`ui.board.tab.${tab}`)}
          </Button>
        ))}
      </div>
      {panel.tab === "orders" ? (
        <OrdersTab />
      ) : panel.tab === "projects" ? (
        <ProjectsTab />
      ) : panel.tab === "merit" ? (
        <MeritTab />
      ) : (
        <RequestsTab />
      )}
    </Sheet>
  );
}
