/* Peckish's larder: what is in a written ingredient line. It reads "1/2 cup cooked rice", "30g feta" or "Lettuce and tomato" and says
   which food it is and how many grams. The app adjusts amounts with it (fit.js), the collection is built with it (manage/meal.mjs).
   Per 100 g: kcal, protein, fat, total carbs, fiber. Values follow USDA SR Legacy where the food is in it, labels otherwise.
   One food per line: id | kind | kcal P F C fiber | grams per unit (d = when no amount is written) | words. The first match wins,
   so narrow names stand above wide ones, and dishes named after a food above that food. "z" foods (salt, herbs in pinches,
   sweetener) count as nothing. */
globalThis.Larder = (() => {
const TABLE = `
hotchoclight | choc     | 330 18 7 50 12      | sachet 11 pc 11 tbsp 8              | domo|(?:light|low-calorie) hot choc|hot chocolate|(?<!like )zero treat
lasagnasheet | pasta    | 350 12 1.5 71 3     | pc 18 sheet 18                      | lasagna sheets?
kabsa        | rice     | 150 9 4 19 .8       | cup 180 pc 200                      | kabsa|maqlouba|sayadieh|biryani|stroganoff|butter chicken|chicken curry|chicken burghol|lasagna|macaroni bi laban
mjaddara     | beans    | 150 6 3.6 24 5      | cup 200 d 200                       | mjaddara
proteinbar   | bar      | 370 33 12 35 8      | pc 55                               | protein (?:bar|ball)|b-fit bar|kids bites|bites of delight
proteinpuff  | puffs    | 420 40 14 34 4      | bag 30 pc 30 cup 25 d 30            | protein puffs?|pro heroes|protein gummies
chocprotein  | choc     | 540 10 38 45 6      | tbsp 16 tsp 5 pc 10                 | protein hazelnut chocolate spread
proteinpowder| shake    | 385 77 5 9 1        | scoop 30 tbsp 8 cup 90 pc 30        | protein powder|whey|collagen|protein shake|protein ocean
eggwhite     | egg      | 52 10.9 .2 .7 0     | pc 33 cup 243 tbsp 15               | egg whites?
egg          | egg      | 143 12.6 9.5 .7 0   | pc 50 cup 240                       | eggs?\\b(?! ?plant| noodle)
chickenliver | chicken  | 167 24.5 6.5 .9 0   | pc 40 cup 140                       | chicken liver|cooked liver|\\bliver
chickenbroth | soup     | 12 1 .4 1 0         | cup 240 l 1000 tbsp 15 pc 5 cube 5  | broth|stock\\b|bouillon
soupveg      | soup     | 40 1.8 1 6.5 1.6    | cup 245 pc 245                      | (?:onion|vegetable|tomato|pumpkin|cauliflower|broccoli|mushroom) soup
souplentil   | soup     | 75 4.2 1.6 11.5 2.8 | cup 245 pc 245                      | (?:lentil|lentil pasta|vermicelli|noodle) soup|soup|makhlouta|aadas bi hamod
escalope     | chicken  | 215 24 8 11.5 .6    | pc 120 cup 140 d 120                | escalope|chicken strips|chicken bites|nuggets
shawarma     | meat     | 190 26 8.5 2 .3     | pc 120 cup 140 d 120                | chicken shawarma|shawarma chicken|shawarma\\b(?! spice)
thigh        | chicken  | 179 24.8 8.2 0 0    | pc 90 cup 140 d 120                 | chicken thighs?
rawchicken   | chicken  | 120 22.5 2.6 0 0    | pc 170 cup 140 d 150                | (?:raw|uncooked)[a-z -]*chicken|kilo chicken|(?<!cooked )chicken fajita(?! ?spice)$
chicken      | chicken  | 163 30.5 3.7 .3 0   | pc 120 cup 140 slice 20 d 120 tbsp 9| chicken(?! ?(?:spice|season|marinade))|taouk(?! spice)
turkey       | meat     | 105 19 2 2.5 0      | slice 22 pc 22 cup 135 d 60         | turkey|ham\\b|deli\\b
soujouk      | meat     | 250 20 18 2 0       | pc 20 cup 120 d 80                  | soujouk|sausage|makanek
kafta        | meat     | 205 23 11.5 2 .4    | pc 60 cup 130 d 120                 | kafta|kofta
patty        | burger   | 205 25 11.5 0 0     | pc 100 d 100                        | patt(?:y|ies)|beef burgers?|burger meat
meatballs    | meat     | 180 23 8 3 .3       | pc 25 d 120 cup 140                 | meatballs?|daoud basha(?! tomato)
steak        | meat     | 183 29 6.5 0 0      | pc 120 slice 25 cup 140 d 120       | steak|veal|roast ?beef|bresaola
lamb         | meat     | 206 28 9.5 0 0      | pc 100 cup 140 d 120                | lamb
rawmince     | meat     | 145 21 6.2 0 0      | cup 220 d 150 pc 100                | raw (?:extra[- ]?lean |lean |very lean )?(?:minced|ground) (?:beef|meat)|raw lower-fat kafta|raw beef
beefbacon    | meat     | 250 26 16 1 0       | slice 12 pc 12 d 24                 | bacon|pepperoni|salami
mince        | meat     | 172 26 7 0 0        | cup 130 tbsp 9 d 120 pc 100         | (?:minced|ground|lean|cooked|grilled|smashed|stew)?[a-z -]*(?:beef|\\bmeat\\b)(?! broth)
shrimp       | shrimp   | 88 19.5 .6 .4 0     | pc 9 cup 145 d 120                  | shrimps?|prawns?
smokedsalmon | fish     | 117 18.3 4.3 0 0    | slice 20 pc 20 d 60                 | smoked salmon
salmon       | fish     | 206 22 12.4 0 0     | pc 130 cup 140 d 120                | salmon|sashimi
tunafresh    | fish     | 120 26 .8 0 0       | pc 130 d 120                        | (?:fresh|raw|seared) tuna
tuna         | fish     | 112 24.5 1.3 0 0    | can 105 pc 120 cup 145 d 120 tbsp 10| tuna
crab         | shrimp   | 95 7.6 .5 15 .5     | pc 17 d 60 cup 120                  | crab
fish         | fish     | 112 23 1.5 0 0      | pc 130 d 130 cup 140                | fish|tilapia|cod\\b|sea ?bass
tofu         | bowl     | 144 15.5 8.7 3 1.5  | cup 250 d 120                       | tofu
milkpowder   | milk     | 355 36 1 51 0       | tbsp 8                              | milk powder|powdered milk
choccondensed| milk     | 200 6 4 34 0        | tbsp 20                             | condensed milk|dulce
almondmilk   | milk     | 17 .5 1.2 1.1 .2    | cup 240 tbsp 15 ml 1 d 60           | (?:almond|oat|soy|rice|vegan|unsweetened)[a-z -]*milk
coconutmilk  | coconut  | 60 .8 5.5 1.8 0     | cup 235 tbsp 15 can 400             | coconut milk
coconutcream | coconut  | 300 3 31 6 1.5      | cup 240 tbsp 15                     | coconut cream|cream of coconut
skimmilk     | milk     | 37 3.4 .4 5 0       | cup 245 tbsp 15 ml 1 d 60           | (?:skim|skimmed|non-?fat|fat-free|0%)[a-z -]*milk
fullmilk     | milk     | 61 3.2 3.3 4.8 0    | cup 245 tbsp 15                     | (?:full-fat|whole|regular) milk
milk         | milk     | 47 3.4 1.7 4.9 0    | cup 245 tbsp 15 splash 20 d 60      | milk(?! ?choc)
fruityog     | bowl     | 85 8 1.2 11 .3      | pc 150 cup 245 container 150 tbsp 16| (?:strawberry|fruit|flavou?red|vanilla)[a-z -]*(?:yog|laban)
fullgreek    | bowl     | 97 9 5 4 0          | pc 150 cup 245 container 150 tbsp 16| full-fat[a-z -]*greek yog
greek        | bowl     | 66 9.6 1.4 3.9 0    | pc 150 cup 245 container 150 tbsp 16 d 60 | greek yogh?urts?|skyr|protein yog
labansauce   | bowl     | 60 3.5 3 5 .2       | cup 245 tbsp 15 d 45                | laban sauce|yogh?urt sauce|garlic yogh?urt
labneh       | bowl     | 150 8 11 5 0        | tbsp 17 cup 250 d 45 pc 45          | labneh
laban        | bowl     | 61 4 2.8 4.8 0      | cup 245 tbsp 16 pc 150 container 150 d 60 | laban|yogh?urt|ayran
kishek       | bowl     | 350 18 9 50 4       | tbsp 9 cup 120                      | kishek
cottage      | cheese   | 84 11.2 2.8 4 0     | cup 220 tbsp 15 d 60                | cottage|areeshe|ricotta
shanklish    | cheese   | 265 25 17 3 0       | pc 80 tbsp 12 d 40                  | shanklish
lightcream   | cheese   | 175 8 13.5 5.5 0    | tbsp 16 tsp 6 d 20                  | (?:light|low-fat|reduced[- ]fat|sylphide)[a-z -]*(?:cream cheese|light cheese|philadelphia)|sylphide|laughing cow
creamcheese  | cheese   | 330 6.2 32 5 0      | tbsp 15 tsp 5 d 20                  | cream cheese|philadelphia|mascarpone
lighthalloumi| cheese   | 240 24 15 2.2 0     | slice 25 pc 25 d 45                 | light halloumi|low-fat halloumi
halloumi     | cheese   | 300 22 23 2 0       | slice 25 pc 25 cup 120 d 45         | halloumi
lightmozz    | cheese   | 190 26 8.5 2.5 0    | tbsp 7 slice 20 cup 113 d 30 pc 25  | light (?:shredded )?(?:mozzarella|akkawi|cheese|kashkaval)|low-fat (?:mozzarella|cheese|akkawi)
freshmozz    | cheese   | 250 18 19 2 0       | pc 25 slice 25 d 45 tbsp 12         | fresh mozzarella|mini mozzarella|bocconcini|burrata
mozzarella   | cheese   | 285 22 21 2.4 0     | tbsp 7 slice 22 cup 113 d 30 pc 25  | mozzarella
feta         | cheese   | 262 14.5 21.5 3.5 0 | tbsp 10 cup 150 pc 30 slice 30 d 30 | feta|bulgarian
akkawi       | cheese   | 285 20 21.5 2 0     | slice 30 pc 30 cup 113 tbsp 8 d 40  | akkawi|double cr[eè]me|majdoule
kashkawan    | cheese   | 375 25 30 1.2 0     | slice 22 pc 22 tbsp 7 cup 113 d 25  | kashkawan|kashkaval|edam\\b|gouda
parmesan     | cheese   | 400 34 27 5 0       | tbsp 6 tsp 2 cup 100 slice 10 d 10  | parmesan|parmigiano|pecorino|grana
goatcheese   | cheese   | 264 18 21 1 0       | tbsp 15 slice 20 pc 30 d 25         | goat cheese|brie|camembert|blue cheese
emmental     | cheese   | 390 26 31 1.6 0     | slice 22 pc 22 tbsp 7 cup 113 d 25  | emmental|swiss cheese|comte|gruy|cheddar|american cheese|mexican blend
cheese       | cheese   | 330 23 26 2 0       | slice 22 pc 22 tbsp 7 cup 113 d 25  | cheese
sourcream    | milk     | 190 2.6 18.5 4.6 0  | tbsp 14 tsp 5 cup 230 d 20          | sour cream|cr[eè]me fra[iî]che
lightcookcream| milk    | 115 3 9 5 0         | tbsp 15 ml 1 cup 240                | light (?:cooking )?cream|low-fat cream
cookcream    | milk     | 195 2.8 19 4 0      | tbsp 15 ml 1 cup 240 d 30           | cooking cream|fresh cream|heavy cream|whipping cream|thick cream|^cream$
whipped      | milk     | 257 3.2 22 12.5 0   | tbsp 4 cup 60 d 10                  | whipped cream
ashta        | milk     | 230 6 17 13 0       | tbsp 18 d 40                        | ashta
butter       | butter   | 717 .9 81 .1 0      | tbsp 14 tsp 4.7 cube 5 d 5          | butter(?! lettuce| chicken)(?<!nut butter|peanut butter|almond butter)|ghee
hummus       | hummus   | 210 7 14 15.5 5     | tbsp 16 cup 240 d 40                | hummus
mtabbal      | hummus   | 125 3 9.5 8 3.5     | tbsp 16 cup 240 d 40                | mtabbal|baba|moutabal
muhammara    | hummus   | 300 5 22 21 4       | tbsp 16 d 30                        | muhammara
tarator      | hummus   | 230 6.5 20 8 3      | tbsp 16 cup 240 d 30                | tarator|tahini sauce
guacamole    | avocado  | 150 1.8 13.5 8 6    | tbsp 15 cup 230 d 40                | guacamole
avocado      | avocado  | 160 2 14.7 8.5 6.7  | pc 150 cup 150 tbsp 15 slice 12 d 40| avocado(?! oil)
sushirice    | rice     | 150 2.7 .3 33 .4    | cup 170 tbsp 11 pc 25               | sushi rice|sushi pieces|sushi(?! ginger)
uncookedrice | rice     | 360 7 .7 79 1.3     | cup 190 tbsp 12 coffeecup 80        | (?:uncooked|raw|dry) rice|coffee cup of rice
ricepaper    | wrap     | 335 5 .5 78 1.5     | pc 10 sheet 10                      | rice paper
ricecakechoc | cracker  | 480 6.5 20 68 3     | pc 17                               | chocolate[a-z -]*rice cakes?
ricecake     | cracker  | 385 8 3 81 3.5      | pc 9 bag 28 d 9                     | rice cakes?|corn cakes?|galettes?|rice pops|puffed rice
ricenoodle   | noodles  | 110 2 .3 24.5 1     | cup 175 packet 200 d 120            | rice noodles?|vermicelli|pad thai noodles?|glass noodles?
noodles      | noodles  | 138 4.5 2 25.2 1.2  | cup 160 packet 85 d 130             | noodles?|ramen|soba|udon
ricevinegar  | z        | 20 0 0 1 0          | tbsp 15 tsp 5                       | (?:rice|white|apple cider|red wine|regular)? ?vinegar(?!ette)(?<!balsamic vinegar)
rice         | rice     | 130 2.7 .4 28 .6    | cup 160 tbsp 10 d 100 pc 100        | \\brice\\b(?! ?(?:vinegar|cake|paper|noodle|pop))|risotto
pastadry     | pasta    | 360 13 1.5 73 3     | cup 95 coffeecup 75                 | (?:dry|uncooked|raw) (?:pasta|orzo|spaghetti|macaroni)
gnocchi      | pasta    | 145 3.4 .6 31.5 1.8 | cup 150 d 130                       | gnocchi
pasta        | pasta    | 158 5.8 .9 30.9 1.9 | cup 140 d 130 tbsp 10               | pasta(?! sauce| water| or pizza sauce)|spaghetti|penne|orzo|macaroni|fusilli|linguin|fettuc|tagliat
couscous     | grain    | 112 3.8 .2 23.2 1.4 | cup 157 d 120                       | couscous|moghrabieh
quinoa       | grain    | 120 4.4 1.9 21.3 2.8| cup 185 tbsp 11 d 100               | quinoa
tabbouleh    | salad    | 95 2 6 9.5 2.5      | cup 160 tbsp 10 d 120               | tabb?ouleh
bulgur       | grain    | 83 3.1 .3 18.6 4.5  | cup 182 tbsp 11 d 100               | bulgur|burghol
freekeh      | grain    | 125 5 1 25 4.5      | cup 170 d 120                       | freekeh|barley|hreeseh
chips        | chips    | 470 6 18 70 4.5     | bag 25 d 20 pc 2 cup 25             | chips(?! cook)(?<!chocolate chips)|snips|drayke|crisps|pretzels|potato sticks|thyme crackers
fries        | potato   | 135 2.4 3.5 23.5 2.4| cup 130 pc 10 d 120                 | (?<!lemon |lime )wedges|fries|air-fried potato
sweetpotato  | potato   | 88 1.7 .2 20.5 3    | pc 130 cup 150 d 130                | sweet potato(?:es)?
rawpotato    | potato   | 77 2.1 .1 17.5 2.1  | pc 170 cup 150                      | raw potato(?:es)?
potato       | potato   | 88 2 .2 20 1.9      | pc 130 cup 155 d 130                | potato(?:es)?|souffle
coconutwrap  | wrap     | 480 5 35 38 20      | pc 14                               | coconut (?:tortilla )?wrap
lightwrap    | wrap     | 235 9 4 42 9        | pc 45 d 45                          | belicious|al forno|low-carb (?:wrap|tortilla)|protein (?:wrap|tortilla)
tortilla     | wrap     | 305 8.2 7.5 50 3.5  | pc 42 d 42                          | tortillas?|\\bwraps?\\b
tacoshell    | taco     | 470 6.8 22 63 7     | pc 12.5                             | taco shells?
bun          | burger   | 275 9.8 4 49.5 2.6  | pc 58 d 58                          | buns?\\b|english muffin
croutons     | bread    | 420 11.5 9 72 5     | tbsp 3 cup 30 d 12                  | croutons?
toastdry     | cracker  | 395 12 4 77 5.5     | pc 6 slice 6 d 12                   | crunchy(?: mini)? toast|crackers?|cracotte|rusk|ka'?ak|melba|breadcrumbs?|breadsticks?|baked pita
painmie      | bread    | 255 8.8 3.4 47 4    | pc 28 slice 28 d 56                 | pain de mie|toast\\b(?!ed)
sourdough    | bread    | 250 9.5 1.5 49 2.6  | pc 45 slice 45 d 45                 | sourdough
ketobread    | bread    | 200 15 9 14 9       | pc 60 slice 30 loaf 60              | keto bread
bread        | bread    | 265 9 2 52.5 3      | pc 42 slice 32 cup 40 loaf 60 d 42  | bread|pita|baguette|markouk|tannour|saj\\b|bagel|cia?batta|man2oush|brioche|dough|aajin
oatflour     | oats     | 385 14 7.5 66 9     | cup 95 tbsp 7                       | oat flour
flour        | bread    | 364 10.3 1 76.3 2.7 | cup 125 tbsp 8 tsp 2.6              | flour(?!ed)
cornstarch   | z        | 375 .3 .1 90 .9     | tbsp 8 tsp 2.7                      | corn ?starch|corn ?flour
granola      | oats     | 430 11 16 58 8      | tbsp 8 cup 100 d 20                 | granola|muesli
oats         | oats     | 379 13.2 6.5 67.7 10| cup 80 tbsp 6 d 40                  | oats?\\b|oatmeal|porridge
weetabix     | oats     | 365 11.5 2.5 74 10  | pc 19 cup 40                        | weetabix|bran flakes|cereal|cornflakes
popcorn      | popcorn  | 400 12 6 76 14      | cup 8 bag 30 d 16                   | popcorn
babycorn     | corn     | 26 2.5 .3 5 2.5     | pc 13 cup 130 d 40                  | baby corn
corncob      | corn     | 92 3.4 1.4 20 2.6   | pc 100                              | corn cobs?|corn on the cob
corn         | corn     | 78 2.7 1.3 16 2     | tbsp 10 cup 150 can 200 d 30        | (?:sweet)?corn\\b|corn kernels
edamame      | beans    | 121 11.9 5.2 8.9 5.2| cup 155 tbsp 10 d 50                | edamame
chickpeas    | beans    | 139 7.1 2.7 22.5 6.4| cup 160 tbsp 10 can 240 d 60        | chickpeas?|arnous|garbanzo|fatteh
lentils      | beans    | 116 9 .4 20 7.9     | cup 198 tbsp 12 d 80                | lentils?
lupini       | beans    | 119 15.6 2.9 9.9 2.8| cup 166 d 80                        | lupini?
foul         | beans    | 100 7 .6 17.5 5.5   | cup 200 tbsp 13 can 240 d 120       | \\bfoul\\b|fava
beans        | beans    | 124 8.4 .6 22 7.2   | cup 175 tbsp 11 can 240 d 60        | (?:black|red|kidney|white|pinto|mexican)? ?(?:or red )?beans?\\b(?<!green beans?|cocoa beans?)
peascarrots  | beans    | 55 3.2 .4 10.5 3.8  | bag 450 cup 145                     | peas and carrots
peas         | beans    | 80 5.3 .3 14.5 5    | cup 145 tbsp 10 d 40                | \\bpeas\\b(?<!snap peas)
stewveg      | soup     | 85 4.5 3.5 9 2.4    | cup 240 pc 240                      | (?:stew|loubieh|fasoulia|okra|mloukhieh|bamieh)
stuffedveg   | soup     | 115 5 4 15 2.2      | pc 75 cup 200                       | stuffed (?:zucchini|cabbage|eggplants?|mini)|mini stuffed
vineleaves   | leaves   | 140 4 6 17 3        | pc 20 cup 160                       | vine leaves|warak
kebbeh       | meat     | 210 13 11 15 2.6    | pc 60 cup 160                       | kebbeh|kibbeh
labanimmo    | soup     | 120 11 6 5 .2       | cup 240                             | laban immo|shish barak
artichoke    | leaves   | 45 2.9 .3 9.5 5     | pc 60 cup 160 d 60                  | artichokes?
palmhearts   | leaves   | 28 2.5 .6 4.6 2.4   | pc 33 cup 146 d 50                  | hearts of palm|palm hearts?
sundried     | tomato   | 213 5 14 23 5.8     | pc 3 tbsp 7 cup 110 d 10            | sun-?dried tomato(?:es)?
tomatopaste  | tomato   | 82 4.3 .5 18.9 4.1  | tbsp 16 tsp 5.3 d 16                | tomato paste|red pepper paste|pepper paste|harissa
tomatojuice  | tomato   | 18 .9 .3 3.7 .5     | cup 243 tbsp 15                     | tomato juice
tomatosauce  | tomato   | 42 1.5 1 7.6 1.7    | tbsp 15.5 cup 245 d 40              | (?:tomato|pizza|marinara|pasta|red|arrabb?iata)[a-z -]*sauce|passata|marinara|crushed tomato(?:es)?|chopped tomato(?:es)? can|tomato puree
cherrytomato | tomato   | 18 .9 .2 3.9 1.2    | pc 15 cup 149 d 75 tbsp 12          | cherry tomato(?:es)?
tomato       | tomato   | 18 .9 .2 3.9 1.2    | pc 120 cup 180 slice 20 d 60 tbsp 12| tomato(?:es)?
pickles      | cucumber | 14 .5 .3 2.6 1      | pc 35 tbsp 10 cup 150 slice 6 d 30  | pickled? ?(?:cucumber)?s?\\b(?! ?(?:juice|ginger|green))|gherkins?|relish
picklejuice  | z        | 4 0 0 1 0           | tbsp 15 tsp 5                       | pickle juice
cucumber     | cucumber | 15 .7 .1 3.4 .6     | pc 110 cup 110 slice 7 d 60 tbsp 9  | cucumbers?
cauliflower  | broccoli | 25 1.9 .3 5 2       | head 575 cup 107 d 100              | cauliflower
broccoli     | broccoli | 34 2.8 .4 6.6 2.7   | head 400 cup 90 pc 15 d 90          | broccoli
asparagus    | leaves   | 20 2.2 .1 3.9 2.1   | pc 16 cup 134 d 80                  | asparagus
greenbeans   | beans    | 31 1.8 .2 7 2.7     | cup 110 d 90                        | green beans?|snap peas
eggplant     | eggplant | 30 1 .2 7 3         | pc 300 cup 90 slice 25 d 120        | eggplants?|aubergine
zucchini     | cucumber | 17 1.2 .3 3.1 1     | pc 160 cup 124 d 100                | zucchinis?|courgette|squash
pumpkin      | pumpkin  | 26 1 .1 6.5 1       | cup 200 d 120                       | pumpkin(?! seed)
mushroom     | mushroom | 22 3.1 .3 3.3 1     | cup 75 pc 15 can 160 d 60           | mushrooms?|shiitake
truffle      | mushroom | 200 3 18 6 2        | tbsp 15 tsp 5 d 5                   | truffle
bellpepper   | pepper   | 27 1 .3 6 2.1       | pc 130 cup 140 slice 10 d 60 tbsp 9 | (?:bell|sweet|capsicum|coloured|colored)[a-z -]*peppers?|roasted (?:red )?peppers?|(?:red|green|yellow|orange) peppers?
jalapeno     | chilli   | 29 .9 .4 6.5 2.8    | pc 14 slice 3 tbsp 7 d 5            | jalape[nñ]os?|(?:fresh|green|red) chil(?:l)?i(?:es)?\\b
greenonion   | onion    | 32 1.8 .2 7.3 2.6   | pc 15 tbsp 6 cup 100 d 10           | (?:green|spring) onions?|scallions?|chives
onionpowder  | z        | 0 0 0 0 0           | tsp 0                               | (?:onion|garlic)(?: and (?:garlic|onion))? powder|garlic salt
onion        | onion    | 40 1.1 .1 9.3 1.7   | pc 110 cup 150 tbsp 10 slice 10 d 30| onions?|shallots?
garlicpaste  | garlic   | 149 6.4 .5 33 2     | clove 3 tbsp 9 tsp 3 pc 3 d 3       | garlic(?! (?:mayo|sauce|powder|salt))
ginger       | ginger   | 60 1.2 .6 14 1.8    | tsp 2 tbsp 6 pc 6 d 2               | ginger(?!bread)
beet         | beet     | 44 1.7 .2 10 2      | pc 80 cup 136 slice 10 d 60         | beet(?:root|s)?s?
carrot       | carrot   | 41 .9 .2 9.6 2.8    | pc 60 cup 110 tbsp 7 d 40           | carrots?
radish       | leaves   | 16 .7 .1 3.4 1.6    | pc 8 cup 116 d 20                   | radish(?:es)?
celery       | leaves   | 14 .7 .2 3 1.6      | pc 40 rib 40 stalk 40 cup 100 d 40  | celery
cabbage      | leaves   | 26 1.3 .1 6 2.4     | cup 80 pc 25 leaf 25 bag 250 d 50   | cabbage|coleslaw mix|slaw
coleslaw     | leaves   | 110 1.2 8.5 8 1.8   | cup 120 tbsp 10 d 60                | coleslaw
spinach      | leaves   | 24 2.9 .4 3.7 2.3   | cup 30 bag 400 pc 5 d 40            | spinach|swiss chard|chard
kale         | leaves   | 35 2.9 1.5 4.4 4.1  | cup 25 pc 20 leaf 20 d 25           | kale
rocca        | leaves   | 25 2.6 .7 3.7 1.6   | cup 20 pc 2 leaf 2 bunch 60 d 20    | rocca|rocket|arugula
fattoush     | salad    | 45 1.2 1.6 6.6 1.8  | cup 130 pc 200 plate 220 d 200      | fattoush
lettuce      | leaves   | 15 1.2 .2 3 1.6     | cup 40 pc 12 leaf 12 head 350 bag 150 d 40 | lettuce|iceberg|romaine|mixed greens|greens|leafy|green leaves|baby leaves
sidesalad    | salad    | 24 1.2 .3 5 1.8     | cup 70 pc 150 plate 200 d 150       | (?<!fruit )salad
vegetables   | leaves   | 30 1.6 .3 6.2 2.2   | cup 110 pc 100 d 100 bag 400        | veg(?:etable|gie)s?
nori         | leaves   | 300 40 3 40 30      | pc 2.6 sheet 2.6 tbsp 1 d 2         | nori|seaweed
olives       | olive    | 135 1 13 5 2.8      | pc 3.6 tbsp 9 cup 135 d 12          | olives?(?! oil)
capers       | olive    | 23 2.4 .9 4.9 3.2   | tbsp 9 tsp 3 d 5                    | capers?
parsley      | leaves   | 36 3 .8 6.3 3.3     | cup 40 tbsp 4 bunch 60 tsp 1 d 5    | parsley|cilantro|coriander(?! (?:powder|seed))|\\bmint\\b|dill|basil(?! season)|fresh (?:herbs|thyme)|herbs|fennel|thyme leaves|wild thyme
lemonjuice   | lemon    | 24 .4 .2 7 .3       | tbsp 15 tsp 5 pc 40 cup 240 slice 5 wedge 8 d 10 | (?:lemon|lime)s?
orangejuice  | orange   | 45 .7 .2 10.4 .2    | tbsp 15 cup 248 pc 80               | orange juice|juice of \\d* ?(?:medium |large )?orange
banana       | banana   | 89 1.1 .3 22.8 2.6  | pc 110 cup 150 slice 6 d 60         | bananas?
strawberry   | berries  | 33 .7 .3 7.8 2      | pc 14 cup 150 handful 70 bag 400 d 60 tbsp 10 | strawberr(?:y|ies)(?! jam)
blueberry    | berries  | 57 .7 .3 14.5 2.4   | cup 148 pc 1.5 handful 50 tbsp 9 d 40 | blueberr(?:y|ies)(?! jam)
raspberry    | berries  | 52 1.2 .7 11.9 6.5  | cup 123 pc 4 handful 50 tbsp 8 d 40 | raspberr(?:y|ies)(?! jam)
cranberry    | berries  | 308 .2 1.1 82.8 5.3 | tbsp 8 cup 120 d 10                 | cranberr(?:y|ies)|raisins?
berries      | berries  | 45 .8 .4 10.8 3.2   | cup 140 handful 60 tbsp 9 pc 5 d 50 | berr(?:y|ies)(?! jam)
mango        | mango    | 60 .8 .4 15 1.6     | pc 200 cup 165 cube 10 tbsp 10 d 80 | mango(?:es)?
pineapple    | pineapple| 50 .5 .1 13.1 1.4   | slice 80 cup 165 pc 80 d 80         | pineapple
peach        | peach    | 40 .9 .3 9.7 1.5    | pc 150 cup 154 slice 20 d 100       | peach(?:es)?|apricots?|nectarine
apple        | apple    | 52 .3 .2 13.8 2.4   | pc 170 cup 125 slice 15 d 90        | apples?(?! cider)
kiwi         | kiwi     | 61 1.1 .5 14.7 3    | pc 70 slice 10 d 70                 | kiwis?
papaya       | mango    | 43 .5 .3 10.8 1.7   | cup 145 pc 300 d 140                | papaya|melon(?<!watermelon)
watermelon   | melon    | 30 .6 .2 7.6 .4     | cup 152 slice 280 d 150             | watermelon
cherries     | cherries | 63 1.1 .2 16 2.1    | cup 138 pc 8 d 60                   | cherr(?:y|ies)
pomegranate  | pome     | 83 1.7 1.2 18.7 4   | tbsp 11 cup 174 d 20 handful 40     | pomegranate(?! molasses)(?: seeds)?
dates        | dates    | 279 2.1 .3 75 7     | pc 15 d 15                          | (?:medjool )?dates?\\b
fruit        | apple    | 50 .7 .3 12.5 2.2   | pc 130 cup 150 d 100                | fruits?
mapledry     | honey    | 260 0 .1 67 0       | tbsp 20 tsp 7                       | maple
syrupfree    | z        | 10 0 0 3 0          | tbsp 15 tsp 5 pump 8 d 10           | (?:sugar-free|zero|low-calorie|light)[a-z -]*syrup
sweetchili   | chilli   | 200 .4 .3 49 .6     | tbsp 18 tsp 6                       | sweet chil(?:l)?i
sweetener    | z        | 0 0 0 0 0           | pc 0                                | sweetener|stevia|canderel(?! bar| no| white)|splenda|erythritol|monk fruit
honey        | honey    | 304 .3 0 82.4 .2    | tbsp 21 tsp 7 drizzle 5 d 5         | honey(?! mustard)
sugar        | honey    | 387 0 0 100 0       | tbsp 12.5 tsp 4 cube 4              | (?<!reduced-)sugar(?!-free| snap)(?<!no-added-sugar|no added sugar)(?! ketchup)
pomfree      | pome     | 180 .2 0 45 0       | tbsp 19 tsp 6.3 d 6                 | (?:no-added-sugar|sugar-free|natural) pomegranate molasses
pommolasses  | pome     | 280 .2 0 70 .2      | tbsp 20 tsp 6.7 d 6                 | molasses
jamfree      | berries  | 120 .5 .1 34 1.5    | tbsp 18 tsp 6                       | (?:sugar-free|no-added-sugar|reduced-sugar|light|diet)[a-z -]*jam
jam          | berries  | 270 .4 .1 67 1.1    | tbsp 20 tsp 7                       | jams?\\b
tahini       | sesame   | 595 17 53.8 21.2 9.3| tbsp 15 tsp 5                       | tahini
peanutbutter | peanut   | 590 23 50 21 6      | tbsp 16 tsp 5.3                     | peanut butter|(?:almond|hazelnut|nut|cashew|pistachio)[a-z -]*butter
chocspreadlt | choc     | 480 7 34 46 6       | tbsp 16 tsp 5.3                     | (?:sugar-free|light|no-added-sugar)[a-z -]*(?:chocolate|hazelnut)[a-z -]*spread
nutella      | choc     | 539 5.4 30 60 5     | tbsp 18 tsp 6                       | (?:chocolate|hazelnut) spread|nutella
almonds      | nuts     | 579 21.2 49.9 21.6 12.5 | pc 1.2 tbsp 9 cup 140 handful 25 d 10 | almonds?
walnuts      | nuts     | 654 15.2 65.2 13.7 6.7  | pc 4 tbsp 7.5 cup 110 half 2 d 10   | walnuts?|pecans?
cashews      | nuts     | 555 18 44 30 3.3        | pc 1.6 tbsp 9 cup 135 d 10          | cashews?
nuts         | nuts     | 600 20 51 20 9          | pc 1.2 tbsp 8.5 cup 135 handful 28 d 10 | pistachios?|hazelnuts?|peanuts?|\\bnuts?\\b
sesame       | sesame   | 573 17.7 49.7 23.5 11.8 | tbsp 9 tsp 3 d 2 pinch 1            | sesame seeds?|black seeds?|toasted sesame(?! oil)|black and white sesame
chia         | seeds    | 486 16.5 30.7 42 34     | tbsp 12 tsp 4 d 5                   | chia
seeds        | seeds    | 565 28 49 13 6.5        | tbsp 9 tsp 3 d 9                    | (?:pumpkin|sunflower|flax|mixed)? ?seeds?
shredcoconut | coconut  | 660 7 64 24 16          | tbsp 5 tsp 1.7 cup 80 d 5           | coconut(?! oil| milk| cream| amino)
cookingspray | z        | 5 0 .5 0 0          | pc 1 d 1                            | cooking spray|oil spray|spray
cocoa        | choc     | 240 20 13 57 34     | tbsp 5.4 tsp 1.8                    | cocoa powder|cacao powder|cocoa(?! nib)
darkchoc     | choc     | 560 7 38 50 9       | square 9 pc 10 cube 5 tbsp 11 cup 170 d 10 bar 30 | lindt|(?:dark|melted|sugar-free|chopped|equia)[a-z -]*chocolate|chocolate chips?|cocoa nibs?|chocolate
choccandy    | choc     | 540 6 32 57 3       | pc 11 square 10 bar 30              | lindor|cote d'or|mignonnette|canderel|santiveri|white chocolate|dessert
cookie       | cookie   | 450 7 17 66 4       | pc 14 d 14                          | biscuits?|cookies?|lotus|digestive
icecream     | bowl     | 170 4 6 25 .5       | pc 70 cup 130 scoop 65              | ice cream|sorbet
jello        | jelly    | 330 60 0 20 0       | sachet 5 pc 5                       | jell?o|gelatin
coffee       | coffee   | 2 .1 0 .3 0         | cup 240 shot 30 tbsp 5 tsp 1 sachet 2 d 5 | nescafe 2-in-1|coffee|nescafe|espresso|tea\\b|matcha
toum         | garlic   | 480 1.2 50 6 .3     | tbsp 13 tsp 4.5 d 13                | toum|garlic (?:sauce|paste|dip)
mayolight    | mayo     | 270 .6 26 8.5 0     | tbsp 15 tsp 5 d 15                  | (?:light|low-fat|reduced)[a-z -]*mayo(?:nnaise)?
mayo         | mayo     | 690 1 75 1.5 0      | tbsp 14 tsp 4.7 d 10                | mayo(?:nnaise)?
pesto        | leaves   | 420 6 40 8 2        | tbsp 16 tsp 5.3 d 16                | pesto
caesar       | mayo     | 330 2.5 33 6 .3     | tbsp 15 d 15                        | (?:caesar|ranch|thousand|tartar|benedict|burger|big mac)[a-z -]*(?:dressing|sauce)?
buffalo      | chilli   | 40 .8 1.5 5 .6      | tbsp 16 tsp 5.3                     | buffalo
oliveoil     | olive    | 884 0 100 0 0       | tbsp 13.5 tsp 4.5 drizzle 3 d 3     | \\boils?\\b
oyster       | soy      | 60 1.6 .3 12.5 .3   | tbsp 18 tsp 6                       | oyster sauce|hoisin
teriyaki     | soy      | 100 5 .1 19 .1      | tbsp 18 tsp 6                       | teriyaki
aminos       | soy      | 95 .5 0 22 0        | tbsp 16 tsp 5.3                     | coconut aminos
soy          | soy      | 55 8 .4 5.3 .7      | tbsp 16 tsp 5.3 d 10                | soy sauce|tamari|\\bsoy\\b
sriracha     | chilli   | 90 1.8 .9 19 2      | tbsp 17 tsp 6 d 5                   | sriracha|chil(?:l)?i paste|gochujang|curry paste
hotsauce     | chilli   | 14 .6 .4 2 .4       | tbsp 15 tsp 5 d 5                   | hot sauce|tabasco
ketchuplight | ketchup  | 50 1.3 .1 11 1      | tbsp 16 tsp 5.3 d 12                | (?:low|light|sugar-free|no-sugar|no-added-sugar|lower|zero|reduced)[a-z -]*ketchup
ketchup      | ketchup  | 104 1.1 .1 26.5 .4  | tbsp 17 tsp 5.7 d 12                | ketchup
bbqlight     | ketchup  | 60 .8 .3 14 .8      | tbsp 16 tsp 5.3                     | (?:sugar-free|light|low)[a-z -]*(?:bbq|barbecue)
bbq          | ketchup  | 170 .8 .6 40 .9     | tbsp 17 tsp 5.7                     | bbq|barbecue
honeymustard | mustard  | 185 1.3 4.2 38 1    | tbsp 16 tsp 5.3                     | honey mustard
mustard      | mustard  | 65 3.8 3.6 5.8 3.6  | tbsp 15 tsp 5 d 5                   | mustard
balsamicglaze| balsamic | 210 .5 .1 50 0      | tbsp 18 tsp 6 drizzle 6 d 6         | balsamic (?:glaze|drizzle|cream|reduction)
balsamic     | balsamic | 88 .5 0 17 0        | tbsp 16 tsp 5.3 d 8                 | balsamic|vinaigrette
worcester    | soy      | 78 0 0 19.5 0       | tbsp 17 tsp 5.7 d 5                 | worcest
sauce        | mayo     | 120 1.5 9 8 .5      | tbsp 16 tsp 5.3 cup 240 d 16        | sauces?|dressing|topping
zaatar       | leaves   | 300 11 15 33 18     | tbsp 6 tsp 2 d 4                    | zaatar
curry        | z        | 0 0 0 0 0           | tsp 0                               | .*
`;
/* A food that only stands for "nothing worth counting" (salt, spices, water, ice, herbs by the pinch). */
const NOTHING = /^(?:a |some |few |little |pinch |dash |sprinkle )*(?:salt|black pepper|white pepper|pepper\b|water\b|ice\b|ice cubes|cold water|hot water|warm water|spices?|any spice|special|seasoning|season|taco season|taco spice|mexican season|italian season|(?:fajita|shawarma|taouk|chicken|grilled chicken|chicken fajita|beef|kafta|shrimp|burger|tuna)(?: fajita)? (?:spice|season|marinade)|spice|abido|basil season|oregano|dried|ground (?:cumin|cinnamon|nutmeg|coriander)|paprika|smoked paprika|sweet paprika|cumin|sumac|turmeric|cinnamon|nutmeg|curry (?:powder|spice)|chil(?:l)?i(?: (?:flakes?|powder|spice)|$)|red pepper flakes|garlic powder|onion powder|garlic salt|vanilla(?! (?:protein|whey|vegan|ice))|baking|cayenne|coriander powder|rosemary|thyme(?! crackers)|bay lea|gingerbread|cardamom|pasta water|gnocchi water|a few|vanilla essence|food colou?r|sugar-free gum|mixed spice|7 spices|seven spices|allspice)/;

const FOODS = TABLE.trim().split('\n').map(row => {
  const [, id, art, per, units, words] = row.match(/^(\S+)\s*\|\s*(\S+)\s*\|\s*([^|]*?)\s*\|\s*([^|]*?)\s*\|\s*(.*)$/);
  const [k, p, f, c, b] = per.split(/\s+/).map(Number), u = {};
  units.split(/\s+/).forEach((x, i, a) => { if (i % 2 === 0) u[x] = +a[i + 1]; });
  return { id, art, k, p, f, c, b, u, re: new RegExp('(?:^|[^a-z])(?:' + words + ')', 'i') };
});
const FOOD = Object.fromEntries(FOODS.map(f => [f.id, f]));

const FRAC = { '½': .5, '¼': .25, '¾': .75, '⅓': 1 / 3, '⅔': 2 / 3 };
const UNIT = [[/^(?:g|gr|grams?)\b/, 'g'], [/^(?:kg|kilos?)\b/, 'kg'], [/^(?:ml|millilit\w+)\b/, 'ml'], [/^(?:l|lit(?:re|er)s?)\b/, 'l'], [/^coffee cups?\b/, 'coffeecup'], [/^(?:full )?cups?\b/, 'cup'],
  [/^(?:tablespoons?|tbsps?|tbs)\b/, 'tbsp'], [/^(?:teaspoons?|tsps?)\b/, 'tsp'], [/^scoops?\b/, 'scoop'], [/^slices?\b/, 'slice'], [/^cans?\b/, 'can'], [/^cloves?\b/, 'clove'], [/^handfuls?\b/, 'handful'],
  [/^sachets?\b/, 'sachet'], [/^(?:leaf|leaves)\b/, 'leaf'], [/^(?:ribs?|stalks?|sticks?)\b/, 'stalk'], [/^sheets?\b/, 'sheet'], [/^squares?\b/, 'square'], [/^cubes?\b/, 'cube'], [/^bags?\b/, 'bag'], [/^heads?\b/, 'head'],
  [/^bunch(?:es)?\b/, 'bunch'], [/^(?:containers?|tubs?|pots?|small container)\b/, 'container'], [/^packets?\b|^packs?\b/, 'packet'], [/^plates?\b/, 'plate'], [/^(?:loaf|loaves)\b/, 'loaf'], [/^wedges?\b/, 'wedge'],
  [/^halves\b/, 'half'], [/^bars?\b/, 'bar'], [/^shots?\b/, 'shot'], [/^(?:pinch|pinches)\b/, 'pinch'], [/^(?:splash|splashes)\b/, 'splash'], [/^drops?\b/, 'drop'], [/^(?:pieces?|balls?|palm-size pieces?|bites|skewers?|fillets?)\b/, 'pc']];
const SIZE = [[/^(?:extra[- ]?large|big|large)\b/, 1.25], [/^(?:small|thin)\b/, .7], [/^(?:mini|baby)\b/, .4], [/^(?:medium|whole|fresh|full|heaped|level|about|around|of)\b/, 1]];

const number = s => {
  let m = s.match(/^(\d+)\s+(\d+)\s*\/\s*(\d+)/); if (m) return [+m[1] + m[2] / m[3], m[0].length];
  m = s.match(/^(\d+)\s*\/\s*(\d+)/); if (m) return [m[1] / m[2], m[0].length];
  m = s.match(/^(\d+(?:\.\d+)?)\s*([½¼¾⅓⅔])?/); if (m) return [+m[1] + (FRAC[m[2]] || 0), m[0].length];
  m = s.match(/^[½¼¾⅓⅔]/); if (m) return [FRAC[m[0]], 1];
  m = s.match(/^half(?: an?| of an?)?\b/); if (m) return [.5, m[0].length];
  return null;
};
const find = s => (NOTHING.test(s) ? null : FOODS.find(f => f.id !== 'curry' && f.re.test(s)) || null);

function part(s) {
  s = s.trim().replace(/^(?:about|around|approx\.?|~|up to|at least|a|an|some|the|extra|optional:?)\s+/, '');
  const inside = s.match(/\((?:[^)]*?\b)?(?:about |approx\.? |around |~)?(\d+(?:\.\d+)?)\s*(?:to\s*(\d+)\s*)?(g|ml)\b[^)]*\)/);
  s = s.replace(/\([^)]*\)/g, ' ').replace(/\s+/g, ' ').trim();
  const juice = s.match(/^juice of (?:(\d+(?:\/\d+)?)\s*)?(?:medium |large |small )?(lemon|lime|orange)/);
  if (juice) { const n = juice[1] ? number(juice[1])[0] : 1; return { food: FOOD[juice[2] === 'orange' ? 'orangejuice' : 'lemonjuice'], g: n * (juice[2] === 'orange' ? 80 : 40), words: juice[2] + ' juice' }; }
  const dash = /^(?:small )?(?:dash|splash|light drizzle|drizzle|squeeze)\b/.test(s);
  let n = number(s), amount = null, unit = null, size = 1;
  if (n) {
    amount = n[0]; s = s.slice(n[1]).trim();
    const to = s.match(/^(?:to|-|–)\s*/), second = to && number(s.slice(to[0].length));
    if (second) { amount = (amount + second[0]) / 2; s = s.slice(to[0].length + second[1]).trim(); }
    s = s.replace(/^(?:x|×)\s+/, '');
    for (let round = 0; round < 3; round++) {
      const z = SIZE.find(([re]) => re.test(s)); if (z) { size *= z[1]; s = s.replace(z[0], '').trim(); }
      const u = !unit && UNIT.find(([re]) => re.test(s)); if (u) { unit = u[1]; s = s.replace(u[0], '').trim(); }
    }
    s = s.replace(/^of\s+/, '');
  }
  const first = s.split(/\s+or\s+|\s*\/\s*|,|;|:\s(?=\d)/)[0].trim() || s, food = find(first) || find(s);
  if (!food) return { food: null, g: 0, words: s };
  const pc = food.u.pc != null ? food.u.pc : food.u.d != null ? food.u.d : 30;
  let g;
  if (inside && unit !== 'g' && unit !== 'kg') g = (inside[2] ? (+inside[1] + +inside[2]) / 2 : +inside[1]) * (/each/.test(inside[0]) && amount ? amount : 1);
  else if (amount == null) g = food.u.d != null ? food.u.d : food.u.tbsp != null ? food.u.tbsp : pc;
  else if (unit === 'g' || unit === 'ml') g = amount;
  else if (unit === 'kg' || unit === 'l') g = amount * 1000;
  else if (!unit) g = amount * pc * size;
  else {
    const like = { tsp: food.u.tbsp / 3, leaf: food.u.pc, stalk: food.u.pc, sheet: food.u.pc, container: 150, packet: food.u.pc, handful: food.u.cup / 3, half: food.u.pc / 2, square: 10, cube: 10, pinch: 1, splash: 15, drop: 0, wedge: pc / 6, coffeecup: food.u.cup / 3, bag: food.u.d * 4, head: food.u.pc, loaf: food.u.pc, bar: food.u.pc, shot: 30, bunch: 50, plate: 200, can: 160, scoop: food.u.d, clove: 3, slice: pc / 4, tbsp: food.u.tsp * 3 || food.u.cup / 16, cup: food.u.tbsp * 16 }[unit];
    g = amount * size * (food.u[unit] != null ? food.u[unit] : like || pc);
  }
  if (dash && amount == null) g = Math.min(g, 15);
  /* n and u: the amount as it is written, and its unit. in: the line gives a weight in brackets. */
  return { food, g, words: s, n: amount, u: unit, in: inside ? 1 : 0 };
}

/* The parts of one written line. A line that only offers another choice ("or 150g cooked potato") counts as nothing. */
function parts(line) {
  let s = line.toLowerCase().replace(/’/g, "'").replace(/\s+/g, ' ').trim();
  if (/^or\b|^option [2-9]|^to \d/.test(s)) return [];
  s = s.replace(/almond or coconut milk/, 'almond milk').replace(/^(\d+) (lemon|lime) wedges?/, '$1 wedges $2').replace(/^option 1:?\s*/, '').replace(/^(?:vegetables of choice|low-calorie sauce|mixed greens|mixed stir-fry vegetables|any vegetables)[^:]*:\s*/, '');
  /* "1/2 tomato and 1/4 red onion": every part with its own amount counts on its own. */
  const flat = s.replace(/\([^)]*\)/g, m => m.replace(/,| and /g, ' '));
  /* ", no oil" and ", for the rice" say something about the food before them. They aren't foods of their own. */
  const ASIDE = /^(?:no|without|for the|for an?)\b/;
  const bits = /^[\d½¼¾⅓⅔]/.test(flat) ? flat.split(/\s*(?:,|\band\b|\+|\bplus\b)\s*(?=[\d½¼¾⅓⅔])/) : flat.split(/\s*(?:,|\band\b|\+|&)\s*/);
  /* "Salt, pepper, onion and garlic powder" is seasoning from start to end. */
  if (!/^[\d½¼¾⅓⅔]/.test(flat) && NOTHING.test(bits[0].trim())) return [];
  const list = bits.filter((b, i) => b && !(i && ASIDE.test(b))).map(part).map(x => (x.food && x.food.id === 'tuna' && /^\d+ ?g canned/.test(s) ? { ...x, g: x.g * .65 } : x)); /* the weight on the can includes the water */
  const x = list[0]; if (!x || !x.food || /^\d+ ?g\b/.test(s)) return list;
  /* A bun or bread eaten without its inside is about two thirds of it. */
  if (/^bun$|bread|painmie|sourdough/.test(x.food.id) && /(?:inside|stuffing) removed|remove the inside/.test(s)) x.g *= .7;
  /* "(19 kcal each)", "(max 144 kcal)": what the line says about its calories counts more than the usual weight. */
  const say = s.match(/(\d{2,3}) ?kcal( each)?/); if (say && x.food.k) { const k = say[1] * (say[2] ? (number(s) || [1])[0] : 1), g = k / x.food.k * 100; x.g = /\b(?:max|under|up to|below|only)\b/.test(s) ? Math.min(x.g, g) : g; }
  return list;
}
/* All foods of one written line, and the words in it that could be a food but aren't one it knows. */
const readLine = line => parts(line).filter(x => x.food && x.g > 0);
const HOW = /^(?:(?:very |light|fine|thin|rough|coarse|fresh)\w* )*(?:to |on |for |as |if |with |cut|sliced?|diced|chopped|minced|shredded|grated|halved|cubed|peeled|crumbled|crushed|mashed|melted|drained|rinsed|toasted|drizzled|cooked|boiled|grilled|green|red|black|white|yellow|purple|pink|kcal|dash|pinch|sprinkle)|seasoning|^\W*$/;
const unknown = line => parts(line).filter(x => !x.food && /[a-z]{3}/.test(x.words) && !NOTHING.test(x.words) && !HOW.test(x.words)).map(x => x.words);

/* ───────── Plain foods ─────────
   What somebody had, with its amount: "2 eggs", "150 g cooked chicken", "a slice of toast". Dishes aren't here, their calories can be
   anything. id | name, and for several | the words for it | 1 when it comes in pieces | the state its numbers are for */
const MADE = '(?:(?:plain|cooked|boiled|grilled|baked|roasted|roast|steamed|lean|fresh|sliced|white|brown|basmati) )*', DRY = '(?:raw|dry|uncooked) (?:(?:white|brown|basmati|rolled) )*';
const PLAIN = `
egg          | Egg/Eggs             | (?:(?:whole|(?:hard|soft)[- ]?boiled|boiled|poached) )*eggs?              | 1 |
eggwhite     | Egg white/Egg whites | (?:boiled )?egg ?whites?                                                 | 1 |
chicken      | Chicken              | MADEchicken(?: (?:breasts?|fillets?))?                                    |   | cooked
rawchicken   | Chicken              | (?:raw|uncooked) chicken(?: (?:breasts?|fillets?))?                       |   | raw
thigh        | Chicken thigh/Chicken thighs | MADEchicken thighs?                                               | 1 | cooked
turkey       | Turkey               | (?:(?:smoked|deli|sliced|cooked|roast) )*turkey(?: breast)?               |   |
steak        | Steak                | MADE(?:beef )?steak                                                       |   | cooked
mince        | Minced beef          | MADE(?:(?:minced|ground) (?:beef|meat)|beef mince)                        |   | cooked
rawmince     | Minced beef          | raw (?:lean )?(?:minced|ground) (?:beef|meat)                             |   | raw
shrimp       | Shrimp/Shrimps       | MADE(?:shrimps?|prawns?)                                                  | 1 | cooked
smokedsalmon | Smoked salmon        | smoked salmon                                                             |   |
salmon       | Salmon               | MADEsalmon(?: fillets?)?                                                  |   | cooked
tuna         | Tuna                 | (?:(?:canned|drained) )*tuna(?: in water)?                                |   |
fish         | White fish           | MADE(?:fish|cod|tilapia|sea ?bass)(?: fillets?)?                          |   | cooked
tofu         | Tofu                 | tofu                                                                      |   |
rice         | Rice                 | MADErice                                                                  |   | cooked
uncookedrice | Rice                 | DRYrice                                                                   |   | dry
pasta        | Pasta                | MADE(?:pasta|spaghetti|penne|macaroni)                                    |   | cooked
pastadry     | Pasta                | DRY(?:pasta|spaghetti|macaroni)                                           |   | dry
quinoa       | Quinoa               | MADEquinoa                                                                |   | cooked
couscous     | Couscous             | MADEcouscous                                                              |   | cooked
bulgur       | Bulgur               | MADE(?:bulgur|burghol)                                                    |   | cooked
potato       | Potato/Potatoes      | MADEpotato(?:es)?                                                         | 1 | cooked
sweetpotato  | Sweet potato/Sweet potatoes | MADEsweet potato(?:es)?                                            | 1 | cooked
lentils      | Lentils              | MADElentils                                                               |   | cooked
chickpeas    | Chickpeas            | MADEchickpeas                                                             |   | cooked
beans        | Beans                | (?:(?:cooked|canned) )*(?:red|black|white|kidney) beans                   |   | cooked
oats         | Oats                 | (?:(?:rolled|raw|dry) )*oats                                              |   | dry
granola      | Granola              | granola                                                                   |   |
bread        | Bread                | (?:(?:white|brown|whole[- ]?wheat|arabic|pita) )*bread                    |   |
painmie      | Toast                | (?:(?:white|brown|whole[- ]?wheat) )*toasts?(?: bread)?                   | 1 |
ricecake     | Rice cake/Rice cakes | (?:plain )?(?:rice|corn) cakes?                                           | 1 |
tortilla     | Tortilla/Tortillas   | tortillas?                                                                | 1 |
greek        | Greek yoghurt        | (?:(?:plain|light|low-fat) )*greek yogh?urt                               |   |
laban        | Yoghurt              | (?:(?:plain|natural) )*(?:yogh?urt|laban)                                 |   |
labneh       | Labneh               | labneh                                                                    |   |
skimmilk     | Skimmed milk         | (?:skimmed|skim|fat-free|non-?fat) milk                                   |   |
fullmilk     | Full-fat milk        | (?:full-fat|full fat|whole) milk                                          |   |
milk         | Milk                 | (?:low-fat )?milk                                                         |   |
almondmilk   | Almond milk          | (?:unsweetened )?almond milk                                              |   |
cottage      | Cottage cheese       | cottage cheese                                                            |   |
lighthalloumi| Light halloumi       | light halloumi                                                            |   |
halloumi     | Halloumi             | (?:grilled )?halloumi                                                     |   |
mozzarella   | Mozzarella           | mozzarella                                                                |   |
feta         | Feta                 | feta(?: cheese)?                                                          |   |
akkawi       | Akkawi               | akkawi(?: cheese)?                                                        |   |
parmesan     | Parmesan             | parmesan(?: cheese)?                                                      |   |
cheese       | Cheese               | cheese                                                                    |   |
hummus       | Hummus               | hummus                                                                    |   |
avocado      | Avocado/Avocados     | avocados?                                                                 | 1 |
oliveoil     | Olive oil            | (?:(?:extra[- ])?virgin )?olive oil                                       |   |
butter       | Butter               | butter                                                                    |   |
tahini       | Tahini               | tahini                                                                    |   |
peanutbutter | Peanut butter        | peanut butter                                                             |   |
honey        | Honey                | honey                                                                     |   |
jam          | Jam                  | jam                                                                       |   |
nutella      | Nutella              | nutella                                                                   |   |
almonds      | Almond/Almonds       | (?:(?:raw|roasted) )?almonds?                                             | 1 |
walnuts      | Walnut/Walnuts       | walnuts?                                                                  | 1 |
cashews      | Cashew/Cashews       | (?:(?:raw|roasted) )?cashews?                                             | 1 |
nuts         | Nuts                 | (?:(?:mixed|raw|roasted) )*(?:nuts|peanuts|pistachios|hazelnuts)          |   |
chia         | Chia seeds           | chia(?: seeds)?                                                           |   |
proteinpowder| Protein powder       | (?:whey )?protein powder|whey(?: protein)?                                |   |
darkchoc     | Dark chocolate       | dark chocolate                                                            |   |
popcorn      | Popcorn              | (?:plain )?popcorn                                                        |   |
banana       | Banana/Bananas       | bananas?                                                                  | 1 |
apple        | Apple/Apples         | (?:(?:red|green) )?apples?                                                | 1 |
peach        | Peach/Peaches        | peach(?:es)?                                                              | 1 |
kiwi         | Kiwi/Kiwis           | kiwis?                                                                    | 1 |
mango        | Mango/Mangoes        | mango(?:e?s)?                                                             | 1 |
dates        | Date/Dates           | (?:medjool )?dates?                                                       | 1 |
strawberry   | Strawberry/Strawberries | strawberr(?:y|ies)                                                     | 1 |
blueberry    | Blueberries          | blueberries                                                               |   |
raspberry    | Raspberries          | raspberries                                                               |   |
watermelon   | Watermelon           | watermelon                                                                |   |
pineapple    | Pineapple            | pineapple                                                                 |   |
cucumber     | Cucumber/Cucumbers   | cucumbers?                                                                | 1 |
cherrytomato | Cherry tomato/Cherry tomatoes | cherry tomato(?:es)?                                             | 1 |
tomato       | Tomato/Tomatoes      | tomato(?:es)?                                                             | 1 |
carrot       | Carrot/Carrots       | carrots?                                                                  | 1 |
coffee       | Coffee               | (?:(?:black|turkish|arabic|iced|filter) )*(?:coffees?|americanos?)        | 1 | black
coffee       | Tea                  | (?:(?:black|green|herbal|mint|iced) )*teas?                               | 1 | without sugar
`.trim().split('\n').map(row => { const [id, n, words, pc, state] = row.split(/\|(?=\s|$)/).map(x => x.trim()), [one, many] = n.split('/'); return { id, one, many: many || one, pc: pc === '1', state, re: new RegExp('^(?:' + words.replace(/MADE/g, MADE).replace(/DRY/g, DRY) + ')$') }; });
const COUNT = { a: 1, an: 1, one: 1, another: 1, two: 2, three: 3, four: 4, five: 5, six: 6, seven: 7, eight: 8, ten: 10 };
/* One food as a line for the log, { n, ask: 1 } when only the amount is missing, or null when it is anything else. */
function plain(text) {
  const s = text.toLowerCase().replace(/’/g, "'").replace(/\s+/g, ' ').trim().replace(/^(?:about|around|some) /, '').replace(/\b(?:glass|mug)(?:es|s)? of\b/, 'cup of').replace(/^(\w+) (?=\S)/, (m, w) => (COUNT[w] ? COUNT[w] + ' ' : m)).replace(/^1 (?=half\b)/, '');
  const l = parts(s), x = l[0]; if (l.length !== 1 || !x.food || !s.endsWith(x.words)) return null;
  const d = PLAIN.find(d => d.id === x.food.id && d.re.test(x.words)), f = x.food; if (!d) return null;
  let g = x.g, q = s.slice(0, s.length - x.words.length).replace(/\s*\bof $/, '').trim(); const name = d.many.toLowerCase(), said = (x.words.match(/^(?:cooked|boiled|grilled|raw|dry|uncooked)\b/) || [''])[0];
  const open = { n: name, ask: 1, pc: d.pc }; if (x.n == null) return open;
  if (x.u == null && !d.pc) { if (x.n < 20) return open; g = x.n; q += ' g'; } else if (x.u == null && f.u.pc == null) g = x.n * f.u.cup;
  if (x.u && !/^(?:k?g|m?l)$/.test(x.u) && f.u[x.u] == null) return open; if (!(g > 0) || g > 2000) return null;
  const v = n => Math.round(n * g / 100);
  return { n: d.pc && x.u == null && x.n <= 1 ? d.one : d.many, q: q.replace(/(\d)(?=(?:g|ml|kg)\b)/, '$1 ') + (said ? ' ' + said : ''), k: v(f.k), p: v(f.p), f: v(f.f), c: v(Math.max(0, f.c - f.b)), b: v(f.b), as: d.state && !said && !/^(?:black|dry)$/.test(d.state) ? (/^without/.test(d.state) ? '' : 'counted as ') + d.state : undefined };
}

/* "Choose one": only the first line under it counts. If the other choices begin with "or", a line that doesn't is an ingredient again.
   Of two dressings to choose from, "(option 1)" and "(option 2)", the first one counts. */
const OR = /^\s*(?:or|option [2-9])\b/i, one = t => /choose (?:one|only one)|pick one|one of/i.test(t), second = t => /\boption [2-9]/i.test(t);
/* Is this line only another choice for one before it? */
const isOther = (title, lines, i) => second(title) || OR.test(lines[i]) || (i > 0 && one(title) && !lines.some(l => OR.test(l)));
return { FOOD, readLine, unknown, isOther, plain };
})();
