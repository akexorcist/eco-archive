# Another Chronicle

Source page: [another-chronicle.html](another-chronicle.html)

A power-up mode for reborn characters: complete **Another Pages** in the **Another Book** to gain stats and a short burst of special skills.

## How it works

- **Collect Another Pieces.** They come from the [EX Captures](ancient-ark.md#ex-captures) in the [Ancient Ark](ancient-ark.md). Each Another has its own 8 pieces.
- **Complete an Another Page.** Put all 8 pieces of one Another into the **Another Book**.
- **Equip the page.** It raises your stats while equipped and adds an **Another** tab to your skills.
- **Use the skill in that tab.** You enter **Another Chronicle** for a short time: much higher stats, and that page's **Another skills**.
- **Level it up with Page EXP.** You earn it together with base EXP, and spend it on the page's Another skills.

## Who can use it

- Chronicle jobs at Base Lv 100+.
- A DEM that cleared the [Lv. 100 Parts](quest-lv100-parts.md) event.
- You unlock the Another Book in the [Another Chronicle Prologue](quest-another-chronicle-prologue.md#get-another-chronicle).

## Another Pages

- Pages are grouped into 4 categories by job type:
   - FT: Fighter
   - SU: Spell User
   - BP: Backpacker
   - NV/JO: Novice and Joker
- You can use pages from outside your job's category.
- Each page can be completed up to **5** times.
- Each completion raises the page's stat bonus.
- Each completion raises its Another skill level cap by **3**.
- From the 2nd completion, each one also uses a Fountain Pen of Feelings:
   - **Fountain Pen of Feelings (Copper)** (2nd)
   - **Fountain Pen of Feelings (Silver)** (3rd)
   - **Fountain Pen of Feelings (Gold)** (4th)
   - **Fountain Pen of Feelings (Rainbow)** (5th)
- Pens come from the [EX Captures](ancient-ark.md#ex-captures), or from trading pieces with an NPC in the [Ancient Ark](ancient-ark.md) lobby.
- A pen traded for pieces only works on that Another's page.
- You can change pages once a minute.

### The Anothers

The full list (13 Anothers) is in [data/another-pages.json](data/another-pages.json). The interactive list with filters is on [another-chronicle.html](another-chronicle.html).

## Another Chronicle mode

- Your stats rise sharply.
- The stat rise is random within the page's range each time.
- You can use the page's Another skills.
- Buff-removal skills can't remove it.
- You can't change pages during it.
- It ends on:
   - Timeout
   - KO
   - Logout
   - Map move
   - Possession

## Extension skills

- Some job skills you have learned make an Another skill stronger or add an effect to it.
- Dual Job skills count too.
- The effect grows with the job skill's level.
- Extension skills with the same effect on the same Another skill stack.
- Each Another's extension skills are in its entry under [The Anothers](#the-anothers).

## Page EXP

- After you unlock the book, you earn Page EXP equal to the base EXP from monsters and quests.
- You spend it to level Another skills.
- Leveling the **Open Another Book** skill makes the mode last longer and give more stats.
- You also spend it on [Increase Rebirth Privilege](quest-reincarnation.md#increase-rebirth-privilege).

## Related

- [Another Chronicle Prologue](quest-another-chronicle-prologue.md)
- [Rebirth Quest](quest-reincarnation.md)
- [Game Basics](game-basics.md#levels-and-exp)
- [Possession](possession.md)
