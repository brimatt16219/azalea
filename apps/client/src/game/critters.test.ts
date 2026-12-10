import type { SyncedAnimal, SyncedPlayer } from "../net/GameConnection";
import { describe, expect, test } from "vitest";
import { lookups } from "../net/WorldMirror";
import { animalFeeds, critterLift, crittersOf, petLights } from "./critters";

const animal = (over: Partial<SyncedAnimal> = {}): SyncedAnimal => ({
  id: "animal.1",
  def: "animal.clucker",
  x: 3.5,
  y: 4.5,
  h: 18,
  asleep: false,
  coat: 0,
  young: false,
  genes: "1,1,1",
  ready: false,
  ...over,
});

const player = (pet: string, over: Partial<SyncedPlayer> = {}): SyncedPlayer =>
  ({
    sessionId: "s1",
    profileId: "p1",
    x: 2,
    y: 2,
    h: 18,
    pet,
    petX: 2.5,
    petY: 3,
    petH: 18,
    ...over,
  }) as SyncedPlayer;

describe("animals and pets on screen (5.9, call 24, D-137)", () => {
  test("an animal shows its sleeping look at night and its product when one waits", () => {
    const def = lookups.animal("animal.clucker");
    const product = def ? lookups.item(def.product)?.sprite : undefined;
    const [awake] = crittersOf([animal({ ready: true })], []);
    expect(awake).toMatchObject({ id: "animal:animal.1", sprite: def?.sprite, sleep: null });
    expect(awake?.mark).toBe(product);
    const [asleep] = crittersOf([animal({ asleep: true })], []);
    expect(asleep).toMatchObject({ sleep: def?.sleep, mark: null });
  });

  test("a pet that is out follows where the host says; one that is hidden is not drawn", () => {
    expect(crittersOf([], [player("pet.pup")])).toMatchObject([
      { id: "pet:p1", x: 2.5, y: 3, mark: null },
    ]);
    const away = player("pet.pup");
    delete away.petX;
    expect(crittersOf([], [away])).toEqual([]);
    expect(crittersOf([], [player("")])).toEqual([]);
  });

  test("only the firefly lights the way", () => {
    expect(petLights([player("pet.pup"), player("pet.kitten")])).toEqual([]);
    const [light] = petLights([player("pet.firefly")]);
    expect(light?.value).toBeGreaterThan(0);
    expect(light).toMatchObject({ x: 2.5, y: 3 });
  });

  test("feed is known by item or by tag", () => {
    const clucker = lookups.animal("animal.clucker");
    const woolie = lookups.animal("animal.woolie");
    if (!clucker || !woolie) throw new Error("missing animals");
    expect(animalFeeds(clucker, "item.hay")).toBe(true);
    expect(animalFeeds(clucker, "item.turnip_seeds")).toBe(true);
    expect(animalFeeds(woolie, "item.turnip_seeds")).toBe(false);
    expect(animalFeeds(woolie, "item.hay")).toBe(true);
  });

  test("a critter hops only while it walks and never in its sleep", () => {
    const lifts = [0, 70, 140, 210].map((ms) => critterLift(true, false, ms, 0));
    expect(Math.max(...lifts)).toBeGreaterThan(0);
    expect(critterLift(false, false, 140, 0)).toBe(0);
    expect(critterLift(true, true, 140, 0)).toBe(0);
  });
});
