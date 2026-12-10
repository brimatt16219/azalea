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

const TABS: readonly BoardTab[] = ["requests", "orders", "projects", "jobs", "merit"];
/** The jobs open in v0.4; animals and the cafe come with their rows (6.7). */
const OPEN_JOBS = ["field", "machine", "fish", "workshop"] as const;
/** The cafe's two roles (v0.8, call 38). */
const CAFE_ROLES = ["server", "cook"] as const;

/**
 * The job board (11.1): each villager we know with their job, and a button
 * per kind that starts picking the site and then the chest in the world.
 */
function JobsTab() {
  const jobs = usePlay((state) => state.jobs);
  const friendship = usePlay((state) => state.friendship);
  const assignJob = usePlay((state) => state.assignJob);
  const endJob = usePlay((state) => state.endJob);
  const jobGive = usePlay((state) => state.jobGive);
  const inventory = usePlay((state) => state.inventory);
  const known = [...new Set([...Object.keys(friendship), ...jobs.map((job) => job.villager)])];
  const villagers = content.villagers.filter((def) => known.includes(def.id));
  if (villagers.length === 0) return <p className="mt-3 text-ink-2">{t("ui.board.noJobs")}</p>;
  return (
    <>
      <ul className="mt-3 flex flex-col gap-2">
        {villagers.map((def) => {
          const job = jobs.find((one) => one.villager === def.id);
          const likes = def.jobs ?? [];
          return (
            <li key={def.id} className="flex flex-wrap items-center gap-2">
              <span className="min-w-0 flex-1">
                <span className="font-bold">{nameOf(def.id).name}</span>{" "}
                <span className="text-sm text-ink-2">
                  {job
                    ? t(job.waiting ? `ui.board.job.waiting.${job.waiting}` : "ui.board.job.at", {
                        job: t(`ui.board.job.${job.kind}`),
                      })
                    : t("ui.board.job.none")}
                  {job &&
                    ` ${t("ui.job.level", { level: job.level })}, ${t("ui.job.steps", { steps: job.steps })}.`}
                  {job?.asks && ` ${t("ui.job.asks", { item: itemName(job.asks) })}`}
                  {likes.length > 0 &&
                    ` ${t("ui.board.job.likes", {
                      jobs: likes.map((kind) => t(`ui.board.job.${kind}`)).join(", "),
                    })}`}
                </span>
              </span>
              {OPEN_JOBS.map((kind) => (
                <Button
                  key={kind}
                  quiet
                  active={job?.kind === kind}
                  onClick={() => assignJob({ villager: def.id, kind })}
                >
                  {t(`ui.board.job.${kind}`)}
                </Button>
              ))}
              {CAFE_ROLES.map((role) => (
                <Button
                  key={role}
                  quiet
                  active={job?.kind === "cafe" && job.role === role}
                  onClick={() => assignJob({ villager: def.id, kind: "cafe", role })}
                >
                  {t(`ui.board.job.cafe.${role}`)}
                </Button>
              ))}
              {job?.asks && inventory.some((stack) => stack?.item === job.asks) && (
                <Button
                  onClick={() => {
                    const slot = inventory.findIndex((stack) => stack?.item === job.asks);
                    if (slot >= 0) jobGive(def.id, slot);
                  }}
                >
                  {t("ui.job.give", { item: itemName(job.asks) })}
                </Button>
              )}
              {job && (
                <Button quiet onClick={() => endJob(def.id)}>
                  {t("ui.board.job.end")}
                </Button>
              )}
            </li>
          );
        })}
      </ul>
      <p className="mt-2 text-sm text-ink-2">{t("ui.board.jobHint")}</p>
    </>
  );
}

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
  const placeProject = usePlay((state) => state.placeProject);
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
            {!state && (
              <div className="mt-1 flex justify-end">
                <Button onClick={() => placeProject(def.id)}>{t("ui.board.place")}</Button>
              </div>
            )}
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
      ) : panel.tab === "jobs" ? (
        <JobsTab />
      ) : panel.tab === "merit" ? (
        <MeritTab />
      ) : (
        <RequestsTab />
      )}
    </Sheet>
  );
}
