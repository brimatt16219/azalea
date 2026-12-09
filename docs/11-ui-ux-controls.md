# 11. UI, UX and Controls

## Principles

- One UI codebase (React) that adapts by breakpoint and input mode, not three separate UIs.
- Every action is reachable by keyboard and mouse, touch, and gamepad. No hover-only information: tooltips also open on long press and on gamepad focus.
- The game is readable at integer pixel zoom. **Everything on screen is pixel art, the React UI included** (D-048). All text, in menus, the HUD, chat and the canvas, uses one pixel font, Pixelify Sans, shipped with the app. Body text is never smaller than 16 CSS pixels so it stays readable. No rounded corners, blur, gradients or soft shadows.
- Minimum touch target 44x44 CSS pixels. Respect device safe areas.

## Input map

| Action | Keyboard and mouse | Touch | Gamepad |
|---|---|---|---|
| Move | WASD or arrows | Left virtual stick (appears where the thumb lands) | Left stick |
| Aim or target | Mouse cursor | Tap or drag on the world. Auto-target nearest valid tile in facing direction when using buttons | Right stick reticle |
| Primary (use tool, attack, break) | Left click (hold) | A button (hold) or tap and hold on the tile | RT |
| Secondary (place, interact, talk) | Right click where the mouse is, or E on the tile faced (D-164) | B button or tap on the tile | A |
| Layer up and down | Q and Z, or scroll with Alt | Two small arrows by the action buttons | D-pad up and down |
| Leap off edges | Hold Shift | Hold the Leap button | LB |
| Dodge | Space | Swipe on the right side | B |
| Hotbar | 1 to 9, scroll | Tap the slot, swipe the bar | LB and RB cycle |
| Inventory | Tab or I | Bag button | Y |
| Almanac | J | Book button | Select |
| Map | M | Map button | D-pad left |
| Chat | Enter | Chat button, quick chat wheel | D-pad right |
| Build mode | B | Hammer button | Select hold (a tap opens the Almanac, D-091) |
| Turn the view | Comma and Period | Turn button | RB while playing (it turns blocks in build mode) |

**The view turns in quarter turns (D-301).** The world can be seen from any of its four sides. The turn is kept on the device, the world menu has a View section with both turns and a line saying where north is, and the minimap stays north up.

Bindings are remappable. The current input mode switches automatically on last-used device and the HUD glyphs follow.

**What hides the player is cut away (D-164).** Blocks in the two rows just south of the player and of the cells beside them, above the ground underfoot, are drawn see-through, and the use aim looks through them (a door, a chest, the floor behind a wall); the break aim still takes them, so a wall in front can be broken. A roof over the player's head is hidden, with every block joined to it at its layer and above, within 12 tiles, so the room under it can be seen and used. When the mouse rests on something else, the HUD shows what E would do on the tile faced beside what the right button would do.

## Build mode

A dedicated mode for comfortable construction, important on touch: grid overlay, ghost preview, explicit layer indicator ("Layer 9"), drag to place lines and rectangles, eyedropper, undo for the last 20 of your own placements, rotate, and blueprint tools.

## HUD

- Top left: hearts, active buffs.
- Top right: clock, day, season, weather icon, Pels, minimap.
- Bottom center: hotbar (9 slots, 6 visible on narrow phones with swipe).
- Left edge: pinned quests (up to 10, the list scrolls), collapsible.
- Bottom left: chat (fades when idle).
- Context prompt near the target ("Sieve", "Talk to Fern").
- Toast pills for item gains and losses, stacked and merged (Chrysanthemum style).
- Over each player, from the head up: their name (our own only while someone else is here), their hearts for 3 seconds after their health changes (a new change restarts the time), then their chat lines, up to 3 stacked with the oldest on top, each fading on its own (D-167).

## Screens

Inventory and equipment, crafting (with recipe book, search, "craftable now" filter, pin to HUD), station UIs, container transfer, Almanac, skills and perks, Codex, map and sky map, villagers and friendship, job board, island rating, calendar and forecast, social (friends, mail, market), settings, world management (members, invites, plots, backups).

A recipe list of 10 or more has a search box (every word must be in the name of what a recipe makes or of something that goes in) and folds into groups read from the tags of what each recipe makes: by hand, tools and gear, stations and storage, machines and works, furniture, blocks, farming, food, materials. The workbench lists the hand recipes as its first group. The lookup groups an item's recipes under the station that makes each (D-166).

- **Recipe lookup everywhere** (JEI style): pressing the lookup action on any item shows how to make it and what it is used in. Generated from content data.
- Machine UIs share one frame: inputs, outputs, progress, energy, side configuration, upgrade slots.
- Network overlay: a toggle that tints tiles by network (Torque, Spark, items, Nectar) and shows supply versus demand.
- **Report a bug**, in the world menu and on the title screen: a text box, a category (looks wrong, controls, a quest, a crash, something else) and, in a world, a screenshot of the island as it was when the screen opened, which can be left out. The device, the build and where in the game the player was go with it by themselves. It says "Thanks, we got it" once sent, and a report written offline waits on the device and goes once it can (D-300).

## Onboarding

- No text walls. The first Almanac chapter is the tutorial: punch leaves, get a sapling, chop the tree, plant the sapling, craft a workbench.
- Contextual hints the first time a new input is needed, with the right glyph for the active device.
- A "what can I do now?" button in the Almanac suggests 3 open quests suited to recent activity.

## Accessibility

- Remappable controls (keyboard and gamepad, kept with the character, D-092), hold-to-toggle options, one-handed touch layout (left or right).
- Text size scale, high contrast UI theme, color-blind safe indicators (shape plus color for mutation and quality marks).
- Reduce motion and screen shake toggles, flash reduction.
- Fishing and other timing minigames have an easy mode.
- Subtitles for all sound cues that carry gameplay meaning.

## Audio

- Layered adaptive music per zone and season. The home island theme gains an instrument layer with each petal.
- Soft, short sound effects. Positional audio for machines with distance falloff so factories hum quietly.
- Separate sliders: music, effects, ambience, UI.

## Platform notes

- **Web:** PWA installable, fullscreen toggle, resume on tab focus with reconnect.
- **Mobile (Capacitor):** landscape only, haptics on harvest and catch, pause sim input on app background, reconnect on resume, respect battery saver by capping to 30 fps.
- **Desktop (Tauri):** window size and fullscreen settings, Steam-ready input, offline local worlds.
- Cloud saves are inherent (server authoritative). Local worlds can be uploaded to become online worlds.
