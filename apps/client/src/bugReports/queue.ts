import { balance } from "@azalea/content";
import { BugReportRequestSchema, type BugReportRequest } from "@azalea/protocol";
import { z } from "zod";
import type { ApiResult } from "../net/api";

/** How a report went: sent now, kept to send later, refused for now, or refused for good. */
export type SendOutcome = "sent" | "queued" | "too_many" | "failed";

const KEY = "queue";
const Queue = z.array(BugReportRequestSchema);

/** The part of a key-value store the queue uses (the device's IndexedDB, or a map in tests). */
export interface ReportStore {
  get(key: string): Promise<unknown>;
  write(puts: readonly (readonly [string, unknown])[], deletes: readonly string[]): Promise<void>;
}

export interface BugQueueDeps {
  kv: ReportStore;
  send: (report: BugReportRequest) => Promise<ApiResult<{ id: string }>>;
  max?: number;
}

export interface BugQueue {
  /** Sends a report now, or keeps it on this device when the server cannot be reached. */
  submit(report: BugReportRequest): Promise<SendOutcome>;
  /** Sends what is waiting, oldest first, until one cannot go. Returns how many went. */
  flush(): Promise<number>;
  pending(): Promise<number>;
}

/**
 * Reports wait on the device while it is offline, signed out (an offline
 * world, D-209) or the server is down, and go once it can be reached
 * (issue 241, D-300). A report the server finds malformed is dropped, since
 * sending it again would never work. A device keeps a few at most.
 */
export function createBugQueue(deps: BugQueueDeps): BugQueue {
  const max = deps.max ?? balance.bugReports.queueMax;
  let flushing: Promise<number> | null = null;

  const load = async (): Promise<BugReportRequest[]> => {
    const parsed = Queue.safeParse(await deps.kv.get(KEY));
    return parsed.success ? parsed.data : [];
  };
  const save = (reports: BugReportRequest[]) => deps.kv.write([[KEY, reports]], []);

  const flushNow = async (): Promise<number> => {
    let sent = 0;
    for (;;) {
      const [first, ...rest] = await load();
      if (!first) return sent;
      const result = await deps.send(first);
      if (!result.ok && result.error !== "bad_request") return sent;
      // Removed by what it is, in case another report was queued while this one went.
      const now = await load();
      const at = now.findIndex((report) => JSON.stringify(report) === JSON.stringify(first));
      await save(at < 0 ? rest : now.filter((_, i) => i !== at));
      if (result.ok) sent += 1;
    }
  };

  const queue: BugQueue = {
    async submit(report) {
      const result = await deps.send(report);
      if (result.ok) {
        void queue.flush().catch(() => undefined);
        return "sent";
      }
      switch (result.error) {
        case "too_many_reports":
        case "rate_limited":
          return "too_many";
        case "bad_request":
          return "failed";
        default: {
          // Offline, signed out or the server down: kept, the oldest going first when full.
          const waiting = await load();
          await save([...waiting, report].slice(-max));
          return "queued";
        }
      }
    },
    flush() {
      flushing ??= flushNow().finally(() => {
        flushing = null;
      });
      return flushing;
    },
    async pending() {
      return (await load()).length;
    },
  };
  return queue;
}
