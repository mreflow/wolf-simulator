# Wolf Simulator — Frostpine Ridge

Stay alive in the woods for as long as you can. The clock counts active play, including time in wolf vision. The clock pauses during courtship, while shopping and when you pause the game. The browser saves your best time locally on pause, on exit and when a run ends. Meals restore health and hunger. The run continues for as many days as you survive.

## Play locally

Use Node 22.12+ and a WebGL 2 browser with graphics acceleration enabled. Run `npm ci` and `npm run dev`, then visit http://127.0.0.1:5187. Assets and fonts are served locally. The first start or production build generates compressed models in `public/rigs/`. Later starts reuse them until their source changes.

**Settings → Graphics** offers Low, Medium, High and Ultra. High is the default. In a crowd it reduces distant detail and refreshes shadows less often. If the frame rate stays below 45 FPS for two seconds, it also reduces the resolution ceiling and weather effects. It restores them after six seconds above 55 FPS. Choose Medium or Low for a fixed lighter workload, or Ultra to prioritize detail.

The first **Start Hunt** plays a 48-second story about the abandoned pup. Press **Esc**, **Space**, **Enter**, or tap **Skip story** to start playing. Your survival time begins when the hunt starts. Later hunts begin immediately. **His Story** on the title screen replays the intro and returns to the menu.

| Action | Desktop | Touch |
| --- | --- | --- |
| Move and look | WASD and mouse, or arrows to look | Left stick and drag |
| Switch first and third person | V | View |
| Orbit the character | Stand still and look around, scroll to zoom | Stand still and drag |
| Sprint | Hold Shift | Bolt |
| Stalk | Hold C | Eye |
| Scent and territory map | Hold Q | Wind |
| Thermal vision at 35% speed | Hold F | Heat |
| Bite, then feed | Hold left mouse or Z | Hold paw |
| Jump | Space | Jump |
| Fire a rifle or throw a stone as a human | Left mouse or Z | Paw |
| Buy protection / disarm a trap | E / hold E | Use / hold Use |
| Eat a glowing mushroom | E | Use |
| Break loose during the UFO scan | Enter | Tap anywhere |
| Fight the crew | WASD and left mouse or Z | Stick and paw |
| Mark ground or a fallen hunter | Hold M for 1.8 seconds | Hold droplet |
| Howl | H | Howl |
| Dig a den | Stand still and hold B | Hold Dig |
| Emerge | Move or press B | Move or tap Dig |
| Mate with a nearby lone wolf | G | Mate |
| Eat at the barbecue | E | Grill |
| Collect bones or drink whiskey | Walk over them | Walk over them |
| Enter the wolf shop | R | Shop |
| Pause | Escape or P | Pause icon |

## Blind mode

Press **F2** at any time, or **B** on the title screen, to play by ear. The picture stays exactly the same, so sighted people can watch or play along. The mode is off again after a reload.

Animals, hunters, the barbecue, the shop and other things in the world make sounds from their real direction and distance. Sounds behind you are duller. The game speaks its on-screen messages, and menus work with the up and down arrows and Enter. Use headphones. The first hunt includes a short spoken tutorial.

| Key | Action |
| --- | --- |
| 1 to 8 | Track the nearest prey, threat, lone wolf, barbecue, shop, loot, tree cover or territory. Press again for the next one |
| 9 | Track caves, ponds, robot cores and defense dealers |
| 0 | Stop tracking |
| X | Turn toward the tracked target. Hold to stay on it |
| N | Where the tracked target is |
| I | What is around you |
| K / L / O | Health, stamina and lowest pack food / heading and biome / progress and territory in hectares |
| J | Hear each packmate’s food level during play or pause |
| Comma / Period | Older / newer message |
| Control | Stop speech |
| Page Up / Page Down | Faster / slower speech |
| F1 | Pause and read all keys |
| F3 | Switch between the browser voice and your screen reader |
| F4 | Learn the sounds |

Use **6** to find mushrooms and, in human form, rifles. During the UFO fight, hold **X** to turn toward the nearest alien, then advance and hold **Z** to strike.

Blind mode releases the mouse and uses the arrow keys for turning. Press **F2** to turn it off, then click the forest to resume mouse look. In the shop, focus an item to hear its price and bonus. When a packmate runs low on food or starts starving, you’ll hear a warning.

## Your first hunt

Face the stag in the opening glade and hold **W + Shift + Z**. Chase assist steers toward a nearby target when you sprint forward while holding bite. Strafe to steer manually or disable assist in Settings. Stop moving once prey falls and keep holding bite for three seconds to eat. A hare or doe takes one hit, a stag takes two. An unsuspecting bear can be brought down in one bite if you stalk up from behind. An alerted bear takes four bites and can maul you.

Every hunt generates a new wilderness. The starting glade, shop and barbecue are familiar landmarks. Head out in any direction to discover Fern Valley, the autumn woods of the Amber Highlands and the sandstone of the Redstone Outback. Terrain streams in as you travel, and revisiting an area restores the same trees and rocks.

The wind arrow shows where your scent travels. The rotating minimap widens as your territory grows. Hold **Q** for a north-up map that expands as you explore. Look for gold prey, an **F** where there’s food to share, red threats, purple lone wolves and blue territory. The blue circles shrink as the scent fades. Mark fresh ground to spread your territory or mark again nearby to refresh it. Overlapping areas count once. You recover stamina faster and lose hunger more slowly at home.

Howling refills stamina and gives 14 seconds of faster running and reduced sprint cost. It recharges in 36 seconds. The barbecue northwest of the starting clearing warms you. Eat there every 55 seconds to heal and fill your hunger meter.

## Grow a pack

Look for a purple diamond near the northwest edge of the starting glade. Approach in wolf form and press **G** when the mate prompt appears. The camera follows the wolves as they nuzzle, then cuts to a blurred mating scene with a short funk soundtrack. After the time jump, two pups join the family and your original camera returns. Each of the eight roaming wolves can start a family with you once. Every six living pups become one adult guardian. A guardian hits twice as hard, recovers from wounds and pins in half the time, and gives you 5% defense. If a hunter aims at a pup or a pup gets hurt, you gain nine seconds of protective rage with double bite damage and 30% defense. Rage can trigger once every 32 seconds in wolf form.

Hunters can target you or your companions. Adults and pups split up to intercept multiple shooters and pursue them through reloads. A hit makes a companion retreat for five seconds. Pups scout for fresh ground, mark it and return to the pack. Even young pups help hunt. A hungry pack splits up to chase prey and gathers around each kill to eat. You have 20 seconds to reach your reserved portion. Start feeding in that window to keep it while you finish.

Every wolf, including lone wolves, needs food. Pause to check each packmate’s food meter. At zero they have 20 seconds to eat before they starve. A hare feeds very few wolves, so a big family needs more frequent hunts or larger prey like stags and bears.

## Bones and the wolf shop

Each hunter taken down by you or your family yields one bone, even when your pack gets the final bite. Look for the ivory diamonds on the minimap. Walk or sprint over a bone to collect it automatically. Running over a whiskey bottle also drinks it automatically.

Follow the blue **S** northeast of the starting glade to the lanterns and wooden counter. Press **R** to enter. Pick a hat or outfit to preview it and drag the wolf to rotate. Use **Buy & equip** to spend bones. Owned items are free to remove or equip again. You can wear one hat and one outfit together. Press **V** after leaving to see them in third person. Each new hunt starts with zero bones. Purchases and equipped gear stay saved in this browser. Bonuses apply in wolf form.

| Gear | Bonus |
| --- | --- |
| Ember beanie | 35% less cold buildup |
| Ranger hat | Hunters spot you from 25% less distance |
| Summit crown | 35% faster stamina recovery |
| Lumberjack plaid | 55% less cold buildup |
| Rescue vest | 30% less bullet damage |
| Midnight mantle | 25% less hunger and cold buildup |

## Wilderness encounters

Pause and expand **Achievements** to check ten challenges. The game tracks each goal during a hunt and keeps a star beside past accomplishments in this browser. You can keep playing after earning all ten.

- **Blue ponds** slow movement. Alligators can grab wolves, hunters and wildlife. Jump or retreat when one opens its jaws. Try the pond about 40 meters east of the glade.
- **C** marks a cave. Fight or evade the caveman and go inside to warm up and escape aerial attacks. Walk over the green **R** for 25 seconds as a robot wolf with three attack and 55% defense. A cave lies northwest beyond the grill.
- **$** marks a dealer. Visit the Yeti west of the glade for a two-bone glacier wrap that halves cold buildup and adds 5% defense. Bigfoot southeast sells bark armor for three bones and 15% defense. Both last for this hunt.
- **Pink triangles** mark hostile encounters. A rabid human roams south of the glade. A bite turns you into a were-human for 45 seconds. In human form, walk over a fallen hunter for a rifle and five rounds. Each rifle can be collected once, even after you take the bone. Face a target and press **Z** or click to shoot up to 75 meters. When empty, you throw stones up to 24 meters.
- **Wild mushrooms** glow on the forest floor. The first patch is about eight meters ahead and slightly left of your starting point. Hold **Q** to spot it and press **E** nearby to eat it. You refill stamina and gain 30% speed and double damage for 24 seconds. A strange soundtrack kicks in and deer, hares, bears and hunters take on new forms. A hunter disguised as an octopus wizard can still shoot.
- **Small attackers** live beyond the glade. Watch for squirrels and monkeys dropping from trees, angry bees and diving crows and eagles. Move clear when the warning ring appears. Honey badgers can steal a carcass or kill a pup if you leave it undefended.
- **Kangaroos** in the Redstone Outback throw boomerangs at nearby animals and hunters as well as wolves. Each hit raises that kangaroo’s wanted level. At five stars, hunters across the active map can abandon your trail for the kangaroo. Dodge the return flight, then feed on fallen prey while the patrols are distracted.

## Hunters and weather

Pressure runs from zero to ten. Each wanted star, each of the first four days survived and every three points of family strength (up to four pressure points) raise it. Adults count as one, pups as half and guardians as three. With more pressure, hunters aim faster and more arrive in each wave. New hunters gain one hit point at pressure four and another at eight. At three stars or pressure five, repeated pack bites briefly stop interrupting aim. Up to two packmates engage each hunter, leaving others free to defend against hounds and other threats.

Hounds join patrols at two stars. They can alert shooters and pin companions. At three stars hunters also lay traps that injure and hold wolves. Hold **Q** to reveal crosses on the map, then jump across or stand about two meters away and hold **E** for one second to disarm. A den still breaks pursuit.


Break a hunter's sight behind a tree, high rock or ridge. Your bite interrupts their aim. A new hunter takes two to four points of damage to bring down. Release bite and hold **M** within 2.2 meters to mark the hunter. The first takedown earns a star. The next stars unlock at 4, 8, 14 and 21 points. Your own takedowns add a point each. After the first star, pack takedowns add half a point. The bar under the stars tracks progress to the next level. Reinforcements arrive in waves that grow with the wanted level and pack size. At three stars, hunters switch to automatic rifles. A burst fires three rounds for up to 51 damage. Break sight or bite to interrupt the burst. At five stars, snowmobiles arrive and a helicopter fires from above. Take shelter under trees to block aerial attacks. Hiding in a den reduces your wanted level faster.

One hunter in every four spawns carries whiskey. These hunters sip it and drop a bottle when they fall. Walk over the bottle for 15 seconds of invulnerability and double bite damage. A second drink within 45 seconds gives you 18 seconds of beer goggles. Hunters’ legs leave golden double images.

A single-shot rifle hit costs 34 health without armor. Three hits without healing are lethal. A wound slows your gait and leaves blood that hunters can follow. As blood accumulates, snow sharks follow the trail. Watch for a circling fin and dodge sideways when it lunges. A hunter killed by you or the pack draws the sharks away for 12 seconds, even if you collect the bone. The red alerts on the map turn into blue waves while the sharks are distracted. Digging in buys time. Feeding or eating at camp clears the limp and drives the sharks away.

Watch the distant tree line in clear weather. Bigfoot occasionally crosses a gap between the trees, glances your way and disappears if you get close. These rare sightings are separate from the defense dealers marked on your map.

Rain and blizzards build up cold, which drains health at 100%. Dig a den to warm up and hide from hunters. You still get hungry while hiding.

Each day and night lasts three minutes combined at normal speed. The first night and every third night after it bring a full moon. You turn human until dawn. Hunters and helicopters hold fire on your human form, though the pack can still draw rifle fire. On the first night of every hunt, a UFO arrives 102 seconds into the world cycle. It follows you and takes you aboard even in a den, under trees or inside a cave. The next two nights are quiet. From night four onward, each eligible night has a 12% chance of a visit, with two quiet nights after each sighting. Later beams can take prey, bears and hunters. Outrun them or hide under trees, in a cave or in a den. Once aboard, wait eight seconds or press **Enter** to break free of the scanner. Dodge the red beams and strike all four aliens at close range until the ship teleports you home. The survival clock pauses aboard.

Your form at abduction determines whether you return as a wolf-alien or human-alien hybrid. Both gain speed, double attack and 25% defense for 75 seconds. Mate as a hybrid wolf to have alien pups. They keep their markings and stronger bites after the transformation ends, and can pass them on to a guardian.

## Verification

- `npm test` runs deterministic survival, combat, sighting, audio and mesh tests.
- `npm run test:browser` exercises a chase, bites, feeding, hunter damage, territory, pause, restart and touch controls.
- `npm run test:wild` exercises the expanded controls, stages encounters in the running renderer and checks the end screen, best time, Bigfoot, paw sounds, courtship music through pause and a shop purchase through reload. It saves diagnostic frames in `/tmp/frost-wild`.
- `npm run test:frontier` checks a cave pickup, a Yeti trade, a pond ambush, UFO abduction and release, and saved achievements.
- `npm run test:evolution` checks the four graphics presets, baked models, contour worker, mushrooms, rifle, human abduction, wildlife, hybrid pups and travel across biome boundaries.
- `npm run benchmark` runs the same seeded 4K viewport with a pack of twelve, five stars, a helicopter and a blizzard. Pass `-- medium` to test another preset. The replay measures simulation and rendering, excluding the HUD and audio. The readiness timer starts after module imports and ends when scene assets and main models are ready. The synchronized timing includes a pixel readback to wait for the GPU.
- `npm run test:blind` plays blind mode in a muted browser and checks speech, tracking, a hunt by ear, and that the picture does not change.
- `npm run test:production` builds the release and launches it twice, once with a damaged hare model to check automatic recovery.
- The browser suites use installed Chrome in headless mode and disable pointer lock before navigating. Run the dev server for all browser checks except the production test.
- `npm run build` writes a static production bundle to `dist/`.

The simulation is independent of Three.js. The renderer uses instanced scenery, layered fur, articulated characters, shadowed lighting, a mountain panorama and procedural weather. The title screen loads versioned models, with procedural generation as a fallback. Terrain streams ahead of the player and a worker draws minimap contours. Distant idle wildlife makes fewer decisions while active combat stays at full simulation speed. Web Audio generates most sound effects. The story narration and the blind mode sounds in `public/audio` were made with ElevenLabs. The courtship and mushroom cues are synthesized in the browser. Paw sounds follow the distance travelled and change with terrain, gait and injury. See [ART.md](ART.md) for artwork details.
