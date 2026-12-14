import { balance } from "./balance";
import { BEE_MUTATIONS, WILD_HIVES } from "./bees";
import type {
  BloomDef,
  BlockDef,
  CookNeed,
  CookRecipeDef,
  CreatureDef,
  DungeonDef,
  FishDef,
  FluidDef,
  ItemDef,
  ItemRef,
  LootTable,
  Objective,
  PatternDef,
  PlotFeatureDef,
  PodOutcomeDef,
  QuestDef,
  RecipeDef,
  RoomDef,
  SpeciesDef,
  StructureDef,
  TileEntityDef,
  ToolModifierDef,
  VillagerDef,
  ChainStepDef,
  LicenseDef,
  ProjectDef,
  AnimalDef,
  PetDef,
  FestivalDef,
  CaravanDef,
  EddyDef,
  CallingDef,
  ServiceDef,
  IslandDef,
  ZoneTemplateDef,
} from "./schema";
import { deriveAspects, type AspectTable, type AspectsById } from "./aspects";

/** Where whole tools are put together from a head, a handle and a binding (D-076). */
export const TOOL_BENCH = "station.tool_bench";
/** World counters a bee moves (v0.8, 5.3). */
const BEE_COUNTERS = new Set([
  "hives_scooped",
  "queens",
  "bee_cycles",
  "bees_bred",
  "bee_mutations",
]);

/** World counters a calling moves (v0.7, 5.1). */
const CALLING_COUNTERS = new Set([
  "stones_woken",
  "callings_chosen",
  "callings_tried",
  "calling_rank",
  "capstones",
]);
/** v0.9's counters, by kind or kind and key, and the piece that stands or item held for them (5.11). */
const V09_KEYED: Readonly<Record<string, string>> = {
  "vitality_given:heart": "te.vitality_font",
  font_tier: "te.vitality_font",
  rites: "te.master_stone",
  "crystal:size": "te.lightwell",
  "starmetal:ore": "te.collector_crystal",
  beams: "te.collector_crystal",
  night_rituals: "te.ritual_pedestal",
  traced: "item.looking_glass",
  attuned: "te.attunement_altar",
  perks: "te.attunement_altar",
  glyphs: "te.scribes_table",
  "spells_cast:book": "item.spellbook_apprentice",
  "spells_cast:focus": "item.focus_apprentice",
  "spells_cast:turret": "te.spell_turret",
  golems: "te.golem_bench",
  "golem_jobs:harvest": "te.golem_bench",
  "golem_jobs:carry": "te.golem_bench",
  "golem_jobs:craft": "te.golem_bench",
  "golem_jobs:build": "te.golem_bench",
  "programs:written": "te.scribes_table",
  familiars: "item.familiar_charm",
  living_trait: "item.sapsteel_hat",
  "long_spells:item.focus_archmage": "item.focus_archmage",
};
/** What heats a Foundry (6.2). */
const MAGMA = "fluid.magma";

export interface ReachabilityInput {
  /** What gives which aspects, so an Alembic's phials can be followed (v0.7, 5.6, D-256). */
  aspectsByTag?: AspectTable;
  aspectsById?: AspectTable;
  blocks: readonly BlockDef[];
  items: readonly ItemDef[];
  recipes: readonly RecipeDef[];
  tileEntities: readonly TileEntityDef[];
  species?: readonly SpeciesDef[];
  structures?: readonly StructureDef[];
  quests?: readonly QuestDef[];
  plotFeatures?: readonly PlotFeatureDef[];
  podOutcomes?: readonly PodOutcomeDef[];
  villagers?: readonly VillagerDef[];
  /** Villagers' story steps: their rewards count once the villager can arrive (D-101). */
  chainSteps?: readonly ChainStepDef[];
  blooms?: readonly BloomDef[];
  toolModifiers?: readonly ToolModifierDef[];
  fluids?: readonly FluidDef[];
  patterns?: readonly PatternDef[];
  cookRecipes?: readonly CookRecipeDef[];
  fish?: readonly FishDef[];
  dungeons?: readonly DungeonDef[];
  rooms?: readonly RoomDef[];
  creatures?: readonly CreatureDef[];
  projects?: readonly ProjectDef[];
  licenses?: readonly LicenseDef[];
  animals?: readonly AnimalDef[];
  pets?: readonly PetDef[];
  festivals?: readonly FestivalDef[];
  caravans?: readonly CaravanDef[];
  eddies?: readonly EddyDef[];
  /** Callings (v0.7, 5.1): their tools come once a Calling Stone stands. */
  callings?: readonly CallingDef[];
  /** Villagers' services: what one makes of a stack from the bag counts (D-189). */
  services?: readonly ServiceDef[];
  /** Biome islands (v0.5, 5.6): their maps are reached by sky-boat. */
  islands?: readonly IslandDef[];
  zoneTemplates?: readonly ZoneTemplateDef[];
  /** What exists in a brand new world before the player does anything. */
  starter: {
    blocks: readonly string[];
    tileEntities: readonly string[];
    items: readonly string[];
  };
}

export interface ReachabilityResult {
  unreachableItems: string[];
  unreachableRecipes: string[];
  /** Named recipes whose station or ingredients can never be had (acceptance test 123). */
  unreachableCookRecipes: string[];
  /** Quests that can never be completed, in the order a player would meet them. */
  unreachableQuests: string[];
  /** Community projects that can never be finished. */
  unreachableProjects: string[];
}

/**
 * Pillar 2, "something from nothing": every item must be obtainable from the
 * starter island.
 *
 * This is a fixed point over what the player can hold and what can stand in
 * the world. It ignores chance, quantity and unlock conditions on purpose: it
 * answers "is there any path at all", not "how long does it take".
 *
 * Sources it follows: block drops, breaking tile entities, placing things
 * (on a block with the right tag), recipes, tools turning one block into
 * another, blocks changing by themselves, things sprouting, trees growing
 * into their structure, crop harvests, accumulator outputs, the loot of
 * recipes (a sieve), what a block drops to a kind of tool (a hammer), items that
 * fill up or run empty, things that open into other things, generators, leaves
 * that ripen and are picked, what a land plot rises with, what a pod showers, fluids
 * (rain in a tank, a poured bucket, a recipe that makes one, and a bucket
 * filled from a tank), a kit used on the chest below it, the rewards of quests, the flags a Bloom sets once its
 * capstone is done, the trades of a villager who can arrive, tools built at
 * the Tool Bench from parts, what a Silken tool lifts whole, and dishes: a
 * station's plain dish from any food, fish on a rod (a cloud fish off any
 * island's edge, a pond fish once water can stand), a named one once its station stands
 * (warm, if it needs heat) and something fills each of its needs. A machine that needs heat
 * counts once something warm can stand in the world. A quest counts once the quests it needs count and each of its
 * objectives names something that can exist, so a quest that asks for an item
 * only a later quest gives is caught here. A docked dungeon island gives its chests and its
 * puzzles' gifts, and to a player who holds a weapon, its creatures' drops and what its Keepers give when soothed.
 */
export function checkReachability(input: ReachabilityInput): ReachabilityResult {
  const haveItems = new Set(input.starter.items);
  const worldBlocks = new Set(input.starter.blocks);
  const worldTileEntities = new Set(input.starter.tileEntities);
  const doneRecipes = new Set<string>();
  const doneCooking = new Set<string>();
  const doneQuests = new Set<string>();
  const doneProjects = new Set<string>();
  const flags = new Set<string>();
  const fluids = new Set<string>();
  /** Rooms of docked dungeons, and creatures in them a weapon can soothe. */
  const enterable = new Set<string>();
  const soothable = new Set<string>();

  const itemsById = new Map(input.items.map((item) => [item.id, item]));
  const blocksById = new Map(input.blocks.map((block) => [block.id, block]));
  const tileEntitiesById = new Map(input.tileEntities.map((te) => [te.id, te]));
  let thingAspectsOf: AspectsById | undefined;
  const speciesById = new Map((input.species ?? []).map((s) => [s.id, s]));
  const structuresById = new Map((input.structures ?? []).map((s) => [s.id, s]));

  const refMatches = (ref: ItemRef, id: string): boolean =>
    "item" in ref ? ref.item === id : itemsById.get(id)?.tags.includes(ref.tag) === true;

  const hasRef = (ref: ItemRef): boolean => {
    if ("item" in ref) return haveItems.has(ref.item);
    for (const id of haveItems) {
      if (itemsById.get(id)?.tags.includes(ref.tag)) return true;
    }
    return false;
  };

  const callingStoneStands = (): boolean =>
    [...worldTileEntities].some((id) =>
      tileEntitiesById.get(id)?.components.some((c) => c.kind === "callingStone"),
    );

  const nectarMade = (): boolean =>
    [...worldTileEntities].some((id) =>
      tileEntitiesById
        .get(id)
        ?.components.some(
          (c) =>
            c.kind === "networkNode" && c.network === "network.nectar" && c.role === "producer",
        ),
    );

  const heatInWorld = (): number => {
    let most = 0;
    for (const id of worldTileEntities) {
      for (const c of tileEntitiesById.get(id)?.components ?? []) {
        if (c.kind === "heat") most = Math.max(most, c.value);
      }
    }
    return most;
  };

  /**
   * Villagers whose arrival can hold. An arrival can wait on how many have
   * come (Linden waits for six), so it is worked out in rounds: each round
   * counts the villagers the round before let in, until nobody new comes.
   */
  let arrivedBefore = 0;
  let inArrival = 0;
  const arriving = (): VillagerDef[] => {
    const all = input.villagers ?? [];
    const saved = arrivedBefore;
    let here: VillagerDef[] = [];
    for (let known = -1; known !== here.length;) {
      known = here.length;
      arrivedBefore = known;
      inArrival += 1;
      here = all.filter((villager) => villager.arrival.every(possible));
      inArrival -= 1;
    }
    arrivedBefore = saved;
    return here;
  };

  /** True when something held can be sold for Pels: in a crate that stands, or to a villager. */
  const earning = (): boolean => {
    const priced = [...haveItems].filter((id) => itemsById.get(id)?.sellPrice !== undefined);
    if (priced.length === 0) return false;
    const crate = [...worldTileEntities].some((id) =>
      tileEntitiesById.get(id)?.components.some((c) => c.kind === "container" && c.sells === true),
    );
    if (crate) return true;
    return arriving().some((villager) =>
      priced.some((id) => villager.buys?.refs.some((ref) => refMatches(ref, id))),
    );
  };

  const stationAvailable = (station: string): boolean => {
    if (station === "hand") return true;
    if (arriving().some((villager) => villager.station === station)) return true;
    // The caravan trades once its dock can stand (5.4).
    const caravan = input.caravans?.find((one) => one.station === station);
    if (caravan && worldTileEntities.has(caravan.dock)) return true;
    for (const id of worldTileEntities) {
      for (const c of tileEntitiesById.get(id)?.components ?? []) {
        // A cauldron brews over any fire (v0.7, 5.4).
        if (c.kind === "cauldron" && c.station === station && heatInWorld() > 0) return true;
        // A ritual altar works with the pedestals and a pool (v0.7, 5.5).
        if (c.kind === "altar" && c.station === station) return true;
        if (c.kind !== "processor" || c.station !== station) continue;
        if ((c.needsHeat ?? 0) <= heatInWorld()) return true;
      }
    }
    return false;
  };

  /** Whether a tank that takes this fluid can stand in the world. */
  const tankFor = (fluid: string): boolean => {
    for (const id of worldTileEntities) {
      for (const c of tileEntitiesById.get(id)?.components ?? []) {
        if (c.kind === "tank" && c.accepts.includes(fluid)) return true;
      }
    }
    return false;
  };

  /** Cooking stations that can stand and work in the world, by station. */
  const cookingStations = (): Map<string, string> => {
    const found = new Map<string, string>();
    for (const id of worldTileEntities) {
      for (const c of tileEntitiesById.get(id)?.components ?? []) {
        if (c.kind === "cooking" && (!c.needsHeat || heatInWorld() > 0)) {
          found.set(c.station, c.plain);
        }
      }
    }
    return found;
  };

  /** Something held can fill this need of a named recipe. */
  const fills = (need: CookNeed): boolean => {
    if ("item" in need) return haveItems.has(need.item);
    for (const id of haveItems) {
      const item = itemsById.get(id);
      if (!item?.food) continue;
      if ("group" in need ? item.food.group === need.group : item.tags.includes(need.tag)) {
        return true;
      }
    }
    return false;
  };

  const holdsTool = (kind: string): boolean => {
    for (const id of haveItems) if (itemsById.get(id)?.tool?.kind === kind) return true;
    return false;
  };

  /** A tool with the Silken modifier can be made: its item is held and the bench stands. */
  const silken = (): boolean =>
    stationAvailable(TOOL_BENCH) &&
    (input.toolModifiers ?? []).some((mod) => mod.silken && haveItems.has(mod.item));

  /** A part of this slot (and, for a head, this kind and material) is held. */
  const holdsPart = (slot: string, kind?: string, material?: string): boolean => {
    for (const id of haveItems) {
      const part = itemsById.get(id)?.part;
      if (!part || part.slot !== slot) continue;
      if (kind !== undefined && (part.kind !== kind || part.material !== material)) continue;
      return true;
    }
    return false;
  };

  const holdsUse = (kind: "till" | "fill" | "water"): boolean => {
    for (const id of haveItems) if (itemsById.get(id)?.use?.kind === kind) return true;
    return false;
  };

  const worldHasTag = (tags: readonly string[] | undefined): boolean => {
    if (!tags) return worldBlocks.size > 0;
    for (const id of worldBlocks) {
      if (blocksById.get(id)?.tags.some((tag) => tags.includes(tag))) return true;
    }
    return false;
  };

  const worldHas = (id: string): boolean => {
    if (id.startsWith("block.")) return worldBlocks.has(id);
    if (id.startsWith("te.")) return worldTileEntities.has(id);
    for (const te of worldTileEntities)
      if (tileEntitiesById.get(te)?.tags.includes(id)) return true;
    for (const block of worldBlocks) if (blocksById.get(block)?.tags.includes(id)) return true;
    return false;
  };

  /** Species with a tile entity in the world that grows them, of this tag if given. */
  const growing = (tag?: string): Set<string> => {
    const found = new Set<string>();
    for (const id of worldTileEntities) {
      const te = tileEntitiesById.get(id);
      if (!te || (tag !== undefined && !te.tags.includes(tag))) continue;
      for (const c of te.components) if (c.kind === "growable") found.add(c.species);
    }
    return found;
  };

  const possible = (objective: Objective): boolean => {
    if ("any" in objective) return objective.any.some(possible);
    if ("have" in objective) return hasRef(objective.have);
    if ("count" in objective) {
      const [kind, of] = objective.count.split(":");
      // Callings are chosen, ranked and used at a Calling Stone (v0.7, 5.1).
      if (CALLING_COUNTERS.has(kind ?? "")) return callingStoneStands();
      // Cooking, eating and discovering need a dish to be made.
      if (kind === "cooked" || kind === "eaten" || kind === "discovered") {
        return of === undefined
          ? doneCooking.size > 0 || cookingStations().size > 0
          : haveItems.has(of);
      }
      // Fishing needs a rod. The island's edge is always there to cast past.
      if (kind === "fished" || kind === "fish_found" || kind === "fished_at") {
        if (!holdsTool("rod")) return false;
        if (of?.startsWith("item.")) return haveItems.has(of);
        return of === "pond" ? worldHasTag(["water"]) : true;
      }
      if (kind === "earned") return earning();
      // A codex section a quarter found (v0.8, 5.10): bugs need a bug to be had; every
      // other section starts filling as soon as things are held.
      if (kind === "codex25") {
        return (
          of !== "bugs" || [...haveItems].some((id) => itemsById.get(id)?.tags.includes("bug"))
        );
      }
      // A bug caught needs the net (v0.8, 5.11).
      if (kind === "bugs_caught") {
        return [...haveItems].some((id) => itemsById.get(id)?.tags.includes("bug_net"));
      }
      // Bees need a hive scooped first (v0.8, 5.3).
      if (BEE_COUNTERS.has(kind ?? "")) return beesReached.size > 0;
      if (kind === "entered" && of !== undefined) return enterable.has(of);
      if (kind === "soothed" && of !== undefined) return soothable.has(of);
      if (kind === "freed" && of !== undefined) return flags.has(`freed.${of}`);
      // A dungeon's map is found by opening the chest that holds it (D-171).
      if (kind === "mapFound" && of !== undefined) {
        const map = input.dungeons?.find((d) => d.id === of);
        return (
          (map?.floors.some((f) => f.rooms.some((r) => enterable.has(r.room))) ?? false) &&
          [...haveItems].some((id) => itemsById.get(id)?.tags.includes("map"))
        );
      }
      // An island's camps, landmarks and relics need its map reached (5.6).
      if (kind === "camp" && of !== undefined) return enterable.has(of) && soothable.size > 0;
      if ((kind === "landmark" || kind === "relic") && of !== undefined) {
        const map = input.dungeons?.find(
          (d) => d.id === input.islands?.find((one) => one.id === of)?.dungeon,
        );
        return map?.floors.some((f) => f.rooms.some((r) => enterable.has(r.room))) ?? false;
      }
      if (kind === "kitchen") {
        // Pieces can be placed again and again, so one kind that stands is enough.
        return [...worldTileEntities].some((id) =>
          tileEntitiesById.get(id)?.tags.includes("kitchen"),
        );
      }
      // Sailing home anywhere needs a Helm standing, and a mast with sails (5.11).
      if (kind === "sailed") {
        const stands = (component: string) =>
          [...worldTileEntities].some((id) =>
            tileEntitiesById.get(id)?.components.some((one) => one.kind === component),
          );
        return stands("helm") && stands("mast");
      }
      // A district of a kind forms round a banner of that kind (v0.8, 5.8).
      if (kind === "district" || kind === "banners") {
        return [...worldTileEntities].some((id) =>
          tileEntitiesById.get(id)?.tags.includes("district_banner"),
        );
      }
      // v0.9's counters keyed by what did it (5.11): the piece or holder it needs.
      const needs =
        V09_KEYED[`${kind}:${of}`] ?? (of !== undefined ? undefined : V09_KEYED[kind ?? ""]);
      if (needs !== undefined) {
        return needs.startsWith("te.") ? worldTileEntities.has(needs) : haveItems.has(needs);
      }
      if (of === undefined) return true;
      // Meeting, talking to or befriending a villager needs them on the island.
      if (of.startsWith("villager.")) return arriving().some((one) => one.id === of);
      // Taking part in a festival needs it to open.
      if (of.startsWith("festival.")) {
        const festival = input.festivals?.find((one) => one.id === of);
        return festival !== undefined && possible({ flag: festival.opensWith });
      }
      if (of.startsWith("item.")) return haveItems.has(of);
      // A brew or a ritual by its recipe: its station stands and its inputs can be had.
      if (of.startsWith("recipe.")) {
        const recipe = input.recipes.find((one) => one.id === of);
        return (
          recipe !== undefined &&
          stationAvailable(recipe.station) &&
          recipe.inputs.every((one) => hasRef(one.ref))
        );
      }
      if (of.startsWith("species.")) return growing().has(of);
      // A harvest in a season, of some stars or with a mutation needs a crop to grow.
      const crops = [...growing()].flatMap((id) => {
        const grown = speciesById.get(id);
        return grown?.kind === "crop" ? [grown] : [];
      });
      if (of.startsWith("season.")) return crops.some((crop) => crop.seasons.includes(of));
      if (of.startsWith("mutation.") || /^[0-9]+$/.test(of)) return crops.length > 0;
      if (of.startsWith("fluid.")) return fluids.has(of);
      if (of.startsWith("pattern.")) {
        const controller = input.patterns?.find((one) => one.id === of)?.controller;
        return controller !== undefined && worldTileEntities.has(controller);
      }
      // A kind of tree, by its tag.
      for (const id of growing()) {
        const grown = speciesById.get(id);
        if (grown?.kind === "tree" && grown.tags?.includes(of)) return true;
      }
      return worldHas(of);
    }
    if ("distinct" in objective) return growing(objective.tag).size >= objective.atLeast;
    if ("standing" in objective) return worldHas(objective.standing);
    if ("flag" in objective) return flags.has(objective.flag);
    if ("project" in objective) return doneProjects.has(objective.project);
    if ("projects" in objective) return doneProjects.size >= objective.projects;
    if ("licensed" in objective) {
      const open = (input.licenses ?? []).filter((one) => one.requires.every(possible));
      return open.length >= objective.licensed;
    }
    if ("villagers" in objective) {
      // Inside an arrival, count the round before; anywhere else, everyone who can come.
      return (inArrival > 0 ? arrivedBefore : arriving().length) >= objective.villagers;
    }
    // Tiles, plots and free homes are a matter of time, not of what exists.
    return true;
  };

  /** Bee species a world can come to keep, and the islands whose maps are reached (v0.8, 5.3). */
  const beesReached = new Set<string>();
  const reachedIslands = new Set<string>();
  let changed = true;
  const add = (set: Set<string>, id: string) => {
    if (!set.has(id)) {
      set.add(id);
      changed = true;
    }
  };
  const addLoot = (table: LootTable) => {
    for (const roll of table.rolls) add(haveItems, roll.item);
  };

  while (changed) {
    changed = false;

    for (const id of [...worldBlocks]) {
      const block = blocksById.get(id);
      if (!block) continue;
      if (!block.unbreakable) {
        addLoot(block.drops);
        for (const [kind, table] of Object.entries(block.dropsWith ?? {})) {
          if (holdsTool(kind)) addLoot(table);
        }
      }
      const becomes = block.becomes;
      if (becomes?.hoe && holdsUse("till")) add(worldBlocks, becomes.hoe);
      if (becomes?.water && holdsUse("water")) add(worldBlocks, becomes.water);
      if (becomes?.dry) add(worldBlocks, becomes.dry);
      if (becomes?.idle) add(worldBlocks, becomes.idle.block);
      if (becomes?.ripe) add(worldBlocks, becomes.ripe.block);
      if (block.harvest) {
        addLoot(block.harvest.loot);
        add(worldBlocks, block.harvest.becomes);
      }
      if (becomes?.spread && worldBlocks.has(becomes.spread)) add(worldBlocks, becomes.spread);
      if (block.sprouts) add(worldTileEntities, block.sprouts);
      if (block.silken && !block.unbreakable && silken()) add(haveItems, block.silken);
    }

    for (const id of [...worldTileEntities]) {
      const te = tileEntitiesById.get(id);
      if (!te) continue;
      if (te.breakable) addLoot(te.breakable.drops);
      for (const component of te.components) {
        if (component.kind === "generator") {
          if (component.loot) addLoot(component.loot);
          for (const entry of component.table?.entries ?? []) add(haveItems, entry.item);
        }
        if (component.kind === "tank" && component.rain) add(fluids, component.rain.fluid);
        // A sap tap beside the Heartwood Tree drips sap into its tank (v0.9, 5.2).
        if (component.kind === "sapTap" && worldBlocks.has("block.heartwood_log")) {
          add(fluids, "fluid.sap");
        }
        // A Purifying Daisy turns the blocks beside it (D-248).
        if (component.kind === "purifier") {
          for (const turn of component.turns) {
            if (worldBlocks.has(turn.from)) add(worldBlocks, turn.into);
          }
        }
        if (component.kind === "accumulator") {
          if (Object.keys(component.values).some((item) => haveItems.has(item))) {
            add(haveItems, component.output.item);
          }
        } else if (component.kind === "growable") {
          const grown = speciesById.get(component.species);
          if (grown?.kind === "tree") {
            for (const cell of structuresById.get(grown.structure)?.cells ?? []) {
              add(worldBlocks, cell.block);
            }
          } else if (grown?.kind === "crop") {
            addLoot(grown.unripeDrops);
            // A thirsty crop only ripens if it can be watered.
            if (!grown.needsWater || holdsUse("water")) addLoot(grown.harvest);
          } else if (grown?.kind === "flower") {
            addLoot(grown.harvest);
          }
        }
      }
    }

    // Bees (v0.8, 5.3): a wild hive's species once the scoop is held where its hive
    // appears (home once Clover can live there, an island once its map is reached), then
    // every species its mutations reach. A bee's combs, and what they spin into.
    if ([...haveItems].some((id) => itemsById.get(id)?.tags.includes("scoop"))) {
      const clover = arriving().some((one) => one.id === "villager.clover");
      for (const [species, where] of Object.entries(WILD_HIVES)) {
        if (where === "home" ? clover : reachedIslands.has(where)) add(beesReached, species);
      }
    }
    for (const mutation of BEE_MUTATIONS) {
      if (beesReached.has(mutation.a) && beesReached.has(mutation.b)) {
        add(beesReached, mutation.result);
      }
    }
    if (beesReached.size > 0) {
      for (const id of ["item.princess", "item.drone"]) add(haveItems, id);
      // A queen is made in a bee house, which needs nothing a bee gives.
      if (worldHasTag(["apiary"]) || haveItems.has("item.bee_house")) add(haveItems, "item.queen");
      if (haveItems.has("item.queen")) {
        for (const species of beesReached) add(haveItems, `item.comb_${species.slice(4)}`);
      }
    }

    // Crop sticks between two grown parents sprout what they cross into (v0.8, 5.1).
    if (worldHas("crop_sticks")) {
      const grown = growing();
      for (const result of speciesById.values()) {
        if (result.kind === "tree" || !result.crosses) continue;
        if (!result.crosses.some((cross) => grown.has(cross.a) && grown.has(cross.b))) continue;
        addLoot(result.harvest);
        if (result.kind === "crop") addLoot(result.unripeDrops);
      }
    }

    for (const id of [...haveItems]) {
      const item = itemsById.get(id);
      if (!item) continue;
      if (item.use?.kind === "fill") add(haveItems, item.use.becomes);
      // The ember charm sparks an ember mote into a machine (v0.9, 5.2).
      if (item.charm?.use === "ember") add(haveItems, "item.ember_mote");
      // A faint constellation traced at an observatory gives a shifting star (v0.9, 5.3).
      if (id === "item.brass_telescope" && haveItems.has("item.starstone")) {
        add(haveItems, "item.shifting_star");
        // A faint constellation traced there leaves stardust (v0.9, D-357).
        add(haveItems, "item.stardust");
      }
      // Iron ore under a beam of Starlight at night turns to starmetal ore (v0.9, 5.3).
      if (
        id === "item.collector_crystal" &&
        haveItems.has("item.linking_wand") &&
        haveItems.has("item.iron_chunk")
      ) {
        add(haveItems, "item.starmetal_ore");
      }
      // A lightwell on starmetal ore turns a rock crystal celestial with stardust (v0.9, D-357).
      if (
        id === "item.lightwell" &&
        haveItems.has("item.starmetal_ore") &&
        haveItems.has("item.stardust") &&
        haveItems.has("item.rock_crystal")
      ) {
        add(haveItems, "item.celestial_crystal");
      }
      if (item.charges) add(haveItems, item.charges.emptyItem);
      if (item.holds) add(fluids, item.holds);
      for (const [fluid, filled] of Object.entries(item.fills ?? {})) {
        if (fluids.has(fluid) && tankFor(fluid)) add(haveItems, filled);
      }
      if (item.use?.kind === "plot") {
        // Any feature can be picked sooner or later: a plot's offer is three of them.
        for (const feature of input.plotFeatures ?? []) {
          for (const fill of feature.fills) add(worldBlocks, fill.block);
          for (const placed of feature.tileEntities) add(worldTileEntities, placed.def);
          for (const placed of feature.structures) {
            for (const cell of structuresById.get(placed.structure)?.cells ?? []) {
              add(worldBlocks, cell.block);
            }
          }
        }
      }
      if (item.use?.kind === "pod") {
        for (const outcome of input.podOutcomes ?? []) {
          if (outcome.effect.kind === "items") addLoot(outcome.effect.loot);
        }
      }
      if (item.use?.kind === "open") {
        for (const entry of item.use.table.entries) add(haveItems, entry.item);
      }
      // A spore turns a log in the world into a mushroom log (6.6).
      if (item.use?.kind === "convert" && worldBlocks.has(item.use.block)) {
        add(worldTileEntities, item.use.into);
      }
      // A house kit puts up its structure at once (6.6).
      if (item.use?.kind === "kit") {
        const built = structuresById.get(item.use.structure);
        for (const cell of built?.cells ?? []) add(worldBlocks, cell.block);
        for (const piece of built?.pieces ?? []) add(worldTileEntities, piece.te);
      }
      // An animal in its basket makes its product in a barn (5.9). A barn is
      // a room with a trough and a feeder, all of it made at the workbench.
      if (item.use?.kind === "animal") {
        const wanted = item.use.animal;
        const animal = input.animals?.find((one) => one.id === wanted);
        if (animal) add(haveItems, animal.product);
      }
      // A pet that finds brings things from its table (5.9).
      if (item.use?.kind === "pet") {
        for (const id of item.use.pets) {
          for (const entry of input.pets?.find((one) => one.id === id)?.finds?.entries ?? []) {
            add(haveItems, entry.item);
          }
        }
      }
      // A kit turns a chest that stands into the next one (6.11).
      if (item.use?.kind === "upgrade" && worldTileEntities.has(item.use.from)) {
        add(worldTileEntities, item.use.into);
      }
      const places = item.places;
      if (places === undefined) continue;
      if (places.startsWith("block.")) {
        // A block needs something to be placed against.
        if (worldBlocks.size > 0) add(worldBlocks, places);
      } else if (worldHasTag(tileEntitiesById.get(places)?.placeOn)) {
        add(worldTileEntities, places);
      }
    }

    // A Foundry (6.2) melts what it is given once its pattern can stand and
    // magma can be poured in, and alloys what it holds.
    for (const id of [...worldTileEntities]) {
      const te = tileEntitiesById.get(id);
      const foundry = te?.components.find((c) => c.kind === "foundry");
      const controller = te?.components.find((c) => c.kind === "multiblockController");
      if (!foundry || controller?.kind !== "multiblockController") continue;
      const pattern = input.patterns?.find((one) => one.id === controller.pattern);
      const formable =
        pattern !== undefined &&
        pattern.cells.every(
          (cell) =>
            cell.empty === true ||
            (cell.block !== undefined && worldBlocks.has(cell.block)) ||
            (cell.tileEntity !== undefined && worldTileEntities.has(cell.tileEntity)) ||
            (cell.tag !== undefined && worldHasTag([cell.tag])),
        ) &&
        (pattern.atLeast ?? []).every((need) => worldTileEntities.has(need.tileEntity));
      if (!formable || !fluids.has(MAGMA)) continue;
      for (const held of [...haveItems]) {
        const melts = itemsById.get(held)?.melts;
        if (melts) add(fluids, melts.fluid);
      }
      for (const fluid of input.fluids ?? []) {
        if (fluid.alloy?.every((part) => fluids.has(part.fluid))) add(fluids, fluid.id);
      }
    }

    // A festival's prizes and the seed hunt's pods, once the festival can open (5.14).
    for (const festival of input.festivals ?? []) {
      if (!possible({ flag: festival.opensWith })) continue;
      // What everyone who came takes home, and a treat for a costume (v0.9, 5.10).
      if (festival.keepsake) add(haveItems, festival.keepsake);
      if (festival.treat) add(haveItems, festival.treat);
      for (const game of festival.games) {
        if (game.pod) add(haveItems, game.pod);
        for (const prize of game.prizes) for (const one of prize.items) add(haveItems, one.item);
      }
    }

    // What a villager's service makes from a stack of the bag (D-189), once they can arrive.
    for (const service of input.services ?? []) {
      const makes = service.makes;
      if (!makes || haveItems.has(makes.item) || !hasRef(makes.takes)) continue;
      if (arriving().some((villager) => villager.id === service.villager))
        add(haveItems, makes.item);
    }
    // Wick's page (D-267), once Wick can arrive and the lectern has put an enchant on something.
    for (const service of input.services ?? []) {
      if (service.kind !== "lift_enchant") continue;
      if (!arriving().some((villager) => villager.id === service.villager)) continue;
      const lectern = input.items.some((item) => {
        const placed = item.places ? tileEntitiesById.get(item.places) : undefined;
        return haveItems.has(item.id) && placed?.components.some((c) => c.kind === "lectern");
      });
      if (!lectern) continue;
      for (const item of input.items) {
        if (item.tags.includes("enchanted_page")) add(haveItems, item.id);
      }
    }

    // A critic's plaque (v0.8, 5.9), once a cafe can be rung: its bell and the cafe permit's flag.
    {
      const bell = input.items.some((item) => {
        const placed = item.places ? tileEntitiesById.get(item.places) : undefined;
        return haveItems.has(item.id) && placed?.tags.includes("cafe_bell") === true;
      });
      if (bell) {
        for (const item of input.items) {
          if (item.places && tileEntitiesById.get(item.places)?.tags.includes("plaque")) {
            add(haveItems, item.id);
          }
        }
      }
    }

    // Bugs (v0.8, 5.11), once a bug net can be had.
    if ([...haveItems].some((id) => itemsById.get(id)?.tags.includes("bug_net"))) {
      for (const item of input.items) if (item.tags.includes("bug")) add(haveItems, item.id);
    }

    for (const recipe of input.recipes) {
      if (doneRecipes.has(recipe.id)) continue;
      if (!stationAvailable(recipe.station)) continue;
      if (!recipe.inputs.every((input) => hasRef(input.ref))) continue;
      // A price in Pels needs a way to earn them.
      if (recipe.pels !== undefined && !earning()) continue;
      if (recipe.fluidIn && !fluids.has(recipe.fluidIn.fluid)) continue;
      // Nectar comes from a magic flower that makes it (D-248).
      if (recipe.nectar !== undefined && !nectarMade()) continue;
      add(doneRecipes, recipe.id);
      if (recipe.fluidOut) add(fluids, recipe.fluidOut.fluid);
      for (const output of recipe.outputs) add(haveItems, output.item);
      if (recipe.loot) addLoot(recipe.loot);
    }

    // A brew that matches nothing gives the cauldron's cloudy brew (v0.7, call 37).
    for (const id of worldTileEntities) {
      for (const c of tileEntitiesById.get(id)?.components ?? []) {
        if (c.kind === "cauldron" && heatInWorld() > 0) add(haveItems, c.cloudy);
      }
    }

    const cooks = cookingStations();
    const anyFood = [...haveItems].some((id) => itemsById.get(id)?.food !== undefined);
    if (anyFood) for (const plain of cooks.values()) add(haveItems, plain);
    for (const recipe of input.cookRecipes ?? []) {
      if (doneCooking.has(recipe.id) || !cooks.has(recipe.station)) continue;
      if (!recipe.needs.every(fills)) continue;
      add(doneCooking, recipe.id);
      add(haveItems, recipe.dish);
    }

    if (stationAvailable(TOOL_BENCH) && holdsPart("handle") && holdsPart("binding")) {
      for (const item of input.items) {
        const tool = item.tool;
        if (tool && holdsPart("head", tool.kind, tool.parts.head)) add(haveItems, item.id);
      }
    }

    // Fishing (6.8): a rod cast off the island's edge, or into water that stands.
    if (holdsTool("rod")) {
      if ([...haveItems].some((id) => itemsById.get(id)?.tags.includes("void_lure"))) {
        for (const find of balance.fishing.voidFinds) add(haveItems, find.item);
      }
      const pond = worldHasTag(["water"]);
      for (const one of input.fish ?? []) {
        // The void bites at night off the edge with a void lure in the bag (v0.8, 5.12).
        const lure = [...haveItems].some((id) => itemsById.get(id)?.tags.includes("void_lure"));
        if (lure && one.where.includes("void")) add(haveItems, one.item);
        if (one.where.includes("cloud") || (pond && one.where.includes("pond"))) {
          add(haveItems, one.item);
        }
      }
    }

    // A community project opens once it can be proposed and everything it needs can be had (5.6).
    for (const project of input.projects ?? []) {
      if (doneProjects.has(project.id)) continue;
      if (!project.requires.every(possible)) continue;
      if (!project.needs.every((need) => haveItems.has(need.item))) continue;
      if (!(project.fluids ?? []).every((need) => fluids.has(need.fluid))) continue;
      add(doneProjects, project.id);
      add(flags, project.perk);
      const built = structuresById.get(project.structure);
      for (const cell of built?.cells ?? []) add(worldBlocks, cell.block);
      for (const piece of built?.pieces ?? []) add(worldTileEntities, piece.te);
    }

    for (const quest of input.quests ?? []) {
      if (doneQuests.has(quest.id)) continue;
      if (!quest.needs.every((need) => doneQuests.has(need))) continue;
      if (quest.opensWith !== undefined && !flags.has(quest.opensWith)) continue;
      if (!quest.objectives.every(possible)) continue;
      add(doneQuests, quest.id);
      for (const reward of quest.rewards.items ?? []) add(haveItems, reward.item);
      for (const flag of quest.rewards.flags ?? []) add(flags, flag);
    }

    // A villager's story step gives its rewards once the villager can arrive and its asks can hold.
    for (const step of input.chainSteps ?? []) {
      if (!arriving().some((one) => one.id === step.villager)) continue;
      if (!step.objectives.every(possible)) continue;
      for (const reward of step.rewards.items ?? []) add(haveItems, reward.item);
    }

    // A dungeon island (D-106), once it has docked: its chests, and what its
    // creatures drop and give when soothed, for a player who holds a weapon.
    const armed = [...haveItems].some((id) => itemsById.get(id)?.weapon !== undefined);
    // A biome island is reached by a sky-boat set down on a dock (5.5, 5.6).
    const sails = [...haveItems].some((id) => itemsById.get(id)?.use?.kind === "boat");
    for (const dungeon of input.dungeons ?? []) {
      if (!dungeon.docksAfter.every((quest) => doneQuests.has(quest))) continue;
      if (!sails && input.islands?.some((one) => one.dungeon === dungeon.id)) continue;
      // An island a villager opens is found once they can live on the island (D-224).
      const opener = input.islands?.find((one) => one.dungeon === dungeon.id)?.opens;
      if (opener && !arriving().some((villager) => villager.id === opener)) continue;
      const placed = new Set(dungeon.floors.flatMap((floor) => floor.rooms.map((r) => r.room)));
      for (const room of input.rooms ?? []) {
        if (!placed.has(room.id)) continue;
        add(enterable, room.id);
        for (const chest of room.chests ?? []) {
          for (const one of chest.items ?? []) add(haveItems, one.item);
          if (chest.loot) addLoot(chest.loot);
        }
        // The breakable blocks its map lays (an island's own wood and stone, 5.6),
        // and the machines it stands, which work like any (Storm Reef's lightning rods, D-197).
        for (const column of Object.values(room.legend)) {
          const piece = column.te ? tileEntitiesById.get(column.te) : undefined;
          if (piece?.components.some((c) => c.kind === "processor"))
            add(worldTileEntities, piece.id);
          for (const id of column.blocks ?? []) {
            const block = blocksById.get(id);
            if (block && !block.unbreakable) addLoot(block.drops);
          }
        }
        // What a room gives for its puzzle (a vine seed, blocks for a bridge or the plates).
        for (const one of room.puzzle?.gives ?? []) add(haveItems, one.item);
        // An island's buried chest, once its treasure map is held (D-186).
        const island = input.islands?.find((one) => one.dungeon === dungeon.id);
        if (island) add(reachedIslands, island.id);
        const buried = island?.treasure;
        const mapped = [...haveItems].some((id) => itemsById.get(id)?.use?.kind === "treasure_map");
        const first = room === input.rooms?.find((r) => placed.has(r.id));
        if (buried && mapped && first) addLoot(buried.loot);
        // The blocks its seed sets (ore veins, D-149): what they drop when broken (D-188).
        for (const seeded of first ? (island?.seeded ?? []) : []) {
          for (const one of seeded.set) {
            const block = blocksById.get(one.of);
            if (!block || block.unbreakable) continue;
            addLoot(block.drops);
            for (const table of Object.values(block.dropsWith ?? {})) addLoot(table);
          }
        }
        // A trapped villager its puzzle frees comes home on their flag (D-152).
        if (room.captive) add(flags, `freed.${room.captive.villager}`);
        if (!armed) continue;
        for (const spawn of [...(room.spawns ?? []), ...(room.waves ?? []).flat()]) {
          add(soothable, spawn.creature);
          const creature = (input.creatures ?? []).find((one) => one.id === spawn.creature);
          if (!creature) continue;
          addLoot(creature.drops);
          for (const one of creature.soothed?.gives ?? []) add(haveItems, one.item);
          for (const one of creature.champion?.gives ?? []) add(haveItems, one.item);
          for (const attack of [
            creature.attacks,
            ...(creature.phases ?? []).map((p) => p.attacks),
          ].flat()) {
            const called = (input.creatures ?? []).find((one) => one.id === attack.summons);
            if (called) addLoot(called.drops);
          }
        }
      }
    }

    // The Eddy (5.10), once it has docked: its islet's pieces, and for a player
    // who holds a weapon what its waves and boss give, the chest and its tokens.
    for (const eddy of input.eddies ?? []) {
      if (!eddy.docksAfter.every((quest) => doneQuests.has(quest))) continue;
      const islet = input.zoneTemplates?.find((one) => one.id === eddy.islet);
      for (const placed of islet?.tileEntities ?? []) add(worldTileEntities, placed.def);
      if (!armed) continue;
      add(haveItems, eddy.token);
      addLoot(eddy.chest);
      for (const id of [...eddy.waves.flatMap((wave) => wave.creatures), eddy.boss]) {
        add(soothable, id);
        const creature = (input.creatures ?? []).find((one) => one.id === id);
        if (!creature) continue;
        addLoot(creature.drops);
        for (const one of creature.soothed?.gives ?? []) add(haveItems, one.item);
      }
    }

    // The ritual can always be done once the capstone is, and stands what it stands.
    for (const bloom of input.blooms ?? []) {
      if (!doneQuests.has(bloom.capstone)) continue;
      for (const flag of bloom.flags) add(flags, flag);
      for (const piece of bloom.stands ?? []) add(worldTileEntities, piece.te);
    }

    // A Shared Note is copied at a Research Desk with paper and ink (v0.7, 5.6, D-255).
    const deskStands = [...worldTileEntities].some((id) =>
      tileEntitiesById.get(id)?.tags?.includes("research_desk"),
    );
    if (deskStands && haveItems.has("item.paper") && haveItems.has("item.ink")) {
      for (const item of input.items) if (item.use?.kind === "note") add(haveItems, item.id);
    }

    // An Alembic over a fire turns what a player holds into its aspects' phials (v0.7, 5.6).
    const alembicStands = [...worldTileEntities].some((id) =>
      tileEntitiesById
        .get(id)
        ?.components.some((one) => one.kind === "processor" && one.distills === true),
    );
    if (alembicStands && input.aspectsByTag) {
      thingAspectsOf ??= deriveAspects({
        items: input.items,
        recipes: input.recipes,
        blocks: input.blocks,
        tileEntities: input.tileEntities,
        creatures: input.creatures ?? [],
        byTag: input.aspectsByTag,
        ...(input.aspectsById ? { byId: input.aspectsById } : {}),
      });
      const phials = new Map<string, string>();
      for (const item of input.items) {
        const own = item.aspects?.[0];
        if (item.tags.includes("phial") && own) phials.set(own.aspect, item.id);
      }
      for (const id of [...haveItems]) {
        for (const one of thingAspectsOf.get(id) ?? []) {
          const phial = phials.get(one.aspect);
          if (phial) add(haveItems, phial);
        }
      }
    }

    // A calling chosen at a Calling Stone gives its tool (v0.7, 5.1).
    if (callingStoneStands()) {
      for (const calling of input.callings ?? []) add(haveItems, calling.tool);
    }
  }

  return {
    unreachableItems: input.items.map((i) => i.id).filter((id) => !haveItems.has(id)),
    unreachableRecipes: input.recipes.map((r) => r.id).filter((id) => !doneRecipes.has(id)),
    unreachableCookRecipes: (input.cookRecipes ?? [])
      .map((r) => r.id)
      .filter((id) => !doneCooking.has(id)),
    unreachableQuests: (input.quests ?? []).map((q) => q.id).filter((id) => !doneQuests.has(id)),
    unreachableProjects: (input.projects ?? [])
      .map((one) => one.id)
      .filter((id) => !doneProjects.has(id)),
  };
}
