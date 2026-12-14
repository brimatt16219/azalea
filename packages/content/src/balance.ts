/**
 * Every tunable number in the game lives here, never inline in rules.
 * Values are the starting values from the design docs and change after playtests.
 */
export const balance = {
  world: {
    /** Members per world (D-018). */
    maxMembers: 8,
    /** A world with nobody in it stays in memory this long, frozen, so a quick return finds it loaded. */
    emptyLingerSec: 60,
    /** How often a world with players in it saves. */
    saveIntervalSec: 60,
    /** A save that fails is tried again after 1 s, then 2, 4 and so on, up to this. */
    saveRetryMaxSec: 30,
    /** Players are told once saving has failed for this long. */
    saveTroubleAfterSec: 300,
  },
  accounts: {
    /** A guest who is in no world is removed after this many days away. Guests in a world are kept forever. */
    guestCleanupDays: 30,
  },
  /** Bug reports sent from inside the game (issue 241, D-300). */
  bugReports: {
    /** The longest report a player can write, in characters (matches the database check). */
    textMax: 2000,
    /** Reports one account may send in an hour. The sixth is refused kindly. */
    perHour: 5,
    /** The largest screenshot the server takes, in bytes of PNG. */
    screenshotMaxBytes: 1_500_000,
    /** A screenshot is scaled down by whole steps until it is no wider than this. */
    screenshotMaxWidth: 960,
    /** Reports and their screenshots are removed after this many days. */
    keepDays: 180,
    /** Console errors kept to send with a report, newest last. */
    consoleErrors: 5,
    /** Reports a device keeps waiting to be sent. The oldest goes when one more is added. */
    queueMax: 5,
  },
  invites: {
    codeLength: 8,
    /** An invite works for a week. */
    expiresSec: 7 * 24 * 60 * 60,
    /** Enough for a whole friend group from one link. */
    uses: 8,
  },
  // v0.1 "First Tree" starting values (docs/20-milestone-v0.1-spec.md, 5.6).
  // Lengths are in tiles, heights in half layers, times in seconds.
  player: {
    /** Tiles per second. */
    moveSpeed: 4,
    /** Tiles per second a body slides on ice, cell to cell, until something stops it (v0.5, D-187). */
    slideSpeed: 7,
    /** Tiles per second a body glides over a gap (the Gust Cloak, v0.5, D-195). */
    glideSpeed: 6,
    /**
     * Tiles past the edge a body may glide without a cloak or a glider: none.
     * The Gust Cloak's `glide` stat adds to it.
     */
    glideTiles: 0,
    /**
     * Tiles a glide reaches for each layer it drops, without a glider: none.
     * The glider held adds 3 (`glideDrop`, D-197).
     */
    glideDrop: 0,
    /** How far away a player can break, place and use things, in tiles. */
    reach: 4,
    /** The body reaches this far from its center to the east and the west. */
    bodyHalfWidth: 0.3,
    /**
     * And this far to the north and the south (issue #187, D-169): a shallow
     * box, so feet meet what is in front of them, and slip a little behind a
     * chest or a block to the south, as the picture shows them.
     */
    bodyBack: 0.15,
    bodyFront: 0.05,
    /** Clear cells needed above the ground to stand there. */
    headroomCells: 2,
    /** Highest step up without stairs: one half layer (a slab). */
    maxStepUpHalf: 1,
    /** Deepest hop down without Leap: 3 layers. */
    maxHopDownHalf: 6,
    /** Drops deeper than this come with a short landing pause. */
    softLandingHalf: 2,
    landingPauseSec: 0.2,
    leapLandingPauseSec: 0.4,
    /** Time between falling into the void and standing at spawn again. */
    respawnSec: 1.5,
    /** A disconnected character stays this long so a reconnect can resume. */
    disconnectGraceSec: 30,
  },
  tools: {
    handPower: 1,
    /** Breaking with the wrong kind of tool takes this many times longer, and still drops. */
    wrongToolFactor: 3,
    // Modular tools (docs/24-milestone-v0.3-spec.md, 5.11 and 6.3).
    maxLevel: 10,
    /** Tool XP in all to reach levels 2 to 10. */
    xpToLevel: [30, 80, 160, 280, 450, 680, 980, 1350, 1800],
    /** A tool gains a modifier slot at each of these levels. */
    modifierLevels: [2, 4, 6, 8, 10],
    speedPerLevel: 0.03,
    /** Speed and durability per quality step above 1. */
    qualitySpeed: 0.1,
    qualityDurability: 0.15,
    /** Share of max durability one repair item brings back at the anvil. */
    repairPerItem: 0.25,
    /** Haste adds this much speed a level, up to `hasteMax` levels. */
    haste: 0.1,
    hasteMax: 3,
    /** Tiles further a Reach tool reaches. */
    reach: 1,
    /** Waterings in a full can. */
    canUses: 40,
    /** The keen trait holds while a tool has more than this share of its durability. */
    healthyAbove: 0.25,
  },
  inventory: {
    hotbarSlots: 9,
    bagSlots: 27,
  },
  drops: {
    /** Drops drift toward a player this close. */
    magnetRadius: 2,
    pickupRadius: 0.5,
    /** Tiles per second while drifting. */
    magnetSpeed: 6,
    mergeRadius: 1,
    /**
     * A drop nobody picks up for this much live time goes to the lost and
     * found basket (D-058). It fades only when the basket has no room.
     */
    despawnSec: 600,
    /** It blinks for this long first. */
    blinkSec: 30,
    /** The player who dropped it cannot pick it up again for this long. */
    ownDropDelaySec: 2,
  },
  // v0.2 "Sprout" stage B (docs/23-milestone-v0.2-spec.md, 5.11).
  sieve: {
    /** One shake of a sieve. */
    workSec: 1.5,
    /** Skysilver in dust through an iron mesh in the Storm Belt (v0.5, D-194); half again through skysilver. */
    stormSkysilver: 0.06,
    /** Spark dust in dust through an iron mesh (v0.6, 5.3); half again through skysilver. */
    sparkDust: 0.05,
    /** Salt in sand through an iron mesh (v0.6, 5.3); half again through skysilver. */
    salt: 0.08,
    /** A gem from gravel through an iron or a skysilver mesh (v0.7, 5.11), shared by the six. */
    gemIron: 0.005,
    /** Rock crystal from gravel through an iron or a skysilver mesh, from the third Blooming (v0.9, 5.3). */
    rockCrystal: 0.005,
    gemSkysilver: 0.01,
  },
  // v0.3 "Forge and Kitchen" stage A (docs/24-milestone-v0.3-spec.md, 5.11).
  furnace: {
    /** A chunk of ore to an ingot. */
    smeltSec: 10,
    /** Glass, brick and charcoal: what the kiln does in 12 s. */
    quickSec: 6,
  },
  forge: {
    /** Ingots in a tool head at the anvil. A handle or binding takes one. */
    headIngots: 3,
    /** Ingots in a sickle blade or a can body. */
    bladeIngots: 2,
  },
  /**
   * The Steam Turbine (v0.6, 5.6, D-223): SP while its boiler is hot and
   * has water. It steams in cycles: each takes `cycleSec` of water (1,000 mb
   * a minute) and, from the firebox, magma or a lit fuel.
   */
  turbine: {
    sp: 256,
    cycleSec: 15,
    waterPerMin: 1000,
    magmaPerCycle: 25,
    waterMb: 4000,
    magmaMb: 2000,
  },
  /**
   * The Silent Foundry (v0.6, 5.8, 6.11): a socket stays powered this long
   * after a Charge Glove hit, a pylon stays cut this long, a machine creature
   * sits stunned this long; at home the glove powers a machine this long, and
   * throws again only after its wait.
   */
  // Starwatch (v0.9, 5.8, D-368): how long the Starbeam Lens charges a star socket.
  starwatch: {
    socketSec: 12,
    // Otis's winding (D-370): a golem works this many times as fast for a game hour.
    windMul: 2,
  },
  foundryIsland: {
    socketSec: 10,
    pylonSec: 12,
    stunSec: 4,
    stunMul: 1.5,
    gloveHomeSec: 10,
    gloveWaitSec: 30,
  },
  /**
   * The Phial Sling (v0.7, 5.10): a compound's two parents count together when
   * shot within `partsSec`. At home a Growth shot grows a crop a stage (a crop
   * once a day) and a Water shot waters farmland within `waterRadius`. A Light
   * shot leaves a lamp of `lampLight` where it lands, until 6:00 (D-268).
   */
  phialSling: { partsSec: 4, waterRadius: 1, lampLight: 4 },
  /** The Overgrown Ark (v0.8, 5.15): smoke quiets a comb ward this long; old crop sticks sprout a cross this long after both seeds. */
  ark: { wardSec: 12, crossSec: 6 },
  /** The Storm Engine (v0.6, 5.6): SP always, doubled in rain and in the Storm Belt. */
  stormEngine: { sp: 1024, stormMul: 2, region: "region.storm_belt" },
  /** The Foundry (D-077, spec 6.2). */
  foundry: {
    tankMb: 4000,
    /** Magma it holds, poured in by the bucket. */
    magmaMb: 4000,
    /** Each input slot melts one thing in this long, all four at once. */
    meltSec: 20,
    /** Burnt only while something melts. A Foundry melts with at least a minute's worth. */
    magmaPerMin: 100,
    mbPerChunk: 200,
    mbPerIngot: 100,
    mbPerNugget: 11,
    /** Parts of copper and tin in bronze. */
    bronze: { copper: 75, tin: 25 },
    /** How far from a controller a changed block makes it look at its pattern again. */
    formRange: 2,
  },
  /** Casting tables and basins (6.2): what a cast takes, and how long it cools. */
  casting: {
    ingotSec: 5,
    partSec: 10,
    blockSec: 20,
    headMb: 300,
    bladeMb: 200,
    fittingMb: 100,
    blockMb: 900,
    /** Smithing XP for every 100 mb cast, to whoever takes it out (D-061). */
    xpPer100Mb: 2,
  },
  /** Hearts (D-087, spec 6.1). Food heals them. */
  character: {
    hearts: 5,
    /** Health points in one heart, so a turnip heals a little and a dish a heart or two. */
    hpPerHeart: 20,
    /** Distinct dishes eaten, and the hearts each step adds for good. */
    varietyHearts: [
      { dishes: 10, hearts: 1 },
      { dishes: 25, hearts: 1 },
    ],
  },
  fluids: {
    /** A full bucket, and what a tank gives an empty one. */
    bucketMb: 1000,
    /** What one charge of a bucket pours. */
    chargeMb: 250,
  },
  machines: {
    /** A heat source warms machines this many cells away, in the four directions. */
    heatRange: 1,
    /** While it rains, open tanks get their share of rain this often. */
    rainEverySec: 3,
  },
  // Stage D (5.11).
  drift: {
    /** A net catches this much faster on a windy day, and when its open side faces the current. */
    windyFactor: 1.5,
    facingFactor: 1.5,
  },
  growing: {
    /** Bone meal brings a sapling this much closer to a tree (6.6). */
    fertilizeTreeSec: 60,
  },
  // v0.3 stage B, Fields in Season (docs/24-milestone-v0.3-spec.md, 5.4 and 6.4).
  farming: {
    /**
     * A "day" in the crop table of 5.4, in seconds. Crops grow in minutes, so a
     * table day is the turnip's scale: 4 of them make a turnip.
     */
    growthDaySec: 120,
    /** Speed feed makes a crop grow this much faster. */
    speedFeed: 1.25,
    quality: {
      /** Chances in percent of 1, 2, 3 and 4 stars, on plain farmland and on rich loam. */
      base: [70, 22, 7, 1],
      loam: [40, 35, 20, 5],
      /** Each Farming level moves this many percent from 1 star to 2. */
      perFarmingLevel: 0.5,
      /** A crop watered on every day it grew moves this many percent from 1 star to 3. */
      everyDayWatered: 5,
    },
    /** Table days from fruit sapling to tree. */
    fruitTreeDays: 12,
    /** Calendar days between fruit, in the tree's season. */
    fruitEveryDays: 3,
    fruitPerPick: 3,
    /** Calendar days for a mushroom log to grow one mushroom, and how many it holds. */
    mushroomEveryDays: 2,
    mushroomMax: 4,
  },
  /** The kitchen (docs/24-milestone-v0.3-spec.md, 5.6 and 6.7). */
  cooking: {
    /** Ingredient slots on a cooking station. */
    slots: 5,
    /** How long a dish takes at each station. The mixing bowl is at once. */
    potSec: 30,
    skilletSec: 10,
    ovenSec: 45,
    bowlSec: 0,
    /** v0.8 (5.6): the grill, smokehouse, steamer, dessert bench and drink bar. */
    grillSec: 12,
    smokeSec: 40,
    steamSec: 25,
    dessertSec: 15,
    barSec: 0,
    /** Mastery (5.6): cooks of a named recipe for each star, and what each star gives. */
    masteryCooks: [10, 30, 60],
    masteryTime: 0.1,
    masterySecond: 0.05,
    /** Letters in a signature dish's name. */
    signatureChars: 24,
    /** The quern: wheat to flour, sugar beet to sugar. */
    quernSec: 2,
    /** A named dish heals what it needs would heal raw, times this. */
    healMul: 1.5,
    /** Each ingredient past what a recipe needs adds this much of its healing. */
    extraIngredientHeal: 0.5,
    /** A plain dish heals this much of what its ingredients would raw. */
    plainHeal: 0.8,
    /** A dish's buff at 0 stars: 3 game hours. */
    buffSec: 180,
    starsPerCookingLevel: 0.1,
    healPerStar: 0.15,
    buffSecPerStar: 0.25,
    /** Cooking XP: for each dish, for each ingredient in it, and once for each named recipe found. */
    xpPerDish: 5,
    xpPerIngredient: 2,
    xpDiscovery: 25,
  },
  plots: {
    /** A land plot is this many tiles on a side (D-059). */
    size: 12,
    /**
     * Columns between the grid of plots and the zone's edge, on each side. The
     * grid is as many plots as fit inside (3 in a 48 wide zone, 5 in 72), and
     * its middle one holds the starter island.
     */
    margin: 6,
    /** What a plot's ground is made of, and the layer its grass is on. */
    ground: { layer: 8, top: "block.grass", under: "block.dirt" },
    /** How many plots a world can have raised, by Blooms done. */
    cap: [6, 9, 14, 24, 36, 999],
    /** How many features are offered for a plot. */
    offers: 3,
    /** About how many grass tiles a plot rises with. */
    startTiles: 36,
  },
  helpers: {
    /** How many tiny helpers a world can keep at work, by Blooms done. */
    cap: [4, 8, 12, 16, 20],
  },
  breaking: {
    /** A half-broken thing nobody touches for this long is whole again. */
    forgetSec: 2,
  },
  rules: {
    grassSpreadEverySec: 60,
    grassSpreadChance: 0.25,
    tallGrassEverySec: 120,
    tallGrassChance: 0.02,
    /** At most one tall grass per this many grass blocks. */
    tallGrassPerGrass: 6,
    leafDecayMinSec: 20,
    leafDecayMaxSec: 40,
    /** Leaves stay while a log is within this many cells. */
    leafLogRange: 4,
    /** How often the safety net checks whether the island needs a gift (D-045). */
    giftEverySec: 60,
  },
  bucket: {
    fillSec: 2,
  },
  chat: {
    maxLength: 200,
    /** How long a chat line floats over its speaker's head, at least, and more per character. */
    bubbleSec: 4,
    bubblePerCharSec: 0.05,
    /** At most this many lines stack over one speaker, oldest on top (issue #173). */
    bubbleStack: 3,
    /** How long hearts show over a player after their health changes (issue #183). */
    heartsOverHeadSec: 3,
    historyOnJoin: 50,
    keptLines: 200,
  },
  net: {
    patchHz: 10,
    interpolationMs: 100,
    maxInputDtMs: 100,
    inputCreditCapMs: 250,
    /** This many inputs faster than real time, inside the window, and the player is told. */
    speedStrikes: 3,
    speedStrikeWindowSec: 5,
    /** Token buckets per player and message class: how many at once, and how many more each second. */
    rates: {
      move: { burst: 40, perSec: 30 },
      action: { burst: 20, perSec: 10 },
      chunks: { burst: 16, perSec: 4 },
      chat: { burst: 5, perSec: 0.5 },
      /** Hooks and reel taps (D-079). */
      minigame: { burst: 20, perSec: 20 },
      /** Build mode strokes (6.12). */
      build: { burst: 4, perSec: 2 },
    },
  },
  // v0.2 "Sprout" starting values (docs/23-milestone-v0.2-spec.md, 5.11). Each stage adds its own.
  skills: {
    /** XP to the next level is round(xpBase * level ^ xpPower). */
    xpBase: 60,
    xpPower: 1.7,
    cap: 50,
    /** A perk point every this many levels. Counted from v0.2, spent later. */
    perkEvery: 5,
    /** Smithing XP for bringing a worn tool back to full. */
    repairXp: 2,
    repairSkill: "skill.smithing",
  },
  almanac: {
    /** Quests a character can pin to the HUD. */
    pins: 10,
    /** How often the slow objectives (tiles, plots, beds per player) are counted. */
    censusEverySec: 5,
  },
  // Stage C, Days (docs/23-milestone-v0.2-spec.md, 3.2 and 5.11).
  time: {
    /** One game hour is 55 real seconds (v0.9, 6.1): a day stays about 20 real minutes. */
    ticksPerHour: 1100,
    /** A day shows 6:00 to 4:00. The small hours pass in a blink (D-053, v0.9 call 22). */
    hoursPerDay: 22,
    dayStartHour: 6,
    /** Night is 18:00 to 4:00, about 9 real minutes of dark (v0.9, D-324). */
    nightStartHour: 18,
    daysPerSeason: 14,
    /** How long a night without sleep is felt. */
    woozyHours: 2,
    woozy: "modifier.woozy",
  },
  sleep: {
    /** The night can be skipped from this hour on. */
    fromHour: 20,
    /** How long the others have to say "Stay up". */
    voteSec: 60,
    /** Everyone in bed: the night is skipped after this long. */
    settleSec: 3,
    /** Lying down for this long, at any hour, takes woozy away. */
    restSec: 3,
  },
  away: {
    /** Coming back after less than this shows no summary. */
    summaryAfterSec: 120,
    /** Whoever joins this soon after the first one back gets the summary too. */
    summaryForSec: 60,
  },
  bankedTime: {
    /** Cap on offline progress for crops and machines, in real seconds (docs/02-netcode.md). */
    baseCapSec: 60 * 60,
    maxCapSec: 12 * 60 * 60,
  },
  // Stage E, Blooming (docs/23-milestone-v0.2-spec.md, 5.11 and 6.11).
  rooms: {
    /** A home is at least this many floor tiles, and the fill gives up past the most. */
    minTiles: 12,
    maxTiles: 120,
    /** A wall is solid at least this many layers high. */
    wallHeight: 2,
    /** A floor tile is roofed when something solid is this close above it. */
    roofWithin: 6,
  },
  villagers: {
    /**
     * How many villagers can live in a world during each Bloom, by Blooms done
     * (chapter 10, D-094): 4 in Sprout (arrivals wait for its petal), 12 in
     * Hearth, 20 after its Blooming, 32 in Canopy (v0.8, D-277).
     */
    cap: [4, 12, 20, 32, 32],
    /** Their spot in the plaza is a free cell this close to the Azalea. */
    plazaRadius: 5,
    /** Tiles a second. */
    moveSpeed: 2.5,
    /** A path search gives up after this many cells and takes a shortcut. */
    pathNodes: 400,
    wakeHour: 6,
    outHour: 8,
    homeHour: 18,
    bedHour: 21,
    /** Friendship (docs/25-milestone-v0.4-spec.md, 5.2). It never goes down. */
    pointsPerHeart: 250,
    hearts: 10,
    /** Points for a gift, by how much it is liked. */
    gift: { loved: 80, liked: 45, neutral: 20, disliked: 0 },
    /** Gifts on a villager's birthday count this many times. */
    birthdayMul: 3,
    /** Gifts each player can give each villager a week (weeks start on days 1, 8, 15 and 22). */
    giftsPerWeek: 2,
    /** Points for the first talk of the day, a daily request, a chain step. */
    talk: 20,
    request: 60,
    /** A step of their story is a full heart (call 37). */
    chainStep: 250,
    /** A villager seated at a feast, for each player seated there, once a day. */
    feastSeat: 40,
    /** A villager served at the cafe, for whoever served them. */
    cafeServe: 20,
    /** Hearts from which a villager's shop is cheaper, and by how much. */
    discountHearts: 2,
    discount: 0.05,
    /** Hearts from which a villager comes along as a companion (call 40). */
    companionHearts: 4,
    /** Days a favorite dish lifts happiness. */
    fedDays: 3,
  },
  /** Dungeon pieces (docs/25-milestone-v0.4-spec.md, 5.12). */
  dungeon: {
    /** A cut bramble wall grows back after this long. */
    brambleRegrowSec: 8,
    /**
     * Shifting sand (5.6, D-183): up this long, then sunk this long, every
     * piece of a room together; it shows it is sinking for the last part.
     */
    /** A warm light held this near an ice pillar this long thaws it (Frost Spire, D-187). */
    thawTiles: 1.5,
    thawSec: 2.5,
    /** How long a vent a water bucket cooled stays stone (Ember Crag, 5.6). */
    coolSec: 15,
    shiftUpSec: 4,
    shiftDownSec: 2,
    shiftWarnSec: 1,
  },
  /** Combat (docs/25-milestone-v0.4-spec.md, 5.11 and 5.15). Health counts 20 a heart (D-087). */
  combat: {
    critMul: 1.5,
    baseCrit: 0.05,
    /** Damage taken is power minus this much of defense, at least 1. */
    defenseMul: 0.5,
    /** After a hit, a player cannot be hit again for this long. */
    iframesSec: 0.4,
    dodge: { distance: 2.5, sec: 0.3, cooldownSec: 1.2, invulnSec: 0.3 },
    /**
     * Manual mode (D-151): an aimed weapon picks its creature within this many
     * degrees either side of the aim, and swings at the air when there is none.
     */
    manualConeDegrees: 30,
    /**
     * In a dark room with no brazier lit, a character sees this far by
     * themself, before their own light (D-142).
     */
    darkSight: 2,
    /** Health back by the `regen` stat starts this long after the last hit (D-142). */
    regenAfterSec: 5,
    /**
     * The wait while down before waking at the rest room (#184): longer near a
     * mini-boss or a boss still standing within `bossFightTiles`, so a fight
     * keeps its weight. Assist always waits the plain `downSec`. With nobody
     * standing to help (solo, or every friend down) it is `downSecAlone`.
     */
    downSecAlone: 5,
    downSec: 20,
    downSecMiniBoss: 30,
    downSecBoss: 40,
    bossFightTiles: 16,
    /**
     * Pels for a soothed creature (#169), to each player who would get its XP:
     * `perHealth` of its health (at least `min`), a mini-boss and a boss a set
     * sum. What ordinary creatures give a character stops at `dailyCap` a day,
     * so rooms that refill each morning never become a mint beside the crate.
     */
    pels: { perHealth: 0.25, min: 1, miniBoss: 40, boss: 120, dailyCap: 150 },
    reviveSec: 3,
    /** A creature's attack is always shown this long before it lands. */
    telegraphMinSec: 0.5,
    /** How near a cracked mound a diving boss must come up to bump its head (D-183). */
    diveBumpTiles: 1.5,
    creaturesPerZone: 24,
    /** A boss's health grows by this much of its solo health for each extra player. */
    bossPerExtraPlayer: 0.6,
    /** Assist mode: creatures hit for half and wind up half again as long. */
    assist: { damageMul: 0.5, windupMul: 1.5 },
    /** Weapon slots by Blooms opened (D-071): one, a second after the second, a third after the fourth. */
    weaponSlots: [1, 1, 2, 2, 3, 3],
    accessorySlots: 2,
    /** Each star of a hammered weapon adds this much power. */
    starPower: 0.1,
    /** A creature notices a player this close, in tiles. */
    aggroTiles: 6,
    /** A guard never strays further than this from where it stands. */
    leashTiles: 3,
    /** A zone, an orbit or a summon hits what is in it this often. */
    lastingHitSec: 0.5,
    /** A knockback or a push moves its target this far. */
    shoveTiles: 1.5,
    /** Revive: stand this close to a friend who is down. */
    reviveTiles: 1.5,
    /** Combat XP for the last hit and for everyone this close (6.8). */
    xpTiles: 8,
    /** Waking from down: this much of carried Pels is lost, at most the cap (call 7). */
    downPelsLoss: 0.05,
    downPelsCap: 500,
    /** How far a slash reaches either side of where its holder faces, in degrees. */
    arcDegrees: 60,
    /** How wide a thrust, a shot or a line is, in tiles. */
    lineWidth: 0.6,
    /** The spread between the shots of a volley, in degrees. */
    volleyDegrees: 20,
    /**
     * v0.5 (5.9): each jump of a chain hits this much as hard as the one
     * before; a gust reaches this many degrees either side of its way and
     * pushes what it hits this far.
     */
    chainFalloff: 0.8,
    /** How far a chain jumps when its weapon does not say. */
    chainRadius: 3,
    gustDegrees: 50,
    gustTiles: 2.5,
    /** A yawn stays open this long after it lands, for something thrown in (5.12). */
    yawnSec: 1,
  },
  /**
   * The base numbers of each weapon class (call 42): reach in tiles, seconds
   * between attacks, and power. A weapon's attack multiplies the power and may
   * set its own cooldown and range.
   */
  weaponClass: {
    sword: { range: 1.5, cooldownSec: 0.9, power: 12 },
    dagger: { range: 2.5, cooldownSec: 0.5, power: 5 },
    bow: { range: 6, cooldownSec: 1.3, power: 8 },
    staff: { range: 3, cooldownSec: 2, power: 6 },
  },
  /** Odette's tempering (5.17): up to this level, each adding this much power. */
  temper: {
    maxLevel: 5,
    perLevel: 0.1,
    /** The ingots each level asks, from the first to the fifth. */
    ingots: [
      ["item.copper_ingot", 3],
      ["item.copper_ingot", 6],
      ["item.bronze_ingot", 4],
      ["item.iron_ingot", 4],
      ["item.iron_ingot", 8],
    ],
    /**
     * Greta's tempering of skysilver weapons (v0.5, 5.1, D-194): what each level
     * asks, ember coal from the fourth (5.6). Odette leaves skysilver to her.
     */
    skysilver: [
      [["item.skysilver_ingot", 2]],
      [["item.skysilver_ingot", 4]],
      [["item.skysilver_ingot", 6]],
      [
        ["item.skysilver_ingot", 6],
        ["item.ember_coal", 4],
      ],
      [
        ["item.skysilver_ingot", 8],
        ["item.ember_coal", 8],
      ],
    ],
  },
  /** Villagers' services (5.17). */
  services: {
    /** Seeds of one crop Fern takes for one of another. */
    seedSwap: 3,
    /** Coral's fish of the day pays its price this many times over, once a day. */
    fishOfDayMul: 1,
    /** A reworked head gains one star each time, up to this many. */
    reworkStars: 3,
    /** Greta's spar pays this much Combat XP, once a day (v0.5, 5.1, D-194). */
    sparXp: 60,
    /** Fennick buys an appraised relic for this many times its price (5.1). */
    appraiseMul: 1.5,
    /** Panes of glass Tansy frames into windows at a visit (D-189). */
    framePanes: 4,
  },
  /**
   * A companion stays this close to its player, one each (call 40), with
   * health of 5 hearts and a walk a little quicker than a player's.
   */
  companion: { follow: 4, perPlayer: 1, health: 100, speed: 5 },
  /** Heart scenes (6.3): how long a line stays, how long a walk may take, how far the player may stray. */
  scenes: {
    saySec: 3,
    walkMaxSec: 15,
    leaveTiles: 8,
  },
  /** A villager's mood, worked out at 6:00 (6.2). */
  happiness: {
    base: 50,
    /** Per point of their home's comfort. */
    comfort: 1.5,
    /** A friend's home this close. */
    friendNear: 10,
    friendTiles: 12,
    fed: 15,
    giftThisWeek: 5,
    /** Shop prices move this much either side of 50. */
    priceRange: 0.1,
    /** Job work rate at 0 and at 100. */
    workRate: [0.6, 1.2],
    /** A job they like. */
    likedJob: 10,
  },
  /** Daily requests (5.4): one for every this many villagers, at most `max`. */
  requests: {
    perVillagers: 4,
    max: 3,
    /** Pels paid, times the price of what was asked. */
    priceMul: 1.5,
    merit: 5,
  },
  /** Villager jobs (6.7): a step this often at work rate 1, fish this often, farmland this close to the site. */
  jobs: {
    stepSec: 6,
    fishSec: 90,
    range: 4,
    chestTiles: 8,
    nearSite: 3,
    /** v0.8 (call 35): steps to levels 2 to 5, and each level works this much faster. */
    levels: [60, 200, 450, 900] as readonly number[],
    levelSpeed: 0.1,
    /** Level 4 asks for its kind's tool, given once; level 5 a home this comfortable in its district. */
    tools: {
      field: "item.copper_hoe",
      machine: "item.copper_hammer",
      fish: "item.copper_rod",
      animals: "item.shepherds_bell",
      cafe: "item.kitchen_knife",
      workshop: "item.copper_hammer",
    } as Readonly<Record<string, string>>,
    homeComfort: 10,
    /** The district each job's level 5 needs its villager's home in. */
    districtOf: {
      field: "farm",
      machine: "workshop",
      fish: "harbor",
      animals: "farm",
      cafe: "market",
      workshop: "workshop",
    } as Readonly<Record<string, string>>,
  },
  /** v0.8 districts (call 37, D-278): a banner's reach, its levels and their bonuses, banners apart. */
  /** Bugs (v0.8, 5.11, call 41). */
  bugs: {
    /** Seconds between a zone's tries at bringing bugs out. */
    spawnSec: 10,
    /** Bugs near one player at most. */
    perPlayer: 12,
    /** How near a player bugs come out, and count as near them, in tiles. */
    radius: 10,
    /** Columns tried a spawn. */
    tries: 6,
    /** How long a bug stays out, low and high, in seconds. */
    lifeSec: [60, 120] as const,
    /** The net's reach, in tiles. */
    reach: 2,
    /** How far a bug hops from a missed swing, in tiles. */
    missHop: 3,
    /** Each point of skittishness takes this off the catch chance; each Foraging level adds the next. */
    skittishStep: 0.15,
    foragingStep: 0.01,
    /** How often each rarity comes out, by weight. */
    weights: { common: 60, uncommon: 25, rare: 12, legendary: 3 },
    /** Foraging XP a catch gives, by rarity. */
    xp: { common: 6, uncommon: 10, rare: 18, legendary: 40 },
  },
  /** Workshops (v0.8, 5.7, call 36). */
  workshops: {
    /** A storehouse's slots. */
    storehouseSlots: 36,
    /** The job level a villager needs to work a workshop. */
    level: 3,
    /** Lines kept in a ledger. */
    ledgerLines: 12,
  },
  districts: {
    radius: 12,
    levels: [10, 25, 50] as readonly number[],
    bonus: [0, 0.05, 0.1, 0.15] as readonly number[],
    apart: 24,
    /** Crate prices go up by this much a level (5.8). */
    crate: [0, 0.02, 0.04, 0.06] as readonly number[],
    /** And the caravan brings this many more offers. */
    caravan: [0, 1, 1, 2] as readonly number[],
  },
  /** Orders on the notice board (5.4). */
  orders: { max: 4, count: [5, 40], days: [3, 7], priceMul: 2, merit: 15 },
  /** Merit (5.5): three daily milestones a character, a bonus for all three. */
  merit: { dailyCount: 3, daily: 10, allThree: 10, lifetime: [25, 100] },
  /**
   * Feasts (5.7): 3 to 8 different dishes on one dining table, and a seat
   * beside it. The buff is each dish's at half length, plus `maxHealth`, for
   * `hours` game hours, once a day. Villagers come and sit from `fromHour` to `toHour`.
   */
  feast: {
    minDishes: 3,
    maxDishes: 8,
    buffMul: 0.5,
    maxHealth: 20,
    hours: 2,
    fromHour: 17,
    toHour: 21,
    modifier: "modifier.feast",
  },
  /**
   * The cafe (5.7). Open for `serviceHours` game hours on the bell, a guest
   * comes every `arriveSec` to a free table and waits `patienceSec`. A dish
   * pays its price times `priceMul`, plus a tip by its stars. The rating is
   * 1 to 5 from the last `servings`: 1, plus the dishes' mean stars, plus a
   * half for guests served quickly (within `quickShare` of their patience)
   * and a half for a menu of `wideMenu` dishes or more.
   */
  cafe: {
    arriveSec: 40,
    patienceSec: 120,
    serviceHours: 2,
    priceMul: 1.2,
    tipByStars: [0, 0.1, 0.2, 0.3],
    menuMax: 6,
    minTables: 2,
    servings: 20,
    quickShare: 0.5,
    wideMenu: 4,
    xp: 8,
    /** v0.8 (5.9): a trend dish pays this much more and counts twice toward the rating. */
    trendMul: 1.3,
    /** The critic comes from this rating, on a caravan day, once a week. */
    criticRating: 4,
    /** A dish of these stars or more served to them adds `criticBump` to the rating. */
    criticStars: 2,
    criticBump: 0.5,
    /** Dishes a staffed cook keeps stocked. */
    ordered: 6,
  },
  /** What the licenses grant (5.5), read by the rules that check their flags. */
  /** Barn animals and pets (docs/25-milestone-v0.4-spec.md, 5.9 and 6.11). */
  /** Artisan goods (v0.8, 5.5): game days and hours per job, sell prices, the mill and the cask. */
  artisan: {
    days: { wine: 2, juice: 1, mead: 2, jam: 1 },
    hours: { cheese: 6, oil: 3, smoked: 4 },
    /** Seeds an oil press takes for one oil. */
    oilSeeds: 4,
    /** The mill's job at a full Torque share, and what it draws. */
    millSec: 20,
    millTu: 16,
    /** The aging cask adds a star every this many game days. */
    ageDays: 3,
    prices: {
      wine: 90,
      juice: 40,
      mead: 100,
      jam: 50,
      pickles: 40,
      cheese: 70,
      oil: 30,
      smoked_fish: 60,
    },
  },
  /** The compost heap (v0.8, 5.6, call 34): things it takes, soil it makes, game days. */
  compost: { takes: 10, makes: 4, days: 2 },
  /** Rich farmland (call 34): stages this much faster, and one missed watering a day forgiven. */
  richSoil: { growth: 1.15 },
  animals: {
    /** Affection a day for an animal petted the day before (0 to 100). */
    affectionPerPet: 10,
    /** v0.8 (5.4, call 29): days before a parent breeds again, and days a baby stays young. */
    breedDays: 7,
    youngDays: 3,
    /** A new animal's stats start between 1 and this. */
    startMax: 2,
    /** Percent chance a baby's stat goes one up, and of a rare coat. */
    geneUp: 20,
    rareCoat: 3,
    /** The first rare coat of a kind is sure by this baby of that kind (D-313). */
    rareCoatPity: 12,
    /** Percent chance of a second product for each yield point above 1. */
    yieldPer: 10,
    /** How much each temperament point above 1 adds to the affection a pat gives. */
    temperamentPer: 0.1,
    /** At this speed an animal of two days or more makes its product a day sooner. */
    fastSpeed: 5,
    /** The highest an animal's stat goes. */
    maxStat: 5,
    /** Animals a barn holds. */
    barnMax: 8,
    /** Chance in percent of 1 to 4 stars for a product at 0 affection; affection moves it toward the top. */
    quality: [60, 25, 12, 3],
    /** A drying rack turns wheat into hay in one game day (20 real minutes). */
    drySec: 1200,
    /** Hay from a bale of wheat. */
    hayPerWheat: 2,
    /** A churn makes butter from milk. */
    churnSec: 60,
    /** How much water a trough holds, in millibuckets. */
    troughMb: 4000,
    /** Feed a feeder holds. */
    feederSlots: 9,
    /** A pet stays this many tiles from its character. */
    petFollow: 3,
    /** Farther than this, a pet appears beside its character (a zone change, a fall). */
    petSnapTiles: 10,
    /** How far a pet walks in a tick, in tiles (a little faster than a walk, to keep up). */
    petSpeed: 0.3,
    /** A pet's name, at most this many characters. */
    petNameChars: 16,
    /** The pup carries this many slots. */
    pupSlots: 9,
    /** The firefly's light in a dungeon. */
    fireflyLight: 5,
    /** Chance that cutting tall grass gives hay. */
    hayFromGrass: 0.3,
    /** Water an animal drinks from its trough with each day's feed, in millibuckets. */
    waterPerDay: 250,
    /** Animals sleep from this hour until the morning. */
    sleepHour: 20,
    /** Ticks between an animal's steps around its barn, least and most. */
    stepTicks: [40, 120] as const,
    /** On a day of this weather, from and until these hours, animals may go out to a fenced pen. */
    penWeather: "weather.clear",
    penHours: [9, 17] as const,
    /** The most floor tiles a pen may have: anything bigger is open land. */
    penMaxTiles: 64,
  },
  licenses: {
    /** More bag slots with the larger backpack, on top of the backpack's. */
    backpackSlots: 9,
    /** Tiny helpers more with the second helper slot. */
    helperSlots: 1,
    /** Health a second while sitting, with the cozy bench. */
    benchHealPerSec: 1,
    /** With Shop stock II, a later shelf of a villager's shop opens from this many hearts. */
    stockHearts: 1,
  },
  /** Community projects (5.6, call 18): amounts times 1 + perMember for each member past the first. */
  projects: {
    perMember: 0.25,
    maxMul: 2,
    /** With the Clock Tower, woozy starts an hour later than 4:00 (28 is 4:00, v0.9 6.1). */
    clockWoozyHour: 29,
    /** With the Fishing Pier, a cloud bite from the pier comes this much sooner. */
    pierBiteMul: 0.75,
  },
  /** Homes (5.6 and 3.1): the locker every character has. */
  home: {
    lockerSlots: 18,
    /** Room comfort (5.10): each piece's own, plus this per distinct piece, capped. */
    comfortPerDistinct: 1,
    /** And this for each set with `setPieces` distinct pieces in the room. */
    comfortPerSet: 2,
    setPieces: 4,
    comfortCap: 20,
    /** A sign holds this many lines of this many characters (call 26). */
    signLines: 2,
    signChars: 24,
  },
  /** What a mirror offers (call 27): body tones and eye styles, and the player hairs and outfits. */
  wardrobe: {
    skins: 5,
    eyes: 3,
    hairs: 3,
    outfits: 3,
    /** With Thimble the tailor on the island (5.1): four more of each. */
    tailor: { hairs: 7, outfits: 7 },
  },
  /** Festivals (docs/25-milestone-v0.4-spec.md, 5.14 and 6.12). */
  festival: {
    seedPods: 30,
    seedHuntSec: 180,
    displaySlots: 9,
    /** Friendship with each villager a character took part in a festival with. */
    friendship: 30,
    /**
     * The seed hunt: pods kept at least `spacing` tiles apart, and the two
     * villagers who hunt find these shares of the pods, split by the players
     * online, so a casual player often wins solo and a group shares the lead.
     */
    hunt: { spacing: 3, rivals: [0.2, 0.12] },
    /** The grange: points per item shown times (1 + its stars), per kind shown, and the villagers' boxes. */
    grange: {
      perItem: 10,
      perKind: 15,
      kinds: [
        "crop",
        "fruit",
        "berry",
        "mushroom",
        "flower",
        "fish",
        "dish",
        "animal",
        "rug",
        "pottery",
        "cloth",
      ],
      rivals: [120, 90, 60],
    },
    /** The cook-off: points per star, per ingredient, per named recipe the island has cooked (capped). */
    cookoff: { perStar: 40, perIngredient: 10, perKnown: 2, knownCap: 25, rivals: [140, 110, 80] },
    /**
     * The Fishing Derby (v0.5, D-198): fish caught in its time score their size
     * in cm and `perStar` for each star, and the villagers' catches.
     */
    derby: { sec: 300, perStar: 20, rivals: [150, 110, 70] },
    /**
     * The kite course (v0.5, D-198): rings laid within `radius` tiles of home's
     * spawn, found in `sec`, with a glider loaned for its length; the villagers
     * find these shares of the rings, split by the players online.
     */
    kite: { rings: 12, sec: 150, radius: 14, rivals: [0.3, 0.18] },
    /**
     * Starfall's trace contest (v0.9, 5.10): `sec` to trace as many of `list`
     * constellations as each player can, `perTrace` points each and
     * `perSecondLeft` for each second left when all are traced, against the
     * villagers' scores.
     */
    starfall: { sec: 150, list: 8, perTrace: 25, perSecondLeft: 5, rivals: [140, 100, 70] },
    /**
     * Hollow Eve's maze (v0.9, 5.10): a maze of `size` by `size` rooms (2 x size
     * + 1 tiles a side) of hay `height` blocks high round home's spawn, open for
     * `sec`. The first through score `first`, each after one less.
     */
    maze: { size: 7, height: 2, sec: 180, first: 100 },
    /** A villager's festival score grows by this much per player online past the first, at most `rivalMax` times. */
    rivalPerPlayer: 0.25,
    rivalMax: 2,
  },
  /** The sky caravan (5.4): its days of each season and its hours, and how many trades it brings. */
  caravan: { days: [3, 10], from: 9, to: 18, stock: 6 },
  /** Petal Draughts (6.13): a 6 by 6 board, 6 pieces each, a draw after 10 moves with no capture. */
  draughts: { size: 6, pieces: 6, drawMoves: 10, depth: 2 },
  /** The island rating (6.14): the weight of each part, out of 5 stars. */
  rating: {
    parts: { villagers: 1, happiness: 1, decor: 1, greenery: 0.5, tidiness: 0.5, projects: 1 },
    stars: 5,
    /** Room comfort of the villagers' homes, summed, that makes decor whole. */
    decorFull: 60,
    /** Trees, flowers and crops per 100 walkable tiles that make greenery whole. */
    greeneryFull: 8,
    /** Leaf tops that count as one tree. */
    leavesPerTree: 6,
    /** Loose drops and lost and found stacks that bring tidiness to nothing. */
    tidyFull: 40,
    /** Projects finished that make the projects part whole. */
    projectsFull: 5,
  },
  /** Tally (5.18): Pels per housed villager per game hour for each player, up to the cap. */
  treasurer: { perVillagerHour: 2, cap: 600, happiness: [0.67, 1.33], arriveAt: 8 },
  bloom: {
    /** How long the Blooming ritual lasts. Nothing can stop it. */
    ritualSec: 10,
  },
  /**
   * Canopy's buds (v0.7, 6.10, D-241, D-270): a bud opens at the 6:00 after
   * this many of the tab's chapter capstones are done, for the first, second
   * and third bud, and each raises the plot cap by `plotCap`.
   */
  buds: {
    chapters: [4, 8, 12],
    plotCap: 4,
    /** Home grows at the second bud by D-143's rule, to 120 by 120 (call 41). */
    home: { 2: { minX: -58, minY: -58, maxX: 61, maxY: 61 } } as Record<
      number,
      { minX: number; minY: number; maxX: number; maxY: number }
    >,
    /** Temper levels every weapon slot attacks higher, by buds open (call 41). */
    temper: [0, 0, 1, 1],
  },
  /** Fishing (docs/24-milestone-v0.3-spec.md, 5.7 and 6.8). */
  fishing: {
    /** How far a line can be cast, in tiles. */
    castRange: 6,
    /** A bite comes this many seconds after the cast, before `fishingBite`. Bait halves it. */
    biteSec: [4, 12],
    /** Seconds to hook a fish once it bites. */
    hookWindowSec: 0.8,
    /** Hits that land a fish, and misses that let it go. */
    reelHits: 3,
    reelMisses: 3,
    /** A cast catches junk this often, never in a character's first 3 casts of a day. */
    junkChance: 0.1,
    junkFreeCasts: 3,
    /** The share of the reel bar that counts as a hit, by difficulty 1 to 5. */
    zoneByDifficulty: [0.4, 0.32, 0.25, 0.2, 0.15],
    /** How often each rarity bites: common, uncommon, rare, legendary. */
    rarityWeights: [60, 25, 12, 3],
    /** A rod's durability used by a cast. */
    wearPerCast: 1,
    /** Fishing XP for a catch is this times the fish's difficulty. */
    xpPerDifficulty: 5,
    /** Seconds for the reel marker to cross the bar and come back, by difficulty 1 to 5. */
    reelSec: [2.4, 2, 1.7, 1.4, 1.2],
    /** A catch's size in centimeters, by rarity, before `fishingSize`. Kept only in the catch log. */
    sizeCm: {
      common: [8, 20],
      uncommon: [15, 35],
      rare: [25, 60],
      legendary: [40, 90],
    },
    /** What a line brings up instead of a fish, now and then (5.7). */
    junk: ["item.twig", "item.leaves", "item.pebble", "item.turnip_seeds"],
    /** The void's finds in place of junk (v0.8, 5.12), by weight, and how often a cast finds one. */
    voidFinds: [
      { item: "item.relic_fragment", weight: 60 },
      { item: "item.bottled_note", weight: 35 },
      { item: "item.old_trinket", weight: 5 },
    ],
    voidFindChance: 0.25,
    /** Relic fragments the Archivist puts back together into one relic. */
    fragmentsPerRelic: 3,
  },
  /** Chests, drawers and the backpack (6.11). */
  storage: {
    chestWood: 18,
    chestCopper: 27,
    chestIron: 36,
    chestSkysilver: 45,
    /** Full stacks of its one item a drawer holds. */
    drawerStacks: 32,
    /** Bag slots the backpack adds, once. */
    backpackSlots: 9,
  },
  /** Build mode (6.12). */
  buildMode: {
    /** Cells one line or rectangle may cover. */
    maxPerStroke: 64,
    /** Placements a player can take back, newest first. */
    undoDepth: 20,
    /** A stroke's cells are in reach of anywhere the player stood in this many ticks. */
    reachTrailTicks: 40,
  },
  /** Timing for fishing and the craft minigames (6.8, 6.10, D-079). */
  minigame: {
    strikes: 3,
    /** How early an input may come and still count, before the round trip allowance. */
    windowMs: 180,
    /** At most this much round trip is forgiven, half of it each way. */
    rttAllowanceMs: 150,
    /** Easy mode multiplies every window and zone by this. */
    easyMul: 2,
    timeoutSec: 20,
    /** The round trip is the average of this many of a player's last pings. */
    rttSamples: 10,
    /** The hammer's marker crosses the bar and comes back in this long (6.10). */
    hammerSec: 1.6,
    /** The part of the bar a strike must land in. */
    hammerZone: 0.22,
    /** The wheel's needle rises from the bottom to the top in this long, held. */
    wheelRiseSec: 1.4,
    /** The band a release must land in, as parts of the needle's rise. */
    wheelBand: 0.2,
    /** The loom's beat, and how many taps it wants (counted in pairs). */
    loomBeatSec: 0.7,
    loomTaps: 6,
  },
  /** Pels and the shipping crate (6.9). Sell prices are starting values (5.11). */
  economy: {
    /** Each stack of an item sold that day in the world lowers its price this much, to the floor. */
    dipPerStack: 0.05,
    dipFloor: 0.4,
    /** The hour the crate pays. */
    payoutHour: 6,
    /** A sale's price times this, by stars 0 to 3. */
    starPrice: [1, 1.25, 1.5, 2],
    shippingCrateSlots: 27,
    /** Fern's seeds cost this times what the crop sells for, from `min` to `max` (5.10). */
    seedPrice: { mul: 0.8, min: 20, max: 60 },
    prices: {
      /** A crop is worth this a growth day of its first harvest, from `min` to `max`. */
      crop: { perDay: 6, min: 15, max: 60 },
      fruit: 40,
      mushroom: 30,
      /** A relic of an island's set, whatever the island (5.6). */
      relic: 250,
      /** A gem (v0.7, 5.11). */
      gem: 120,
      /** A glass keepsake Tansy blew from a flower (D-189). */
      keepsake: 90,
      flower: { common: 20, uncommon: 40 },
      fish: { common: 20, uncommon: 60, rare: 120, legendary: 300 },
      /** A woven rug, of any flower's color (six linen and two flowers). */
      rug: 130,
      /** A named dish is worth what its needs are worth times this. */
      dishMul: 1.6,
      /** What a need for any food of a group is worth, in a dish's price. */
      group: {
        veg: 25,
        fruit: 40,
        grain: 15,
        fish: 30,
        fungus: 30,
        flower: 20,
        sweet: 15,
        water: 0,
        protein: 20,
        dairy: 20,
      },
      /** A plain dish, whatever went in. */
      plainDish: 50,
      /** Everything else that sells. */
      items: {
        "item.fiber": 2,
        // What the Meadow Shelf's creatures drop (v0.4, 5.11).
        "item.puff_fluff": 4,
        "item.thistle_down": 4,
        "item.gust_feather": 6,
        "item.shell_chip": 6,
        "item.snap_seed": 5,
        "item.pollen_dust": 5,
        "item.flour": 15,
        "item.sugar": 15,
        "item.water_cup": 1,
        // Eggs, milk and butter (v0.4 stage D, 5.8).
        "item.egg": 20,
        "item.milk": 20,
        "item.butter": 35,
        // The ranch (5.9).
        "item.wool": 30,
        // v0.8 (5.4, 5.6): the snuffler's truffles and the compost heap's soil.
        "item.truffle": 120,
        "item.rich_soil": 8,
        "item.hay": 2,
        "item.copper_ingot": 25,
        "item.tin_ingot": 30,
        "item.bronze_ingot": 45,
        "item.iron_ingot": 60,
        // Torque (v0.5, 5.2): a sheet is an ingot pressed, a gear half an ingot cut.
        "item.copper_sheet": 28,
        "item.tin_sheet": 33,
        "item.bronze_sheet": 50,
        "item.iron_sheet": 66,
        "item.copper_gear": 16,
        // Spark (v0.6, 5.2): steel is iron folded with charcoal, alloy copper with spark dust.
        "item.steel_ingot": 80,
        "item.conductive_alloy": 45,
        // Florabinding (v0.7, 5.3): what the Purifying Daisy and a pool turn.
        "item.livingwood": 6,
        "item.livingstone": 4,
        "item.nectar_glass": 12,
        "item.nectar_copper": 30,
        "item.bloomsteel_ingot": 120,
        // Brewing (v0.7, 5.4): a cloudy brew sells for a little (call 37).
        "item.cloudy_brew": 5,
        "item.bottle": 2,
        "item.essence_blaze": 10,
        "item.essence_tide": 10,
        "item.essence_grove": 10,
        "item.essence_frost": 10,
        "item.essence_storm": 10,
        "item.essence_lunar": 10,
        "item.essence_solar": 10,
        "item.essence_fairy": 10,
        "item.essence_shadow": 10,
        "item.essence_arcane": 10,
        "item.essence_stellar": 10,
        "item.essence_zephyr": 10,
        "item.spark_dust": 8,
        "item.copper_cable": 8,
        "item.iron_cable": 22,
        "item.skysilver_cable": 50,
        "item.silk": 8,
        "item.clay": 2,
        "item.brick": 4,
        "item.glass": 6,
        "item.charcoal": 3,
        // Crafts (5.3): a little more than what went in, for the work.
        "item.linen": 14,
        "item.clay_pot": 10,
        "item.plate": 10,
        "item.bowl": 10,
        // What Bram and Wren buy (5.10).
        "item.cobblestone": 1,
        "item.heartwood_log": 3,
        "item.copper_piece": 3,
        "item.tin_piece": 3,
        "item.iron_piece": 6,
      },
    },
  },
  // v0.5 stage A, Torque (docs/26-milestone-v0.5-spec.md, 5.2 and 5.15).
  /** Spark, the second network of engine 4 (docs/27-milestone-v0.6-spec.md, 5.2, 6.1). */
  spark: {
    /** SP each generator gives at full: a dynamo from 16 TU, a stirling while burning, a panel in clear daylight. */
    source: { dynamo: 32, stirling: 40, solar: 16 },
    /** TU a dynamo draws from the Torque beside it. */
    dynamoTu: 16,
    /**
     * A solar panel's share by the weather (windy skies are cloudy), the hours
     * it sees daylight, and how much more the Trade Winds give.
     */
    solarWeather: { "weather.clear": 1, "weather.windy": 0.5, "weather.rain": 0 } as Record<
      string,
      number
    >,
    solarHours: [7, 19] as readonly [number, number],
    solarRegion: { region: "region.trade_winds", mul: 1.25 },
    /** Seconds a stirling burns one of each fuel; anything else with the fuel tag burns `burnSec`. */
    burn: {
      "item.oil_shale": 60,
      "item.ember_coal": 40,
      "item.charcoal": 30,
      "item.heartwood_log": 10,
    } as Record<string, number>,
    burnSec: 20,
    /** SP a second each tier of cable or wire carries (call 14). */
    tierCap: [256, 1024, 4096],
    /** Tiles a wire from each tier's connector reaches. */
    span: [12, 16, 24],
    /** Wires one connector holds. */
    wiresPerConnector: 4,
    /** SP-seconds each capacitor holds, by tier. */
    capacitor: [20_000, 80_000, 320_000],
    /** Steel and conductive alloy folded by hand at the anvil, before the alloy smelter (D-210). */
    handAlloySec: 8,
    /** SP each Spark machine draws while it runs (5.3). */
    sink: {
      pulverizer: 20,
      electricFurnace: 16,
      alloySmelter: 32,
      washer: 24,
      chemicalBath: 48,
      centrifuge: 24,
      compressor: 16,
      electricSieve: 24,
      charger: 32,
    },
    /** Seconds for one job of each Spark machine, at full share. */
    sec: {
      pulverize: 5,
      alloy: 8,
      wash: 6,
      bath: 8,
      spin: 4,
      compress: 2,
      charge: 10,
    },
    /** How much faster the electric furnace smelts than a furnace, and the electric sieve sieves than the auto-sieve. */
    furnaceSpeed: 1.5,
    sieveSpeed: 4,
    /** Fluid a washer and a chemical bath take a job, and what their tanks hold. */
    washMb: 500,
    bathMb: 250,
    tankMb: 4000,
    /** Spark dust the centrifuge spins out of dust (5.3). */
    centrifugeSparkDust: 0.1,
  },
  /** The ore ladder (v0.6, call 18): what one chunk gives at each step. */
  ladder: { pulverizer: 2, washer: 3, chemicalBath: 4 },
  /** Upgrade cards (v0.6, call 20 and 45). */
  cards: {
    /** A speed card: this much faster, and this much more Spark, each. */
    speed: 1.5,
    speedSpark: 2,
    /** An efficiency card: this much of the Spark, each. */
    efficiency: 0.7,
    /** Cards a machine holds, of every kind together. */
    perMachine: 3,
    /** Cards a worn backpack holds, and each chest (call 45). A drawer holds none. */
    backpack: 2,
    chest: { copper: 1, iron: 2, skysilver: 3 },
    /** A magnet card: drops this close fly into the bag. */
    magnetTiles: 4,
    /** A feeding card eats below this share of full health, at most once in this many seconds. */
    feedBelow: 0.5,
    feedEverySec: 2,
    /** What a filter card's list holds. */
    filterItems: 9,
  },
  /** The mixer (v0.6, 5.3): water and salt make brine, by Torque. */
  mixer: { tu: 16, sec: 6, brineMb: 1000, tankMb: 4000 },
  torque: {
    /** A sieve on Torque that finishes with nobody this many tiles near counts as unattended (5.13). */
    unattendedTiles: 16,
    /** Torque units each source gives: a crank while turned, a bearing per sail, a waterwheel. */
    source: { crank: 4, sail: 2, waterwheel: 12 },
    /** Water blocks a waterwheel needs beside it. */
    waterwheelWater: 2,
    /** What each machine draws while it runs. */
    sink: {
      autoSieve: 8,
      autoHammer: 8,
      press: 16,
      crusher: 16,
      saw: 8,
      fan: 4,
      // The arms of v0.6 (5.3).
      deployer: 8,
      harvester: 8,
      crafter: 16,
    },
    /** An arm works this often at a full share (v0.6, 5.3); a crafter by its recipe, no faster. */
    armSec: 2,
    /** A harvester arm's line of cells. */
    harvesterReach: 5,
    /** A mechanical crafter's output slots. */
    crafterSlots: 9,
    /** A flywheel holds this many TU-seconds. */
    flywheel: 2400,
    /** A windmill's output by the day's wind. */
    windMul: { calm: 0.5, breeze: 1, windy: 1.5, gale: 2 },
    /**
     * Above this layer, each layer adds `perLayer` to a windmill. 9 is where a
     * piece set on the ground stands (the ground is layer 8), so a windmill
     * on the ground gives the plain numbers.
     */
    heightFrom: 9,
    perLayer: 0.05,
    /** A Great Windmill (the signature structure) has this many sails or more. */
    greatSails: 16,
    /** How long one crank turn lasts, held or tapped. */
    crankSec: 4,
    /** Machine times, at full share. */
    hammerSec: 4,
    pressSec: 6,
    crushSec: 6,
    sawSec: 3,
    washSec: 4,
    /** Planks a log gives at the saw (by hand: 4). */
    sawPlanks: 6,
    /** A crushed chunk gives one grit, and one more at this chance. */
    gritBonus: 0.5,
    /**
     * How likely each wind is on a day of each weather. Drawn from the day, not
     * the world's dice, so a forecast can tell it ahead (6.1).
     */
    wind: {
      "weather.clear": { calm: 3, breeze: 5, windy: 2, gale: 0 },
      "weather.rain": { calm: 1, breeze: 4, windy: 4, gale: 1 },
      "weather.windy": { calm: 0, breeze: 2, windy: 5, gale: 3 },
    },
    /** The wind on a weather the table does not name. */
    defaultWind: "breeze",
  },
  belts: {
    /** Tiles a second at full share. */
    speed: 1.5,
    /** Items on one belt tile. */
    slots: 4,
    /** A belt whose way is blocked (a full chest) tries again after this long. */
    retrySec: 2,
  },
  /** Item ducts and extractors (v0.6, 5.4, 6.4). */
  /** Signals and logic (v0.6, 5.5, 6.5). */
  /** Blueprints (v0.6, 5.6, 6.7). */
  blueprints: {
    /** The largest box: across, down and up. */
    size: [32, 32, 16] as const,
    /** Cells that are not empty, at most. */
    cells: 4096,
    /** Blueprints a character keeps in their list. */
    perCharacter: 20,
    /** Ghosts placed in a world at once. */
    ghosts: 16,
    /** A name, in letters. */
    nameLength: 24,
  },
  /** Rails on home (v0.6, 5.7, 6.8). */
  rails: {
    /** A Spark engine's battery, and what a tile costs it, in SP. */
    battery: 20000,
    perTile: 10,
    /** A charging station gives a Spark engine standing on it this much a second at full share. */
    chargeRate: 64,
    /** Stops in a schedule. */
    stops: 8,
    /** A wait in seconds: the most. */
    waitMost: 600,
    /** A station's name, in letters. */
    nameLength: 16,
    /** How far a block or a path is followed along track. */
    walkMost: 512,
    /** Villagers ride when their way is longer than this by path, with a station this near each end. */
    rideTiles: 24,
    stationReach: 6,
    /** A villager waits for a train at most this many game hours. */
    waitHours: 2,
  },
  signals: {
    /** One pass a second, never by tick. */
    everySec: 1,
    /** The Logistics capstone counts a chunk laddered with nobody this near, in tiles (5.11). */
    capstoneTiles: 16,
    /** The strongest signal. */
    max: 15,
    /** A player sensor's reach, in tiles. */
    playerTiles: 4,
    /** A timer's period in passes: the least, the most and where it starts. */
    period: [1, 60] as const,
    periodDefault: 4,
    /** A counter's target: the most and where it starts. */
    targetMax: 64,
    targetDefault: 4,
    /** An item counter's count when none is set, and the most. */
    countMax: 999,
    /** A clock sensor's hours when none are set. */
    hoursDefault: [6, 18] as const,
    /** A lamp's light while lit. */
    lampRadius: 4,
    /** A note block's notes, 0 to this. */
    notes: 12,
  },
  logistics: {
    /** An extractor pulls a stack this often. */
    extractSec: 2,
    /** What is in a duct travels this many tiles a second. */
    transitSpeed: 4,
    /** A stack with nowhere to go waits in the duct and tries again after this long. */
    retrySec: 2,
    /** Priorities on a duct end, lowest and highest. */
    priority: [-3, 3] as const,
    /** Ducts a recipe makes, and pipes. */
    ductsPerCraft: 8,
    /** A pump's water a second at a full Spark share, and the Spark it asks. */
    pumpMbPerSec: 500,
    pumpSpark: 8,
    /** A pump with room to fill looks again this often. */
    pumpSec: 1,
    /** A tank's millibuckets, and how many stacked join as one. */
    tankMb: 16_000,
    tankStack: 8,
  },
  /** Contraptions (5.3, 6.3). */
  contraptions: {
    /** Glued cells one base can move. */
    maxCells: 64,
    /** The glue reaches the nearest base this many tiles away. */
    glueRange: 8,
    /** Torque a base draws while it moves. */
    tu: 16,
    /** Seconds for a bearing's quarter turn, a piston's cell and a pulley's layer. */
    turnSec: 2,
    cellSec: 1,
    layerSec: 1,
    /** How far a piston (in poles) or a pulley (in layers) can move its cells. */
    maxReach: 8,
    /** A player standing in a cell the move needs makes it wait this long, then it is refused. */
    waitSec: 3,
  },
  /** Carts (5.4, 6.4). Speeds in tiles a second. */
  carts: {
    hand: { seats: 1, slots: 9, speed: 3 },
    engine: { seats: 1, slots: 0, speed: 6 },
    rider: { seats: 2, slots: 0, speed: 0 },
    cargo: { seats: 0, slots: 18, speed: 0 },
    /** An engine's spring: one wind is one tile at full speed. */
    spring: 600,
    /** Wind a second at a winder at full share, and by hand crank. */
    windWinder: 20,
    windCrank: 2,
    /** A winder draws this much Torque while it winds. */
    winderTu: 8,
    /** On a slope up, an engine slows this much per pulled cart. */
    slopeSlow: 1,
    /** Carts coupled behind one engine. */
    couple: 5,
    /** How fast an engine speeds up, and how fast a cart left to itself slows, in tiles a second each second. */
    accel: 4,
    friction: 1,
  },
  /** Track (5.4). */
  track: {
    /** A trestle may stand this many cells from the nearest track on a block. */
    trestleSpan: 12,
    /** A booster adds this much speed, up to `maxSpeed`. */
    boost: 3,
    maxSpeed: 9,
  },
  /** The sky-boat, voyages and drifting islands (5.5 and 5.7). */
  sky: {
    /**
     * Sailing home (5.11): `days = distance / (base x (sails / sailsPer) ^ 0.5 x windMul)`,
     * held to the first to the second number of game days, and arriving at the next 6:00.
     */
    sailBase: 0.6,
    sailsPer: 32,
    sailDays: [1, 3] as const,
    /** Old gears in the Helm's works. */
    helmGears: 4,
    /** Marlow's sailing song: the next voyage of home is this much quicker. */
    songMul: 1.15,
    /** An island's crops and flowers grow this much faster in their own region (5.11, D-191). */
    regionGrowth: 0.25,
    /** A dock's boat carries this many. */
    boatRiders: 4,
    /** A voyage lasts this many seconds for each unit of distance on the chart (0 to 1 across)... */
    voyageSecPerChart: 80,
    /** ...and never less or more than these. */
    voyageSec: [20, 60] as const,
    /** A voyage's strip of sky is this many tiles wide. */
    voyageWidth: 24,
    /** How likely a drifting island is at 6:00 by the day's wind, when none is in the region. */
    driftChance: { calm: 0, breeze: 0.1, windy: 0.3, gale: 0.4 },
    /** A drifting island stays from the first to the second number of days. */
    driftDays: [2, 4] as const,
    /** A sky-boat sails this many tiles a second on a voyage, and slows to this share in a cloud. */
    boatSpeed: 5,
    cloudSlow: 0.6,
    /** The helmsman steers it sideways this many tiles a second. */
    steerSpeed: 6,
    /** One cloud and one drift pocket on a voyage for this many tiles of its length. */
    cloudEvery: 14,
    pocketEvery: 22,
    /** A pocket is caught when the boat passes within this many tiles of it. */
    pocketReach: 2,
    /** An undiscovered island is this far off its region's middle when a drift is drawn on the chart. */
    driftOffset: 0.06,
  },
  /** Getting about the sky (5.8). */
  traversal: {
    /** A rope bridge kit lays up to this many cells. */
    bridge: 12,
    /** Two zipline posts may stand this many tiles apart. */
    zipline: 24,
    /** A zipline carries a player this fast, in tiles a second. */
    ziplineSpeed: 8,
    /** The grappling hook reaches a block this many tiles away. */
    grapple: 8,
    /** The hook pulls a player this fast, in tiles a second. */
    grappleSpeed: 16,
    /** A bounce cap throws a player this many tiles (5.6). */
    bounceTiles: 3,
    /** And this fast, in tiles a second. */
    bounceSpeed: 8,
    cloakGlide: 4,
    /** A glider loses one layer for this many tiles forward. */
    gliderTiles: 3,
  },
  /** Skill XP for the four skills of Gale (6.10). */
  skillXp: {
    /** Engineering: a Torque piece set down, a crank turned. */
    placeTorque: 4,
    crank: 1,
    /** Engineering: a contraption moved by a pull (6.3). */
    contraption: 3,
    /** Exploration: a dungeon room nobody had walked into. */
    newRoom: 3,
    /** Exploration: an island found, a landmark first reached, a waystone woken (v0.5, 6.5). */
    newIsland: 25,
    landmark: 8,
    waystone: 5,
    /** Husbandry: an animal petted, fed, or its product picked up. */
    pet: 2,
    feed: 1,
    product: 3,
    /** Friendship: one XP for this many friendship points earned (talks, gifts, stories, festivals). */
    friendshipPoints: 10,
  },
  // The weather vane (5.2): the days of weather it tells ahead.
  forecast: { days: 3 },
  /** The Eddy (5.10, 6.8): a run of waves in an arena of its own. */
  eddy: {
    waves: 10,
    /** A wave lasts this long, or until its creatures are soothed. The boss wave waits for the boss. */
    waveSec: 55,
    /** Shortest a wave can be, so the next one never lands on top of it. */
    minWaveSec: 8,
    /** From the start until wave 1: friends may still join at the whirl stone. */
    gatherSec: 10,
    /** After these waves each player picks one of the offered boons. */
    boonWaves: [1, 2, 3, 5, 7, 9],
    /** Boons offered at each depth, from depth 1. */
    offer: [3, 3, 4, 4, 5],
    /** Tokens each player is paid per wave done, by depth from 1. */
    tokens: [2, 3, 4, 5, 6],
    /** Creatures in a wave: `base` plus `perWave` for each wave after the first. */
    base: 3,
    perWave: 1,
    /** Each player past the first brings this share more creatures, as bosses grow (6.8). */
    perExtraPlayer: 0.5,
    /** Creature health times this, by depth from 1. */
    health: [1, 1.5, 2.2, 3, 4],
    /** Standing this close to the whirl stone counts as in its circle. */
    circle: 3,
    /** Creatures come in this far from the arena's middle. */
    ring: 7,
  },
  /** Marks on the minimap and atlas (v0.6, call 44, 5.10). */
  pins: {
    /** A character's own pins. */
    mine: 32,
    /** Pins the whole world shares. */
    shared: 64,
    /** Letters in a pin's label. */
    label: 24,
    /** Pin icons to choose from. */
    icons: 12,
  },
  /** The minimap's reach around the player, in tiles (5.10). */
  minimap: { radius: 24 },
  /** Callings (v0.7, 5.1 and 6.1, D-231). */
  callings: {
    /** Calling XP to leave a rank is round(xpBase * rank ^ xpPower). */
    xpBase: 150,
    xpPower: 1.4,
    maxRank: 10,
    /** A calling below the character's highest rank earns this many times as fast. */
    catchUp: 2,
    /** The capstone works from this rank, once a day while its calling is active. */
    capstoneRank: 8,
    /** The Mason: one calling XP for this many blocks placed at home, up to `masonCap` a day. */
    masonBlocks: 4,
    masonCap: 400,
    /** The trowel: a build stroke of up to this many cells is laid from afar (D-245). */
    trowelCells: 32,
    /** Capstones (6.1, D-244). */
    capstone: {
      /** Overdrive: the machines of a network run this many times as fast, for `overdriveHours`. */
      overdriveMul: 1.5,
      overdriveHours: 2,
      /** Shared heart: `maxHealth` added, for `heartHours`. */
      heartHealth: 20,
      heartHours: 2,
      /** Shared heart, with v0.9 (5.12): Vitality to everyone in the zone, up to their orb's cap. */
      heartVitality: 2000,
      /** Golden morning: the stars of every product made at the next 6:00. */
      goldenStars: 3,
      /** Island feast: `modifier.feast` and the best dish buff in the bag, for `feastHours`. */
      feastHours: 8,
      /** Raise: chests within this many tiles of the ghost give what it needs. */
      raiseTiles: 16,
    },
  },
  /**
   * Florabinding (v0.7, 5.3, D-234): Nectar a second, or a job, by flower;
   * spreaders, pools and what pools and the Runic Table turn.
   */
  nectar: {
    /** Nectar a second each generating flower gives at full, before crowding. */
    rate: { dayblossom: 2, nightshadeLily: 2, raindrinker: 3, windchimeIris: 2, emberpetal: 8 },
    /** The hours a Dayblossom works (the Nightshade Lily works the rest), out of rain. */
    dayHours: [7, 19] as readonly [number, number],
    /** A Sweet Tooth eats a dish in this long, for this much a star, a fifth for one among its last `eatenMemory`. */
    sweetToothSec: 20,
    sweetToothPerStar: 300,
    sweetToothRepeat: 0.2,
    eatenMemory: 10,
    /** A Thunderbell gives this much at each game hour of rain, times `thunderStormMul` in the Storm Belt. */
    thunderbell: 400,
    thunderStormMul: 2,
    /** A crowded flower's output is divided by the flowers of its kind within this many tiles, itself included. */
    crowdTiles: 2,
    /** A generating flower binds to the nearest spreader or pool within this many tiles. */
    bindTiles: 6,
    /** What a generating flower holds of its own, so a sunset does not stop a farm at once. */
    flowerStore: 1000,
    /** Spreaders: Nectar a second each carries, and how far it may be bound. */
    spreader: { copper: { rate: 40, span: 12 }, bloomsteel: { rate: 160, span: 16 } },
    /** What each pool holds. */
    pool: { stone: 10_000, living: 100_000 },
    /** A functional flower working by job goes every this many seconds at a full share. */
    flowerSec: 4,
    /** Functional flowers: radius, and Nectar a job or a second. */
    tiller: { radius: 3, cost: 10 },
    lotus: { radius: 3, perSec: 1 },
    hyacinth: { radius: 3, perSec: 3, growthMul: 1.25 },
    /**
     * A Harvest Daisy's reach and cost a crop. Its harvests count toward the
     * flower-powered farm only with no Torque or Spark piece within `farmTiles`
     * (5.13, acceptance 330).
     */
    harvester: { radius: 3, cost: 40, farmTiles: 16 },
    magnet: { radius: 5, cost: 2 },
    feeder: { cost: 30 },
    lantern: { radius: 5, perSec: 0.5 },
    /** The Purifying Daisy turns one block beside it this often. */
    purifySec: 30,
    /** What a pool takes to turn an item (5.3). */
    poolCost: { bloomsteel: 3000, nectarGlass: 500, nectarCopper: 1000 },
    /** What the Runic Table takes for a rune, from a pool bound to it. */
    runeCost: 5000,
    /** Bloomsteel tools mend this much a second from a pool this close, at this much Nectar each. */
    mend: { perSec: 1, poolTiles: 12, cost: 5 },
    /**
     * What a mutation kept from the petals does (5.3): golden makes more, a
     * moonlit Dayblossom works by night at a part, a giant functional flower
     * reaches further. Every other mutation is a look.
     */
    mutation: { goldenMul: 1.5, moonlitMul: 0.5, giantRadiusMul: 2 },
    /** A flower brushed with the pollen brush rolls its mutation with this many more percent points (5.1). */
    brushLuck: 10,
  },
  /**
   * Brewing (v0.7, 5.4, D-235, D-252): the cauldron, its brews and the
   * Essence Press.
   */
  brewing: {
    /** Empty bottles a bottled brew takes, and the brews it gives (a cloudy one too). */
    bottles: 3,
    /** The most stirs a brew takes. */
    maxStirs: 5,
    /** A brew finishes this long after its last stir. */
    settleSec: 2,
    /** What a cloudy brew heals. */
    cloudyHeal: 20,
    /** How long a potion lasts. */
    potionSec: 180,
    /** A splash tonic reaches everyone and every crop within this many tiles of where it lands. */
    splashTiles: 3,
    /** A Calm potion slows the creatures this close to its drinker. */
    calmTiles: 6,
    /** The Eclipse Tonic is drunk this close to the Azalea, and once in this many days. */
    azaleaTiles: 4,
    eclipseDays: 7,
    /** Arcana XP for a brew, and for a cloudy one. */
    xp: 12,
    cloudyXp: 4,
  },
  /** The Essence Press (5.4): one flower to essences of its type, more with a mutation. */
  ritual: {
    /** Pedestals count within this many tiles of the altar, on its layer, up to `pedestals`. */
    pedestalTiles: 3,
    pedestals: 8,
    /** The pool a ritual draws from: the nearest within this many tiles of the altar. */
    poolTiles: 6,
    xp: 20,
    /** Rite of Blossoming: every crop and flower within this many tiles grows a stage. */
    blossomTiles: 8,
    /** Rite of Gentle Rain: rain at home until this hour. */
    rainUntilHour: 18,
    /** Rite of Seasons: a square this many tiles from the altar each way, for this many days. */
    seasonsHalf: 4,
    seasonsDays: 3,
    // Infusion (v0.7, 5.6, D-256)
    /** An infusion's phials come from jars within this many tiles of the altar, on its layer. */
    jarTiles: 6,
    /** Candles within this many tiles of the altar steady it, one each, up to `candlesMost`. */
    candleTiles: 4,
    candlesMost: 3,
    /** Each second of an infusion brings a wobble with this chance per point of instability. */
    wobblePerPoint: 0.04,
    /** The wobble that slows an infusion adds this many seconds. */
    wobbleSec: 2,
    /** The wobble that grows a flower picks bare grass within this many tiles. */
    flowerTiles: 6,
    /** Arcana XP for an infusion: this, plus `perInstabilityXp` a point of instability. */
    infusionXp: 30,
    perInstabilityXp: 5,
  },
  /** The Alembic and jars (v0.7, 5.6, D-256). */
  alembic: {
    /** Seconds to distill one item. */
    sec: 4,
    /** Phials a jar holds, all of one aspect. */
    jar: 256,
  },
  press: {
    sec: 6,
    essences: 2,
    /** More for a flower that carries a mutation. */
    mutated: 1,
    /** Juniper presses up to this many flowers at once (5.2). */
    serviceMost: 8,
  },
  /**
   * Aspectry's research (v0.7, 5.6, D-236): what a scan gives, how far a lens
   * reads, and the shape of an entry's puzzle.
   */
  research: {
    /** Research points a first scan gives for each point of each aspect a thing carries. */
    pointsPerAspect: 2,
    /** A lens reads this far (the scrying lens twice as far). */
    lensReach: 5,
    /** Scan reach the Lens upgrades entry adds (5.6). */
    upgradeReach: 2,
    scryingReach: 10,
    /** An entry's puzzle: a hex grid of this radius, with this many blocked hexes. */
    radius: 3,
    blocked: 4,
    /** Arcana XP for a first scan and for an entry researched (6.9). */
    scanXp: 5,
    entryXp: 40,
    /** A Shared Note is copied at the desk for one paper and one ink. */
    note: { paper: 1, ink: 1 },
    /** Quill's trade: this many points of one aspect for one of another (5.2). */
    tradeFrom: 2,
  },
  /** The Enchanting Lectern (v0.7, 5.7, D-238, D-259). */
  lectern: {
    /** Shelves count within this many tiles of the lectern, on its layer, up to `shelvesMost`. */
    shelfTiles: 2,
    shelvesMost: 15,
    /** Power a shelf adds, and the weight an essence shelf adds to its family. */
    shelfPower: 1,
    familyWeight: 3,
    /** Power from this much offers up to level II, from `levelThree` up to III. */
    levelTwo: 5,
    levelThree: 10,
    offers: 3,
    /** Essences of the enchant's family a level, and Nectar a level from the pools near it. */
    essencesPerLevel: 2,
    nectarPerLevel: 1000,
    /** The pools a lectern draws from: within this many tiles, on its layer. */
    poolTiles: 6,
    /** A rune from this level up. */
    runeFrom: 3,
    /** Enchants an item holds at most. */
    most: 3,
    /** Arcana XP a level enchanted (6.9). */
    xpPerLevel: 25,
  },
  /** Found gear (v0.7, 5.11, D-239): rarity weights, what each step gives, and Odette's unset. */
  rarity: {
    /** Common, fine, rare, wondrous, out of 100; a point of luck moves one from common to wondrous. */
    weights: [55, 30, 12, 3],
    quirks: [0, 1, 1, 2],
    sockets: [0, 0, 1, 2],
    unsetPels: 20,
  },
  /** Armor (v0.7, 5.8, D-240). */
  armor: {
    slots: 3,
    /** Skysilver: `moveSpeed` this share more a piece. */
    airyPerPiece: 0.02,
    /** Bloomsteel: `regen` a piece, in a fight zone. */
    bloomRegenPerPiece: 0.1,
    /** The travel boots: `moveSpeed` this share more. */
    travelBoots: 0.06,
  },
  /** The gear made with magic (v0.7, 5.11, D-261). */
  gear: {
    /** The phial belt: the Phial Sling draws its phials from jars this close at home (D-268). */
    phialBelt: 8,
    /** The ring of the garden: crops this close to the wearer grow this share faster. */
    gardenRing: 0.05,
    gardenTiles: 4,
    /** Nectar the Nectar bow takes at the Runic Table. */
    nectarBow: 5_000,
    /** Nectar the Heartwright's two weapons take at the circle (rank 3, rank 7). */
    heartwrightNectar: [20_000, 40_000],
    /** The hungry chest takes drops this close into itself, looking this often (D-262). */
    hungryTiles: 2,
    hungryEverySec: 0.25,
    /** The warded door opens for a player this close, and looks again this often to shut (D-262). */
    wardTiles: 1.5,
    wardSec: 1,
  },
  /** Crop genetics (v0.8, 5.1, D-276). */
  /** Bees (v0.8, 5.3, D-275, D-292). */
  /** Heartcraft's Vitality (v0.9, 5.2, 5.13, D-350). */
  /** Living armor (v0.9, 5.2, D-353): sapsteel pieces that learn from their wearer. */
  living: {
    /** Points a piece holds in all its traits. */
    budget: 30,
    /** Points each level of a trait costs, levels 1 to 5. */
    costs: [2, 4, 6, 8, 10],
    /** How much of its verb earns a point: about one a play hour of doing it. */
    per: { quick: 2000, green: 40, steady: 40, deep: 100, tough: 30, keen: 100 },
    /** Each level: move, crop yield chance and craft speed in parts, defense and attack. */
    quickMove: 0.02,
    greenYield: 0.02,
    steadyCraft: 0.03,
    toughDefense: 1,
    keenAttack: 0.02,
    /** Deep pockets: a magnet tile more at these levels. */
    deepAt: [3, 5],
  },
  /** Heartcraft's charms (v0.9, 5.2, D-351). */
  charms: {
    /** Slots in a charm pouch. */
    pouch: 4,
    /** Seconds a phantom plank stays once nobody stands on it. */
    plankSec: 10,
    /** Seconds after the last hit before the ward's shield is whole again. */
    wardRefillSec: 10,
    /** How close to an edge a step lays a plank, in tiles. */
    bridgeEdge: 0.45,
  },
  /** Heartcraft's lasting rites (v0.9, 5.2, D-352). */
  rites: {
    /** Rite of Plenty: crop stages near it are divided by this. */
    plenty: 1.2,
    /** Rite of the Open Sky: the modifier it lends everyone near it at home. */
    openSkyModifier: "modifier.rite_open_sky",
  },
  vitality: {
    /** A heart given at a Font gives this much, and costs this much health. */
    heart: 200,
    heartHealth: 20,
    /** A given heart grows back this often (real seconds), never in a zone that fights. */
    heartBackSec: 60,
    /** Never given below this many hearts. */
    minHearts: 2,
    /** The Thorn Charm reaches a Font this far away. */
    thornTiles: 4,
    /** A sap tap drips this much an hour into its tank, which holds a bucket (D-350). */
    tap: 20,
    tapMax: 1000,
    /** At most this many taps drip on one tree. */
    taps: 4,
    /** The Hearth Totem: per barn animal within its reach, times affection over 100. */
    totem: 1,
    totemTiles: 8,
    /** And this much for each pet resting within this many tiles. */
    totemPet: 2,
    totemPetTiles: 2,
    /** An orb in the Font pours this much a second into its binder's Wellspring. */
    pourRate: 100,
    /** The sacrifice rune and the gratitude rune each add this much. */
    sacrifice: 0.1,
    gratitude: 0.1,
  },
  /** The Vitality Font (5.2): its tank by tier, and what each marked rune does. */
  font: {
    tanks: [10_000, 25_000, 60_000, 150_000, 400_000] as readonly number[],
    runes: {
      speed: 0.2,
      capacity: 0.2,
      efficiency: 0.1,
      /** The most a cost may come down by, however many efficiency runes. */
      efficiencyMax: 0.5,
      /** Banked a second while idle, up to `chargingMax` a rune. */
      charging: 10,
      chargingMax: 1000,
      orb: 0.05,
      /** More poured a second into the Wellspring (D-350: no pipe carries Vitality). */
      flow: 20,
    },
  },
  /** The Wellspring's cap set by an orb of each tier (5.2). */
  orbs: [5_000, 25_000, 150_000, 1_000_000, 5_000_000] as readonly number[],
  bees: {
    /** Seconds of one queen's cycle at normal speed. */
    cycleSec: 30,
    /** Drones a queen leaves, one more with a proven frame. */
    drones: 2,
    /** Tiles round an apiary a queen looks for her flowers. */
    flowerTiles: 5,
    /** Extra combs a frame gives (plain and proven). */
    framePlain: 0.5,
    frameProven: 0.25,
    /** How much a mutation frame raises mutation chances. */
    frameMutation: 2,
    /**
     * The first bee of a mutated kind is sure by this child of its pair (D-313): two
     * broods of a queen.
     */
    mutationPity: 6,
    /** Days a scooped wild hive takes to grow back. */
    hiveDays: 7,
    /** Flowers within 4 tiles of a cell where the meadow hive may appear at home. */
    meadowFlowers: 6,
  },
  breeding: {
    /** Crop sticks look at their neighbors this often: one growth day. */
    checkSec: 120,
    /** The chance a pair of ripe parents sprouts a child at a look. */
    sproutChance: 0.25,
    /** Each stat of a child goes up by one at this chance, up to `maxStat`. */
    upChance: 0.3,
    maxStat: 10,
    /** Each trait of a parent passes at this chance; a new one rolls at `newTrait`. */
    traitChance: 0.5,
    newTrait: 0.02,
    maxTraits: 2,
    /** Each growth point past 1 takes this share off a stage. */
    growthStep: 0.03,
    /** Each yield point past 1 adds this chance of one more of the main produce. */
    yieldStep: 0.06,
    /** Each hardiness point past 1 adds this chance that a thirsty crop grows anyway. */
    hardinessStep: 0.08,
    /** Traits (call 26). */
    twinHarvest: 0.1,
    gildedPoints: 5,
    quickRegrow: 0.25,
    sweetStar: 0.15,
    luminous: 2,
    /** The Florist's pollen brush on a parent (v0.8, call 44). */
    brushUp: 0.2,
    brushCross: 1.5,
  },
  /** Mutation vials, Heirloom Charms and attunement (v0.8, 5.1, D-283). */
  alchemy: {
    /** A vial adds this many percent points to its mutation for a crop harvested near it. */
    vialPoints: 15,
    vialCharges: 20,
    vialTiles: 2,
    /** What a tool attuned with an essence of each type does while held (5.1). */
    attune: {
      blaze: { stat: "breakSpeed", op: "mul", value: 1.05 },
      tide: { stat: "fishingBite", op: "mul", value: 0.9 },
      grove: { stat: "cropYield", op: "add", value: 0.05 },
      frost: { stat: "resist.chilled", op: "add", value: 0.5 },
      storm: { stat: "shockOnHit", op: "add", value: 0.05 },
      lunar: { stat: "light", op: "add", value: 1 },
      solar: { stat: "workSpeed", op: "mul", value: 1.05 },
      fairy: { stat: "luck", op: "add", value: 1 },
      shadow: { stat: "critChance", op: "add", value: 0.03 },
      arcane: { stat: "toolWear", op: "mul", value: 0.9 },
      stellar: { stat: "fishingSize", op: "add", value: 0.05 },
      zephyr: { stat: "voyageSpeed", op: "mul", value: 1.05 },
    },
  },
  /** Effects on screen (D-316, docs/30 4): at most this many alive at once. */
  /** The night sky (v0.9, 5.3, D-325): Stargazing adds its own numbers here in row 9. */
  stars: {
    /** The moon's phases, one a day. */
    moonPhases: 8,
    /** A star shower falls one night in this many, */
    showerChance: 9,
    /** and one in this many in winter. */
    winterShower: 5,
    /** Of a bright constellation's 14 nights in its seasons, this many it is not up. */
    brightOffNights: 2,
    /** Star XP is this share of every XP earned while attuned (5.3). */
    xpShare: 0.1,
    /** A level on the web every this much star XP, up to `maxLevel`: a point each. */
    levelXp: 1000,
    maxLevel: 13,
    /** A web's ring of perks, and the perks taken before its keystone opens. */
    webPerks: 12,
    keystoneAfter: 6,
    /** The Shield's keystone: a hit after this long with none ignores it. */
    guardSec: 10,
  },
  /** Starlight (v0.9, 5.3): what a collector gathers and where it goes. */
  starlight: {
    /** A collector gives its crystal's collectivity times this, a second, by night. */
    collect: 2,
    /** A layer above the ground's (9) adds this much, up to `heightMax` times. */
    heightStep: 0.1,
    heightMax: 1.6,
    winter: 2,
    shower: 3,
    /** Collectors this close to each other share what they gather. */
    share: 3,
    /** A lens or a collector aims this far, on a clear straight line. */
    lensSpan: 16,
    /** The most lenses a beam passes before it is lost. */
    maxHops: 16,
    /** What the starlight altar and a lightwell hold. */
    altarCap: 20000,
    wellCap: 4000,
    /** A lightwell makes this much liquid starlight a night hour, its catalyst lasting `catalystNights`. */
    wellMb: 100,
    wellTankMb: 4000,
    catalystNights: 4,
    /** A mantle infused at the altar (9c). */
    mantle: 2000,
    /** A ritual pedestal projects 4 plus its crystal's collectivity, fed within the last hour. */
    ritualRadius: 4,
    /** Liquid starlight a celestial crystal takes from a lightwell. */
    celestialMb: 1000,
    /** A mantle of the Shield's charge comes back after this long. */
    chargeSec: 20,
  },
  /** Spellweaving (v0.9, 5.4, D-359). */
  /** Golems (v0.9, 5.5, D-362). */
  // Familiars and the Nectar Dynamo (v0.9, 5.5 and 5.6, D-364).
  familiars: {
    /** What the sporeling finds. */
    mushroom: "item.button_cap",
    /** How near a secret must be for the owl to hoot. */
    secretTiles: 12,
    snowballTiles: 6,
    snowballSec: 1,
    capacitorSp: 50,
    /** Tiles from a hive within which a bumble's bees work faster. */
    beeTiles: 8,
  },
  dynamo: {
    /** What comes out for each one that goes in, either way. */
    ratio: 0.6,
    /** The most that goes in a second. */
    rate: 64,
  },
  golems: {
    /** Golems a world keeps: in Canopy, after the second bud, after the third. */
    caps: [8, 16, 24],
    /** Of its power a golem draws for each step of work. */
    drawPerStep: 2,
    /** It sleeps on its bench from 22:00 to 6:00. */
    sleep: [22, 6],
    /** Tiles from its bench it looks for its power: a pool, a Font or a starlight store. */
    powerTiles: 8,
    /** Field flags a golem keeps, and chests to take from and put into. */
    flags: 4,
    chests: 4,
    /** A step is its walk and this long, divided by its job level. */
    workSec: 1,
    /** How long it rests when it has nothing to do before it looks again. */
    idleSec: 10,
    /** Steps to job levels 2 and 3. */
    levels: [100, 400],
    /** A guard golem's health: a companion's, times this, times its body's carry (D-363). */
    guardHealth: 0.4,
  },
  spells: {
    /** Glyphs a focus, a spellbook or a parchment of each tier holds. */
    capacity: [3, 6, 10],
    /** Spells a character keeps. */
    kept: 8,
    nameChars: 24,
    colors: 8,
    /** The Aether reserve: a start, more for each glyph learned and each tier of holder carried. */
    aetherBase: 100,
    perGlyph: 10,
    perTier: 20,
    /** A share more for each Arcana level. */
    perArcana: 0.02,
    /** Aether back each second, and near a Nectar pool or outdoors at night. */
    regen: 2,
    regenNear: 4,
    poolTiles: 6,
    /** How far a Projectile flies and a Blink goes, and how far a Leap hops. */
    projectileTiles: 8,
    blinkTiles: 8,
    leapTiles: 3,
    /** The pickaxe tier a Break of each holder tier breaks as (copper, iron, skysilver). */
    breakTiers: [3, 4, 5],
    /** Heal heals this, Grow grows a crop once a day. */
    heal: 20,
    /** A turret pays this much Nectar for each Aether, from a pool within `poolTiles`. */
    turretNectar: 2,
    /** Arcana XP for a spell cast from a book or a focus (5.12): the Arcanist's calling XP. */
    castXp: 2,
    turretMinSec: 2,
    turretMaxSec: 60,
    /** A rune trap casts every few seconds for a game hour. */
    runeEverySec: 10,
  },
  /** What each night ritual does within its pedestal's reach (5.3). */
  nightRituals: {
    herdStar: 0.2,
    kiln: 1.25,
    tide: 0.8,
    lodePiece: 0.05,
    hourglass: 1.1,
    bloom: 1.25,
  },
  crystals: {
    /** A crystal found rolls each stat from 1 to `found`. */
    found: 4,
    max: 10,
    celestialMax: 12,
  },
  fx: {
    max: 48,
    /** On low lighting. */
    maxLow: 24,
    /** With less motion asked for, a one-shot shows one still frame this long (seconds). */
    stillSec: 0.3,
  },
} as const;
