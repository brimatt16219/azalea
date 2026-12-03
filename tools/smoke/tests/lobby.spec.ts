import { en } from "@azalea/content";
import { expect, test, type Browser, type Page } from "@playwright/test";

/** A separate browser context is a separate person: own storage, own sign-in. */
async function guest(browser: Browser, name: string, size: { width: number; height: number }) {
  const context = await browser.newContext({ viewport: size });
  const page = await context.newPage();
  return { context, page, name };
}

async function signInAndName(page: Page, name: string): Promise<void> {
  await page.getByRole("button", { name: en["ui.welcome.playAsGuest"] }).click();
  await page.getByRole("textbox", { name: en["ui.name.placeholder"] }).fill(name);
  await page.getByRole("button", { name: en["ui.name.save"] }).click();
}

const playersList = (page: Page) =>
  page
    .getByRole("heading", { name: en["ui.lobby.players"] })
    .locator("xpath=following-sibling::ul[1]");

/** The island shows first. Who is here, inviting and leaving are in the menu over it. */
async function openMenu(page: Page): Promise<void> {
  await page.getByRole("button", { name: en["ui.world.menu"] }).click();
  await expect(page.getByRole("heading", { name: "Petal Rock" })).toBeVisible();
}

test("two guests end up in one world and each sees both names", async ({ browser }) => {
  // One phone-sized window and one desktop-sized, the two sizes every screen must work at.
  const ada = await guest(browser, "Ada", { width: 360, height: 640 });
  const ben = await guest(browser, "Ben", { width: 1920, height: 1080 });

  // Ada signs in, picks a name, starts a world.
  await ada.page.goto("/");
  await signInAndName(ada.page, ada.name);
  await ada.page.getByRole("textbox", { name: en["ui.worlds.namePlaceholder"] }).fill("Petal Rock");
  await ada.page.getByRole("button", { name: en["ui.worlds.create"] }).click();
  await openMenu(ada.page);
  await expect(playersList(ada.page).getByRole("listitem")).toHaveText([/Ada/]);

  // Solo check: one player alone has a whole, working world.
  await expect(playersList(ada.page)).toContainText(en["ui.lobby.you"]);

  // Ada makes an invite. The link is on screen, not only on the clipboard.
  await ada.page.getByRole("button", { name: en["ui.lobby.invite"] }).click();
  const link = ada.page.getByText(/\/join\/[A-Z2-9]{8}$/);
  await expect(link).toBeVisible();
  const inviteUrl = new URL((await link.textContent()) ?? "");

  // Ben opens the link while signed out. It survives signing in and naming.
  await ben.page.goto(inviteUrl.pathname);
  await signInAndName(ben.page, ben.name);
  await openMenu(ben.page);

  // Each sees both.
  await expect(playersList(ada.page).getByRole("listitem")).toHaveText([/Ada/, /Ben/]);
  await expect(playersList(ben.page).getByRole("listitem")).toHaveText([/Ada/, /Ben/]);
  // Only the owner can invite.
  await expect(ben.page.getByRole("button", { name: en["ui.lobby.invite"] })).toHaveCount(0);

  // Ben leaves and is gone from Ada's list. His worlds screen now lists the world.
  await ben.page.getByRole("button", { name: en["ui.lobby.leave"] }).click();
  await expect(playersList(ada.page).getByRole("listitem")).toHaveText([/Ada/]);
  await expect(ben.page.getByRole("button", { name: /Petal Rock/ })).toBeVisible();

  // Back on the island, the menu is one button (or Esc) away again.
  await ada.page.getByRole("button", { name: en["ui.world.backToIsland"] }).click();
  await expect(ada.page.getByRole("button", { name: en["ui.world.menu"] })).toBeVisible();

  await ada.context.close();
  await ben.context.close();
});

test("a bad invite link gets a kind message and a way back", async ({ browser }) => {
  const cy = await guest(browser, "Cy", { width: 360, height: 640 });
  await cy.page.goto("/join/ZZZZ2222");
  await signInAndName(cy.page, cy.name);
  await expect(cy.page.getByRole("alert")).toHaveText(en["error.invite.invalid"]);
  await cy.page.getByRole("button", { name: en["ui.lobby.backToWorlds"] }).click();
  await expect(cy.page.getByRole("heading", { name: en["ui.worlds.title"] })).toBeVisible();
  await cy.context.close();
});
