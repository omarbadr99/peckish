/* Which photo shows a food that isn't a meal of the collection, going by its name: "Three dates", "Latte with oat milk", "Bizri".
   Foods(name) gives back the id of a photo in photos/. The first line that fits wins, so whole dishes come before what is in them.
   A name that nothing fits gets the photo of an empty plate. */
window.Foods = (() => {
  const T = `
f-breakfast  english breakfast|full breakfast|breakfast plate|eggs? (?:and|with|&) (?:toast|bread)
b-avo  (?:egg|avo\\w*)[^,]*avo\\w*[^,]*toast|avo\\w* toast[^,]*egg|avocado toast|avo toast
b-pb  peanut butter[^,]*(?:banana|toast|bread)|pb ?(?:&|and)? ?banana|banana[^,]*peanut butter
s-apple  apple[^,]*(?:peanut|almond) butter
f-shakshuka  shakshu
b-omelette  (?:spinach|mushroom)[^,]*omel
f-omelette  omel|frittata|crepe
f-scrambled  scrambl|akuri|menemen
f-friedegg  (?:fried|sunny)[^,]*egg|egg[^,]*(?:fried|sunny)
f-eggsandwich  egg[^,]*(?:sandwich|muffin|sub|roll|bagel)
f-tunasandwich  tuna[^,]*(?:sandwich|toast|sub|melt|bagel)
f-turkeysandwich  (?:turkey|ham|mortadella|deli)[^,]*(?:sandwich|toast|sub)
f-chickensandwich  chicken[^,]*(?:sandwich|\\bsub\\b|panini|ciabatta)|francisco
b-labneh  labneh[^,]*toast|toast[^,]*labneh
f-labnehwrap  labneh[^,]*(?:wrap|sandwich|bread|markouk|tannour|saj|arous)|arous
f-grilledcheese  grilled cheese|cheese toast|toastie|croque
f-chocspread  (?:nutella|choc\\w* spread)|(?:toast|bread)[^,]*(?:nutella|chocolate)
f-jamtoast  (?:toast|bread)[^,]*\\b(?:jam|honey|butter)|\\bjam\\b[^,]*(?:toast|bread|sandwich)
f-cheesemanoushe  (?:cheese|jebneh?|akkawi)[^,]*(?:mana[ei]*[ckq]h?ish|manou?sh|manakish)|(?:mana[ei]*[ckq]h?ish|manou?sh)[^,]*(?:cheese|jebneh?)|cheese ?pie|khachapuri
f-lahmbiajin  lahm|sfiha|sfeeha|meat pie
f-zaatar  mana[ei]*[ckq]h?ish|manou?sh|manakish|za'?atar|zaatar|thyme pie
f-pizzaslice  pizza slice|slices? of pizza
f-pizza  pizza|calzone|flammkuchen
f-burger  burger|smash
f-hotdog  hot ?dog
f-quesadilla  quesadilla
f-tacos  \\btacos?\\b|enchilada|nachos?
f-shawarma  shawarma|gyros?|doner|kebab plate
f-wrap  wrap|burrito|fajitas?\\b(?! rice)|\\broll-?up
f-poke  poke|sushi bowl
f-sashimi  sashimi|carpaccio|ceviche
f-sushi  sushi|maki|nigiri|california roll|uramaki|crunch roll|\\btemaki
f-ramen  ramen|\\bpho\\b|udon|laksa
f-noodles  noodle|pad thai|chow mein|yakisoba|vermicelli bowl|stir.?fry
f-friedrice  fried rice|nasi goreng
f-kabsa  kabsa|biryani|mandi|machboos|majboos|maqlou?b|makloube|paella|bokhari|riz a? ?djej|jambalaya
f-risotto  risotto
f-mjaddara  m[uo]?jad+ara|lentils?[^,]*rice|rice[^,]*lentils?
f-lasagna  lasagn|moussaka bechamel|macarona bechamel|pasta bake|baked ziti
f-spaghetti  bolognese|spaghetti|ragu|linguine|tagliatelle
f-pestopasta  pesto[^,]*(?:pasta|penne|gnocchi)|(?:pasta|penne|gnocchi)[^,]*pesto
f-tunapasta  tuna[^,]*(?:pasta|macaroni)|(?:pasta|macaroni)[^,]*tuna
f-chickenpasta  chicken[^,]*(?:pasta|penne|alfredo|fettuccin)|(?:pasta|penne|fettuccin\\w*)[^,]*chicken
f-whitepasta  alfredo|carbonara|mac(?:aroni)? ?(?:&|and|n)? ?cheese|(?:creamy|white)[^,]*pasta
f-pasta  pasta|penne|macaroni|fusilli|rigatoni|ravioli|tortellini|gnocchi|orzo
f-fattoush  fattoush
f-tabbouleh  tab+ou?l
f-caesar  c(?:ae|ea|e)sar
f-greeksalad  greek salad|shepherd|horiatiki|caprese
f-coleslaw  slaw
f-tunasalad  tuna salad|tuna mayo
f-saladtuna  salad[^,]*tuna|nicoise
f-saladchicken  chicken[^,]*salad|salad[^,]*chicken|cobb
f-fruitsalad  fruit salad|mixed fruits?|fruit (?:cup|bowl|platter)
f-greensalad  salad|rocca|arugula|mixed greens
f-lentilsoup  lentil soup|(?:soup|shorbat?)[^,]*(?:lentil|adas)|adas
f-chickensoup  chicken[^,]*soup|noodle soup|broth|shorba
f-tomatosoup  tomato soup|gazpacho
f-creamsoup  (?:mushroom|cream\\w*|pumpkin|corn|broccoli)[^,]*soup|chowder
f-soup  soup|minestrone|harira
f-mloukhieh  m[ou]lou?kh|molokh
f-okra  okra|bamy?ie?h?
f-fatteh  fatt[ae]h?\\b
f-stew  stew|yakhn|goulash|casserole|tagine|pot roast|beef bourg
f-curry  curry|masala|tikka|korma|butter chicken
f-vineleaves  (?:vine|grape) lea|warak|dolma
f-stuffedzucchini  kou?ss?a|stuffed (?:zucchini|courgette|marrow)|mahshi
f-kibbeh  kib+[ei]
f-falafel  falafel|ta'?amiya
f-sambousek  s[ao]mb[ou]*s[ae]k|sambusa|samosa|fatayer|empanada|borek
f-rolls  spring rolls?|cheese rolls?|rakakat|mozzarella sticks
f-mezze  mezze|platter|snack plate|cheese ?board
f-moutabal  moutabb?al|baba ?gh?an
s-hummus  hummus[^,]*(?:carrot|cucumber|stick|veg)|(?:carrot|cucumber)[^,]*hummus
f-hummus  hummus|hommos|houmous
f-foul  \\bfoul\\b|\\bful\\b|fava|broad bean
f-ricecake  (?:rice|corn) ?(?:cake|thin)
f-peanutbutter  peanut butter|almond butter|nut butter|\\bpb\\b
f-proteinbar  protein bar|(?:quest|barebells|grenade|builder|kind|snickers|twix|mars|kit ?kat|bounty|chocolate)[^,]* bar\\b|snickers|twix|kit ?kat|bounty
f-granolabar  granola bar|cereal bar|oat bar|\\bbar\\b
f-chocshake  choc\\w*[^,]*(?:shake|milk|smoothie)|(?:shake|smoothie)[^,]*choc|frappe|milo\\b
f-shake  shake|protein (?:drink|milk|water)|super protein|high.?protein drink
f-whey  protein powder|whey|casein|collagen|creatine|scoop of protein
f-smoothiebowl  smoothie bowl|a[cç]a[iï]
f-smoothie  smoothie
f-icedcoffee  (?:iced?|cold)[^,]*(?:coffee|latte|brew|americano|spanish|mocha|cappuccino)|frappuccino
f-turkishcoffee  (?:turkish|lebanese|arabic|rakwe)[^,]*coffee|\\bahwe\\b|rakweh?
f-espresso  espresso|ristretto|macchiato
f-latte  latte(?!.*matcha)|flat ?white|cappuccino|cortado|cafe au lait|(?:coffee|nescafe)[^,]*milk|mocha
f-matcha  matcha
f-coffee  coffee|americano|nescafe|decaf
f-greentea  (?:green|herbal|chamomile|mint|jasmine|white|ginger)[^,]*tea|anise|zhourat|yansoun
f-tea  \\btea\\b|chai|kombucha
f-hotchocolate  hot choc|\\bcocoa\\b
f-lemonade  lemonade|limonada|7 ?up|sprite|mojito
f-cola  \\bcola\\b|coca.?cola|\\bcoke\\b|pepsi|\\bsodas?\\b|soft drink|dr pepper|root beer
f-juice  juice|\\bjallab\\b|nectar
f-coconutwater  coconut water
f-ayran  ayran|kefir|buttermilk
f-laban  (?:drinking|liquid) yogh?o?urt|yogh?o?urt drink|actimel
f-beer  \\bbeer\\b|lager|cider|almaza
f-wine  \\bwine\\b|prosecco|champagne|\\bros[ée]\\b
f-water  \\bwater\\b(?!melon)
f-frenchtoast  french toast|pain perdu
b-pancakes  (?:banana|oat|protein)[^,]*pancake
f-pancakes  pancake|atayef|qatayef
f-waffle  waffle
f-croissant  croissant|pain au choc|danish|puff pastry
f-bagel  bagel
f-muffin  muffin|cupcake
f-donut  dou?gh?nut|donut|berliner
f-brownie  brownie|blondie|lazy cake
f-cheesecake  cheese ?cake|tiramisu
f-cake  (?:choc\\w*|lava|birthday|black forest|red velvet)[^,]*cake
f-plaincake  \\bcakes?\\b|banana bread|loaf|sfouf|basbousa|namm?oura|pound cake|tart\\b|\\bpie\\b
f-maamoul  ma'?a?moul|date cookie
f-cookie  cookie|oreo
f-biscuits  biscuit|digestive|petit beurre|shortbread|rusk
f-baklava  baklaw?[av]|halawet|\\bhalaw|halva
f-knafeh  k[uo]?n[ae]f|kanafeh|knefe
f-icecream  ice ?cream|gelato|sundae|frozen yog|magnum|booza
f-sorbet  sorbet|popsicle|ice lolly
f-chia  \\bchia\\b
f-pudding  pudding|custard|mouhalabieh|muhalab|flan|cr[eè]me br|panna cotta|riz b ?halib|mousse
f-jello  jell[-y]?o|gelatin
f-candy  cand(?:y|ies)|gumm|marshmallow|haribo|skittles|sweets\\b
f-darkchocolate  dark choc|cocoa nib|85 ?%|70 ?%
f-chocolate  choc|nutella|kinder|lindt|cadbury|galaxy|m&m
f-greenpuree  (?:pea|broccoli|spinach|zucchini|avocado)[^,]*pur[ée]+e?|mashed avocado
f-fruitpuree  (?:fruit|apple|pear|banana|mango|peach|prune)[^,]*pur[ée]+e?|applesauce|compote|mashed banana
f-puree  pur[ée]+e?\\b|mashed (?:sweet potato|carrot|pumpkin)
f-porridge  baby (?:cereal|oats|porridge)|semolina|cerelac
f-fingerfood  finger food|soft steamed|toast strip
f-nuggets  nugget|popcorn chicken|chicken (?:strips|tenders|fingers|pop)|\\btenders?\\b
f-fishfingers  fish (?:finger|stick)
f-escalope  escalope|schnitzel|milanese|breaded chicken|crispy chicken|katsu
f-wings  wings?\\b
f-taouk  taw?ou?[kq]|tawook|shish|chicken (?:skewer|kebab|kabob)
f-roastchicken  (?:roast\\w*|rotisserie|whole|half|baked)[^,]*chicken|chicken[^,]*(?:thigh|leg|drumstick|roast)|farrouj
f-turkeybacon  bacon
f-turkey  turkey|mortadella|\\bham\\b|salami|deli meat|cold cuts
l-chicken-rice  chicken[^,]*rice|rice[^,]*chicken
f-chicken  chicken|poultry
f-kafta  ka?o?ft[ae]|\\bkoft|kebab|kabab|cevapi
f-meatballs  meat ?ball|daoud|dawood
f-steakpotato  steak[^,]*(?:potato|fries|frites)
f-steak  steak|filet mignon|entrecote|ribeye|sirloin|tenderloin|roast beef|tagliata
f-beefrice  (?:beef|meat|mince\\w*)[^,]*rice|rice[^,]*(?:beef|meat|mince)
f-lamb  lamb|mutton|\\bchops?\\b
f-liver  liver|sawda|giblet
f-sausage  sausage|sujuk|soujouk|ma[qk]an[ei][qk]|merguez|chorizo|bratwurst|frankfurter
f-grill  mixed grill|mashaw?i|barbecue|\\bbbq\\b
f-beef  beef|\\bmeat\\b|mince|veal|\\bchili con|hashwe
d-salmon-tray  salmon[^,]*potato
f-salmon  salmon|trout
f-friedfish  fried[^,]*fish|fish (?:and|&) chips|calamar|bizri|squid
f-sardines  sardine|anchov|mackerel
f-tuna  tuna
f-shrimp  shrimp|prawn|scampi|crab|lobster|seafood|mussel|octopus
f-fish  fish|sea ?bass|sea ?bream|\\bcod\\b|hammour|tilapia|dorade|sultan ibrahim|halibut|sole\\b
f-tofu  tofu|tempeh|seitan|soy chunks
f-edamame  edamame|lupini?|termos|tirmis
f-baklava  baklava
f-seaweed  seaweed|\\bnori\\b
f-popcorn  popcorn
f-chips  chips|crisps|doritos|pringles|lays|cheetos|tortilla chip|bugles
f-crispbread  crisp ?bread|wasa|ryvita|finn crisp
f-crackers  cracker|pretzel|\\bcrisp thin|melba|bread ?stick|grissini
f-croutons  crouton
f-kaak  ka'?ak|simit|sesame ring
f-cornflakes  corn ?flakes?|cereal|weetabix|special k|cheerios|bran flakes|fitness
f-yogurtgranola  yogh?o?urt[^,]*(?:granola|muesli|oat|cereal)|granola[^,]*yogh?o?urt|parfait
f-granola  granola|muesli
b-oats  overnight oat|oat[^,]*berr
f-oats  \\boat|porridge
s-choc  banana[^,]*choc
f-yogurtfruit  yogh?o?urt[^,]*(?:fruit|strawberr|mango|peach|kiwi|banana)|(?:fruit|strawberr\\w*|mango|peach|banana)[^,]*yogh?o?urt
s-yogurt  yogh?o?urt[^,]*berr|berr[^,]*yogh?o?urt
f-yogurt  yogh?o?urt|skyr|\\blaban\\b|quark|activia|\\bfage\\b|danone|fromage frais|raita|tzatziki|cacik
s-labneh  labneh[^,]*(?:cucumber|veg)
f-labneh  labneh|cream cheese|philadelphia|kiri|laughing cow|picon|sour cream
f-cottagecheese  cottage|ricotta|\\bareesh|karish
f-halloumi  halloumi|haloumi|paneer|grilled cheese
f-feta  feta|goat cheese|\\bchevre
f-mozzarella  mozzarella|burrata|bocconcini
f-akkawi  akk?awi|white cheese|double creme|string cheese|majdou?le|nabulsi|shanklish
f-bluecheese  brie|camembert|blue cheese|roquefort|gorgonzola
f-cheese  cheese|cheddar|gouda|emmental|kashkaval|parmesan|babybel|gruyere
f-milk  milk\\b
f-boiledegg  \\beggs?\\b
f-mash  mashed potato|\\bmash\\b
f-sweetpotato  sweet ?potato|\\byam
f-fries  \\bfries\\b|frites|hash ?brown|tater
f-boiledpotato  (?:boiled|steamed|baby)[^,]*potato|jacket potato|baked potato
f-potato  potato|wedges|batata
f-brownrice  (?:brown|black|wild|red) rice
f-ricevermicelli  rice[^,]*vermicelli|vermicelli[^,]*rice|lebanese rice
f-riceandveg  rice[^,]*veg|veg\\w*[^,]*rice
f-rice  \\brice\\b|basmati|\\briz\\b
f-quinoa  quinoa|millet|amaranth
f-freekeh  fre?ek[ei]
f-couscous  couscous|moghrabieh|maftoul
f-bulgur  bulgh?ur|bur?gh?ul|barley
f-croissant  brioche
f-baguette  baguette|ciabatta|\\bfranje\\b|panini bread|sub roll|\\bbuns?\\b|\\brolls?\\b
f-pita  pita|tortilla|\\bsaj\\b|markouk|tannour|flat ?bread|lavash|naan|arabic bread|lebanese bread|khobz|khubz
f-toast  toast
f-bread  bread|sourdough|\\brye\\b|pumpernickel
f-avocado  avocado|guac|\\bavo\\b
f-chickpeas  chick ?pea|garbanzo|balila
f-whitebeans  white bean|fasoul|butter bean|cannellini|loubi?e?h? b
f-lentils  lentil
f-greenbeans  green bean|loubie|string bean|haricot vert
f-beans  \\bbeans?\\b|kidney
f-peas  \\bpeas?\\b|petits pois
f-sweetpotato  pumpkin|butternut|squash
f-zucchini  zucchini|courgette|\\bkousa
f-eggplant  eggplant|aubergine|batenjan
f-cauliflower  cauliflower|arnabit
f-broccoli  broccoli|brussels|asparagus
f-mushroom  mushroom
f-spinach  spinach|\\bkale\\b|chard|hindbeh|dandelion
f-lettuce  lettuce|romaine|iceberg|greens
f-cabbage  cabbage|malfouf|bok choy
f-beetroot  beet
f-corn  \\bcorn\\b|sweetcorn|\\bmaize
f-pepper  (?:bell|red|green|yellow|sweet) pepper|capsicum|\\bpeppers\\b
f-pickles  pickle|kabis|sauerkraut|kimchi|cornichon|turnip|gherkin
f-olives  olives?\\b(?! oil)
f-cucumber  cucumber|celery
f-tomato  tomato
f-carrot  carrot|radish
f-onion  onion|leek|shallot
f-herbs  parsley|\\bmint\\b|basil|coriander|cilantro|\\bdill\\b|herbs?\\b
f-veggies  veg(?:gies?|etables?)?\\b|ratatouille|crudit
f-driedfruit  dried (?:fruit|apricot|fig|mango|cranberr)|raisin|prune|sultana
f-dates  \\bdates?\\b|medjool|ajwa
f-pineapple  pine ?apple|ananas
f-watermelon  water ?melon
f-melon  melon|cantaloupe|honeydew
f-strawberry  strawberr
f-blueberry  blueberr|blackcurrant
f-raspberry  raspberr|blackberr|mulberr
f-berries  berr
f-cherries  cherr
f-grapes  grape
f-pomegranate  pomegranate|rumman
f-banana  banana
f-apple  apple
f-clementine  clementine|mandarin|tangerine|satsuma
f-orange  orange|grapefruit
f-mango  mango
f-papaya  papaya
f-kiwi  kiwi
f-apricot  apricot
f-peach  peach|nectarine|loquat|akidinia
f-plum  \\bplums?\\b|janarek
f-pear  \\bpears?\\b
f-fig  \\bfigs?\\b
f-lemon  \\blemons?\\b|\\blimes?\\b
f-fruitsalad  fruits?\\b
f-almonds  almond
f-walnuts  walnut|pecan
f-cashews  cashew|macadamia|hazelnut|brazil nut
f-pistachios  pistachio
f-peanuts  peanut
f-seeds  seeds?\\b|bizr|tahini halva
f-nutmix  (?:trail|mixed)[^,]*(?:mix|nuts)
f-nuts  \\bnuts?\\b
f-tahini  tahin|tarator
f-garlicsauce  toum|garlic|aioli
f-mayo  mayo|ranch|dressing|vinaigrette
f-ketchup  ketchup|sriracha|hot sauce|\\bsalsa\\b|tomato paste|harissa
f-honey  honey|syrup|molasses|dibs
f-jam  \\bjam\\b|marmalade|preserve
f-butter  butter|\\bghee\\b|margarine
f-oliveoil  \\boil\\b
f-candy  sugar
f-pasta  sauce
f-fingerfood  baby
f-sandwich  sandwich|panini|\\bsub\\b|club
`.trim().split('\n').map(l => { const i = l.indexOf('  '); return [l.slice(0, i), new RegExp(l.slice(i + 2), 'i')]; }), known = new Map();
  /* The way it's written in the log varies: "Grilled chicken breast, 150 g (cooked)". What stands in brackets only counts if the rest says nothing. */
  const bare = t => String(t || '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/[’‘]/g, "'").replace(/\s+/g, ' ');
  function find(name) {
    if (known.has(name)) return known.get(name); const t = bare(name), short = t.replace(/\([^)]*\)/g, ' '), hit = T.find(l => l[1].test(short)) || T.find(l => l[1].test(t)), id = hit ? hit[0] : 'f-empty';
    known.set(name, id); return id;
  }
  find.ids = [...new Set(T.map(l => l[0]).concat('f-empty'))];
  return find;
})();
