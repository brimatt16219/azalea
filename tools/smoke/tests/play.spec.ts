import { en } from "@azalea/content";
import { expect, test, type Page } from "@playwright/test";
import {
  blockAt,
  guest,
  inviteLink,
  signInAndName,
  startWorld,
  freeTop,
  topFaceOnScreen,
  walkUntil,
} from "./helpers";

const LOG = "block.heartwood_log";
const PLANKS = "block.heartwood_planks";
const logName = en["item.heartwood_log.name"];
const planksName = en["item.heartwood_planks.name"];
/** The lowest log of the first tree, and the grass next to where a player ends up. */
const TRUNK = [2, 1, 9] as const;

const slot = (page: Page, text: string) =>
  page.getByRole("group", { name: en["ui.hud.hotbar"] }).getByRole("button", { name: text });

const ready = (page: Page) =>
  expect.poll(() => blockAt(page, ...TRUNK), { timeout: 20_000 }).toBe(LOG);

/** Real touch events, one finger. */
async function finger(page: Page) {
  const cdp = await page.context().newCDPSession(page);
  const send = (
    type: "touchStart" | "touchMove" | "touchEnd",
    points: { x: number; y: number }[],
  ) =>
    cdp.send("Input.dispatchTouchEvent", {
      type,
      touchPoints: points.map((point) => ({ ...point, id: 1 })),
    });
  return {
    down: (x: number, y: number) => send("touchStart", [{ x, y }]),
    move: (x: number, y: number) => send("touchMove", [{ x, y }]),
    up: () => send("touchEnd", []),
    /** Down and away in one go, as a thumb does: a finger that rests first is a long press. */
    drag: (x: number, y: number, toX: number, toY: number) =>
      Promise.all([send("touchStart", [{ x, y }]), send("touchMove", [{ x: toX, y: toY }])]),
    /** A short push of the stick, then the thumb comes up. */
    nudge: async (page: Page, x: number, y: number, toX: number, toY: number) => {
      await Promise.all([send("touchStart", [{ x, y }]), send("touchMove", [{ x: toX, y: toY }])]);
      await page.waitForTimeout(40);
      await send("touchEnd", []);
      // A slow browser is still moving for a few frames: let it settle before looking.
      await page.waitForTimeout(250);
    },
  };
}

test("39: break, craft, place and chat, on a phone and on a desktop", async ({ browser }) => {
  const ada = await guest(browser, "Ada", { width: 360, height: 640 }, { hasTouch: true });
  const ben = await guest(browser, "Ben", { width: 1920, height: 1080 });

  await startWorld(ada.page, ada.name, "Plank Rock");
  await ready(ada.page);
  await ben.page.goto(await inviteLink(ada.page));
  await signInAndName(ben.page, ben.name);
  await ready(ben.page);

  // Ada rests a finger on the trunk until it gives. At zoom 2 it is 64 pixels above the middle.
  const touch = await finger(ada.page);
  await touch.down(180, 320 - 64);
  await expect.poll(() => blockAt(ada.page, ...TRUNK), { timeout: 20_000 }).toBe("air");
  await touch.up();
  // Ben sees the log vanish.
  await expect.poll(() => blockAt(ben.page, ...TRUNK)).toBe("air");

  // She walks around the bud to the log with the stick under her thumb. It comes to her.
  await walkUntil(ada.page, "x", "under", 1.7, () => touch.nudge(ada.page, 70, 380, 30, 380));
  await walkUntil(ada.page, "y", "under", 2.6, () => touch.nudge(ada.page, 70, 380, 70, 340));
  // Past the bud, a step back toward the log, so a slow browser that went too far is in reach
  // (the magnet pulls from 2 tiles). The trunk above it stops anyone going further in row 1.
  await walkUntil(ada.page, "x", "over", 1.3, () => touch.nudge(ada.page, 70, 380, 110, 380));
  await expect(slot(ada.page, logName)).toBeVisible();

  // Planks by hand, from the bag.
  await ada.page.getByRole("button", { name: en["ui.hud.bag"], exact: true }).tap();
  await ada.page.getByRole("button", { name: new RegExp(`^Make 1 ${planksName}`) }).tap();
  await expect(
    ada.page.getByRole("button", { name: new RegExp(`^Make 4 ${en["item.twig.name"]}`) }),
  ).toBeVisible();
  await ada.page.getByRole("button", { name: en["ui.hud.close"] }).tap();
  await expect(slot(ada.page, `4 ${planksName}`)).toBeVisible();

  // A tap on the grass puts one down.
  await slot(ada.page, planksName).tap();
  const [px, py] = await freeTop(ada.page, [
    [3, 2],
    [3, 3],
    [2, 2],
    [3, 1],
  ]);
  const spot = await topFaceOnScreen(ada.page, 2, px, py);
  await ada.page.touchscreen.tap(spot.x, spot.y);
  await expect.poll(() => blockAt(ada.page, px, py, 9)).toBe(PLANKS);
  await expect.poll(() => blockAt(ben.page, px, py, 9)).toBe(PLANKS);
  await expect(slot(ada.page, `3 ${planksName}`)).toBeVisible();

  // Ben holds the mouse on a corner of the grass until it gives. Ada sees the gap.
  const corner = await topFaceOnScreen(ben.page, 6, 4, 4);
  await ben.page.mouse.move(corner.x, corner.y);
  await ben.page.mouse.down();
  await expect.poll(() => blockAt(ben.page, 4, 4, 8), { timeout: 20_000 }).toBe("air");
  await ben.page.mouse.up();
  await expect.poll(() => blockAt(ada.page, 4, 4, 8)).toBe("air");

  // Ben says hello and Ada reads it.
  await ben.page.keyboard.press("Enter");
  await ben.page.getByRole("textbox", { name: en["ui.chat.placeholder"] }).fill("hello Ada");
  await ben.page.keyboard.press("Enter");
  await expect(ada.page.getByText("Ben: hello Ada")).toBeVisible();
  await expect(ben.page.getByText("Ben: hello Ada")).toBeVisible();

  // Both come back later and the plank is still there.
  await Promise.all([ada.page.reload(), ben.page.reload()]);
  await expect.poll(() => blockAt(ada.page, px, py, 9), { timeout: 20_000 }).toBe(PLANKS);
  await expect.poll(() => blockAt(ben.page, px, py, 9), { timeout: 20_000 }).toBe(PLANKS);
  await expect(slot(ada.page, `3 ${planksName}`)).toBeVisible();

  await ada.context.close();
  await ben.context.close();
});

/** A stand-in for a real pad: the test moves its sticks and buttons. */
interface FakePad {
  axes: number[];
  buttons: { pressed: boolean; value: number }[];
}
declare global {
  var __pad: FakePad;
}

const PAD = { a: 0, b: 1, y: 3, rt: 7 } as const;

test("40: the same break and place with a gamepad", async ({ browser }) => {
  const cy = await guest(browser, "Cy", { width: 1920, height: 1080 });
  await cy.page.addInitScript(() => {
    globalThis.__pad = {
      axes: [0, 0, 0, 0],
      buttons: Array.from({ length: 17 }, () => ({ pressed: false, value: 0 })),
    };
    const pad = {
      id: "test pad",
      index: 0,
      connected: true,
      mapping: "standard",
      ...globalThis.__pad,
    };
    Object.defineProperty(pad, "axes", { get: () => globalThis.__pad.axes });
    Object.defineProperty(pad, "buttons", { get: () => globalThis.__pad.buttons });
    Object.defineProperty(navigator, "getGamepads", { value: () => [pad] });
  });
  const stick = (x: number, y: number) =>
    cy.page.evaluate(([dx, dy]) => void (globalThis.__pad.axes = [dx, dy, 0, 0]), [x, y] as const);
  /** Pushes the left stick until we are past a line, and lets go in the same frame. */
  const walk = (dx: number, dy: number, axis: "x" | "y", limit: number) =>
    cy.page.evaluate(
      ([x, y, key, under]) =>
        new Promise<void>((resolve) => {
          globalThis.__pad.axes = [x, y, 0, 0];
          const look = () => {
            const me = globalThis.__azalea.self();
            if (me && me[key] < under) {
              globalThis.__pad.axes = [0, 0, 0, 0];
              resolve();
            } else setTimeout(look, 8);
          };
          look();
        }),
      [dx, dy, axis, limit] as const,
    );
  const button = (index: number, down: boolean) =>
    cy.page.evaluate(
      ([i, pressed]) => void (globalThis.__pad.buttons[i] = { pressed, value: pressed ? 1 : 0 }),
      [index, down] as const,
    );
  const press = async (index: number) => {
    await button(index, true);
    await cy.page.waitForTimeout(100);
    await button(index, false);
    await cy.page.waitForTimeout(100);
  };

  await startWorld(cy.page, cy.name, "Pad Rock");
  await ready(cy.page);

  // Left stick: around the bud, up beside the trunk, then a nudge to face it.
  await walk(-1, 0, "x", 1.6);
  await walk(0, -1, "y", 1.7);
  await stick(1, 0);
  await cy.page.waitForTimeout(250);
  await stick(0, 0);

  // RT breaks what is in front. The log drops at our feet.
  await button(PAD.rt, true);
  await expect.poll(() => blockAt(cy.page, ...TRUNK), { timeout: 20_000 }).toBe("air");
  await button(PAD.rt, false);
  await expect(slot(cy.page, logName)).toBeVisible();

  // Y opens the bag, A presses the button in focus, B goes back.
  await press(PAD.y);
  await cy.page.getByRole("button", { name: new RegExp(`^Make 1 ${planksName}`) }).focus();
  await press(PAD.a);
  await expect(
    cy.page.getByRole("button", { name: new RegExp(`^Make 4 ${en["item.twig.name"]}`) }),
  ).toBeVisible();
  await press(PAD.b);
  await expect(cy.page.getByRole("heading", { name: en["ui.bag.title"] })).toHaveCount(0);
  await expect(slot(cy.page, `4 ${planksName}`)).toBeVisible();

  // A places where the log stood.
  await press(PAD.a);
  await expect.poll(() => blockAt(cy.page, ...TRUNK)).toBe(PLANKS);
  await expect(slot(cy.page, `3 ${planksName}`)).toBeVisible();

  await cy.context.close();
});
