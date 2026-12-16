// 示範食譜同一週菜單嘅英文版（英文介面用）。鍵係 seed.js 入面嘅 seed。
// 材料一行對一行，「## 」係分組；寫法用英文單位（2 tbsp、3 cloves），App 照樣識得縮放同換算。

export const RECIPES_EN = {
  'sweet-sour-ribs': {
    title: 'Sweet and Sour Pork Ribs',
    summary: 'Glossy, sticky and tangy. Remember the sauce as 1-2-3-4 (wine, soy sauce, sugar, vinegar). Perfect with rice.',
    ingredients: `500 g pork ribs (chopped into pieces)
3–4 slices ginger
1–2 spring onions
1 tbsp Shaoxing wine (for blanching)
1 tbsp cooking oil
White sesame seeds for garnish (optional)
## Sweet and sour sauce (1-2-3-4)
1 tbsp Shaoxing wine
2 tbsp light soy sauce
3 tbsp sugar (up to 3½ tbsp if you like it sweet)
4 tbsp vinegar (add another ½–1 tbsp at the end if you like)
250–300 ml water`,
    steps: [
      'Blanch the ribs: put the ribs in a pot of cold water with the ginger, spring onion and a splash of wine. Bring to a boil over high heat, then cook on medium for 2–3 minutes. When the scum rises, lift out the ribs, rinse with warm water and pat dry.',
      'Brown the ribs: heat about 1 tbsp oil in a wok over medium heat. Add the ribs and fry for 5–7 minutes, turning now and then, until golden on all sides. Don’t skip this: browning is where the meaty flavour comes from.',
      'Braise in the sauce: add 1 tbsp wine, 2 tbsp soy sauce, 3 tbsp sugar, 4 tbsp vinegar and 250–300 ml water. Stir and bring to a boil. Cover and simmer on low for 25–35 minutes, turning once or twice; larger pieces may need 35–40 minutes.',
      'Reduce the sauce: once the ribs are tender, uncover, turn the heat to medium-high and keep tossing for about 5–10 minutes. The sauce thickens and starts to bubble; turn off the heat when a thin glossy coat clings to the ribs.',
      'Taste and serve: if you want more tang, add ½ tbsp vinegar just before turning off the heat and toss. Sprinkle with sesame seeds and chopped spring onion.',
    ],
    tips: `Runny sauce is normal while braising. Always finish uncovered on medium-high heat; the sugar and soy sauce reduce into a sticky glaze.
Watch the last 2–3 minutes closely: the sugar goes from glossy to burnt in seconds.
Add the vinegar in two goes for a brighter tang: most while braising, a little more while reducing.
For extra shine, add 1 tbsp ketchup while reducing; it caramelises into a glaze.
Tough ribs? Blanch for 3 minutes and braise longer on low heat. Starting too hot burns the outside before the inside softens.`,
    tags: ['pork', 'with rice', 'sweet and sour'],
    source: 'My recipe notes',
  },
  'green-curry-pork-chop': {
    title: 'Green Curry Pork Chop Rice',
    summary: 'Improved method: no soy sauce in the marinade and exactly 25 g of curry paste, so the pork stays tender and the sauce is rich without being too salty.',
    ingredients: `2 pork chops
2 bowls cooked rice
Thai basil to taste (regular basil works too)
## Marinade (no soy sauce)
3 slices ginger (sliced or minced)
White pepper to taste
1 tsp oil
1 tbsp rice wine (or water)
## Curry sauce
25 g green curry paste (about half a pack)
200 ml coconut cream
100–200 ml coconut milk (or water)
1–2 tsp sugar (or palm sugar)
## Optional vegetables
1 eggplant
1 handful long beans`,
    steps: [
      'Marinate the pork: tenderise the chops with the back of a knife, then mix with the ginger, white pepper, a little oil and the rice wine. Marinate in the fridge for 15–30 minutes. Green curry paste is already very salty, so never add soy sauce to the marinade.',
      'Sear the pork: heat a little oil in a frying pan and fry the chops for 2 minutes on each side until golden. Set aside. Searing first locks in the juices so the pork doesn’t turn tough in the sauce.',
      'Fry the curry paste: add 4 tbsp of the coconut cream and cook over medium-low heat until it bubbles and the oil separates. Add the 25 g of curry paste and stir until fully blended and very fragrant.',
      'Make the sauce: pour in the rest of the coconut cream and the coconut milk (or water) and add the sugar. Add the eggplant and long beans now if using and cook until soft. Taste before the pork goes back in; if too salty, add more coconut milk or sugar.',
      'Finish: return the pork to the pan and simmer on medium-low for 3–5 minutes, turning off the heat as soon as it’s cooked through. Scatter over the basil and spoon everything over the rice.',
    ],
    tips: `Vegetables are a buffer: eggplant, long beans or bamboo shoots soak up extra saltiness and round out the meal.
Taste the sauce right before the pork goes back in. Coconut milk or sugar is the best fix for saltiness.
Don’t skip the sugar: 1–2 tsp balances the salt and heat of the curry.`,
    tags: ['pork', 'curry', 'Thai'],
    source: 'My recipe notes (improved V2)',
  },
  'meat-sauce-spaghetti': {
    title: 'Spaghetti with Meat Sauce',
    summary: 'A practical family version, ready in 30 minutes. Make extra sauce and freeze it in portions.',
    ingredients: `200 g spaghetti
200 g minced pork (or minced beef)
½ onion (finely chopped)
2 cloves garlic (minced)
2 tomatoes (peeled and chopped, or 400 g canned tomatoes)
1–2 tbsp tomato paste (or ketchup, for a richer sauce)
2 tbsp olive oil
Cooking wine to taste (optional)
Salt to taste
Black pepper to taste
1 pinch sugar
Parmesan cheese to taste (optional)
Basil to taste (optional)`,
    steps: [
      'Cook the spaghetti: bring a large pot of water to a boil, add 1 tbsp salt and cook the spaghetti for slightly less than the packet time so it stays al dente. Drain and toss with a little olive oil so it doesn’t stick. Save a bowl of the pasta water.',
      'Soften the base: heat the olive oil in a pan and gently fry the onion and garlic over medium-low heat until translucent.',
      'Brown the meat: add the minced meat and fry until it changes colour and releases its fat. A splash of wine removes any gamey smell.',
      'Add the tomatoes: stir in the chopped tomatoes (or canned tomatoes) and tomato paste with about 100 ml water. Season with salt, black pepper and a pinch of sugar to balance the acidity.',
      'Simmer: cook on low heat for 15–20 minutes until the sauce is thick.',
      'Combine: add the spaghetti to the sauce with 1–2 tbsp pasta water and toss over medium heat for 30 seconds so the sauce coats the pasta.',
      'Serve: top with Parmesan and fresh basil.',
    ],
    tips: `One sauce, many meals: make a big batch and freeze it in portions. Leftovers with an egg and cheese baked on top become a meat sauce rice bake.
Pasta water is starchy; a spoonful or two helps the sauce cling to the spaghetti.`,
    tags: ['pasta', 'Western', 'minced meat'],
    source: 'My recipe notes (family version)',
  },
  'mapo-tofu-rice': {
    title: 'Mapo Tofu on Rice',
    summary: 'Silky tofu in a glossy red sauce. Blanching the tofu in salted water and thickening the sauce in three goes are the restaurant secrets.',
    ingredients: `1 block firm tofu (soft tofu works, but firm holds its shape better)
100 g minced pork
2 bowls cooked rice
## Seasoning
1 tbsp Pixian chilli bean paste (doubanjiang)
1 tsp fermented black beans (chopped)
Chilli powder to taste
1 tsp Sichuan peppercorns
Ground Sichuan pepper to taste (for serving)
## Aromatics
1 tsp minced ginger
1 tbsp minced garlic
Chopped spring onion to taste
## Sauce
200 ml stock (or water)
½ tsp light soy sauce
Sugar to taste
Cornstarch slurry as needed (1 tbsp cornstarch with 3 tbsp water)
## For blanching the tofu
1 tsp salt`,
    steps: [
      'Cut the tofu into 1.5 cm cubes. Bring a pot of water to a boil, add 1 tsp salt and slide in the tofu. Keep at a gentle simmer for 2–3 minutes, then lift out. The salted water firms up the tofu so it doesn’t break, and removes the beany taste.',
      'Heat a little more oil than usual in a wok and fry the Sichuan peppercorns over low heat until fragrant. Scoop them out and keep the oil.',
      'Add the minced pork and stir-fry over medium heat until it turns pale and releases its fat.',
      'Add the chilli bean paste, black beans, ginger, garlic and chilli powder. Turn the heat to low and fry for 1 minute until the oil turns red.',
      'Pour in the 200 ml stock or water, add ½ tsp soy sauce for colour and a little sugar to lift the flavour. Gently slide in the tofu without stirring hard, and simmer on medium for 3–5 minutes.',
      'Thicken in three goes: pour in a third of the slurry and let the sauce start to thicken; wait 30 seconds and add another third; then add the rest until the sauce coats every cube and the oil and liquid come together. Add a drop more soy sauce if it needs salt.',
      'Spoon over a big bowl of hot rice and finish with plenty of ground Sichuan pepper and spring onion.',
    ],
    tips: `The trick to unbroken tofu: nudge it gently with the back of the spatula instead of stirring.
Can’t take the heat? Try steamed egg with minced pork or home-style tofu instead.`,
    tags: ['tofu', 'Sichuan', 'spicy', 'with rice'],
    source: 'My recipe notes',
  },
  'pepper-tofu-skin-pork': {
    title: 'Stir-fried Pork with Chilli Peppers and Tofu Skin',
    summary: 'An everyday home stir-fry: silky pork slices and sauce-soaked tofu skin, with wood ear, carrot and onion for colour.',
    ingredients: `250 g pork (shoulder or lean, thinly sliced)
50 g dried tofu skin sticks
10 g dried wood ear mushrooms
2 long chilli peppers (cut on the diagonal; use green peppers if you don’t like heat)
½ carrot (sliced)
½ onion (cut into chunks)
2 cloves garlic (sliced)
White sesame seeds for garnish
## Marinade
1 tbsp light soy sauce
1 tsp cornstarch
1 tsp oil
## Seasoning
1 tbsp oyster sauce
1 tbsp light soy sauce
½ tsp dark soy sauce
½ tsp sugar
3 tbsp water`,
    steps: [
      'Soak the tofu skin and wood ear separately in warm water for 20–30 minutes until soft. Cut the tofu skin into lengths and tear the wood ear into small pieces.',
      'Mix the pork with the soy sauce and cornstarch, then stir in the oil to seal. Marinate for 10 minutes.',
      'Blanch the tofu skin, wood ear and carrot in boiling water for 1 minute, then drain.',
      'Heat oil in a wok and stir-fry the pork over high heat until about 80% cooked. Set aside.',
      'In the same wok, fry the garlic and onion until fragrant, then add the chilli peppers and fry for 1 minute until just cooked.',
      'Return the pork, tofu skin, wood ear and carrot. Add the oyster sauce, both soy sauces, sugar and water, and toss over high heat for 1–2 minutes until the sauce clings. Sprinkle with sesame seeds.',
    ],
    tips: `Soak the tofu skin just until soft; too long and it falls apart.
Some long chillies are hot and some aren’t. If you’re unsure, use green peppers or remove the seeds.`,
    tags: ['pork', 'stir-fry', 'with rice'],
    source: 'My recipe notes (the photo is my own plate)',
  },
  'scallion-pork-belly': {
    title: 'Korean-style Pork Belly with Leeks',
    summary: 'Render the pork belly, then fry the onion and leek in the fat. Sweet, savoury and great with rice.',
    ingredients: `300 g sliced pork belly (hot pot slices, or slice it thinly yourself)
2 leeks (or Chinese leeks, cut into lengths)
1 onion (sliced)
½ carrot (sliced)
3 cloves garlic (sliced)
White sesame seeds for garnish
## Sauce
2 tbsp light soy sauce
1 tbsp mirin (or 2 tsp sugar)
1 tsp sugar
1 tsp sesame oil
Black pepper to taste
1 tsp gochujang (optional, if you like it spicy)`,
    steps: [
      'Mix the sauce ingredients and set aside.',
      'Heat a dry wok with no oil. Add the pork belly and fry on medium heat for 3–4 minutes until the fat renders and both sides are lightly browned. Pour off any extra fat.',
      'Add the garlic, onion and carrot and fry in the pork fat for 2–3 minutes until the onion softens.',
      'Pour in the sauce and toss over high heat for 1–2 minutes until the pork is coated.',
      'Add the leeks last and fry for 30 seconds; turn off the heat while they’re still crisp. Sprinkle with sesame seeds.',
    ],
    tips: `Pork belly releases its own fat, so no extra oil is needed. Pour some off if there’s too much.
Add the leeks at the very end so they stay crisp and fragrant.
Serve with rice, or wrap in lettuce leaves.`,
    tags: ['pork', 'Korean', 'stir-fry'],
    source: 'My recipe notes (the photo is my own plate)',
  },
  'spanish-chicken-rice': {
    title: 'One-Pot Spanish Chicken and Rice',
    summary: 'Everything in one pot, with bell pepper, olives and lemon.',
    ingredients: `300 g chicken thighs (or about 2 chicken breasts)
¾ cup long-grain rice (e.g. basmati)
1 bell pepper (cut into 1 cm dice)
½ onion (diced)
2 cloves garlic (minced)
1 lemon
2 tbsp tomato base (tomato paste or tomato sauce)
1 tbsp Spanish spice blend (smoked paprika, cumin and garlic powder)
1 tsp chicken powder
1½ cups water
6 olives (pitted)
Coriander to taste
1 tbsp butter
3 tbsp cooking oil (used in three goes)
Salt to taste
Black pepper to taste`,
    steps: [
      'Prep: wash and dry the vegetables. Core the bell pepper and cut into 1 cm dice; peel and mince the garlic. Zest and juice half the lemon and cut the rest into wedges. Rinse the rice in a sieve until the water runs clear.',
      'Pat the chicken dry, drizzle with 1 tbsp oil and toss with half the spice blend, salt and black pepper.',
      'Heat a medium pot over medium heat (a large one for 4 servings). Add 1 tbsp oil and brown the chicken for 2–3 minutes per side until golden. Don’t crowd the pot; work in batches if needed. Set aside; it will finish cooking later.',
      'In the same pot over medium heat, add 1 tbsp oil, the bell pepper and onion and cook for 3–4 minutes, stirring now and then, until soft.',
      'Add the garlic, tomato base, the rest of the spice blend and the rice, and stir for 30 seconds until fragrant.',
      'Stir in the 1½ cups water, lemon juice and chicken powder. Bring to a boil on high, then turn the heat to low, put the chicken back on top, cover and cook for 13–15 minutes until the chicken is cooked through, the rice is tender and the liquid is absorbed. Turn off the heat and keep covered.',
      'Meanwhile, drain and roughly chop the olives, and chop the coriander.',
      'Slice the chicken. Fluff the rice with a fork, stirring in the butter, lemon zest and half the coriander. Divide into bowls, top with the chicken, olives and remaining coriander, and squeeze over a little lemon if you like.',
    ],
    tips: `For 4 servings: double the oil and butter, use 2¾ cups water and a large pot.
The chicken is only browned at first; it finishes cooking in the rice, so it doesn’t need to be cooked through when seared.`,
    tags: ['chicken', 'Western', 'one pot'],
    source: 'Adapted from a HelloFresh recipe card',
  },
  'tomato-beef-brisket': {
    title: 'Braised Beef Brisket with Tomato and Potato',
    summary: 'The golden ratio: 1250 g brisket to about 1300 g tomatoes. Melt-in-the-mouth beef in a rich tomato broth that’s perfect over rice.',
    ingredients: `1250 g beef brisket (with some sinew is best; short rib meat, oxtail or beef ribs also work)
1300 g tomatoes (about the same weight as the beef; be generous)
## For blanching
Water as needed
High-proof white spirit to taste (e.g. erguotou)
## Braising aromatics
70 g leek (cut on the diagonal)
30 g ginger (sliced)
2 star anise
Dried chillies to taste (leave out for kids)
## Seasoning
50 g light soy sauce
10 g dark soy sauce (for colour, optional)
30 g oyster sauce
## Vegetables
570 g potatoes (about 2 palm-sized)
350 g onion (half a large or 1 small)
200 g carrot (about 1)
## Final seasoning
5 g MSG (optional)
10–20 g sugar
5–10 g salt
## To serve
Coriander to taste (or spring onion)`,
    steps: [
      'Cut the brisket: slice into wide strips, then into large chunks. It shrinks a lot while braising, so keep the pieces big.',
      'Blanch: put the beef in plenty of cold water with a splash of white spirit and stir. Bring to a boil on high and turn off the heat as soon as it boils. Rinse well with warm water and drain. Don’t use cold water, or the meat will seize and toughen.',
      'Prepare the aromatics: cut the leek on the diagonal, slice the ginger, and have the star anise and dried chillies ready.',
      'Prepare the tomatoes: score a cross in each, put them cut side down in boiling water for 20–30 seconds (no longer), peel, halve, remove the cores and dice.',
      'Fry the aromatics and beef: add a little more oil than usual to a cold wok with the leek and ginger, and fry on high until the leek separates and chars at the edges. Add the star anise and chillies, then the beef, and stir-fry on high for about 2 minutes to dry it out. Never add the bloody water from blanching.',
      'Add soy sauce and tomatoes: pour the soy sauce around the edge of the wok and toss until fragrant, then add all the tomatoes. Fry on high, tossing then pausing; the salt in the soy sauce draws out the tomato juice quickly. Keep going until most of the tomatoes have broken down. The liquid now is all tomato juice, not added water.',
      'Season: add the dark soy sauce (optional) and oyster sauce and toss to combine.',
      'Braise: once the tomato juice boils, add water (hot or cold), as much as the pot allows since it braises for a long time. Bring to a boil on high, cover, turn to the lowest heat and braise for 2 hours. With a pressure cooker, use less water and pressure-cook instead.',
      'Prepare the vegetables: cut the potatoes and carrot into rolling chunks and dice the onion.',
      'Add the vegetables: the beef should now be tender. Pick out the star anise, chillies and other spent aromatics, add all the vegetables, turn up the heat and stir. When it boils again, cover and braise on the lowest heat for another 30 minutes.',
      'Reduce and season: reduce on high heat, but keep plenty of the broth for spooning over rice. Add the MSG, then add sugar a little at a time, tasting as you go; once the sweet-sour balance is right, add salt. Serve topped with coriander or spring onion.',
    ],
    tips: `Cut the beef big: it shrinks while braising.
Choose brisket, short rib meat, oxtail or beef ribs. Lean cuts without sinew, like tenderloin or eye of round, turn dry when braised.
Blanch from cold water with white spirit and lots of water to get rid of impurities and gamey smells.
Rinse with warm water after blanching, never cold, or the meat seizes and toughens.
Don’t pour the blanching liquid back into the wok; it tastes gamey.
Lots of tomatoes (about the weight of the beef) is what makes this dish.
If the beef isn’t tender, it simply needs more time; it has nothing to do with hot or cold water. Even on the lowest heat it needs a full 2 hours.
Add plenty of water: it braises for two and a half hours in total and can boil dry.
Add the vegetables later and cook just 30 minutes more; added at the start they turn to mush.
Add sugar a little at a time and taste: every batch of tomatoes has a different acidity.`,
    tags: ['beef', 'braise', 'big batch'],
    source: 'Adapted from a Xiaohongshu recipe post',
  },
  'chicken-mushroom-udon': {
    title: 'Chicken, Shiitake and Onion Udon Soup',
    summary: 'A classic comfort bowl: softened onion sweetens the broth and the chicken thigh stays silky.',
    ingredients: `2 packs udon (frozen)
250 g chicken thighs (skinless, cut into pieces)
6 shiitake mushrooms (fresh, or dried and soaked, sliced)
1 onion (sliced)
800 ml chicken stock (or water with 1 tsp chicken powder)
1 tbsp light soy sauce
1 tbsp mirin (or 1 tsp sugar)
Salt to taste
2 spring onions (chopped)
2 soft-boiled eggs (optional)
## Marinade
1 tsp light soy sauce
1 tsp cornstarch`,
    steps: [
      'Cut the chicken into pieces and marinate with the soy sauce and cornstarch for 10 minutes.',
      'Heat a little oil in a pot and fry the onion over medium-low heat for 5–6 minutes until soft and lightly golden; that’s where the sweetness comes from.',
      'Add the chicken and mushrooms and fry until the chicken turns white on the outside.',
      'Pour in the stock, add the soy sauce and mirin, bring to a boil, then simmer on medium-low for 8–10 minutes. Skim off any foam and season with salt.',
      'In another pot of boiling water, cook the udon for 1–2 minutes until loosened. Drain and put in bowls.',
      'Ladle the soup, chicken and mushrooms over the udon and scatter with spring onion. A soft-boiled egg makes the broth even richer.',
    ],
    tips: `Soften the onion before adding the stock for a sweeter broth.
Add a soft-boiled egg to the udon for a richer soup.`,
    tags: ['chicken', 'noodle soup', 'Japanese'],
    source: 'My weekly menu',
  },
  'century-egg-congee': {
    title: 'Century Egg and Pork Congee',
    summary: 'A light midweek choice. Set the rice cooker timer and it’s ready when you get home from work.',
    ingredients: `1 cup rice (about 180 g)
2 L water
2 century eggs (diced)
200 g lean pork (sliced or shredded)
3 slices ginger (shredded)
2 spring onions (chopped)
1 tbsp oil (for the rice)
Salt to taste
White pepper to taste
## Pork marinade
½ tsp salt
1 tsp cornstarch
1 tsp oil`,
    steps: [
      'Rinse the rice, mix with 1 tbsp oil and a little salt, and leave for 30 minutes for a silkier congee.',
      'Marinate the pork with the salt, cornstarch and oil for 15 minutes.',
      'Bring the 2 L water to a boil, add the rice and half the century egg. When it boils again, turn to medium-low, half-cover and cook for 45–60 minutes, stirring now and then so it doesn’t stick.',
      'Add the ginger and pork, separating the pieces with chopsticks, and simmer for 3–5 minutes until the pork is cooked.',
      'Add the rest of the century egg, season with salt and white pepper, and scatter with spring onion.',
    ],
    tips: `Rice cooker shortcut: put the rice, water and half the century egg in the rice cooker on the congee setting with a timer. When you get home, add the pork and seasoning and simmer for a few minutes.
Not a fan of century egg? Make chicken congee instead with sliced chicken thigh.
Serve with a little pork floss or pickles for more texture.`,
    tags: ['congee', 'pork', 'light'],
    source: 'My weekly menu',
  },
  gyudon: {
    title: 'Japanese Beef Bowl (Gyudon)',
    summary: 'Thin-sliced beef and onion in Japanese soy sauce, ready in 15 minutes.',
    ingredients: `250 g thinly sliced fatty beef
1 onion (sliced)
2 bowls cooked rice
150 ml water
3 tbsp Japanese soy sauce
2 tbsp mirin
1 tbsp sake (or rice wine)
1 tbsp sugar
Chopped spring onion to taste
Pickled red ginger to taste (optional)
2 soft-boiled eggs (optional)`,
    steps: [
      'In a small pot, bring the water, soy sauce, mirin, sake and sugar to a boil.',
      'Add the onion and cook on medium heat for 4–5 minutes until soft and translucent.',
      'Add the beef, separating it with chopsticks, and cook for 1–2 minutes until just done. Skim off any foam. Don’t overcook or it turns tough.',
      'Fill bowls with rice, top with the beef and onion and a little of the sauce, then add spring onion, pickled ginger and a soft-boiled egg.',
    ],
    tips: `Add the beef last and turn off the heat as soon as it’s cooked so it stays tender.
Don’t pour on too much sauce or the rice gets soggy.`,
    tags: ['beef', 'Japanese', 'quick'],
    source: 'My weekly menu',
  },
  'crispy-chicken-thigh': {
    title: 'Crispy Chicken Thighs with Roast Vegetables',
    summary: 'Golden, crackling chicken thighs with roast broccoli and vegetables. A bit of a treat.',
    ingredients: `2 chicken thighs (boneless, skin on)
1 head broccoli (cut into florets)
1 carrot (cut into sticks)
1 bell pepper (cut into pieces)
2 tbsp olive oil
½ tsp garlic powder (optional)
Salt to taste
Black pepper to taste
½ lemon (optional)`,
    steps: [
      'Preheat the oven to 200°C. Pat the chicken dry, season both sides with salt and black pepper, and prick the skin a few times with a fork.',
      'Toss the broccoli, carrot and bell pepper with the olive oil, salt, black pepper and garlic powder. Spread on a baking tray and roast for 20–25 minutes, turning once halfway.',
      'Put the chicken skin side down in a cold pan with no oil. Turn the heat to medium and fry slowly for 10–12 minutes, without moving it, until the fat renders and the skin is golden and crisp.',
      'Turn and cook for another 5–6 minutes until cooked through; the juices should run clear when you cut it.',
      'Slice the chicken, serve with the roast vegetables and squeeze over a little lemon.',
    ],
    tips: `For crisp skin: pat it completely dry, start skin side down in a cold pan to render the fat, and don’t keep flipping.
Lazy version: serve with a bag of salad leaves from the supermarket.`,
    tags: ['chicken', 'Western', 'oven'],
    source: 'My weekly menu',
  },
  'kimchi-pork-stew': {
    title: 'Kimchi and Pork Stew',
    summary: 'The ultimate fridge clear-out: throw in your leftover vegetables and add a bowl of rice for a one-person hot pot.',
    ingredients: `250 g kimchi (the sourer the better)
200 g pork belly (sliced)
1 block firm tofu (cut into pieces)
½ onion (sliced)
2 spring onions (cut into lengths)
600 ml water
1 tbsp gochujang
1 tsp Korean chilli flakes (optional)
1 tbsp light soy sauce
1 tsp sugar
1 tsp sesame oil
Leftover vegetables as needed (enoki, zucchini, any mushrooms)`,
    steps: [
      'Heat the sesame oil in a pot and fry the pork belly on medium heat for 2–3 minutes until the fat renders.',
      'Add the kimchi and onion and fry for 3 minutes until tangy and fragrant.',
      'Stir in the gochujang, chilli flakes, soy sauce and sugar, then pour in the water and bring to a boil.',
      'Add the tofu and leftover vegetables and simmer on medium-low for 10–15 minutes.',
      'Taste, add the spring onion and bring the pot to the table with a bowl of rice.',
    ],
    tips: `Perfect for the weekend: use up all the vegetables left in the fridge for a one-person hot pot.
The sourer the kimchi, the better. With fresh kimchi, add a little of the kimchi juice.
For a change, make sukiyaki instead.`,
    tags: ['pork', 'Korean', 'hot pot', 'spicy'],
    source: 'My weekly menu',
  },
  'salmon-lemon-risotto': {
    title: 'Pan-fried Salmon with Lemon Risotto',
    summary: 'Something different: a fresh lemon risotto with crispy-skinned salmon, Mediterranean style.',
    ingredients: `2 salmon fillets
160 g risotto rice (Arborio)
½ onion (finely chopped)
1 clove garlic (minced)
800 ml chicken stock (kept hot)
60 ml white wine (optional)
20 g butter
30 g Parmesan cheese (grated)
1 lemon (zested and juiced)
2 tbsp olive oil
Salt to taste
Black pepper to taste
Parsley to taste (chopped)`,
    steps: [
      'Keep the stock at a gentle simmer on low heat. Pat the salmon dry and season both sides with salt and black pepper.',
      'Heat 1 tbsp olive oil in a pot and fry the onion and garlic on medium heat for 2–3 minutes until translucent. Add the rice and stir for 1 minute until the edges of the grains turn translucent.',
      'Add the wine and let it bubble away. Then add the hot stock one ladle (about 100 ml) at a time, stirring constantly and waiting until most is absorbed before adding more, for about 18–20 minutes until the rice is tender with a slight bite.',
      'Turn off the heat and stir in the butter, Parmesan, lemon zest and half the lemon juice. Season with salt, cover and rest for 2 minutes.',
      'Meanwhile, heat 1 tbsp oil in a frying pan and cook the salmon skin side down on medium-high for 3–4 minutes until the skin is crisp, then turn and cook for 1–2 minutes more.',
      'Spoon the risotto onto plates, top with the salmon, squeeze over a little lemon and scatter with parsley.',
    ],
    tips: `Keep stirring the risotto so the rice releases its starch for a creamy texture. Don’t rinse risotto rice.
The fresh lemon flavour makes a bright start to a new week.`,
    tags: ['fish', 'Western', 'risotto'],
    source: 'My weekly menu',
  },
  'green-pepper-pork': {
    title: 'Stir-fried Pork with Green Peppers',
    summary: 'A classic appetiser of a dish, on the table fast to kick off the week.',
    ingredients: `250 g pork tenderloin (or lean pork, cut into strips)
2 green peppers (cut into strips)
½ red pepper (cut into strips, optional)
2 cloves garlic (sliced)
2 slices ginger (shredded)
## Marinade
1 tbsp light soy sauce
1 tsp Shaoxing wine
1 tsp cornstarch
1 tsp oil
## Seasoning
1 tbsp light soy sauce
1 tsp oyster sauce
½ tsp sugar
Salt to taste`,
    steps: [
      'Mix the pork with the soy sauce, wine and cornstarch, then stir in the oil to seal. Marinate for 15 minutes. You can marinate it the night before and keep it in the fridge.',
      'Heat oil in a wok and stir-fry the pork on high heat, separating the strips, until it changes colour and is about 80% cooked. Set aside.',
      'Add a little more oil to the wok and fry the garlic and ginger until fragrant. Add the green peppers (and red pepper) and stir-fry on high for 1 minute until just cooked.',
      'Return the pork, add the soy sauce, oyster sauce, sugar and a pinch of salt, and toss on high heat for 30 seconds.',
    ],
    tips: `Don’t overcook the peppers; they should stay crisp.
Save half the green peppers for di san xian on Saturday.`,
    tags: ['pork', 'stir-fry', 'quick'],
    source: 'My weekly menu',
  },
  'pan-fried-chicken-breast': {
    title: 'Pan-fried Chicken Breast',
    summary: 'A light, low-fat day that’s easy on the stomach. Great if you work out.',
    ingredients: `2 chicken breasts
1 tbsp olive oil
1 tsp minced garlic
½ tsp salt
Black pepper to taste
½ tsp paprika (optional)
½ tsp dried herbs (e.g. Italian herbs, optional)
1 tbsp lemon juice`,
    steps: [
      'Pound the chicken with the back of a knife to an even thickness (about 1.5 cm), or slice each breast in half horizontally.',
      'Mix with the salt, black pepper, garlic, paprika, herbs and lemon juice and marinate for at least 15 minutes. You can marinate it the night before and keep it in the fridge.',
      'Heat the oil in a frying pan and cook the chicken on medium heat for 4–5 minutes until golden underneath, then turn and cook for another 4–5 minutes.',
      'Turn off the heat, cover and leave for 3 minutes. It’s done when there’s no pink in the middle.',
      'Rest for 2 minutes, then slice. Serve with mixed-grain rice and the cucumber and wood ear salad.',
    ],
    tips: 'Pound the chicken evenly so the outside doesn’t dry out before the middle is cooked. Resting it covered off the heat keeps it juicy.',
    tags: ['chicken', 'low fat', 'quick'],
    source: 'My weekly menu',
  },
  'steamed-sea-bass': {
    title: 'Steamed Sea Bass',
    summary: 'Light, sweet and rich in omega-3. A gentle break for the taste buds before the weekend.',
    ingredients: `1 sea bass (about 600 g, cleaned by the fishmonger)
6 slices ginger (plus a little shredded ginger)
3 spring onions (shredded)
½ red chilli (shredded, optional)
3 tbsp seasoned soy sauce for fish (or 2 tbsp light soy sauce with 1 tsp sugar and 1 tbsp water)
2 tbsp cooking oil
Salt to taste`,
    steps: [
      'Rinse and dry the fish, make two or three cuts on each side and rub with a little salt. Lay a few slices of ginger on a plate, put the fish on top, and tuck more ginger in the belly and on top.',
      'Once the water is boiling, steam the fish on high heat for 8–10 minutes. It’s done when a chopstick slides easily into the thickest part.',
      'Pour away the steaming liquid, remove the ginger slices, and top with the spring onion, shredded ginger and red chilli.',
      'Heat the 2 tbsp oil until it just starts to smoke, pour it over the spring onion, then pour the soy sauce around the edge of the plate.',
    ],
    tips: `Add about 1 minute of steaming for every extra 100 g of fish.
The steaming liquid tastes fishy, so always pour it away.
The oil must be really hot to bring out the spring onion’s aroma.`,
    tags: ['fish', 'steamed', 'light'],
    source: 'My weekly menu',
  },
  'coke-chicken-wings': {
    title: 'Coca-Cola Chicken Wings',
    summary: 'A happy treat meal and a kids’ favourite. The cola is sweet enough, so no extra sugar needed.',
    ingredients: `10 chicken wings (mid joints)
330 ml cola (1 can)
3 slices ginger
2 spring onions (cut into lengths)
2 tbsp light soy sauce
1 tsp dark soy sauce
2 tbsp Shaoxing wine (1 tbsp for blanching, 1 tbsp for the wok)
White sesame seeds for garnish (optional)`,
    steps: [
      'Rinse the wings and make two cuts on each side so the flavour gets in. Put them in cold water with half the wine, boil for 2 minutes, then rinse and pat dry.',
      'Heat a little oil in a wok and fry the wings on medium heat for 3–4 minutes until golden on both sides.',
      'Add the ginger and spring onion and fry until fragrant, splash in the rest of the wine, then add both soy sauces and toss to colour the wings.',
      'Pour in the whole can of cola, bring to a boil on high, then cover and simmer on medium-low for 15 minutes.',
      'Uncover, turn the heat to high and reduce for 3–5 minutes, turning constantly, until the sauce is thick and coats the wings. Sprinkle with sesame seeds.',
    ],
    tips: `The cola is already sweet, so don’t add sugar.
Watch the last minute or two of reducing closely; the sugar burns easily.`,
    tags: ['chicken', 'with rice', 'kids’ favourite'],
    source: 'My weekly menu',
  },
  'fridge-fried-rice': {
    title: 'Clear-the-Fridge Fried Rice',
    summary: 'Fridge clean-out day: fry up all the leftovers and serve with seaweed egg drop soup.',
    ingredients: `2 bowls day-old rice
2 eggs
1 bowl leftovers (char siu, ham, corn, peas, diced carrot all work)
2 spring onions (chopped)
1 tbsp light soy sauce
Salt to taste
White pepper to taste
2 tbsp cooking oil`,
    steps: [
      'Break up the day-old rice with your hands, beat the eggs, and dice the leftovers.',
      'Heat 1 tbsp oil in a wok, add the egg and scramble until half set. Set aside.',
      'Add another 1 tbsp oil and stir-fry the leftovers on high heat for 1–2 minutes.',
      'Add the rice, pressing it apart with the spatula, and keep tossing for 2–3 minutes until the grains are dry and bouncy.',
      'Return the egg, splash the soy sauce around the edge of the wok, season with salt and white pepper, then toss in the spring onion.',
    ],
    tips: `Day-old rice won’t clump. With freshly cooked rice, spread it out to cool and chill it for an hour or two first.
Clear out the fridge and get ready for next week.`,
    tags: ['fried rice', 'fridge clear-out', 'quick'],
    source: 'My weekly menu',
  },
  'garlic-broccoli': {
    title: 'Garlic Stir-fried Broccoli',
    summary: 'Crisp, bright and full of garlic. A plate of greens in a few minutes.',
    ingredients: `1 head broccoli (cut into florets)
4 cloves garlic (minced)
½ tsp salt
Sugar to taste
1 tbsp cooking oil
2 tbsp water
1 tsp oyster sauce (optional)`,
    steps: [
      'Cut the broccoli into small florets, soak in salted water for 10 minutes, then rinse.',
      'Bring a pot of water to a boil with a little salt and oil, blanch the broccoli for 1 minute and drain.',
      'Heat the oil in a wok and fry half the garlic on low heat until lightly golden.',
      'Add the broccoli and toss on high heat, then add the 2 tbsp water, salt and sugar and stir-fry for 1 minute.',
      'Add the rest of the garlic (and oyster sauce), toss and serve.',
    ],
    tips: `Add the garlic in two goes: fry half first and add the rest at the end for a stronger garlic flavour.
A little oil in the blanching water keeps the broccoli bright green.`,
    tags: ['vegetables', 'quick'],
    source: 'My weekly menu',
  },
  'stir-fried-lettuce': {
    title: 'Stir-fried Lettuce',
    summary: 'Fresh and light to balance richer dishes. A quick toss on high heat and it’s done.',
    ingredients: `1 head lettuce (about 300 g)
3 cloves garlic (smashed and sliced)
½ tsp salt
Sugar to taste
1 tbsp cooking oil
1 tbsp oyster sauce (optional, for lettuce with oyster sauce)`,
    steps: [
      'Tear the lettuce into pieces, wash and drain thoroughly.',
      'Heat the oil in a wok and fry the garlic until fragrant.',
      'Turn the heat to high, add the lettuce and toss quickly for 30–60 seconds until just wilted.',
      'Add the salt and sugar, toss and serve. For lettuce with oyster sauce, drizzle the oyster sauce on top after plating.',
    ],
    tips: 'The lettuce must be well drained and cooked fast on high heat so it doesn’t go watery. Cooked too long, it turns limp.',
    tags: ['vegetables', 'quick'],
    source: 'My weekly menu',
  },
  'cucumber-woodear-salad': {
    title: 'Cucumber and Wood Ear Salad',
    summary: 'Cool and appetising. Great with pan-fried chicken breast.',
    ingredients: `1 cucumber
10 g dried wood ear mushrooms
3 cloves garlic (minced)
1 bird’s eye chilli (sliced, optional)
Coriander to taste (optional)
## Dressing
2 tbsp light soy sauce
1 tbsp black vinegar
1 tsp sugar
1 tsp sesame oil
Chilli oil to taste (optional)`,
    steps: [
      'Soak the wood ear in cold water for 20–30 minutes until it swells, trim off the hard stems and tear into small pieces.',
      'Blanch the wood ear in boiling water for 2 minutes, then rinse in cold water and drain.',
      'Smash the cucumber with the flat of a knife and cut into pieces. Toss with a little salt for 5 minutes, then pour off the liquid.',
      'Mix the dressing with the garlic and chilli, add the cucumber and wood ear and toss well. Top with coriander. Chill for 10 minutes for more flavour.',
    ],
    tips: 'Smash the cucumber instead of slicing it; the rough edges soak up more dressing.',
    tags: ['vegetables', 'cold dish'],
    source: 'My weekly menu',
  },
  'mushroom-bokchoy': {
    title: 'Shanghai Bok Choy with Shiitake in Oyster Sauce',
    summary: 'A cheap and cheerful side. The oyster sauce clings to the mushrooms beautifully.',
    ingredients: `300 g Shanghai bok choy (about 6 heads)
6 shiitake mushrooms (dried and soaked, or fresh)
2 cloves garlic (sliced)
1½ tbsp oyster sauce
1 tsp light soy sauce
½ tsp sugar
1 tbsp cornstarch slurry (1 tsp cornstarch mixed with water)
1 tbsp cooking oil`,
    steps: [
      'Soak the dried mushrooms in warm water for 20 minutes until soft, squeeze dry and slice. Keep the soaking water. Rinse the bok choy and halve any large heads.',
      'Bring a pot of water to a boil with a little salt and oil, blanch the bok choy for 1 minute, then drain and arrange on a plate.',
      'Heat the oil in a wok, fry the garlic until fragrant, then add the mushrooms and fry for 2 minutes.',
      'Add the oyster sauce, soy sauce, sugar and 3 tbsp of the mushroom soaking water. Bring to a boil and stir in the cornstarch slurry.',
      'Pour the mushrooms and sauce over the bok choy.',
    ],
    tips: 'The mushroom soaking water is full of flavour and perfect for the sauce.',
    tags: ['vegetables', 'mushrooms'],
    source: 'My weekly menu',
  },
  'napa-cabbage-broth': {
    title: 'Baby Napa Cabbage in Superior Broth',
    summary: 'Sweet, soothing and good enough to drink the broth.',
    ingredients: `2 heads baby napa cabbage (about 400 g)
1 century egg (diced)
2 slices ham (shredded)
6 cloves garlic
300 ml chicken stock
1 tbsp goji berries (soaked, optional)
Salt to taste
White pepper to taste`,
    steps: [
      'Cut the cabbage into quarters and rinse.',
      'Heat oil in a wok and fry the whole garlic cloves on medium-low heat until golden. Add the century egg and ham and fry until fragrant.',
      'Pour in the stock and bring to a boil. Add the cabbage and cook on medium heat for 5–8 minutes until soft.',
      'Add the goji berries, season with salt and white pepper, and serve with the broth.',
    ],
    tips: 'Fry the garlic until golden for the best flavour; the broth turns slightly milky.',
    tags: ['vegetables', 'soup'],
    source: 'My weekly menu',
  },
  'di-san-xian': {
    title: 'Di San Xian (Potato, Eggplant and Green Pepper)',
    summary: 'Three humble vegetables in a savoury sauce. Great with rice.',
    ingredients: `1 potato (cut into rolling chunks)
1 eggplant (cut into rolling chunks)
1 green pepper (cut into pieces)
3 cloves garlic (minced)
1 spring onion (chopped)
2 tbsp cornstarch (for the eggplant)
4 tbsp cooking oil
## Sauce
1½ tbsp light soy sauce
1 tbsp oyster sauce
1 tsp sugar
1 tsp cornstarch
4 tbsp water`,
    steps: [
      'Mix the sauce and set aside. Toss the eggplant with a little salt and leave for 10 minutes, squeeze out the water, then dust lightly with cornstarch.',
      'Heat 3 tbsp oil in a wok and fry the potato on medium heat for 6–8 minutes until golden and cooked through. Set aside.',
      'Add 1 tbsp more oil and fry the eggplant for 4–5 minutes until soft. Set aside.',
      'Stir-fry the green pepper for 1 minute and set aside.',
      'In the same wok, fry the garlic and spring onion until fragrant, pour in the sauce and cook until thick. Return the potato, eggplant and green pepper and toss on high heat.',
    ],
    tips: `The traditional way is deep-frying. At home, pan-fry instead; dusting the eggplant with cornstarch stops it soaking up all the oil.
Use the half green pepper left over from Monday.`,
    tags: ['vegetables', 'northeastern Chinese', 'with rice'],
    source: 'My weekly menu',
  },
  'seaweed-egg-soup': {
    title: 'Seaweed and Egg Drop Soup',
    summary: 'Simple and light. Perfect with fried rice.',
    ingredients: `1 sheet dried seaweed (about 5 g)
2 eggs
1 tbsp dried shrimp (optional)
1 spring onion (chopped)
600 ml water
Salt to taste
White pepper to taste
Sesame oil to taste
1 tbsp cornstarch slurry (optional, for a silkier soup)`,
    steps: [
      'Bring the water to a boil. If using dried shrimp, simmer them for 3 minutes for flavour. Tear in the seaweed and let it loosen.',
      'Season with salt and white pepper. For a silkier soup, stir in a little cornstarch slurry.',
      'Beat the eggs. Turn the heat to low, stir the soup with chopsticks in one hand and slowly pour in the egg with the other to make ribbons.',
      'Turn off the heat, add a few drops of sesame oil and scatter with spring onion.',
    ],
    tips: 'Pour the egg slowly over low heat while the soup is swirling for thin, pretty ribbons.',
    tags: ['soup', 'quick', 'egg'],
    source: 'My weekly menu',
  },
  'tomato-egg': {
    title: 'Tomato and Egg Stir-fry',
    summary: 'Sweet, tangy and great with rice. Even beginners can’t get this wrong.',
    ingredients: `3 tomatoes
4 eggs
1 spring onion (chopped)
1–2 tsp sugar
½ tsp salt
1 tbsp ketchup (optional)
3 tbsp water
2 tbsp cooking oil`,
    steps: [
      'Cut the tomatoes into wedges. Beat the eggs with a little salt.',
      'Heat 1½ tbsp oil in a wok, pour in the egg and scramble on high heat until about 70% set and still a little runny. Set aside.',
      'Add a little more oil and fry the tomatoes on medium heat for 2–3 minutes until soft and juicy. Add the sugar, salt, ketchup and the 3 tbsp water and cook for 1 minute.',
      'Return the egg and fold gently until it soaks up the tomato juice. Scatter with spring onion.',
    ],
    tips: `Take the egg out before it’s fully set; it finishes cooking when it goes back in and stays silky.
If the tomatoes aren’t very red, ketchup adds colour and flavour.`,
    tags: ['egg', 'quick', 'with rice'],
    source: 'Hong Kong home cooking',
  },
  'steamed-egg-minced-pork': {
    title: 'Steamed Egg with Minced Pork',
    summary: 'As silky as tofu pudding. With rice and a drizzle of soy sauce, it’s pure comfort.',
    ingredients: `3 eggs
270 ml warm water (about 1.5 times the egg)
100 g minced pork
½ tsp salt
1 spring onion (chopped)
1 tbsp light soy sauce (for serving)
1 tsp cooked oil
## Pork marinade
1 tsp light soy sauce
½ tsp cornstarch
1 tbsp water`,
    steps: [
      'Mix the pork with the soy sauce, cornstarch and water, stirring in one direction, then spread it over the bottom of a deep plate.',
      'Beat the eggs with the salt, add about 1.5 times as much warm water and beat again. Strain through a sieve to remove the bubbles and pour over the pork.',
      'Cover the plate with another plate or cling film. Once the water boils, steam on medium-low heat for 10–12 minutes until the egg is set and the pork is cooked.',
      'Drizzle with the soy sauce and cooked oil and scatter with spring onion.',
    ],
    tips: 'Egg to water at 1 : 1.5, warm water, strain out the bubbles and steam gently, and it comes out as silky as tofu pudding.',
    tags: ['egg', 'pork', 'steamed'],
    source: 'Hong Kong home cooking',
  },
  'hk-milk-tea': {
    title: 'Hong Kong Milk Tea',
    summary: 'The cha chaan teng taste: “pulled” tea for smoothness and evaporated milk for richness.',
    ingredients: `20 g black tea leaves (Ceylon; a mix of coarse and fine leaves is even better)
500 ml water
120 ml evaporated milk
Sugar to taste`,
    steps: [
      'Bring the water to a boil, add the tea leaves and simmer on low heat for 8–10 minutes.',
      'Pour the tea through a tea sock or sieve and back into the pot. Repeat this “pulling” 4–5 times for a stronger, smoother tea.',
      'Bring back to a boil, turn off the heat and let it steep for 2 minutes.',
      'Pour about ¼ cup of evaporated milk into each cup, top with the hot tea and sweeten to taste.',
    ],
    tips: `Pulling the tea is the secret to smooth “silk stocking” milk tea.
Use evaporated milk, not fresh milk, for that cha chaan teng richness.
For iced tea, chill the glass so it doesn’t get watery.`,
    tags: ['cha chaan teng', 'drinks'],
    source: 'Hong Kong home cooking',
  },
  'hk-french-toast': {
    title: 'Hong Kong French Toast',
    summary: 'A cha chaan teng classic: peanut butter filling, crisp egg coating, butter and syrup.',
    ingredients: `4 slices sandwich bread (crusts removed)
2 tbsp peanut butter
2 eggs
15 g butter
Condensed milk to taste
Syrup to taste (or maple syrup)
3 tbsp cooking oil`,
    steps: [
      'Spread peanut butter between two slices of bread to make a sandwich. Make two.',
      'Beat the eggs and soak the sandwiches on both sides and all four edges.',
      'Heat the oil in a frying pan and fry on medium heat for 2–3 minutes until golden, then turn and fry for 2 minutes more, making sure the edges are cooked too.',
      'Top with a knob of butter and drizzle with condensed milk or syrup. Eat while hot.',
    ],
    tips: 'Fry slowly on medium heat so the outside doesn’t burn before the middle warms through. Use a bit more oil for crisp edges.',
    tags: ['cha chaan teng', 'breakfast', 'egg'],
    source: 'Hong Kong home cooking',
  },
  'mango-pomelo-sago': {
    title: 'Mango Pomelo Sago',
    summary: 'A classic Hong Kong dessert: rich mango, slightly bitter pomelo and smooth coconut.',
    ingredients: `3 mangoes (2 puréed, 1 diced)
½ grapefruit (or pomelo, segments separated)
40 g sago
200 ml coconut cream
100 ml evaporated milk (or fresh milk)
2 tbsp sugar (adjust to the mango’s sweetness)
Ice water as needed`,
    steps: [
      'Add the sago to plenty of rapidly boiling water and cook on medium heat for 10–12 minutes until only a small white dot remains in the centre. Turn off the heat, cover and leave for 10 minutes until fully clear, then rinse in cold water and drain.',
      'Blend the flesh of two mangoes with the coconut cream, evaporated milk and sugar. Add a little ice water if it’s too thick.',
      'Break the grapefruit into small pieces and dice the third mango.',
      'Stir the sago into the mango purée, pour into bowls and top with the diced mango and grapefruit. Chill for 30 minutes for the best taste.',
    ],
    tips: 'The water must be at a rolling boil before the sago goes in, or it dissolves and sticks. Rinsing in cold water afterwards stops it clumping.',
    tags: ['dessert', 'mango', 'chilled'],
    source: 'Hong Kong home cooking',
  },
  // @@RECIPES
};

export const TEMPLATES_EN = {
  'lazy-week': {
    name: 'Lazy but Tasty Week',
    note: 'Tasty and efficient: warming noodle soups, a rich pasta and a few easy home-style dishes.',
    tips: [
      'One sauce, two meals: if Tuesday’s meat sauce has leftovers, add an egg and cheese on Wednesday for a baked rice.',
      'Prep ahead: weeknights are tiring, so chop the onions and marinate the meat on Sunday and you’ll cook in half the time.',
      'Mix up the textures: serve the congee with pork floss or pickles; add a soft-boiled egg to the udon for a richer broth.',
    ],
    days: {
      0: 'Something different: a fresh lemony dish to start the week right.',
      1: 'A classic comfort combo; the sweetness of the softened onion melts into the broth.',
      2: 'Make a big batch of meat sauce and portion it out. It keeps well and is hard to get wrong.',
      3: 'Keep it light midweek. Set the rice cooker timer and dinner is ready when you get home.',
      4: 'Beef slices, onion and Japanese soy sauce: done in 15 minutes.',
      5: 'Chicken thigh pan-fried until golden and crisp. A little ceremony for the weekend.',
      6: 'Clear out the fridge leftovers; with a bowl of rice it’s a hotpot for one.',
    },
  },
  'balanced-week': {
    name: 'Weekly Dinners (One Main, One Veg)',
    note: 'A main and a vegetable dish every day, with rice; the shopping list merges itself.',
    tips: [
      'On Sunday night, blanch the beef brisket and stew it until half done, then keep it in the fridge; on Tuesday just reheat and season.',
      'Slice and marinate Monday’s pork and Wednesday’s chicken breast the night before so you can cook straight away.',
      'Use half the green pepper for Monday’s stir-fry and save the rest for Saturday’s Di San Xian.',
      'Any tomatoes left from Tuesday can go into a tomato and egg breakfast or a bowl of noodles.',
      'No beef? Swap Tuesday for sweet and sour ribs or a potato chicken stew. No spice? Swap Thursday’s mapo tofu for steamed egg with minced pork.',
    ],
    days: {
      0: 'Clear out the fridge and get ready for next week.',
      1: 'A classic appetiser, on the table fast. Serve with rice.',
      2: 'Stew the brisket a day ahead; it tastes even better the next day. Serve with rice or noodles.',
      3: 'A light, healthy day to give your stomach a break. Serve with mixed-grain rice or quinoa.',
      4: 'Cheap, tasty and great with rice, with plenty of plant protein.',
      5: 'Light and fresh, a little break for the taste buds before the weekend.',
      6: 'A happy treat day the kids love. Everyone deserves one now and then.',
    },
  },
  // @@TEMPLATES
};
