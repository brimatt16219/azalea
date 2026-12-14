import { RiteScreen } from "./RiteScreen";
import { GolemBenchScreen } from "./GolemScreens";
import { CrystalScreen, StarAltarScreen, StargazeScreen } from "./StarScreens";
import { ProbeScreen, SignalScreen } from "./SignalScreen";
import { DuctScreen } from "./DuctScreen";
import { BlueprintSaveScreen, BlueprintsScreen } from "./BlueprintScreens";
import { CartScreen, ScheduleScreen, StationScreen } from "./CartScreens";
import { usePlay } from "../services";
import { AlmanacScreen } from "./AlmanacScreen";
import { BagScreen } from "./BagScreen";
import { BoardScreen } from "./BoardScreen";
import { FetchScreen, ServicesScreen } from "./ServicesScreen";
import { ChatBox } from "./ChatBox";
import { ChestScreen } from "./ChestScreen";
import { LecternScreen } from "./LecternScreen";
import { AltarScreen, AltarsScreen, CauldronScreen } from "./BrewScreens";
import { CookingScreen } from "./CookingScreen";
import { AwayScreen, SleepVoteScreen } from "./DayScreens";
import { MachineScreen } from "./MachineScreen";
import { MapScreen } from "./MapScreen";
import { Hud } from "./Hud";
import { ChartScreen, HelmScreen } from "./ChartScreen";
import { IslandScreen } from "./IslandScreen";
import { DraughtsScreen } from "./DraughtsScreen";
import { BoonScreen, EddyScreen } from "./EddyScreens";
import { CallingScreen } from "./CallingScreen";
import { ResearchScreen } from "./ResearchScreen";
import { PhotoBar } from "./PhotoBar";
import { BannerScreen, MirrorScreen, SignScreen, WorkshopScreen } from "./HomeScreens";
import { PetScreen, PupBagScreen } from "./PetScreens";
import { LookupScreen } from "./LookupScreen";
import { PlotScreen } from "./PlotScreen";
import { SceneScreen, SellScreen, TalkScreen, TradeScreen } from "./TalkScreen";
import { WorkbenchScreen } from "./WorkbenchScreen";

/** Everything drawn over the world: the HUD, or the one screen that is open. */
export function PlayOverlay() {
  const panel = usePlay((state) => state.panel);
  const photo = usePlay((state) => state.photo);
  // Photo mode hides the HUD (call 28).
  if (photo) return <PhotoBar />;
  switch (panel?.kind) {
    case "bag":
      return <BagScreen />;
    case "chat":
      return <ChatBox />;
    case "chest":
      return <ChestScreen />;
    case "cook":
      return <CookingScreen />;
    case "cauldron":
      return <CauldronScreen />;
    case "altar":
      return <AltarScreen />;
    case "altars":
      return <AltarsScreen />;
    case "lectern":
      return <LecternScreen />;
    case "machine":
      return <MachineScreen />;
    case "workbench":
      return <WorkbenchScreen />;
    case "almanac":
      return <AlmanacScreen questId={panel.questId} />;
    case "away":
      return <AwayScreen />;
    case "sleepVote":
      return <SleepVoteScreen />;
    case "lookup":
      return <LookupScreen item={panel.item} />;
    case "plots":
      return <PlotScreen />;
    case "talk":
      return <TalkScreen />;
    case "trade":
      return <TradeScreen />;
    case "sell":
      return <SellScreen />;
    case "scene":
      return <SceneScreen />;
    case "map":
      return <MapScreen />;
    case "island":
      return <IslandScreen />;
    case "chart":
      return <ChartScreen />;
    case "helm":
      return <HelmScreen />;
    case "rite":
      return <RiteScreen />;
    case "stargaze":
      return <StargazeScreen />;
    case "starAltar":
      return <StarAltarScreen />;
    case "crystals":
      return <CrystalScreen />;
    case "draughts":
      return <DraughtsScreen />;
    case "eddy":
      return <EddyScreen />;
    case "callingStone":
      return <CallingScreen />;
    case "golemBench":
      return <GolemBenchScreen />;
    case "desk":
      return <ResearchScreen />;
    case "boons":
      return <BoonScreen />;
    case "board":
      return <BoardScreen />;
    case "services":
      return <ServicesScreen />;
    case "fetch":
      return <FetchScreen />;
    case "sign":
      return <SignScreen />;
    case "banner":
      return <BannerScreen />;
    case "workshop":
      return <WorkshopScreen />;
    case "duct":
      return <DuctScreen />;
    case "signal":
      return <SignalScreen />;
    case "probe":
      return <ProbeScreen />;
    case "mirror":
      return <MirrorScreen />;
    case "pet":
      return <PetScreen />;
    case "pupBag":
      return <PupBagScreen />;
    case "cart":
      return <CartScreen />;
    case "railStation":
      return <StationScreen />;
    case "blueprints":
      return <BlueprintsScreen />;
    case "blueprintSave":
      return <BlueprintSaveScreen />;
    case "schedule":
      return <ScheduleScreen />;
    default:
      return <Hud />;
  }
}
