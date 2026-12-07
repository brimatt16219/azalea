import { balance, type StringKey } from "@azalea/content";
import { useState } from "react";
import { t } from "../i18n";
import { lookups } from "../net/WorldMirror";
import { usePlay } from "../services";
import { ChestScreen } from "./ChestScreen";
import { Button, TextField } from "./controls";
import { Sheet } from "./Sheet";
import { Sprite } from "./sprites";

/**
 * Pets on screen (docs/25-milestone-v0.4-spec.md, call 24, D-137): the
 * basket's choice, a name, and the pup's bag. The host checks everything:
 * one pet for good, a name cut to 16 and filtered.
 */

/** The pets a basket in a bag slot offers, in its order. */
function basketPets(slot: number | null, item: string | undefined): string[] {
  if (slot === null || !item) return [];
  const use = lookups.item(item)?.use;
  return use?.kind === "pet" ? [...use.pets] : [];
}

/** Our pet's name, or its kind when it has none. */
export function petLabel(pet: { species: string; name: string }): string {
  if (pet.name) return pet.name;
  const def = lookups.pet(pet.species);
  return def ? t(def.name as StringKey) : pet.species;
}

/** A name for our pet: a field and a button. */
function NameField({ name, onName }: { name: string; onName: (name: string) => void }) {
  const [value, setValue] = useState(name);
  return (
    <form
      className="mt-2 flex gap-2"
      onSubmit={(event) => {
        event.preventDefault();
        onName(value.trim());
      }}
    >
      <TextField
        label={t("ui.pet.name")}
        placeholder={t("ui.pet.namePlaceholder")}
        value={value}
        maxLength={balance.animals.petNameChars}
        onChange={setValue}
      />
      <Button type="submit" disabled={value.trim() === name}>
        {t("ui.pet.nameIt")}
      </Button>
    </form>
  );
}

/** The basket's choice, then a name for the pet we took. */
export function PetScreen() {
  const panel = usePlay((state) => state.panel);
  const inventory = usePlay((state) => state.inventory);
  const pet = usePlay((state) => state.pet);
  const close = usePlay((state) => state.close);
  const adoptPet = usePlay((state) => state.adoptPet);
  const namePet = usePlay((state) => state.namePet);
  if (panel?.kind !== "pet") return null;

  if (pet) {
    const def = lookups.pet(pet.species);
    return (
      <Sheet title={t("ui.pet.title")} onClose={close}>
        <div className="mt-3 flex items-center gap-3">
          {def && <Sprite id={def.sprite} scale={4} />}
          <p className="min-w-0 flex-1">
            <span className="font-bold">{petLabel(pet)}</span>{" "}
            <span className="text-ink-2">{def ? t(def.description as StringKey) : ""}</span>
          </p>
        </div>
        <NameField key={pet.name} name={pet.name} onName={namePet} />
        <Button quiet className="mt-3 w-full" onClick={close}>
          {t("ui.pet.done")}
        </Button>
      </Sheet>
    );
  }

  const pets = basketPets(
    panel.slot,
    panel.slot === null ? undefined : inventory[panel.slot]?.item,
  );
  return (
    <Sheet title={t("ui.pet.choose")} onClose={close}>
      <p className="mt-2 text-ink-2">{t("ui.pet.chooseHint")}</p>
      <div className="mt-3 flex flex-col gap-2">
        {pets.map((species) => {
          const def = lookups.pet(species);
          if (!def) return null;
          return (
            <Button
              key={species}
              quiet
              className="flex items-center gap-3 text-left"
              onClick={() => panel.slot !== null && adoptPet(panel.slot, species)}
            >
              <Sprite id={def.sprite} scale={3} />
              <span className="min-w-0 flex-1">
                <span className="block font-bold">{t(def.name as StringKey)}</span>
                <span className="block text-sm text-ink-2">{t(def.description as StringKey)}</span>
              </span>
            </Button>
          );
        })}
      </div>
    </Sheet>
  );
}

/** Our pet in the bag: its name, and the pup's bag to open. */
export function PetSection() {
  const pet = usePlay((state) => state.pet);
  const openPupBag = usePlay((state) => state.openPupBag);
  const namePet = usePlay((state) => state.namePet);
  if (!pet) return null;
  const def = lookups.pet(pet.species);
  return (
    <>
      <h2 className="mt-4 text-lg font-bold">{t("ui.pet.title")}</h2>
      <div className="mt-2 flex flex-wrap items-center gap-3">
        {def && <Sprite id={def.sprite} scale={2} />}
        <span className="min-w-0 flex-1 font-bold">{petLabel(pet)}</span>
        {def?.perk === "carry" && (
          <Button quiet onClick={openPupBag}>
            {t("ui.pet.openBag")}
          </Button>
        )}
      </div>
      <NameField key={pet.name} name={pet.name} onName={namePet} />
    </>
  );
}

/** The pup's bag, open like a chest. */
export function PupBagScreen() {
  const pet = usePlay((state) => state.pet);
  if (!pet) return null;
  return <ChestScreen bag={{ title: t("ui.pet.bag", { name: petLabel(pet) }), slots: pet.bag }} />;
}
