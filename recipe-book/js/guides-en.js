// 內建食材筆記嘅英文版（key 同 guides-seed.js 一樣）。
// 英文模式下：name 係英文名，english 欄放返中文名（去街市講得出），aliases 係英文別名。
// 中文別名照樣用嚟配對材料（見 l10n.js 嘅 zhAliases）。

const APP_NOTE = '> These are basic suggestions from 煮意. Tap “Edit” to turn this page into your own notes.';

export const GUIDES_EN = {
  'pork-loin': {
    name: 'Pork Loin (Half Loin)',
    english: '豬大里脊',
    aliases: ['Half Loin', 'Pork Chop', 'Pork Chops', 'Loin Chop', 'Center Cut Loin'],
    body: `**Supermarket name:** Pork Loin / Pork Half Loin (Hong Kong wet markets usually call it 豬扒位 or 豬脊肉)

## Recommended dishes

- **Chinese**
  - **Fried or pan-fried pork chops**: cut 1.5–2 cm thick, pound to tenderise, coat and pan-fry or deep-fry for a crisp outside and juicy inside. Serve with spiced salt or sweet and sour sauce.
  - **Twice-cooked pork / farmhouse stir-fried pork**: cut slightly thick slices, render the fat first, then stir-fry hard with garlic shoots and chillies.
  - **Sweet and sour pork with pineapple**: cut into chunks, coat and fry; the sweet and sour sauce hides any dryness in the lean meat.
  - **Sliced pork with garlic sauce**: poach the whole piece, slice thinly and pour over a garlic and chilli oil sauce (watch the heat: just cooked is perfect).
- **Western**
  - **Pan-seared pork chop**: bone-in or boneless; sear on high, finish on medium-low, then baste with butter and rosemary.
  - **Stuffed pork loin**: butterfly the whole piece, roll it up with spinach, cheese, apple or dried fruit, tie it and roast slowly.
  - **German crackling roast pork (Schweinebraten)**: keep the fat cap on and roast hot until crisp outside and juicy inside.`,
  },
  'pork-tenderloin': {
    name: 'Pork Tenderloin',
    english: '豬小里脊',
    aliases: ['Tenderloin', 'Pork Fillet', 'Pork Tenderloins'],
    body: `**Supermarket name:** Pork Tenderloin (called 豬柳 in Hong Kong)

**What it’s like:** the most tender cut on the pig, with almost no fat and fine fibres. **It cooks fast, and overcooks just as fast.**

**The secret:** **shred, slice or dice it**, always **velvet it** (cornstarch + egg white + oil) to lock in moisture, then **stir-fry on high heat**. It’s done as soon as it changes colour, so never cook it for long.

## Recommended dishes

- **Chinese**
  - **Shredded pork in sweet bean sauce**: shred and velvet, pass through hot oil, toss in sweet bean sauce and wrap in tofu skin. A silky classic.
  - **Fish-fragrant pork / pork with green pepper**: shred and pair with wood ear, bamboo shoots or green pepper. Tangy-sweet or savoury, and great with rice.
  - **Velvet pork slices**: slice thinly, velvet and slide into warm oil to separate, then finish with a light stock or egg-white sauce. As soft as tofu.
  - **Soft-fried pork strips**: cut into strips, coat in batter and fry at a low temperature until golden; sprinkle with spiced salt. Crisp outside, tender inside.
  - **Sweet and sour pork strips**: cut into strips, fry until crisp and toss in sweet and sour sauce. Kids love it.
- **Western**
  - **Pepper pork medallions**: cut thick rounds and pan-fry for just 3–5 minutes; serve with a mushroom or red wine sauce.
  - **Pork tenderloin skewers**: cut, marinate, skewer and grill. It’s so tender it doesn’t need a long marinade.
  - **Honey-glazed roast tenderloin**: brush the whole piece with honey mustard or teriyaki sauce and roast at 200°C for 15–20 minutes (best slightly pink in the middle).

---

**煮意 adds:** for peace of mind, use a thermometer. The USDA recommends 63°C in the centre for whole cuts of pork, followed by a 3-minute rest (it will be slightly pink); Health Canada recommends cooking it to 71°C.`,
  },
  'pork-loin-vs-tenderloin': {
    name: 'Pork Loin or Tenderloin?',
    english: '豬大里脊定豬小里脊？',
    aliases: [],
    body: `## Side by side

| | Pork loin (Half Loin) | Pork tenderloin |
|---|---|---|
| **Texture** | Firm with some bite, a little dry | Very tender, melts in the mouth |
| **Fat** | A layer of fat on the edge, little inside | Almost entirely lean, no membrane |
| **How to cut** | Thick slices, big chunks, whole | Fine shreds, thin slices, small dice, medallions |
| **Cooking** | Pan-fry, roast or braise (keep it moist) | **Must be quick: stir-fry, pass through oil or roast briefly** |
| **Avoid** | ❌ Cutting it thin for stir-frying; it toughens | ❌ Cooking it too long; it turns woody |
| **Classic dishes** | Fried pork chops, twice-cooked pork, baked pork chops | Shredded pork in sweet bean sauce, fish-fragrant pork, soft-fried pork |

**In one line:** for **rice plates, shredded pork noodles or quick stir-fries**, buy **tenderloin**; for **big pork chops, roasts or a dinner-party centrepiece**, buy **loin**.`,
  },
  'pork-butt': {
    name: 'Pork Butt (Shoulder Butt)',
    english: '豬梅頭',
    aliases: ['Pork Butt', 'Boston Butt', 'Pork Shoulder', 'Pork Shoulder Blade', 'Pork Collar'],
    body: `${APP_NOTE}

**Supermarket name:** Pork Butt / Boston Butt / Pork Shoulder Blade Roast (called 梅頭 in Hong Kong and 梅花肉 in mainland China)

**What it’s like:** from the shoulder and neck, with lots of fine marbling through the lean meat. **Rich, and happy to cook for a long time**, so it works for braising, roasting and stir-frying. The easiest, most forgiving pork cut there is.

## How to handle it

- For char siu or roast pork: cut along the grain into 4–5 cm thick strips and marinate overnight for the best flavour.
- For stir-fried slices: cut across the grain into 0.5 cm slices and marinate with light soy sauce, sugar, cornstarch and a little oil for 15 minutes.
- For braising: cut into big chunks, brown the outside, then braise on low heat for 1–1.5 hours until very tender.

## Recommended dishes

- **Chinese**
  - **Honey char siu**: marinate overnight in char siu sauce, honey, light soy sauce and rose wine, then roast at 200°C for 35–40 minutes, turning and brushing with honey halfway.
  - **Pork with chilli peppers / pork with tofu skin**: thinly sliced and quickly stir-fried; evenly marbled and great with rice.
  - **Pork braised with red fermented bean curd / with radish**: slow-braised in big chunks; the sauce over rice is unbeatable.
- **Western**
  - **Pulled pork**: rub the whole piece with spices and slow-roast at 150°C for 4–6 hours (depending on size) until it falls apart with a fork. Pile into burger buns.
  - **Grilled pork shoulder steak**: cut 2 cm steaks and marinate in barbecue sauce; it stays tender whether pan-fried or grilled.

## Avoid

- ❌ Thick pieces stir-fried too quickly: the fat hasn’t melted, so it’s chewy.
- ❌ Choosing all-lean meat for char siu: the fat in pork butt is exactly what makes char siu silky.`,
  },
  'pork-belly': {
    name: 'Pork Belly',
    english: '五花腩',
    aliases: ['Pork Belly Slices', 'Sliced Pork Belly', 'Streaky Pork', 'Samgyeopsal'],
    body: `${APP_NOTE}

**Supermarket name:** Pork Belly (Skin-on or Skinless; sliced, it’s Pork Belly Slices)

**What it’s like:** alternating layers of fat and lean, **the richest cut of all**. Whole pieces are for roasting and braising; thin slices for stir-frying, grilling or hot pot.

## How to handle it

- **Blanch before braising or stewing**: start in cold water with ginger slices and rice wine, bring to a boil and boil for 2–3 minutes more, then lift out and rinse. Less porky smell.
- For stir-fried slices: slice while half-frozen; render the fat in a dry wok first, then add the other ingredients without much extra oil.
- For crispy roast pork: pat the skin dry, prick it all over and air-dry it in the fridge overnight so it blisters and crisps.

## Recommended dishes

- **Chinese**
  - **Red-braised pork / Dongpo pork**: cut into big chunks, caramelise some sugar, add light and dark soy sauce and rice wine, and braise on low heat for at least an hour.
  - **Twice-cooked pork**: poach the whole piece, slice thinly and stir-fry hard with chilli bean paste and garlic shoots.
  - **Crispy roast pork**: roast until cooked, then blast at high heat to crackle the skin. Serve with mustard and rice.
  - **Scallion pork belly / kimchi pork stew**: use ready-sliced pork belly; the quickest of all.
- **Korean / Western**
  - **Korean grilled pork belly (Samgyeopsal)**: grill thick slices and wrap in lettuce with kimchi and sliced garlic.
  - **Slow-roasted crispy pork belly**: roast low until tender, then hot until the skin crackles.

## Avoid

- ❌ Thick pieces in a cold wok on high heat: burnt outside, with the fat still unrendered inside.
- ❌ Skin not dry enough before roasting: it turns chewy and won’t blister.`,
  },
  'pork-ribs': {
    name: 'Pork Ribs (Back Ribs / Spare Ribs)',
    english: '豬排骨',
    aliases: ['Pork Ribs', 'Back Ribs', 'Baby Back Ribs', 'Spare Ribs', 'Side Ribs', 'Pork Spare Ribs', 'Riblets'],
    body: `${APP_NOTE}

**Supermarket name:** Pork Back Ribs / Baby Back Ribs, and Pork Side Ribs / Spare Ribs. The photo shows Costco’s Pork Loin Back Ribs.

## How to choose

- **Back ribs**: from near the spine, meaty, with short curved bones and fairly lean. Good for grilling and roasting.
- **Spare ribs / side ribs**: from near the belly, with flat bones, lots of cartilage and a mix of fat and lean. **The best for sweet and sour ribs and steamed ribs with black bean sauce.**
- **Rib strips**: spare ribs cut into long rectangles; the nicest for sweet and sour or Peking-style ribs.

## How to handle it

- Ask the butcher or supermarket to chop them into 3–4 cm pieces; bone is hard to cut with a home knife.
- Lift the thin white membrane (silver skin) on the back with the tip of a knife, grip it with kitchen paper and pull it off so the ribs aren’t tough.
- For steamed ribs: soak in water for 15 minutes to draw out the blood, pat dry, then marinate with cornstarch and black bean sauce.

## Recommended dishes

- **Chinese**
  - **Sweet and sour ribs**: brown first, then braise and reduce to a sticky glaze.
  - **Steamed ribs with black bean sauce**: chop spare ribs small, marinate with fermented black beans, garlic and cornstarch, and steam on high for 15 minutes.
  - **Peking-style ribs / salt and pepper ribs**: marinate rib strips and fry until fragrant, then toss in sauce or sprinkle with spiced salt.
  - **Pork rib soup**: simmer with sweetcorn, carrot and Chinese yam.
- **Western**
  - **BBQ baby back ribs**: rub with dry spices, wrap in foil and roast at 150°C for 2–2.5 hours, then brush with barbecue sauce and roast hot until caramelised.

## Avoid

- ❌ Leaving the membrane on: the cooked ribs have a tough “skin”.
- ❌ Starting on high heat for barbecue: burnt outside, not tender inside.`,
  },
  'beef-sirloin-tip': {
    name: 'Sirloin Tip Roast',
    english: '後腿腱子肉',
    aliases: ['Sirloin Tip', 'Round Tip', 'Knuckle', 'Sirloin Tip Steak'],
    body: `> These are basic suggestions from 煮意 (your original list had no notes for this cut). Tap “Edit” to turn this page into your own notes.

**Supermarket name:** Sirloin Tip Roast (also Round Tip or Knuckle)

**What it’s like:** a large piece from the hind leg, just above the knee. Very lean with almost no fat, a coarser grain than tenderloin and a little membrane. Good value, but **overcook it and it turns tough and dry**.

> A note on names: true 腱子肉 (beef shank, 牛𦟌 or 牛腱) comes from the lower leg, is full of sinew and needs hours of slow braising. Sirloin tip is much leaner and doesn’t suit long braising. Check the English label when you buy.

## How to handle it

- Always **slice thinly across the grain** (knife at right angles to the fibres) so it isn’t chewy.
- **Marinate for 15–30 minutes** before stir-frying: for every 300 g of beef, 1 tbsp light soy sauce, 1 tsp cornstarch, 2 tbsp water and 1 tbsp oil (add ¼ tsp baking soda for extra tenderness).
- Stir-fry fast on high heat and take it out when about 70% done; the residual heat finishes it.
- To roast it whole, cook it slowly at a moderate temperature and **rest it for 15 minutes** before slicing thinly so the juices stay in.

## Recommended dishes

- **Chinese**
  - **Beef with silky scrambled egg**: slice thinly across the grain, marinate, pass through oil until half done, then fold into soft-set egg. Wonderful with rice.
  - **Ginger and spring onion beef / beef with gai lan**: slice thinly and stir-fry fast on high heat, returning the beef at the very end.
  - **Beef with black bean and pepper sauce**: a cha chaan teng favourite; tender as long as it’s well marinated.
  - **Hot pot beef slices**: slice very thinly while half-frozen and cook for just a few seconds.
- **Western**
  - **Roast beef**: rub with salt, black pepper and garlic powder, sear all sides, then roast at 160°C until the centre reaches 63°C (about medium). Rest, then slice thinly; great in sandwiches.
  - **Beef kebabs**: cut into 3 cm cubes, marinate overnight in olive oil, garlic and lemon juice, and grill to medium.
  - **Fajitas / beef with peppers**: cut into thin strips and stir-fry on high with peppers and onion; wrap in tortillas.

## Avoid

- ❌ Braising it for hours like brisket: it’s too lean and gets tougher and drier the longer it cooks. For braising, choose brisket or chuck.
- ❌ Cutting along the grain: it’s very hard to chew.`,
  },
  'beef-hotpot-slices': {
    name: 'Hot Pot Beef Slices',
    english: '肥牛片',
    aliases: ['Shabu-shabu Beef', 'Hot Pot Beef', 'Fatty Beef', 'Beef Slices', 'Sliced Beef', 'Beef Rolls'],
    body: `${APP_NOTE}

**Supermarket name:** Shabu-shabu Beef / Hot Pot Sliced Beef / Beef Rolls (usually short plate or chuck, shaved and frozen into rolls)

**What it’s like:** shaved very thin with lots of marbling, and **cooked in seconds**. Sold frozen; best eaten within 2–3 months.

## How to handle it

- No need to thaw it fully: leave it on a low fridge shelf for 1–2 hours, or add it to the pot frozen and let it separate.
- Whether blanching or stir-frying, **turn off the heat as soon as it changes colour**; any longer and it toughens and shrinks.
- For less fat: blanch for 10 seconds first and skim off the foam and oil.

## Recommended dishes

- **Chinese**
  - **Beef with enoki mushrooms**, **beef in sour soup**: add the beef once the soup is boiling and serve as soon as it changes colour.
  - **Hot pot**: cook for 5–8 seconds and dip in sa cha sauce, or soy sauce with spring onion.
  - **Beef fried udon / beef fried rice**: add the beef back at the very end.
- **Japanese / Korean / Western**
  - **Gyudon (Japanese beef bowl)**: bring the onion and sauce to a boil before adding the beef.
  - **Korean bulgogi**: marinate in grated pear, garlic, light soy sauce and sugar for 15 minutes and stir-fry on high.
  - **Philly cheesesteak**: fry with onion and green pepper and pile into a long roll with cheese.

## Avoid

- ❌ Leaving it in boiling soup after it’s cooked: the longer it sits, the tougher it gets.
- ❌ Refreezing after thawing: the texture suffers badly. If you won’t use it all at once, split it into small bags before freezing.`,
  },
  'beef-top-blade': {
    name: 'Top Blade / Flat Iron Steak',
    english: '牛板腱',
    aliases: ['Top Blade', 'Flat Iron', 'Feather Blade', 'Oyster Blade'],
    body: `${APP_NOTE}

**Supermarket name:** Top Blade Steak / Flat Iron Steak (Feather Blade in the UK)

**What it’s like:** a flat cut from above the shoulder blade, **full of beefy flavour, with a feather-like grain** and a tough line of sinew down the middle. With the sinew removed it’s the flat iron, second only to tenderloin for tenderness and much cheaper.

## How to handle it

- The centre sinew won’t soften with quick cooking: slice it out before cutting steaks, and avoid it when slicing.
- For steak: leave it at room temperature for 20 minutes, sear on high for 2–3 minutes per side to medium (about 63°C in the centre), rest for 5 minutes and slice across the grain.
- For stir-fried slices: slice thinly across the grain and marinate like any other stir-fry beef (light soy sauce, cornstarch, oil).

## Recommended dishes

- **Chinese**
  - **Black pepper beef cubes**: dice and marinate, sear on high and toss in black pepper sauce.
  - **Garlic beef cubes**, **sa cha beef fried ho fun**.
- **Western**
  - **Pan-seared flat iron steak**: with potatoes and vegetables, black pepper sauce or pesto.
  - **Steak salad**: sear, slice thinly and lay over salad leaves.
  - **Red wine braised feather blade**: braise the whole piece, sinew and all, for 3 hours; the sinew turns soft and gelatinous.

## Avoid

- ❌ Making steaks without removing the centre sinew: you’ll bite into a tough strip.
- ❌ Cooking it well done: the lean meat dries out.`,
  },
  'beef-chuck': {
    name: 'Beef Chuck',
    english: '牛肩肉',
    aliases: ['Chuck', 'Chuck Roast', 'Chuck Roll', 'Blade Roast', 'Cross Rib Roast', 'Beef Shoulder'],
    body: `${APP_NOTE}

**Supermarket name:** Beef Chuck / Chuck Roast / Chuck Roll (Blade Roast and Cross Rib Roast, common in Canadian supermarkets, are shoulder cuts too)

**What it’s like:** from the front shoulder, **rich in flavour, with plenty of connective tissue and fat**. Stir-fried it’s tough, but **after 2–3 hours of gentle braising it becomes very tender**, and the sauce turns lovely and gelatinous. One of the top choices for braised beef (the other is brisket).

## How to handle it

- Before braising, cut into 4–5 cm chunks, pat dry and sear every side on high heat (don’t crowd the pot).
- Low heat, lid on, with water or stock covering most of the meat; braise until a chopstick slides straight in.
- Leave it overnight: the next day the fat sets on top, so skim it off and reheat. Even tastier.

## Recommended dishes

- **Chinese**
  - **Beef curry**: slow-braised with potato, onion and curry paste.
  - **Braised beef noodle soup**: braised for 2 hours with chilli bean paste, star anise and light soy sauce; serve the broth with noodles.
  - **Tomato and potato beef stew**: chuck works instead of brisket; just braise it a little longer.
- **Western**
  - **Beef bourguignon**: slow-cooked with red wine, onion, carrot and mushrooms.
  - **Pot roast**: sear the whole piece and roast with potatoes and carrots at 160°C for 3 hours.
  - **Grind your own mince**: the fat-to-lean ratio is just right for juicy burgers.

## Avoid

- ❌ Pan-frying it fast like steak: apart from tender shoulder steaks like the flat iron, most chuck toughens when cooked quickly.
- ❌ Braising at a rolling boil: the meat turns stringy. Keep it at a gentle simmer.`,
  },
  'chicken-thigh': {
    name: 'Boneless Chicken Thigh',
    english: '雞髀肉',
    aliases: ['Chicken Thigh', 'Chicken Thighs', 'Boneless Chicken Thighs', 'Thigh Fillets'],
    body: `${APP_NOTE}

**Supermarket name:** Boneless Skinless Chicken Thighs; for pan-fried chicken steaks, choose Boneless Thighs with Skin

**What it’s like:** the chicken’s “dark meat”, with a little fat, **juicy and hard to dry out**. It stays tender even when cooked longer: the easiest cut for beginners.

## How to handle it

- Trim off excess fat and sinew; score the thick parts a few times so it cooks evenly.
- For chicken steaks: skin side down on medium heat for 6–8 minutes without moving it, until the skin is crisp and golden, then turn and cook through.
- The centre should reach **74°C** (the juices run clear, with no pink). A thermometer is the safest bet.

## Recommended dishes

- **Chinese**
  - **Soy sauce chicken thighs**, **ginger and spring onion chicken**, **steamed chicken with shiitake**: cut, marinate and steam on high for 15 minutes.
  - **Kung pao chicken**: dice and stir-fry fast; far more tender than breast.
- **Japanese / Western**
  - **Teriyaki chicken**: pan-fry until the skin is crisp, then toss in teriyaki sauce.
  - **One-pot Spanish chicken rice**, **chicken and mushroom udon**.
  - **Herb-roasted chicken thighs**: roast with potatoes and carrots at 200°C for 30 minutes.

## Avoid

- ❌ Starting skin-on chicken on high heat: the skin burns while the inside is still raw.
- ❌ Overcooking it out of worry: thighs are forgiving, but don’t fry them dry.`,
  },
  'chicken-breast': {
    name: 'Chicken Breast',
    english: '雞胸肉',
    aliases: ['Chicken Breasts', 'Chicken Tenders', 'Chicken Tenderloins', 'Boneless Chicken Breast'],
    body: `${APP_NOTE}

**Supermarket name:** Boneless Skinless Chicken Breast; the thin strips are Chicken Tenders / Tenderloins

**What it’s like:** high in protein and low in fat, and **very easy to overcook into something dry and stringy**.

## How to handle it

- Make it even: wrap it in cling film and pound it with the back of a knife or a rolling pin to about 2 cm thick, or slice it in half horizontally.
- **Brine it**: 2 tbsp salt (plus 1 tbsp sugar if you like) in 1 litre of water; soak for 30 minutes to 1 hour and it pan-fries much more tender.
- Rest it for 5 minutes before slicing; it’s done at **74°C** in the centre, so stop there.

## Recommended dishes

- **Chinese**
  - **Mouth-watering chicken / hand-shredded chicken**: put the breast in boiling water and bring it back to the boil, then turn off the heat, cover and leave for 15–20 minutes (longer for thick pieces; check for 74°C with a thermometer).
  - **Stir-fried chicken with broccoli**: cut into strips, velvet (cornstarch, egg white), pass through oil and stir-fry quickly.
- **Western**
  - **Pan-fried chicken breast with salad**, **chicken cutlet** (pounded thin, coated and fried), **chicken Caesar salad**.

## Avoid

- ❌ Frying it whole without flattening: the thin end overcooks while the thick end is still raw.
- ❌ Slicing it straight out of the pan: all the juices run out.`,
  },
  'chicken-wings': {
    name: 'Chicken Wings',
    english: '雞翼',
    aliases: ['Chicken Wing', 'Wingettes', 'Mid Wings', 'Drumettes', 'Wing Flats', 'Party Wings'],
    body: `${APP_NOTE}

**Supermarket name:** Chicken Wings (whole), Wingettes / Mid Wings, Drumettes

**What it’s like:** lots of skin and collagen, **delicious braised, roasted or fried**, and very hard to get wrong.

## How to handle it

- Score mid wings twice on each side so they take on flavour and cook evenly.
- Pat dry with kitchen paper before marinating. For crisp oven wings, toss with a little baking powder (not baking soda) and salt.
- They’re done at 74°C in the centre; braising takes about 15–20 minutes.

## Recommended dishes

- **Chinese**
  - **Coke chicken wings**, **soy sauce chicken wings**, **shrimp paste chicken wings** (fried), **master stock chicken wings**.
- **Western**
  - **Buffalo wings**: bake or fry until crisp, then toss in a hot sauce and butter glaze.
  - **Honey mustard baked wings**: 200°C for 35–40 minutes, turning halfway.

## Avoid

- ❌ Frying them without patting them dry: the oil spits and the skin won’t crisp.
- ❌ Walking away while reducing the sauce: sweet sauces burn in a moment.`,
  },
  'fish-fillet': {
    name: 'Fish Fillets (White Fish / Salmon)',
    english: '魚柳',
    aliases: ['Fish Fillet', 'Salmon Fillet', 'Basa', 'Sole', 'Cod', 'Sea Bass Fillet', 'Pangasius'],
    body: `${APP_NOTE}

**Supermarket name:** white fish fillets: Basa (often sold as 龍脷柳 in Hong Kong supermarkets), Sole, Cod, Sea Bass; salmon: Salmon Fillet (Skin-on)

**What it’s like:** fillets have no bones and cook fast (about 3–4 minutes for 1 cm thick). White fish is delicate and mild, best steamed or fried; salmon is oily, so it stays moist pan-fried or baked.

## How to handle it

- Frozen fillets: thaw slowly overnight on a low fridge shelf; in a hurry, soak them in their vacuum pack in cold water, never hot.
- **Always pat dry** before frying; sprinkle with a little salt, wait 10 minutes and pat dry again so the skin crisps and doesn’t stick.
- Start salmon skin side down on medium heat until the skin is crisp; cook it mostly on the skin side and turn it only briefly at the end.
- Cooked fish is no longer translucent and flakes easily with a fork.

## Recommended dishes

- **Chinese**
  - **Steamed fish fillet**: top with shredded ginger and spring onion, steam on high for 6–8 minutes, then pour over steamed-fish soy sauce and hot oil.
  - **Fish fillet with sweetcorn sauce** (sole works too), **steamed fish fillet with black bean sauce**, **salt and pepper fish fillet**.
  - **Salmon fried rice**: pan-fry, flake and stir-fry with the rice.
- **Western**
  - **Pan-fried salmon with lemon risotto**, **sole meunière** (pan-fried in butter and lemon).
  - **Fish and chips**: cod or basa in beer batter, deep-fried.

## Avoid

- ❌ Putting it in the pan wet: the skin sticks and the flesh falls apart.
- ❌ Turning and moving it constantly: fillets break easily. Wait until it releases from the pan before turning it.`,
  },
};
