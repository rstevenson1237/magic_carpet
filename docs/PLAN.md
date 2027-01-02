# The Wind of Wadi Abqar: game plan

> A copy of [the plan document](https://claude.ai/artifact/WYd528vT2SVyqi9wKYrCgZ) at revision 176, 2027-01-01. Change the
> document first, then export it here again, so that the two do not drift apart.

## Summary

This plan is for The Wind of Wadi Abqar, a modern take on Magic Carpet. You are a wizard on a flying carpet. You build a castle, defeat creatures and claim the mana they drop. Balloons haul it home while you raid rival wizards, until your castle holds enough to restore the balance. New to this version: land you dig also steers water, and water gives mana a second way home.

**What stays and what is made new.** Every mechanic that was key to the original’s loop stays. The art, sound, code, story, level layouts and the names of spells and creatures are new. Nothing is extracted from the 1994 game’s files. The title is new too.

**Main decisions**

1. The game lives in `magic_carpet` and installs display\_engine 0.4.0 as a pinned release.
2. The first playable has 3 levels. The first release has 8, with 20 spells and 11 creature types.
3. The whole game runs in fixed ticks with repeatable maths from the first phase, so two-player can be added without rewriting it.
4. The first thing built is one small island with the full loop in plain shapes. Art and more levels wait until that is fun.
5. Changing land is built in the game first. What works then moves into the engine.

**Decided by Robert on 2026-12-30:**

- Any mechanic that was key to the loop stays: spells, monsters, mana handling, combat and abilities. Art and names change.
- The new gameplay ideas in this plan stay too.
- Two-player is for computers first. Phone play comes later as its own phase.
- The title is The Wind of Wadi Abqar.
- Cloak and Raise the Dead are in, and undead soldiers are a key mechanic.
- Shaping land, trenches included, is part of the strategy. Trenches are too much work just for collecting mana (2026-12-31).
- Spells that move land are attacks on a castle. The land there changes as usual once the castle has lost a level or fallen (2027-01-01).

## What returns, what is new, what is left out

| Part | Stays from the original | New in this version |
| --- | --- | --- |
| Player | A wizard on a flying carpet, with one spell on each mouse button | A view from behind the carpet, beside the first-person view |
| Home | A castle on ground it levels itself, that grows tower by tower as mana is banked, heals you, and has archers on its walls | Spells that move land attack it, and it can crush creatures even after you have built |
| Mana | Golden globes that you claim, balloons that haul them home, a castle that draws in those nearby, and a share to bank | A total that never changes during a level |
| Spells | 18, listed under Spells, including undead soldiers you can raise | 2: Furrow and Upheave |
| Creatures | 10, listed under Creatures | 1: glimmer shoal. Several others gain a link to land or water |
| World | Village houses that pay you steadily, and standing stones that give spells or spring ambushes | Drowned islands whose tides have stopped |
| Rivals | Wizards with castles and balloons who raid you | Three temperaments |
| Levels | One loop, repeated on varied maps | 8 new maps, where the original had about 50 |

**What is left out, and why.** Each of these repeats a job that something else in the game already does.

| Left out | Its job is done by |
| --- | --- |
| Crater, Earthquake | Skyfall leaves craters. Furrow, Upheave and Firemount reshape the rest |
| Wall of Fire | Upheave blocks the way, and Skyfall hits an area |
| Global Death | Firemount and Skyfall |
| Vultures | Stingers, which are the faster version |
| Apes, trolls, emu riders | Burrowers and the Drowned, which also attack from the ground at range |

The spell and creature lists come from the brief and [an old player guide](https://discmaster.textfiles.com/view/16071/PCPP_GG2.iso/PCPP/faqs/carpet.txt). What counts as key is our reading of those two sources. Anything in the left-out table can return if Robert misses it.

## What we learn from the 1994 game

The loop is worth keeping, and its best-known faults are worth fixing. These notes come from the brief, [Wikipedia](<https://en.wikipedia.org/wiki/Magic_Carpet_(video_game)>), a [PC Gamer retrospective](https://pcgamer.com/peter-molyneuxs-magic-carpet-was-a-game-of-violent-chess-and-a-true-one-off) and [player reviews on MobyGames](https://www.mobygames.com/game/361/magic-carpet/reviews/).

| What players report | What this game does |
| --- | --- |
| Flying is easy at once, because you cannot crash | Keep it: the carpet rises over land by itself |
| Changing the land during a fight is the high point | Make it the centre: digging also steers water |
| You choose how to reach the goal | Keep it: every level has at least two workable routes |
| Levels can run for hours with no save | 15 to 25 minute levels, and save anywhere |
| Spells reset, and one level lacks the Castle spell, forcing restarts | Learned spells carry over, and the castle spell is always there |
| Most levels follow one pattern | Vary the map, creatures and rivals, with a new rule only now and then |
| Menus use unlabelled icons | Every icon has a text label |
| Rivals take your loot when you look away | Keep the raid, but warn with a sound and a map marker |

### Reference screenshots

Use the [GameFAQs screenshot gallery](https://gamefaqs.gamespot.com/pc/524288-magic-carpet/images?pid=524288) to judge pacing and readability: how much land is in view, how large a creature looks when it becomes a threat, and what the screen shows during a fight. It is a reference, not a source for art. The gallery and the GameFAQs guide refused automated access, so neither has been checked. A few screenshots uploaded to the project would settle this before phase 3.

## Game design

### The world

Wadi Abqar, the valley of the jinn in Arabic legend, has drowned. Its hilltops are now a chain of islands. The tides have stopped, and mana is draining out of the sea into the creatures that live there. The wind under your carpet is the last thing that still moves. You are a young wizard. On each island group you raise a castle and gather mana until the balance is restored and the tide turns.

The look is medieval Arabic: pale dunes, banded red rock and date palms round a turquoise sea, castles of sandstone with tiled domes, pointed arches and wind towers, and villages of whitewashed houses. The carpet is woven cloth that the wind moves. Each wizard has a colour, worn on their carpet, balloons and castle banners.

Free mana is the one bright gold in the scene. Claimed mana takes its owner’s colour, with a pattern as well for colour-blind players.

### The core loop

1. **Scout, then build a castle** on land or water.
2. **Hunt** creatures. They drop golden globes of mana.
3. **Claim** the globes to make them yours.
4. **Bring the mana home.** Balloons haul it, and your castle draws in what lies near its walls.
5. **Grow the castle.** Each level adds health, a balloon and stronger spells, and needs twice as much mana as the last. A full castle takes in no more until it grows.
6. **Visit standing stones** for new spells, ready to flee an ambush.
7. **Shape land** to steer water, block shots and strand creatures.
8. **Raid** villages and rival wizards, and defend against them.
9. **Restore the balance** when your castle holds the level’s target share of mana.

### Balloons

Balloons are the main way mana gets home, on every level.

- **Work:** a balloon flies at 8 m a second to the nearest globe you have claimed, on land or water. It fills up from several small globes, or takes 40 at a time from a larger one. It carries up to 40 mana to the castle and goes out again.
- **Number:** you have one at castle level 1, and one more for each level after that.
- **Danger:** rivals and cinderwings shoot them down. A destroyed balloon drops its cargo as free globes, and the castle sends a new one after 30 seconds.
- **Screen:** each balloon shows on the map, with its health and cargo.
- **Near the castle:** claimed globes within 20 m of its walls need no balloon. They roll into the castle at 8 m a second, over land or water.
- **Balance:** every level can be won with balloons alone.

### Water

Water is a new idea that gives every land change a second use. It is for defence, combat and moving through a level, and it carries no mana home.

- **Flooding:** land below sea level floods when it connects to the sea.
- **Trenches:** a flooded trench stops burrowers and undead soldiers, and floods a rival’s village houses.
- **Ridges:** a raised ridge stops shots, storms, soldiers and a rising tide.
- **Cut-off water:** a raised ridge can turn a bay into a lake. The lake stays full.
- **Tide:** the sea rises in one level only, as a set event. In Spring Tide it rises 2 m at minutes 4, 8 and 12, over 40 seconds each time, and stays up. Water that a ridge cuts off keeps its height, and land behind a ridge stays dry.
- **Warnings of the tide:** the screen counts down to each rise. A blue line on the map shows the highest tide to come, worked out from the land as it is now, so it moves when you raise a ridge. Keepstone’s aiming marker turns blue where the tide will reach.
- **What the tide does:** it floods village houses, carries globes, and harms castles that stand in it. Palms that stand in more than 2 m of water fall.
- **Wind** is left out of the first release. It is an idea to try later if water alone is not enough.

### Mana

- **Fixed total:** mana is never made or destroyed during a level. It is held by creatures, eggs, loose globes, balloons, villages, standing stones that hide an ambush, the Drowned still under the sea, and castles.
- **Personal mana is separate.** It is what you cast with, and it never counts toward the total. You hold 100, plus 20 for each castle level above 1. It refills at 2 a second, plus 1 for each castle level above 1, and 8 a second more near your castle. So banked mana makes you a stronger caster.
- **Health:** you have 100. It returns at 10 a second near your castle, or by casting Mend anywhere.
- **Winning:** your castle holds the level’s target, which is at most 60% of the total. That proves enough mana exists. A scripted player finishing the level is the proof that it can be won.
- **Losing:** a rival’s castle reaches the same target first. You can then load any save or start again. A warning sounds when a rival passes 75% of the target.
- **Saves:** you can save at any moment of a flight, in three slots. The game also saves by itself every 2 minutes, in a slot of its own. A save brings back the whole level: land, water, creatures and rivals.
- **Difficulty:** gentle, fair or hard, in the settings, and you can change it in the middle of a level. It sets how often rivals rest, how eager they are to raid, when they start, and how much harm you take (60%, 100% or 125%). Mana, targets and creatures stay the same.
- **Lost mana:** a globe at sea washes ashore after 60 seconds.
- **Falling:** you return at your castle after 5 seconds, or at the start point if you have none.

### The castle

- **Building:** cast Keepstone on any land or water. The spell levels a 24 m square at its average height, at least 2 m above the sea, with sloping banks round it. It must be 120 m from another castle and 56 m from the map’s edge, which leaves room to grow. Each wizard has one castle.
- **Growing:** when the castle holds enough mana for the next level, cast Keepstone on it again. It starts as a lone tower. Level 2 puts four towers round it, on the diagonals. Level 3 joins them with walls and makes the middle a keep. Level 4 adds four outer towers, level 5 walls them in, and level 6 starts a third ring. The keep grows taller each time. The ground widens to 40, 56 and then 72 m, levelled at the height of the first square, and whatever is crushable there is crushed. A castle that loses a level loses what that level added. The land stays level, but can be dug again.
- **Archers:** they come with the first walls. One stands on each wall, and one on each tower of the outer rings: 4 at level 3, 8 at level 4, 12 at level 5 and 16 at level 6. They shoot at the nearest rival wizard, undead soldier or hostile creature within 80 m of their post, so a castle with walls is never undefended while you are away. Each arrow does 2 damage every 2 seconds and flies slowly enough to dodge.
- **Land spells attack it.** A rival’s Furrow or Upheave that reaches the square under a castle, as wide as it is now, damages the castle and leaves that ground as it is. Furrow does 9 damage and Upheave 12, and less at the edge of the spell. Once the castle loses a level or falls, the ground it gives up can be dug and raised as usual, and the spell that broke it shapes that ground at once. Your own land spells do your castle no harm and do not move its ground. A rising tide can flood it, at 10 damage a second. In a level with a tide, the map and the aiming marker show the highest waterline to come before you build. A ridge that closes off the shore holds the tide back.
- **Crushing:** cast Keepstone on a burrower on the surface, or on a mirage, to crush it at once. If you already have a castle, a tower falls and then crumbles. It costs the same.

**Mana bands (2027-01-01).** Each castle level has a band of mana: what it takes to build, and the most that it can hold.

- **Doubling:** level 2 needs a first amount that each island sets, and every level after that needs twice as much as the one before.
- **The most it holds:** 25% more than its next level needs. That is the time you have to make it grow.
- **Full:** a full castle takes in nothing. Balloons wait over it with their cargo and globes wait at its walls, where rivals can take them.
- **Winning needs growth:** the target is more than a small castle can hold. On levels 1 and 2 a castle of level 5 wins, and on islands with rivals one of level 6.
- **Pace:** with no rival and no great creature, a castle level takes 2 to 5 minutes. On those islands most shoals come only as the castle grows, and later ones hold more. Their mana counts in the total from the start.

All of these values live in content files. The table shows an island whose first amount is 120, as on levels 1 and 2.

| Castle level | What stands | Ground (m) | Archers | Mana to build | Most it holds | Health | Balloons | Healing reach (m) | What opens |
| --- | --- | --- | --- | --- | --- | --- | --- | --- | --- |
| 1 | A lone tower | 24 | 0 | 0 | 150 | 200 | 1 | 30 | Tailwind |
| 2 | Four towers round it | 40 | 0 | 120 | 300 | 300 | 2 | 40 | Mend, Ward, Arc, Furrow, Upheave |
| 3 | Their walls, and a keep | 40 | 4 | 240 | 600 | 400 | 3 | 50 | Skyfall, Gather, Homeward, Lookout, Cloak |
| 4 | Four outer towers | 56 | 8 | 480 | 1,200 | 500 | 4 | 60 | Grapple, Siphon, Squall, Raise the Dead, rapid Spark |
| 5 | The outer walls | 56 | 12 | 960 | 2,400 | 600 | 5 | 70 | Mirror, Firemount |
| 6 | A third ring of towers | 72 | 16 | 1,920 | 4,800 | 700 | 6 | 80 | Squall and Firemount cost a quarter less |

- **Always ready:** Spark, Claim and Keepstone work without a castle, so you can never be stuck.
- **Damage:** spells, creatures and a risen tide hurt a castle. After 10 seconds without a hit it repairs 5 health a second.
- **At zero health:** it drops exactly one level. It keeps the mana that the lower level needs and spills the rest round its walls as free globes, for anyone to claim. Its health returns to full for the lower level. A level 5 castle that breaks with 1,000 mana keeps 480, at level 4, and spills 520.
- **Losing it all:** a level 1 castle that breaks spills everything and falls, and you build again.
- **Guard:** a castle that has just spilled cannot be hurt for 30 seconds. This also stops one Firemount from taking several levels in a row, as its model could in the original.
- **Comeback:** spells from a lost castle level stay usable for 60 seconds, so one raid does not decide the match.

### Spells

You hold two spells at once, one per mouse button, and swap from a wheel. You start with Spark, Claim and Keepstone. Learn each other spell once at a standing stone, and keep it for later levels. Your castle must also be at the spell’s level on the current map.

| Spell | Keeps the job of | Cost | Wait (s) | What it does | Weakness |
| --- | --- | --- | --- | --- | --- |
| Spark | Fireball, Rapid Fireball | 1 | 0.15 | Quick, cheap shot, six a second. From castle level 4, hold the button to fire ten a second | Low damage, and useless on ridge wardens |
| Claim | Possession | 1 | 0.17 | Claims a globe or a village house | Rivals can claim it back |
| Keepstone | Castle | 40 | 3 | Builds, grows or crushes | Lands 1.5 seconds after you aim it |
| Tailwind | Accelerate, both ways | 10 | 8 | Doubles speed for 5 seconds, forwards or backwards, and breaks Grapple | Wide turns |
| Mend | Heal | 30 | 10 | Turns personal mana into 40 health over 2 seconds | You fly at half speed while it works |
| Arc | Lightning Bolt | 8 | 1 | Instant hit, and the way to hurt ridge wardens | Short range |
| Furrow | New | 15 | 2 | Cuts a trench, which floods if it meets the sea. Does 20 damage to anything standing on it, and 9 to a rival’s castle | The water stops your own soldiers too |
| Upheave | New | 20 | 3 | Raises a ridge that blocks shots, walkers and water. Does 12 damage to a rival’s castle | Gives rivals cover too |
| Gather | Mana Magnet | 20 | 10 | Pulls free globes and your own within 60 m into one large globe | One hit of Claim takes it all |
| Homeward | Teleport | 25 | 20 | Takes you to your castle after 1 second | Grapple blocks it |
| Lookout | Beyond Sight | 10 | 30 | Shows every rival on the map for 30 seconds | Shows places, not plans |
| Ward | Shield | 35 | 20 | Absorbs the next 60 damage within 10 seconds | Does not stop Grapple or Siphon |
| Cloak | Invisible | 30 | 40 | Hides you from wizards, creatures, archers and maps for 20 seconds. Up close, a faint shimmer shows | Casting any spell ends it. Lookout and ridge wardens see through it |
| Grapple | Duel | 25 | 20 | A beam that pulls a rival wizard toward you for 5 seconds | Tailwind breaks it |
| Siphon | Steal Mana | 10 | 15 | Moves up to 40 personal mana from a rival wizard to you | Works within 60 m only |
| Squall | Lightning Storm | 50 | 30 | A storm that rolls slowly the way you send it for 10 seconds and strikes tall things. Up to 200 damage to a castle | Ridges stop it |
| Raise the Dead | Undead Army | 60 | 60 | Raises 8 undead soldiers from dry land within 60 m. They march and fight for you for 90 seconds | Slow on foot. Ridges and water stop them |
| Mirror | Rebound | 30 | 10 | Turns shots back for 3 seconds | No casting while it is up |
| Skyfall | Meteor | 40 | 20 | A burning rock that does up to 100 damage within 10 m and leaves a crater up to 4 m deep. Near the sea, the crater floods | Falls slowly, so moving targets dodge it |
| Firemount | Volcano | 100 | 45 | Raises a cone that throws burning rock for 10 seconds. Cast on a castle, it erupts inside for up to 300 damage, and the cone rises only on ground that the castle has lost | A 3-second warning, and the cone stays as cover |

Costs are in personal mana, and the wait is the time before you can cast the same spell again. The names, numbers and most weaknesses are ours. If Gather pulls in any free globe, the large globe is free until someone claims it.

The brief puts most siege spells at castle level 5. Here Squall opens at level 4, so raids start before the middle of a match. Firemount stays at level 5. Squall and Skyfall reach 60 m and Firemount reaches 70 m, all inside the archers’ 80 m. Casting any of the three makes the other two wait 15 seconds. Spark does 0.5 damage a shot to a castle, a tenth of what it does to a creature, so you can attack one from the start: alone it takes two to three minutes to bring down a level 1 castle. Arc does not harm castles. Furrow and Upheave do about as much for their mana as Spark, so they add to a siege and do not replace the siege spells.

**A raid takes time.** A lone level 4 wizard needs about 45 seconds to break an unattended level 4 castle, using Squall and Skyfall in turn. Time under arrow fire is the cost, not mana, so a raider needs Ward, Mend or good flying. No wizard alone should break a castle of their own level or higher in under 30 seconds, and a test checks this.

**Undead soldiers.** Raised soldiers march at 3 m a second to the nearest enemy and shoot burning arrows. Enemies are rival wizards, their castles, houses they have claimed, and hostile creatures. Unclaimed houses are left alone. Each soldier has 10 health, so the 12 archers of a level 5 castle clear 12 of them in under 20 seconds, arrows wasted on one that has just fallen included. They march straight at their enemy. They go round a castle in their way, but never round water or a ridge. Each shoots every 2.5 seconds, from up to 35 m, and an arrow does 3 damage.

- **They multiply.** When they destroy a house, up to 2 more rise for you. They last only as long as the original cast. A wizard has at most 12 at once.
- **They hold no mana.** You pay for them with personal mana, so a house they destroy spills all its mana as free globes, and the fixed total holds.
- **Against castles** they are a distraction, not a siege. Each does 1 damage every 5 seconds, but archers shoot at the nearest enemy, so soldiers draw fire away from you. With 12 of them helping, a castle still takes more than 30 seconds to break.
- **The Drowned** are the wild kind. They belong to no wizard, attack any house or castle, and stay until they are destroyed. Otherwise they march, shoot and take damage by the same rules. With no building in reach, they shoot back at a wizard or raised soldiers who come near.

### Creatures

Ten of the eleven keep the job of a creature in the original, as the brief and the player guide describe it. Their names and models are ours. Lines marked “New” are our additions.

| Creature | Keeps the job of | Behaviour | Good answer | Mana |
| --- | --- | --- | --- | --- |
| Glimmer shoal | New | 8 flying fish that scatter when shot. The weak first prey | Drive them against a ridge, or pick off strays | 10 each |
| Gulls | Birds | Harmless. New: they circle over loose mana, so they are a clue | Follow them | 0 |
| Burrower | Worm | Surfaces for 4 seconds to spit fire. New: its tunnels leave sinking trenches | Cast Keepstone on it while it is up | 40 |
| Stingers | Bees | A swarm of 6. Fast, weak alone and dangerous together | Outrun them with Tailwind, then shoot them as they string out | 5 each |
| Hoarder | Crab | Eats loose mana and grows, from fire to lightning to meteors. Large ones lay eggs | Kill it early, then claim its mana | 20, plus what it ate |
| Mirage | Genie | Teleports close, throws fire, then drains your personal mana | Cast Keepstone on it while it drains | 30 |
| Ridge warden | Griffin | Peaceful until hurt, then fires lightning. Only lightning harms it. New: nests on the highest ridge | Leave it alone, or use Arc | 60 |
| The Drowned | Skeletons | Walk toward houses and castles, shooting burning arrows. They multiply when they destroy a house. New: they come out of the sea | Stop them before the village, or raise a ridge in their path | 10 each |
| Cinderwing | Wyvern | Fast fire-breather. New: hunts balloons | Break its line of sight with a ridge, then strike | 150 |
| Harbour maw | Kraken | Lives in water, fires lightning and holds you with Grapple | Circle at medium range. New: raise the seabed to strand it | 200 |
| Mountain sleeper | Dragon | The strongest fire-breather. New: sleeps in a mountain until land changes nearby | Work quietly, or wake it near a rival | 400 |

**The harbour maw.** It lives in water at least 2.5 m deep and has 300 health. Within 38 m it seizes you, drags you in for 3 seconds and strikes without missing. Out to 95 m it gathers lightning for 0.8 seconds, then strikes the place where you were, so it misses a wizard who keeps circling. Upheave under it strands it: until it has dragged itself back to deep water, about 8 seconds later, it can neither seize nor strike.

**The cinderwing.** It is faster than a carpet and has 200 health. It goes for balloons within 240 m of its home and for a wizard within 60 m, then rests for 25 seconds after each hunt. A level can hold it back at the start. Land between it and its prey for 0.8 seconds makes it lose them. It then hangs in the air for 6 seconds, sees nothing and does not fight back. One Upheave is enough if you fly low behind it.

**The mountain sleeper.** It lies inside a hill that smokes, where nothing can hurt it, and the map marks the hill. Any land spell, burning rock or castle within 90 m wakes it. It rises for 4 seconds, which is the time to get away, and has 800 health. It burns the nearest wizard or castle, or for 8 seconds whoever hurt it. With nobody to burn for 12 seconds, it goes back to sleep and is well again. A castle that has just lost a level cannot be hurt, so it lets that one go.

**The Drowned.** When they destroy a house, up to 2 more rise from it, each taking 10 of the mana left in the house. The rest spills as free globes, so the fixed total still holds. Those that walk out of the sea during a level count in its total from the start, like creatures hidden at a stone. A level holds at most 16 of them, and a band waits under the sea until there is room for all of it.

**Hoarder growth.** Hoarders eat any loose globe, free or claimed, and drop all of it as free mana when they die. One holding 40 mana gains lightning, and one holding 80 gains meteors. At 120 it lays 2 eggs, and each takes 20 mana from it. Eggs hatch after 60 seconds. A level holds at most 12 hoarders and eggs together, so growth cannot slow the game. Because eggs are paid for, the fixed total still holds.

**Mirage timing.** A mirage teleports every 8 seconds, then stays still for 4 seconds while it drains 5 personal mana a second. Keepstone costs 40 and takes 1.5 seconds to land, so a player with only 50 mana has 2 seconds to react. The phase 5a test uses a half-full pool.

### Standing stones

Unvisited stones blink on the map. Flying within 30 m sets one off, and the level file decides what happens:

- **A spell:** a floating jar that teaches a new spell. Each level starts you with all that earlier levels teach, so a stone you missed never locks one.
- **An ambush:** creatures rise around the stone. Their mana counts in the level’s total from the start.
- **A meteor shower:** rocks fall for 8 seconds, after a 2-second warning.

An ambush stone hums and a meteor stone smokes, so a careful player can tell. A stone that teaches a spell the level needs is never an ambush.

### Rival wizards and villages

- **Rival wizards** play by your rules: a carpet, a castle, balloons and the same spells at the same castle levels. Three temperaments differ in how they weigh hunting, raiding and growing. Their names and looks are ours.
  - **The hunter** goes after creatures, balloons and wizards. From the eighth minute it raids the richest castle now and then.
  - **The raider** lives off other castles. It raids the nearest one from the fourth minute, about every three minutes, and leaves its own to its archers.
  - **The builder** claims villages and loose mana, and hurries home when its castle is attacked.
- **Stopping the leader:** when a castle holds 88% of the target, every rival of castle level 4 raids it. After 25 minutes they no longer do, and take no more rests, so that a match ends.
- **Warnings:** the screen names the rival who sets out for your castle, who is near it, and who holds 75% of the target.
- **Raids:** break a castle’s health, then claim the spilled globes before its owner’s balloons return.
- **Village houses** stand on stone footings, and each holds 40 mana that counts in the level’s total. A house you claim releases a globe of 2 in your colour every 60 seconds. That is steady income for 20 minutes, about the length of a match.
- **Changing sides:** taking a house from a rival needs 3 casts of Claim. Burning or flooding a house destroys it and spills what is left as free globes. Siege spells and meteors burn it, and so do a dozen sparks. Nobody can build a castle where it would reach a house once full-grown.

### The 8 levels

Five levels add a rule. The other three mix rules the player knows. Later levels come from seeds and content files, with no new code. Winning a level opens the next from its end screen, and every level can be picked from the main menu.

| # | Level | What it is about | Spells taught | New rule | Rivals |
| --- | --- | --- | --- | --- | --- |
| 1 | First Flight | Fly, hunt, claim, build a castle | Tailwind | Yes | 0 |
| 2 | Slack Water | Shaping land with trenches and ridges, and crushing burrowers | Mend, Furrow, Upheave | Yes | 0 |
| 3 | Two Banners | A small island, one rival and a first raid | Ward, Skyfall, Squall | Yes | 1 |
| 4 | White Domes | Villages, hoarders, stingers, and stones that ambush | Gather, Homeward, Lookout | Yes | 1 |
| 5 | The Narrows | A maw in the only harbour, mirages in the hills, and the Drowned marching on a village | Arc, Siphon, Raise the Dead | No | 1 |
| 6 | High Nest | Ridge wardens, cinderwings and a choice of peaks | Grapple, Firemount, Cloak | No | 2 |
| 7 | Spring Tide | The sea rises three times, and the Drowned come with it | Mirror | Yes | 2 |
| 8 | Old Mountain | Everything, around the mountain sleeper | None | No | 3 |

Rivals use only spells that you have been taught by that level.

### Controls and screen

- **View:** close behind the carpet, with a first-person option like the original’s.
- **Flight:** mouse aims, W and S set speed, A and D slide, and height follows the land plus your pitch.
- **Screen:** health, personal mana, castle level, both spells and a map. The mana meter shows your store, each rival’s, and a flashing white mark at the target. All have text labels.
- **Comfort:** settings for camera sway, flashes, colour-blind marks and rebinding.

### What the player sees when something happens

Each sign is for show: the rules never read it.

| What happened | Sign |
| --- | --- |
| Your shot hits | A white cross at the aim, gold when it kills, and a burst where it lands |
| You are hurt | A red arc on the side that it came from, and red edges. Below 30 health, the edges pulse |
| You cast a spell | An eight-pointed star in the spell’s colour opens under the carpet |
| Mana or a house is claimed | The star opens on the ground, in the colour of the wizard who claimed it |
| Mana reaches your castle | Golden motes rise from it, and the mana meter flashes |
| A castle is under attack | Dust flies from it. It smokes below two thirds of its health and burns below one third. Your own flashes on the map, and so does its bar |
| A castle breaks, or a rock lands near you | The view shakes, unless reduced motion is on |

## How it sits on display\_engine

The engine already covers most of what this game needs. The gaps are land that changes during play, large outdoor views, flight, and network play. This was checked against the code at commit `74db2c9`.

| Need | Engine today | Plan |
| --- | --- | --- |
| Rules, content, saves, replays, menus, sound, input | Built | Use as is |
| Repeatable simulation | Built, with exact maths | Use as is |
| Starting islands | `terrain` generator, up to 1,024 cells a side | Add an island generator in the game |
| Changing land | Heights are made once and are not saved. Mesh is built once | Game code first, then the engine |
| Sea | None | Game code |
| Long views | A game sets its own distance in KDL | Set 500 m at every quality |
| Flight, shots and creature movement over land | Physics can do it, but saves the whole land in every snapshot | Read the height grid directly, and keep land out of physics |
| Rival wizards | State machines, senses and steering exist | Game module on top |
| Two players | Commands carry a player number, and ticks can be held | Game code, with two small engine additions |

### Land that changes

- **Grid:** 256 by 256 cells of 4 m, so a level is about 1 km across. The game owns it.
- **Edits:** heights are whole centimetres in the simulation. Spells and burrowers change them only inside ticks.
- **Chunks:** 64 chunks of 32 by 32 cells. An edit redraws only the chunks it touches, and their neighbours’ edges.
- **Saves:** store the changed chunks only, as differences from the generated land. This works because the land is not in the physics engine.
- **Water:** flooding is worked out again in a changed area, with a fixed limit of cells per tick.

Measured in this cloud container with Node 22, as medians. They are a guide, not player hardware.

| Operation at 256 by 256 cells | Time |
| --- | --- |
| Generate the heights | 6.8 ms |
| Build the whole land mesh | 30 ms |
| Replace the whole physics surface and step | 0.1 ms |
| Read 1,000 ground heights | 0.1 ms |

The mesh is the problem, not the physics. Rebuilding all of it would miss about two frames at 60 per second, which is why the land is split into chunks.

The review measured a second cost: a state hash took 17.7 ms with this land in the physics engine, against 2.5 ms without it. That is the reason for keeping the land out. With every chunk edited, 800 simple entities took 11.5 ms when heights were saved as number lists and 3.3 ms when packed as text. So edits are saved packed. Real entities hold more data, so the limit below is 8 ms.

### Budgets

| Item | Limit |
| --- | --- |
| Tick rate | 30 per second, with drawing blended between ticks |
| Simulation per tick | 2 ms on average and 8 ms at most in Node, with 800 live entities |
| State hash | 8 ms, once every 2 seconds |
| Land edit, including drawing | 4 ms in one frame |
| Draw calls | 400 |
| Triangles | 500,000 |
| View distance | 500 m, the same at every quality so nobody sees further |

### Code layout

The game follows the engine’s own rules: systems in TypeScript, and numbers, names and text in KDL.

```text
magic_carpet/
  content/        levels, creatures, spells, castle levels, text, sounds
  src/sim/        land, water, flight, mana, castle, spells, creatures, stones, villages, rivals
  src/view/       land chunks, sea, carpet, effects, HUD
  src/net/        room, transport, tick gate (phase 9)
  art/            model recipes
  tests/          simulation tests and full-level bot runs
```

## Build phases

Each phase ends with a test that a machine can run, and three also need you to play. Phase 3 is the point to stop and rethink if the game is not fun.

| Phase | What it builds | It is done when | Size |
| --- | --- | --- | --- |
| 0. Start | Game repository from the engine’s scaffold, checks, this plan | All checks pass in CI, and an empty island loads | S |
| 1. Fly and dig | Carpet flight, land edits, chunk drawing, sea | 1,000 random edits, saved and loaded, give the same hash and the same heights. The hash takes under 8 ms. You fly it with 0, 3 and 6 ticks of added delay | M |
| 2. The loop | Mana globes, Spark, Claim, Keepstone and castle levels, balloons, glimmer shoal, winning | A scripted player wins level 1 in under 20 minutes. Total mana is the same on every tick | M |
| 3. First playable | Castles that draw in mana, Furrow, Upheave, Tailwind, Mend, Ward, Skyfall, Squall, the burrower, HUD, castle archers, one rival, losing | The scripted player and the rival each win some of 20 seeded matches. Level 2 is won in each of 20 runs. The test reports mana banked by balloon and drawn in by the castle, and balloons bring at least half. You play levels 1 to 3, with a raid in level 3, and say go or rethink | L |
| 4. All spells | 9 more spells, including Cloak, rapid Spark, and standing stones with their ambushes and meteors. Until then, levels hand out their spells at the start | Each spell has a test of its effect and its weakness. At every castle level, a lone wizard with full mana, firing Spark at its walls between siege spells, takes at least 30 seconds to break a castle of that level or higher. Every stone event replays the same | L |
| 5a. Land creatures and villages | Gulls, stingers, hoarder, mirage, ridge warden, and villages | Each creature has a test of its good answer. Hoarders eat, grow, lay eggs and stop at their limit. Ridge wardens see through Cloak. Total mana still holds | L |
| 5b. The undead | The Drowned and Raise the Dead, which share their soldiers | The Drowned have a test of their good answer, and Raise the Dead of its effect and weakness. Both kinds multiply and stop at their limits, and total mana still holds. The 30-second castle test passes again with 12 soldiers helping | M |
| 5c. Great creatures | Harbour maw, cinderwing, mountain sleeper | Each has a test of its good answer. A destroyed balloon drops its whole cargo | M |
| 6. Rivals | Three temperaments, raids, warnings | In 300 three-way matches run overnight, each wins 25% to 42%, half end within 25 minutes and none runs past 45 | M |
| 6b. The look | Arabic buildings, land and sea, textures made in code, effects that tell the player what happened, and a carpet that moves as cloth. Drawing only: no rule changes | The scripted match gives the same state hashes as before, once the looks themselves are left out of them. Each texture repeats without a seam, and comes out the same every time. The budgets hold. You play it and approve the look | M |
| 7. Levels | Levels 4 to 8, the rising tide, save anywhere, difficulty settings, and the scripted player’s skills for each | The scripted player finishes every level, and once more with balloons alone. A ridge holds back the tide, and the waterline shown matches the one that comes | L |
| 8. Art and sound | Models of the creatures, music, menus, and effects still missing | No placeholder left, budgets held on your computer. You approve the art and play it through | L |
| 9. Two players | Rooms, QR pairing, network play | See Two players | L |

Sizes follow the engine’s plan: S is about one working session, M is two or three, L is four or more. Together they come to at least 37 sessions, 33 of them before two-player. Expect 40 to 50 in all, because the L phases have no upper limit. The first playable arrives after about 10 to 12. They are guesses.

**Later, phase 10: phone play.** Touch controls, a small-screen HUD and a low-power drawing mode. It is done when a phone scans the QR code and finishes a match against a computer.

**Order.** Phases run one after another, except that 6 and 6b run side by side. None waits for an engine release.

**Balance tests.** A 20-minute match is 36,000 ticks, or about 72 seconds at 2 ms a tick. The overnight 300 take about 1.5 hours across 4 parallel jobs. Each code change runs a short set of 6.

**Early network check.** From phase 1, CI plays the same recorded match in Node, Chromium and Firefox and compares state hashes. A mismatch found in phase 9 would be far more costly.

## Two players

Each computer runs the whole game and sends only its player’s commands. This suits an engine that already repeats a match exactly from its commands, and the traffic is small.

### Pairing

1. The first player chooses **Play with a friend**. A small server opens a room.
2. The screen shows a QR code, a link and a 6-letter code.
3. The second player scans, opens the link or types the code.
4. The two browsers connect directly. If a home network blocks that, the match goes through the room.
5. Both check that they run the same game and content version, then start.

The QR code holds a link with the room’s code after the `#`, so the code is not sent to the site. The code is the only key: there are 191 million, and a longer one in the link would add nothing while six letters also open the room. A room takes two players, and an unused one closes after 10 minutes.

### The phone question

A QR code is normally scanned by a phone, but the engine leaves out phones and touch. Three choices:

| Choice | What scanning does | Extra work |
| --- | --- | --- |
| Computers only | The phone shows the link to send to a computer. The 6-letter code does most of the work | Least |
| Phone can play | The phone joins the match directly | Touch controls, a small-screen HUD and a low-power drawing mode |
| Phone as a controller | The phone steers a second carpet on the first player’s screen | Split screen, and it is not play across the internet |

**Decision (Robert, 2026-12-30):** computers first, phone play later. Phase 9 builds the first choice, and phase 10 adds the second. Until then, the HUD keeps its layout in content files so a small-screen version can be added.

### Keeping both games the same

- **Delay:** a command runs 3 ticks (100 ms) after it is given, and from 2 to 6 ticks to suit the connection. The camera and aim respond at once, but the carpet itself turns late by that amount. Robert flew phase 1 with 3 and 6 ticks of delay, and both seemed fine, so the delay is not hidden.
- **If the delay feels bad in a real match:** draw your own carpet ahead of the simulation and ease it back into place. Hits still use the shared position.
- **Waiting:** a tick runs only when both players’ commands for it have arrived. After 1 second of silence, a “waiting” notice shows.
- **Hidden tab:** browsers stop a hidden game. The tab tells the other player as it hides, and the match pauses for both with a notice. It restarts with a 3-second count. After 60 seconds hidden, a computer wizard takes over that side.
- **Menu:** the pause menu pauses for both too, for as long as it is open.
- **Lost messages:** each message repeats all commands that the other computer has not confirmed, so a loss needs no resend, however long.
- **Running ahead:** each computer says how early the other’s commands come. The one that runs ahead lets a tick’s time go by now and then, and the delay follows.
- **Checking:** both compare a state hash every 2 seconds. On a mismatch, the room’s creator sends the full state and the waiting commands, and play goes on.
- **Leaving:** a computer wizard takes over at once. After a lost connection, it does so after 60 seconds. Either way the same link leads back into the match: whoever returns gets the whole state and their wizard.
- **Whose game counts:** when both went on alone, the one of the player who opened the room.
- **Rules:** difficulty is always `fair`, and a match is not saved.

### Islands for two

The player who opens the room chooses. **Twin Shores** is made for this: each half is the other turned half way round, with 1,580 mana and a target of 780. **Two Banners** and **Three Banners** seat the second person in place of the first rival; on the latter, the computer’s hunter plays too.

### Services and cost

Cloudflare fits, though any host with the same parts would do.

- **Rooms:** a Durable Object for each room. [The free plan](https://developers.cloudflare.com/durable-objects/platform/pricing/) allows 100,000 requests a day.
- **Relay:** the room itself, so that there is no second service and no secret key. 20 messages to a room count as one request, so a relayed match of 20 minutes uses about 3,600, and about 27 fit in a day. Should that not be enough, [a relay server of its own](https://developers.cloudflare.com/realtime/turn/faq/) can come later.
- **Traffic:** about 13 MB an hour each way, measured with two scripted players.

The server is in `rooms/`, and its README says how to set it up.

### Done when

- Two browsers finish a 20-minute match with a 150 ms round trip, 30 ms of uneven delay and 2% loss added, with matching hashes.
- A forced mismatch recovers in under 3 seconds.
- You and a friend on different home networks pair by QR code and finish a match.

## Risks and open questions

### Risks

| Risk | Sign | What we do |
| --- | --- | --- |
| Steering delay spoils two-player | It feels bad in a real match (3 and 6 ticks seemed fine in phase 1) | Draw the local carpet ahead. If that fails, one computer runs the match |
| Trenches have too little use | Your play tests, now that they also damage a rival’s castle | Raise that damage, within the 30-second rule |
| Water costs too much | Over 1 ms a tick in phase 1 | Spread the work over several ticks |
| Large views run slowly | Budgets missed on your computer | Simpler distant land, then closer fog for everyone |
| Browsers disagree on a result | Early network check fails | Fix it that week |
| The leader always wins | The first to castle level 4 wins over 80% of matches | Raise the comeback time or cut castle health |
| Too much content | Phase 4 or 5 overruns | Cut maps and new ideas, never a key mechanic. Ship 6 levels without the rising tide. Mirror is then taught in level 5, and the mountain sleeper moves to level 6 |

### Open questions for you

The title is settled: The Wind of Wadi Abqar, chosen by Robert on 2026-12-30. Check that no other game or trademark uses it before any public release.

- [ ] Which computer and graphics card should the budgets be set for?
- [ ] Will you release the game to players, and should it be free? A release needs a proper check of the title.
- [ ] Can you upload a few screenshots of the original? The gallery could not be opened.

### Not in this plan

More than two players, a level editor, virtual reality, accounts and rankings.

## Feedback on the display\_engine framework

The foundation is strong for this game. Fixed ticks, commands as data, exact maths, state hashes and replays are what make both changing land and two-player realistic. The findings below come from reading the code and small timing tests, not from building a game yet.

### Main additions

The engine’s rule is that one game’s wish is not enough to add something, unless it is a fault. So this game builds changing land first and reports what worked. You can choose to make an exception.

| Item | What it needs | Kind |
| --- | --- | --- |
| Saves with edited land | After a restore, the height data returns to the generated land while physics keeps the edits. The review reproduced this | Fault if editing is allowed, else a line in the docs |
| Physics snapshots | Leave out surfaces that can be rebuilt. One 256 by 256 land takes a snapshot from 69 KB to 499 KB | Improvement |
| Land that changes | An edit call, saved edits, chunk redraws, and a “land changed” event that pathfinding and the minimap also hear | After this game proves it |
| Network play | A supported way to send a command for a chosen tick, and saving commands that are waiting. `engine.stopAt` already holds ticks, and `sim.replay` already schedules commands | Small addition |

### Smaller findings

1. **Commands waiting for a later tick are missing from snapshots.** `CommandQueue.save` leaves them out on purpose, for replays. A network resync would lose them.
2. **The command recording grows without limit.** One command per tick added 3,600 entries in a simulated minute at 60 ticks. A long session needs a cap or a trim after each checkpoint.
3. **State hashes are costly and hidden.** With land in physics, the review measured 17.7 ms. The recorder does this every 2 seconds, outside the engine’s tick timing, so the budget display misses it.
4. **The recorder’s hashing cannot be switched off or shared.** `render/engine.ts` fixes it at every 2 seconds, and a game cannot read its checkpoints. Two-player would hash twice. **A mismatch is also hard to trace.** Hashing one component at a time would show where two games differ.
5. **There is no flying body.** `CharacterBody` walks. Flight starts in this game, and could become a contract if a second game wants it.
6. **README phase list is behind.** It leaves out E31, which `CLAUDE.md` and the history show as built.

### Suggested order

Fix the README and the hash timing now. Take the snapshot and saved-command items next, since both are small. Design changing land after game phase 3 has shown what it needs.

Nothing has been filed as an issue yet. The engine’s feedback route expects reports from a game repository, so the first ones should come from phase 1 with a replay attached.
