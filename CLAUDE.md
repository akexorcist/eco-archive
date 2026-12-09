# ECO Archive — content guide

ECO Archive (https://eco.akexorcist.dev/) is an unofficial English wiki for **Emil Chronicle Online (ECO)**.
This file covers how wiki content is written: style, format and page templates.

## Who it is for

Players who want to **do** something in the game: finish a quest, find an NPC, get an item, reach a map.
Every page should let them act without reading paragraphs.

## Writing style

- Short, plain sentences. One idea per bullet.
- **One action per bullet** in walkthroughs: "Go to the Seamstress' House in Uptown." then "Talk to the Seamstress."
- No explanation remarks, no filler, no generic advice ("bring recovery items", "the boss is hard", "be careful").
- No "Label:" prefixes in bullets. Lists are one item per line, never comma lists.
- No raw coordinates in text. Show locations with NPC blocks, location hovers and pinned minimaps instead.
- Bold only the thing the player must choose or notice (dialogue choices, key requirements).
- A page intro is one short line that doesn't repeat what the sections say.
- Use the names the wiki already uses for items, NPCs, maps, monsters, quests and jobs; keep one name per thing across all pages.
- Write counts as digits (5 maps, 1 of these NPCs, gets 1); keep words in names, compounds (one-handed), and phrases like each one / one at a time / only one.

## Linking

- Link every NPC, map, item, monster and skill mention to its entry.
- Name a room together with its town: "the Seamstress' House in Uptown".
- Recipes are **linked**, never shown as recipe tables on quest or system pages.
- An NPC whose card is already on the page gets no extra tooltip on its name.

## NPCs and images

- Every NPC the player talks to gets an **NPC block** the first time it appears: picture, minimap with its spot, and an in-game render of it standing in its real place.
- In-game renders show the NPC on the ground, visible, framed in front, with the nearby map objects drawn, in the house render style (outline + shadows).
- Game UI images are made only from real client assets and checked against real in-game screenshots — never guessed layouts.
- Puzzle and route images are top-down (bird's-eye) views with: the route as a plain green line, labels such as "Start here" / "Your body", a compass showing north, no legend inside the image (explanations go in the page text), shown at a capped width.
- Place images where they fit top-to-bottom reading, next to the step they illustrate.
- Minimap pins: the pulsing green highlight is used only on the All Maps page; elsewhere pins are simple points.

## Quest page template

```
# <Quest name>

<One-line intro.>

| | |
|---|---|
| Level | 30 or higher |
| Requirement | Finish the <previous quest><br>20 Fame or more |   ← most basic first
| Reward | <item> |

## Before you start
- Only real requirements (what to equip, what to carry). No filler.

## Walkthrough
### 1. <Verb> …            ← headings start with a verb
- Go to …
- Talk to …
    <NPC block>
- Choose **<choice>**.

### N. Defeat <boss>
- Actions first.
- Defeat <boss>.
    - At most 1–2 short fact sub-bullets (weakness, key status).

## Rewards
- <item>: <short note or link>

## Good to know            ← only for genuinely useful non-combat facts; leave out if none

## Related
- <links>
```

Reference pages: the Catty quests (`quest-catty-momo`, `quest-catty-kurumi`).

## Applying a change (keep every page in sync)

The same fact often appears on several pages. When you change one, find and update **every** place that shows it, in the same change.

- **Search before you edit.** Search the whole site for the entity id, its name and its aliases, then decide which pages need the same update.
- **Common overlaps to check:**
  - A **quest** and the system or guide page it belongs to: the Catty quests ↔ Catties page; the reincarnation quest ↔ Another Chronicle; Flying Garden quests ↔ the Flying Garden pages.
  - **Travel and world facts:** Sky Tower ↔ Between the Worlds ↔ Save Points (e.g. the automatic save when crossing worlds).
  - **NPC location or shop:** the quest page ↔ the All Maps entry ↔ the Shops page ↔ any guide that names the NPC.
  - **Monster stats, drops or spawns:** the Monsters list ↔ dungeon/map pages ↔ boss pages ↔ quests that mention the monster.
  - **Item or recipe:** the equipment/items list ↔ Crafting ↔ quest rewards and materials ↔ "where to get it" lines.
  - **Requirements** (level, Fame, previous quest) that sibling pages repeat (e.g. every Catty quest's Requirement row).
- **Renames.** A new or corrected name must replace the old one everywhere it appears, and the old name stays as an alias so search still finds it.
- **Sibling pages stay alike.** If you change the format of one page in a family (e.g. one Catty quest), apply the same change to its siblings, or say why not.
- **Removals.** When a fact turns out wrong, remove it from every page, not only the one being edited.
- **Images follow the text.** If a step, location or answer changes, update or redo the image that shows it (minimap pin, route image, UI image).
- **Database pages too.** List-page changes must reach the matching `/db/` pages (see below).
- **Say what you changed.** When reporting a change, list every page touched, so nothing is missed in review.

## Database pages

Besides the human pages, the site has small per-entry pages under `/db/` (monster, item, recipe, NPC, map) for AI tools and crawlers.
They are built from the same data as the big list pages. Any change to what a list page shows must also reach the matching `/db/` pages.

## Review rules

- Every page is checked against its closest approved sibling page (structure, bullets, NPC blocks, no remarks) before review.
- Finish one page fully before the next; ask one question at a time.
- Approval of a page is not publishing — the site is published only on an explicit "publish".
