import { kitchenModifiers } from "./kitchen";
import { callingModifiers } from "./callings";
import { brewingModifiers } from "./brewing";
import { townModifiers } from "./town";
import { frostModifiers } from "./frostSpire";
import { eddyModifiers } from "./eddy";
import { festivalModifiers } from "./festivals";
import { museumModifiers } from "./museum";
import { charmModifiers } from "./charms";
import { riteModifiers } from "./rites";
import { defineModifier, defineSeason, defineWeather } from "../define";

/**
 * Days (docs/23-milestone-v0.2-spec.md, 5.8): the kinds of weather, the four
 * seasons with how often each weather comes, and what a night without sleep
 * does. Day 1 of a world is always the first weather here.
 */
export const modifiers = [
  // Up past 4:00 with a bed waiting at home. It lasts `balance.time.woozyHours`.
  defineModifier({
    id: "modifier.woozy",
    name: "modifier.woozy.name",
    effects: [
      { stat: "moveSpeed", op: "mul", value: 0.8 },
      { stat: "breakSpeed", op: "mul", value: 0.8 },
    ],
  }),
  defineModifier({
    id: "modifier.spring_growth",
    name: "modifier.spring_growth.name",
    effects: [{ stat: "treeGrowth", op: "mul", value: 1.25 }],
  }),
  // Slower, never stalled: no crop stops or dies in v0.2.
  defineModifier({
    id: "modifier.winter_rest",
    name: "modifier.winter_rest.name",
    effects: [{ stat: "cropGrowth", op: "mul", value: 0.75 }],
  }),
  ...kitchenModifiers,
  ...townModifiers,
  ...callingModifiers,
  ...brewingModifiers,
  ...frostModifiers,
  ...eddyModifiers,
  ...festivalModifiers,
  ...museumModifiers,
  ...charmModifiers,
  ...riteModifiers,
] as const;

export const weathers = [
  defineWeather({
    id: "weather.clear",
    name: "weather.clear.name",
    icon: "ui.weather.clear",
    modifiers: [],
  }),
  defineWeather({
    id: "weather.rain",
    name: "weather.rain.name",
    icon: "ui.weather.rain",
    modifiers: [],
    wetsFarmland: true,
  }),
  // Nets catch faster on a windy day (stage D).
  defineWeather({
    id: "weather.windy",
    name: "weather.windy.name",
    icon: "ui.weather.windy",
    modifiers: [],
  }),
] as const;

const table = (clear: number, rain: number, windy: number) => [
  { id: "weather.clear", weight: clear },
  { id: "weather.rain", weight: rain },
  { id: "weather.windy", weight: windy },
];

export const seasons = [
  defineSeason({
    id: "season.spring",
    name: "season.spring.name",
    icon: "ui.season.spring",
    weather: table(55, 30, 15),
    modifiers: ["modifier.spring_growth"],
  }),
  defineSeason({
    id: "season.summer",
    name: "season.summer.name",
    icon: "ui.season.summer",
    weather: table(70, 15, 15),
    modifiers: [],
  }),
  defineSeason({
    id: "season.autumn",
    name: "season.autumn.name",
    icon: "ui.season.autumn",
    weather: table(45, 20, 35),
    modifiers: [],
  }),
  defineSeason({
    id: "season.winter",
    name: "season.winter.name",
    icon: "ui.season.winter",
    weather: table(60, 20, 20),
    modifiers: ["modifier.winter_rest"],
  }),
] as const;
