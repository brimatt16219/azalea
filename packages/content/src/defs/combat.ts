import { defineItem, defineRecipe, defineStatus, defineWeapon } from "../define";
import { spellWeapons } from "./spells";
import { golemWeapons } from "./golems";
import { roostStatuses, roostWeapons } from "./galeRoost";
import type { StatId } from "../schema";
import { meadowWeapons } from "./meadowShelf";
import { mosswoodWeapons } from "./mosswood";
import { ruinsWeapons } from "./ancientRuins";
import { emberWeapons } from "./emberCrag";
import { silentStatuses, silentWeapons } from "./silentFoundry";
import { reachWeapons } from "./wisteriaReach";
import { arkWeapons } from "./overgrownArk";
import { starwatchWeapons } from "./starwatch";
import { frostWeapons } from "./frostSpire";
import { duneWeapons } from "./duneAtoll";
import { hollowWeapons } from "./mushroomHollow";

/**
 * v0.4 stage B, Adventure (docs/25-milestone-v0.4-spec.md, 5.11, D-098):
 * statuses, the weapons a player can have from the start of v0.4, and every
 * villager's signature weapon (D-099). The weapons found in the dungeons and
 * on their bosses join with the dungeon that gives them. How they attack is
 * rules in packages/sim (PR 6).
 */

const SMITHING = (amount: number) => ({ skill: "skill.smithing", amount }) as const;
const input = (item: string, count: number) => ({ ref: { item }, count });
const tagged = (tag: string, count: number) => ({ ref: { tag }, count });

/** What a hit can leave on a creature or a player (5.11). */
export const statuses = [
  defineStatus({
    id: "status.slowed",
    name: "status.slowed.name",
    icon: "ui.status.slowed",
    sec: 3,
    effects: [{ stat: "moveSpeed", op: "mul", value: 0.6 }],
    perSec: 0,
  }),
  defineStatus({
    id: "status.poisoned",
    name: "status.poisoned.name",
    icon: "ui.status.poisoned",
    sec: 4,
    effects: [],
    perSec: 3,
  }),
  defineStatus({
    id: "status.rooted",
    name: "status.rooted.name",
    icon: "ui.status.rooted",
    sec: 1.5,
    effects: [{ stat: "moveSpeed", op: "mul", value: 0 }],
    perSec: 0,
  }),
  defineStatus({
    id: "status.soaked",
    name: "status.soaked.name",
    icon: "ui.status.soaked",
    sec: 5,
    effects: [
      { stat: "moveSpeed", op: "mul", value: 0.85 },
      { stat: "defense", op: "add", value: -1 },
    ],
    perSec: 0,
  }),
  defineStatus({
    id: "status.chilled",
    name: "status.chilled.name",
    icon: "ui.status.chilled",
    sec: 3,
    effects: [
      { stat: "moveSpeed", op: "mul", value: 0.85 },
      { stat: "attackCooldown", op: "mul", value: 1.3 },
    ],
    perSec: 0,
  }),
  defineStatus({
    id: "status.singed",
    name: "status.singed.name",
    icon: "ui.status.singed",
    sec: 3,
    effects: [],
    perSec: 2,
  }),
  defineStatus({
    id: "status.dazzled",
    name: "status.dazzled.name",
    icon: "ui.status.dazzled",
    sec: 2.5,
    effects: [{ stat: "attackRange", op: "mul", value: 0.6 }],
    perSec: 0,
  }),
  ...roostStatuses,
  ...silentStatuses,
] as const;

/** A weapon a player holds: one at a time in a slot, never stacked. */
const weaponItem = <const Name extends string>(name: Name, more: string[] = []) =>
  defineItem({
    id: `item.${name}`,
    name: `item.${name}.name`,
    description: `item.${name}.desc`,
    maxStack: 1,
    sprite: `item.${name}`,
    tags: ["weapon", ...more] as string[],
    weapon: `weapon.${name}`,
    instanceSchema: "weapon",
  });

const weapon = <const Name extends string>(
  name: Name,
  def: Omit<Parameters<typeof defineWeapon>[0], "id" | "name" | "description">,
) =>
  defineWeapon({
    id: `weapon.${name}`,
    name: `weapon.${name}.name`,
    description: `weapon.${name}.desc`,
    ...def,
  });

/** Weapons a player can have from the start of v0.4: four at the Tool Bench, two in shops. */
const playerWeapons = [
  weapon("twig_blade", { class: "sword", attacks: [{ pattern: "slash", power: 1, range: 1.75 }] }),
  weapon("brambleguard", {
    class: "sword",
    attacks: [
      { pattern: "slash", power: 1.2 },
      // While it guards, a hit on its holder pricks back.
      { pattern: "shield", power: 0.5, cooldownSec: 6, sec: 1.5 },
    ],
  }),
  weapon("thistle_knives", {
    class: "dagger",
    attacks: [{ pattern: "shot", power: 0.8, count: 3, target: "facing" }],
  }),
  weapon("reed_bow", {
    class: "bow",
    attacks: [{ pattern: "shot", power: 1, target: "nearest" }],
  }),
  weapon("seedshot", {
    class: "bow",
    attacks: [{ pattern: "volley", power: 0.7, count: 3, target: "nearest" }],
  }),
  weapon("bloom_staff", {
    class: "staff",
    attacks: [{ pattern: "heal", power: 1, cooldownSec: 6, radius: 3 }],
  }),
] as const;

/** Every villager's own weapon (5.11): used by them alone, as a companion. */
const signatureWeapons = [
  weapon("trowel", {
    class: "dagger",
    villager: "villager.fern",
    attacks: [{ pattern: "thrust", power: 1, effect: "status.rooted" }],
  }),
  weapon("masons_maul", {
    class: "sword",
    villager: "villager.bram",
    attacks: [{ pattern: "slash", power: 1.2, cooldownSec: 1.2, effect: "knockback" }],
  }),
  weapon("satchel_slingshot", {
    class: "bow",
    villager: "villager.pip",
    attacks: [{ pattern: "bounce", power: 0.8, count: 3 }],
  }),
  weapon("orchard_staff", {
    class: "staff",
    villager: "villager.wren",
    attacks: [{ pattern: "zone", power: 0.5, cooldownSec: 4, sec: 3, radius: 1.5 }],
  }),
  weapon("forge_hammer", {
    class: "sword",
    villager: "villager.odette",
    attacks: [
      { pattern: "slash", power: 1.1 },
      // A shock ring every third swing.
      { pattern: "aura", power: 0.8, every: 3, radius: 2 },
    ],
  }),
  weapon("pepper_pot", {
    class: "dagger",
    villager: "villager.hazel",
    attacks: [{ pattern: "lob", power: 0.6, radius: 1.5, effect: "status.dazzled" }],
  }),
  weapon("harpoon", {
    class: "bow",
    villager: "villager.coral",
    attacks: [{ pattern: "line", power: 1, pierce: true, effect: "pull" }],
  }),
  weapon("shuttle", {
    class: "dagger",
    villager: "villager.posy",
    attacks: [{ pattern: "boomerang", power: 0.9 }],
  }),
  weapon("plumb_line", {
    class: "bow",
    villager: "villager.linden",
    attacks: [{ pattern: "strike", power: 1.3, cooldownSec: 1.8 }],
  }),
  weapon("ledger", {
    class: "staff",
    villager: "villager.tally",
    attacks: [{ pattern: "orbit", power: 0.6, count: 3, sec: 4, cooldownSec: 6 }],
  }),
  // The four of the second Blooming (5.1).
  weapon("serving_tray", {
    class: "dagger",
    villager: "villager.basil",
    attacks: [{ pattern: "boomerang", power: 0.9, effect: "status.dazzled" }],
  }),
  weapon("shepherds_crook", {
    class: "staff",
    villager: "villager.thatch",
    attacks: [
      { pattern: "thrust", power: 0.9, effect: "pull" },
      { pattern: "heal", power: 0.8, cooldownSec: 8, radius: 3 },
    ],
  }),
  weapon("keg_mallet", {
    class: "sword",
    villager: "villager.mabel",
    attacks: [{ pattern: "slash", power: 1.3, cooldownSec: 1.3, effect: "knockback" }],
  }),
  weapon("pin_cushion", {
    class: "dagger",
    villager: "villager.thimble",
    attacks: [
      { pattern: "shot", power: 0.6, count: 4, target: "nearest", effect: "status.slowed" },
    ],
  }),
  // v0.5 Gale (5.1).
  weapon("spanner", {
    class: "sword",
    villager: "villager.ember",
    attacks: [{ pattern: "boomerang", power: 1.1, effect: "knockback" }],
  }),
  weapon("map_tube", {
    class: "bow",
    villager: "villager.atlas",
    attacks: [{ pattern: "volley", power: 0.7, count: 3, target: "nearest" }],
  }),
  weapon("banner_pike", {
    class: "sword",
    villager: "villager.greta",
    attacks: [{ pattern: "thrust", power: 1.2, range: 2.5, pierce: true }],
  }),
  // Fennick, rescued from the Sealed Vault (5.1, D-152).
  weapon("prospectors_pick", {
    class: "dagger",
    villager: "villager.fennick",
    attacks: [{ pattern: "strike", power: 1.1, radius: 1.2 }],
  }),
  // Marlow, the sky sailor (5.1): a flare lobbed high that bursts where it lands.
  weapon("signal_flare", {
    class: "staff",
    villager: "villager.marlow",
    attacks: [{ pattern: "lob", power: 1, radius: 1.5 }],
  }),
  // Tansy, thawed out of the Glacier Halls (5.1, D-152): light that leaps from one to the next.
  weapon("glass_wand", {
    class: "staff",
    villager: "villager.tansy",
    attacks: [{ pattern: "chain", power: 0.9, count: 3, radius: 3, cooldownSec: 1.6 }],
  }),
  // Volt, the Sparkwright (v0.6, 5.1): an arc that jumps from one creature to the next.
  weapon("arc_rod", {
    class: "staff",
    villager: "villager.volt",
    attacks: [{ pattern: "chain", power: 1, count: 4, radius: 3, effect: "status.dazzled" }],
  }),
  // Cog, the Logician (v0.6, 5.1): a gearwheel thrown out and back.
  weapon("gearwheel", {
    class: "dagger",
    villager: "villager.cog",
    attacks: [{ pattern: "boomerang", power: 1 }],
  }),
  // Nell, the machinist of the Silent Foundry (v0.6, 5.8): rivets driven two at a time.
  weapon("rivet_driver", {
    class: "bow",
    villager: "villager.nell",
    attacks: [{ pattern: "shot", power: 0.7, count: 2, target: "nearest" }],
  }),
  // Juniper, the apothecary (v0.7, 5.2): a flask of herbs that bursts into a poisoning cloud.
  weapon("herb_flask", {
    class: "staff",
    villager: "villager.juniper",
    attacks: [{ pattern: "lob", power: 0.8, radius: 1.5, effect: "status.poisoned" }],
  }),
  // Quill, the scholar (v0.7, 5.2): a line of ink flicked from a quill's nib.
  weapon("inkquill", {
    class: "dagger",
    villager: "villager.quill",
    attacks: [{ pattern: "line", power: 0.9, range: 5 }],
  }),
  // Wick, the chandler of Wisteria Reach (v0.7, 5.2): a candle whose flame lingers where it lands.
  weapon("candle_staff", {
    class: "staff",
    villager: "villager.wick",
    attacks: [{ pattern: "zone", power: 0.8, radius: 1.5, sec: 3, effect: "status.singed" }],
  }),
  // Sorrel, the agronomist (v0.8, 5.14): a grafting knife, quick and careful.
  weapon("grafting_knife", {
    class: "dagger",
    villager: "villager.sorrel",
    attacks: [{ pattern: "thrust", power: 1 }],
  }),
  // Clover, the beekeeper (v0.8, 5.14): a hive staff whose bees fight beside her.
  weapon("hive_staff", {
    class: "staff",
    villager: "villager.clover",
    attacks: [{ pattern: "summon", power: 0.6, cooldownSec: 9, sec: 7, count: 1 }],
  }),
  // The Wandering Archivist (v0.8, 5.14): a lantern of pages that circle her.
  weapon("lantern_of_pages", {
    class: "staff",
    villager: "villager.archivist",
    attacks: [{ pattern: "orbit", power: 0.7, count: 3, sec: 6, cooldownSec: 8 }],
  }),
  // Hollis, the Tender's seed-keeper (v0.8, 5.14): a sling of hard seeds, one at a time.
  weapon("seedkeepers_sling", {
    class: "bow",
    villager: "villager.hollis",
    attacks: [{ pattern: "shot", power: 1 }],
  }),
  // Rowan, the heartwright (v0.9, 5.7): a heartwood staff that mends friends and warms the air round them.
  weapon("heartwood_staff", {
    class: "staff",
    villager: "villager.rowan",
    attacks: [
      { pattern: "heal", power: 0.8, cooldownSec: 6, radius: 3 },
      { pattern: "aura", power: 0.5, radius: 2, cooldownSec: 2 },
    ],
  }),
  // Astra, the astronomer (v0.9, 5.7): a bow of star charts, loosing a spread of bright shots.
  weapon("star_chart_bow", {
    class: "bow",
    villager: "villager.astra",
    attacks: [{ pattern: "volley", power: 0.7, count: 3 }],
  }),
  // Sable, the spellwright (v0.9, 5.7): an ink quill, its stroke a line of ink.
  weapon("ink_quill", {
    class: "dagger",
    villager: "villager.sable",
    attacks: [{ pattern: "line", power: 0.9, count: 2 }],
  }),
  // Otis, the clockmaker (v0.9, 5.7): a clockwork mallet that knocks and winds up a little helper.
  weapon("clockwork_mallet", {
    class: "sword",
    villager: "villager.otis",
    attacks: [
      { pattern: "slash", power: 1 },
      { pattern: "summon", power: 0.5, cooldownSec: 10, sec: 6 },
    ],
  }),
  // Brie, the artisan (v0.8, 5.14): a rolling pin, swung wide.
  weapon("rolling_pin", {
    class: "sword",
    villager: "villager.brie",
    attacks: [{ pattern: "slash", power: 1.1 }],
  }),
] as const;

/**
 * Combat v1 (docs/26-milestone-v0.5-spec.md, 5.9, D-178): the Gale weapons
 * made at the Tool Bench from what the Torque and sailing bring, and two Greta
 * sells. The weapons of each biome island, its boss and the Roost come with
 * them, and the Eddy's with the Eddy.
 */
const galeWeapons = [
  weapon("gale_cutlass", {
    class: "sword",
    attacks: [{ pattern: "boomerang", power: 1.1, range: 4 }],
  }),
  weapon("gale_longbow", {
    class: "bow",
    attacks: [{ pattern: "line", power: 1, range: 7, pierce: true, cooldownSec: 1.6 }],
  }),
  weapon("ivy_stiletto", {
    class: "dagger",
    attacks: [
      { pattern: "thrust", power: 0.9 },
      {
        pattern: "trail",
        power: 0.4,
        cooldownSec: 0.5,
        range: 5,
        sec: 2.5,
        radius: 0.75,
        count: 6,
        effect: "status.rooted",
      },
    ],
  }),
  weapon("book_of_breezes", {
    class: "staff",
    attacks: [{ pattern: "gust", power: 0.8, range: 3.5, cooldownSec: 1.4 }],
  }),
  weapon("healing_parasol", {
    class: "staff",
    attacks: [
      { pattern: "heal", power: 1.4, cooldownSec: 5, radius: 4 },
      { pattern: "gust", power: 0.3, range: 2, cooldownSec: 3 },
    ],
  }),
  weapon("wind_kunai", {
    class: "dagger",
    attacks: [{ pattern: "bounce", power: 0.8, count: 4, range: 4, target: "nearest" }],
  }),
  weapon("stormcaller", {
    class: "staff",
    attacks: [{ pattern: "chain", power: 1, count: 4, radius: 3, cooldownSec: 1.5 }],
  }),
  // Skysilver (D-188): forged at the Tool Bench once the ore comes home from Frost Spire.
  weapon("skysilver_sabre", {
    class: "sword",
    attacks: [{ pattern: "slash", power: 1.35 }],
  }),
  weapon("twin_skysilver_knives", {
    class: "dagger",
    attacks: [{ pattern: "volley", power: 0.6, count: 2, cooldownSec: 0.7, target: "nearest" }],
  }),
] as const;

/** Made with Spark (v0.6, 5.9): once a charger stands, each takes a capacitor. */
const sparkWeapons = [
  // A bolt that runs straight through a line of creatures and leaves them shocked.
  weapon("arc_caster", {
    class: "bow",
    attacks: [
      {
        pattern: "line",
        power: 1.1,
        range: 7,
        pierce: true,
        cooldownSec: 1.4,
        effect: "status.shocked",
      },
    ],
  }),
  // A crackling ring on the ground: whatever stands in it is shocked.
  weapon("tesla_coil", {
    class: "staff",
    attacks: [
      {
        pattern: "zone",
        power: 0.55,
        cooldownSec: 4,
        sec: 3,
        radius: 1.75,
        effect: "status.shocked",
      },
    ],
  }),
] as const;

/**
 * The calling weapons whose stations stand (v0.7, 5.1, D-232, D-245): made
 * at the Tool Bench or the workbench once the calling has its rank, active or
 * not. The Florist's, Arcanist's, Heartwright's and Chef's, and the Mason's
 * chisel, came with row 9c (D-261), beside the weapons made with magic.
 */
const callingWeapons = [
  // The Engineer: a heavy wrench of a blade, and a hammer that shocks where it lands.
  weapon("spanner_blade", {
    class: "sword",
    attacks: [{ pattern: "slash", power: 1.15, range: 1.9 }],
  }),
  weapon("arc_hammer", {
    class: "sword",
    attacks: [{ pattern: "strike", power: 1.3, radius: 1.3, effect: "status.shocked" }],
  }),
  // The Wayfarer: a traveller's saber, and a bow that never misses its way.
  weapon("wayfarers_saber", {
    class: "sword",
    attacks: [{ pattern: "slash", power: 1.1, range: 2 }],
  }),
  weapon("compass_bow", {
    class: "bow",
    attacks: [{ pattern: "shot", power: 1.1, range: 7, pierce: true }],
  }),
  // The Rancher: a crook that shoos creatures back, and a sling stone that bounces on.
  weapon("ranchers_crook", {
    class: "staff",
    attacks: [{ pattern: "gust", power: 0.9, range: 3.5 }],
  }),
  weapon("herding_sling", {
    class: "bow",
    attacks: [{ pattern: "bounce", power: 0.9, count: 3, range: 6 }],
  }),
  // The Mason: a mallet that thumps the ground.
  weapon("masons_mallet", {
    class: "sword",
    attacks: [{ pattern: "strike", power: 1.2, radius: 1.2 }],
  }),
  // Row 9c (D-261). The Florist: a rapier of thorns that slows, and a
  // staff that plants a turret flower and heals the friends round it.
  weapon("thorn_rapier", {
    class: "sword",
    attacks: [{ pattern: "thrust", power: 1.1, range: 2.2, effect: "status.slowed" }],
  }),
  weapon("bouquet_staff", {
    class: "staff",
    attacks: [
      { pattern: "summon", power: 0.7, cooldownSec: 10, sec: 8, count: 1 },
      { pattern: "heal", power: 0.8, cooldownSec: 7, radius: 3 },
    ],
  }),
  // The Arcanist: an ink dagger thrown in a row, and an orb whose light jumps.
  weapon("ink_dagger", {
    class: "dagger",
    attacks: [{ pattern: "line", power: 1, range: 5, count: 2 }],
  }),
  weapon("prism_orb", {
    class: "staff",
    attacks: [{ pattern: "chain", power: 1, count: 4, radius: 3, cooldownSec: 1.6 }],
  }),
  // The Heartwright: a mace whose warmth heals friends near, and a bow whose
  // arrow mends the friends it passes.
  weapon("hearth_mace", {
    class: "sword",
    attacks: [
      { pattern: "aura", power: 0.9, radius: 1.8 },
      { pattern: "heal", power: 0.6, cooldownSec: 6, radius: 2 },
    ],
  }),
  weapon("kindred_bow", {
    class: "bow",
    attacks: [
      { pattern: "shot", power: 1, range: 7 },
      { pattern: "heal", power: 0.6, cooldownSec: 6, radius: 3 },
    ],
  }),
  // The Chef: a cleaver, and a flask of pepper that singes where it lands.
  weapon("cleaver", {
    class: "sword",
    attacks: [{ pattern: "slash", power: 1.2, range: 1.8 }],
  }),
  weapon("pepper_flask", {
    class: "staff",
    attacks: [{ pattern: "lob", power: 0.9, radius: 1.5, effect: "status.singed" }],
  }),
  // The Mason: a chisel that goes through.
  weapon("masons_chisel", {
    class: "dagger",
    attacks: [{ pattern: "thrust", power: 1.15, range: 2.2, pierce: true }],
  }),
  // The weapons made with magic (5.11).
  weapon("bloomsteel_blade", {
    class: "sword",
    attacks: [{ pattern: "slash", power: 1.35, range: 2 }],
  }),
  weapon("nectar_bow", {
    class: "bow",
    attacks: [{ pattern: "line", power: 1.1, range: 7, pierce: true, cooldownSec: 1.5 }],
  }),
  weapon("thaumium_focus", {
    class: "staff",
    attacks: [{ pattern: "zone", power: 0.7, cooldownSec: 4, sec: 4, radius: 2 }],
  }),
] as const;

export const weapons = [
  ...playerWeapons,
  ...callingWeapons,
  ...signatureWeapons,
  ...galeWeapons,
  ...meadowWeapons,
  ...mosswoodWeapons,
  ...hollowWeapons,
  ...duneWeapons,
  ...ruinsWeapons,
  ...frostWeapons,
  ...emberWeapons,
  ...roostWeapons,
  ...silentWeapons,
  ...sparkWeapons,
  ...reachWeapons,
  ...arkWeapons,
  ...starwatchWeapons,
  ...spellWeapons,
  ...golemWeapons,
] as const;

/** Worn in an accessory slot (5.11). */
const accessory = <const Name extends string>(
  name: Name,
  effect: { stat: StatId; op: "add" | "mul"; value: number },
) =>
  defineItem({
    id: `item.${name}`,
    name: `item.${name}.name`,
    description: `item.${name}.desc`,
    maxStack: 1,
    sprite: `item.${name}`,
    tags: ["accessory"] as string[],
    accessory: { effects: [effect] },
  });

/** A calling weapon: its look is a recolor of another weapon (art waiting for Dotquill). */
const callingWeaponItem = <const Name extends string>(name: Name, sprite: string) => ({
  ...weaponItem(name, ["calling_weapon"]),
  sprite,
});

export const combatItems = [
  weaponItem("twig_blade"),
  callingWeaponItem("spanner_blade", "item.spanner_blade"),
  callingWeaponItem("arc_hammer", "item.arc_hammer"),
  callingWeaponItem("wayfarers_saber", "item.wayfarers_saber"),
  callingWeaponItem("compass_bow", "item.compass_bow"),
  callingWeaponItem("ranchers_crook", "item.ranchers_crook"),
  callingWeaponItem("herding_sling", "item.herding_sling"),
  callingWeaponItem("masons_mallet", "item.masons_mallet"),
  callingWeaponItem("thorn_rapier", "item.thorn_rapier"),
  callingWeaponItem("bouquet_staff", "item.bouquet_staff"),
  callingWeaponItem("ink_dagger", "item.ink_dagger"),
  callingWeaponItem("prism_orb", "item.prism_orb"),
  callingWeaponItem("hearth_mace", "item.hearth_mace"),
  callingWeaponItem("kindred_bow", "item.kindred_bow"),
  callingWeaponItem("cleaver", "item.cleaver"),
  callingWeaponItem("pepper_flask", "item.pepper_flask"),
  callingWeaponItem("masons_chisel", "item.masons_chisel"),
  { ...weaponItem("bloomsteel_blade", ["magic"]), sprite: "item.bloomsteel_blade" },
  { ...weaponItem("nectar_bow", ["magic"]), sprite: "item.nectar_bow" },
  { ...weaponItem("thaumium_focus", ["magic"]), sprite: "item.thaumium_focus" },
  weaponItem("brambleguard"),
  weaponItem("thistle_knives"),
  weaponItem("reed_bow"),
  weaponItem("seedshot"),
  weaponItem("bloom_staff"),
  // Combat v1 (5.9).
  weaponItem("gale_cutlass", ["gale_weapon"]),
  weaponItem("gale_longbow", ["gale_weapon"]),
  weaponItem("ivy_stiletto", ["gale_weapon"]),
  weaponItem("book_of_breezes", ["gale_weapon"]),
  weaponItem("healing_parasol", ["gale_weapon"]),
  weaponItem("wind_kunai", ["gale_weapon"]),
  weaponItem("stormcaller", ["gale_weapon"]),
  // Greta's shelf (5.9): a roll back sooner, a longer chain, a quicker bow, a heart more.
  accessory("wind_charm", { stat: "dodgeCooldown", op: "mul", value: 0.6 }),
  accessory("storm_feather", { stat: "chainCount", op: "add", value: 1 }),
  accessory("rangers_quiver", { stat: "attackCooldown.bow", op: "mul", value: 0.85 }),
  accessory("captains_sash", { stat: "maxHealth", op: "add", value: 20 }),
  // Skysilver (D-188): a sabre, twin knives and a ring that quickens every weapon.
  ...(
    [
      ["skysilver_sabre", "item.twig_blade@skysilver"],
      ["twin_skysilver_knives", "item.thistle_knives@skysilver"],
    ] as const
  ).map(([name, sprite]) =>
    defineItem({
      id: `item.${name}`,
      name: `item.${name}.name`,
      description: `item.${name}.desc`,
      maxStack: 1,
      sprite,
      tags: ["weapon", "gale_weapon", "skysilver"] as string[],
      weapon: `weapon.${name}`,
      instanceSchema: "weapon",
    }),
  ),
  defineItem({
    id: "item.skysilver_ring",
    name: "item.skysilver_ring.name",
    description: "item.skysilver_ring.desc",
    maxStack: 1,
    sprite: "item.thistle_ring@skysilver",
    tags: ["accessory"] as string[],
    accessory: { effects: [{ stat: "attackCooldown", op: "mul", value: 0.9 }] },
  }),
  // Made with Spark (5.9): two weapons, a belt that lets the Charge Glove throw twice
  // before its wait, and a ring that now and then leaves a creature shocked.
  ...(
    [
      ["arc_caster", "item.gale_longbow@arc"],
      ["tesla_coil", "item.bloom_staff@tesla"],
    ] as const
  ).map(([name, sprite]) =>
    defineItem({
      id: `item.${name}`,
      name: `item.${name}.name`,
      description: `item.${name}.desc`,
      maxStack: 1,
      sprite,
      tags: ["weapon", "spark"] as string[],
      weapon: `weapon.${name}`,
      instanceSchema: "weapon",
    }),
  ),
  defineItem({
    id: "item.battery_belt",
    name: "item.battery_belt.name",
    description: "item.battery_belt.desc",
    maxStack: 1,
    sprite: "item.feather_sash@battery",
    tags: ["accessory"] as string[],
    accessory: { effects: [{ stat: "gloveThrows", op: "add", value: 1 }] },
  }),
  defineItem({
    id: "item.copper_coil_ring",
    name: "item.copper_coil_ring.name",
    description: "item.copper_coil_ring.desc",
    maxStack: 1,
    sprite: "item.thistle_ring@coil",
    tags: ["accessory"] as string[],
    accessory: { effects: [{ stat: "shockOnHit", op: "add", value: 0.1 }] },
  }),
] as const;

const GALE = { flag: "bloom.2" } as const;

/** The four first weapons, made by hand at the Tool Bench (5.11), and the Gale ones (5.9). */
export const combatRecipes = [
  // The calling weapons (v0.7, 5.1): the rank, never the calling active (D-232).
  ...(
    [
      [
        "spanner_blade",
        "station.tool_bench",
        "calling.engineer",
        3,
        [input("item.iron_ingot", 3), input("item.copper_gear", 2), input("item.rope", 1)],
        undefined,
      ],
      [
        "arc_hammer",
        "station.tool_bench",
        "calling.engineer",
        7,
        [
          input("item.steel_ingot", 3),
          input("item.copper_capacitor", 1),
          input("item.heartwood_log", 1),
        ],
        { placed: "te.charger", count: 1 },
      ],
      [
        "wayfarers_saber",
        "station.tool_bench",
        "calling.wayfarer",
        3,
        [input("item.iron_ingot", 3), input("item.sail", 1), input("item.rope", 1)],
        undefined,
      ],
      [
        "compass_bow",
        "station.tool_bench",
        "calling.wayfarer",
        7,
        [
          input("item.heartwood_planks", 4),
          input("item.silk", 3),
          input("item.skysilver_ingot", 1),
        ],
        undefined,
      ],
      [
        "ranchers_crook",
        "station.tool_bench",
        "calling.rancher",
        3,
        [input("item.heartwood_planks", 3), input("item.wool", 3), input("item.iron_ingot", 1)],
        undefined,
      ],
      [
        "herding_sling",
        "station.tool_bench",
        "calling.rancher",
        7,
        [input("item.linen", 3), input("item.wool", 4), input("item.steel_ingot", 1)],
        undefined,
      ],
      [
        "masons_mallet",
        "station.workbench",
        "calling.mason",
        3,
        [input("item.cobblestone", 8), input("item.heartwood_planks", 2), input("item.rope", 1)],
        undefined,
      ],
    ] as const
  ).map(([name, station, calling, rank, inputs, also]) =>
    defineRecipe({
      id: `recipe.${name}`,
      station,
      inputs: [...inputs],
      outputs: [{ item: `item.${name}`, count: 1 }],
      timeSec: 4,
      xp: SMITHING(6),
      requires: also ? { all: [{ calling, rank }, also] } : { calling, rank },
    }),
  ),
  ...(
    [
      ["gale_cutlass", [input("item.iron_ingot", 3), input("item.sail", 1), input("item.rope", 2)]],
      [
        "gale_longbow",
        [input("item.heartwood_planks", 4), input("item.silk", 3), input("item.sail", 1)],
      ],
      [
        "ivy_stiletto",
        [input("item.iron_ingot", 1), input("item.vine_seed", 4), input("item.moss_clump", 2)],
      ],
      [
        "book_of_breezes",
        [input("item.linen", 4), input("item.sail", 2), input("item.copper_gear", 1)],
      ],
      [
        "healing_parasol",
        [input("item.silk", 4), input("item.linen", 2), input("item.iron_sheet", 1)],
      ],
      [
        "skysilver_sabre",
        [
          input("item.skysilver_ingot", 3),
          input("item.heartwood_planks", 1),
          input("item.rope", 1),
        ],
      ],
      [
        "twin_skysilver_knives",
        [input("item.skysilver_ingot", 2), input("item.frost_pine", 1), input("item.fiber", 2)],
      ],
      ["skysilver_ring", [input("item.skysilver_ingot", 2), input("item.frost_crystal", 1)]],
    ] as const
  ).map(([name, inputs]) =>
    defineRecipe({
      id: `recipe.${name}`,
      station: "station.tool_bench",
      inputs: [...inputs],
      outputs: [{ item: `item.${name}`, count: 1 }],
      timeSec: 4,
      xp: SMITHING(6),
      requires: GALE,
    }),
  ),
  // Made with Spark (5.9): at the Tool Bench once a charger stands, the belt and ring at the workbench.
  ...(
    [
      [
        "arc_caster",
        "station.tool_bench",
        [
          input("item.copper_capacitor", 1),
          input("item.steel_ingot", 2),
          input("item.copper_cable", 4),
        ],
      ],
      [
        "tesla_coil",
        "station.tool_bench",
        [
          input("item.copper_capacitor", 1),
          input("item.conductive_alloy", 3),
          input("item.heartwood_log", 1),
        ],
      ],
      [
        "battery_belt",
        "station.workbench",
        [input("item.copper_capacitor", 2), input("item.linen", 2), input("item.steel_ingot", 1)],
      ],
      [
        "copper_coil_ring",
        "station.workbench",
        [input("item.copper_cable", 6), input("item.conductive_alloy", 1)],
      ],
    ] as const
  ).map(([name, station, inputs]) =>
    defineRecipe({
      id: `recipe.${name}`,
      station,
      inputs: [...inputs],
      outputs: [{ item: `item.${name}`, count: 1 }],
      timeSec: 4,
      xp: SMITHING(8),
      requires: { placed: "te.charger", count: 1 },
    }),
  ),
  defineRecipe({
    id: "recipe.twig_blade",
    station: "station.tool_bench",
    inputs: [input("item.heartwood_planks", 2), input("item.twig", 2), input("item.fiber", 2)],
    outputs: [{ item: "item.twig_blade", count: 1 }],
    timeSec: 3,
    xp: SMITHING(3),
    requires: { flag: "bloom.1" },
  }),
  defineRecipe({
    id: "recipe.thistle_knives",
    station: "station.tool_bench",
    inputs: [input("item.flint", 3), input("item.twig", 2), input("item.fiber", 1)],
    outputs: [{ item: "item.thistle_knives", count: 1 }],
    timeSec: 3,
    xp: SMITHING(3),
    requires: { flag: "bloom.1" },
  }),
  defineRecipe({
    id: "recipe.reed_bow",
    station: "station.tool_bench",
    inputs: [input("item.twig", 3), input("item.rope", 2)],
    outputs: [{ item: "item.reed_bow", count: 1 }],
    timeSec: 3,
    xp: SMITHING(3),
    requires: { flag: "bloom.1" },
  }),
  defineRecipe({
    id: "recipe.bloom_staff",
    station: "station.tool_bench",
    inputs: [input("item.heartwood_log", 1), tagged("flower", 3)],
    outputs: [{ item: "item.bloom_staff", count: 1 }],
    timeSec: 3,
    xp: SMITHING(3),
    requires: { flag: "bloom.1" },
  }),
] as const;
