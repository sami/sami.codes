// Word Hunt topics. Every word is 3 to 9 letters with no spaces.
const lists: [string, string][] = [
  [
    'Fruit',
    'apple pear mango banana cherry lemon grape peach plum melon papaya apricot lychee fig kiwi coconut',
  ],
  [
    'Animals',
    'tiger otter badger camel giraffe rabbit zebra monkey panda goat horse leopard koala hedgehog lion bear',
  ],
  [
    'In the kitchen',
    'kettle spoon fork plate oven toaster fridge whisk bowl saucepan ladle grater teapot sieve mug tray',
  ],
  [
    'Weather',
    'rain sunny fog snow thunder drizzle windy storm hail frost cloudy breeze rainbow sleet mist heatwave',
  ],
  [
    'Colours',
    'red blue green yellow orange purple pink brown black white turquoise maroon navy silver gold beige',
  ],
  [
    'On the Tube',
    'bank angel euston victoria stratford brixton morden oval temple hainault barking waterloo aldgate archway pimlico cockfosters',
  ],
  [
    'Under the sea',
    'shark whale octopus crab coral dolphin seahorse squid turtle lobster jellyfish eel starfish seal prawn reef',
  ],
  [
    'Garden',
    'rose daisy spade tulip hose lawn hedge shed compost trowel seeds fence pond bulb greenhouse rake',
  ],
  [
    'Sport',
    'football tennis cricket rugby boxing hockey judo golf netball rowing cycling archery fencing squash skiing karate',
  ],
  [
    'Birds',
    'robin sparrow pigeon eagle owl parrot swan magpie seagull duck falcon flamingo kestrel heron crow wren',
  ],
  [
    'School',
    'pencil ruler teacher lesson maths science history homework rubber uniform playtime library desk chalk assembly lunch',
  ],
  [
    'Space',
    'moon star planet comet rocket saturn jupiter mars orbit galaxy asteroid venus neptune gravity telescope sun',
  ],
  [
    'Around the house',
    'sofa lamp carpet cushion table stairs mirror curtain chair bed shelf radiator doorbell window cupboard rug',
  ],
  [
    'Getting about',
    'train bus bicycle tram ferry taxi scooter plane lorry van boat canoe coach tractor helicopter car',
  ],
  [
    'Countries',
    'egypt france japan brazil turkey morocco canada spain italy kenya india norway malaysia peru jordan chile',
  ],
  [
    'Clothes',
    'shirt jumper scarf trousers coat socks gloves hat jacket dress shoes belt pyjamas slippers hoodie boots',
  ],
  [
    'Breakfast',
    'toast porridge eggs cereal honey jam pancake yoghurt crumpet omelette bagel butter milk muesli juice waffle',
  ],
  [
    'Trees and woods',
    'oak birch willow maple pine acorn conker holly beech cedar elm branch moss fern bark leaves',
  ],
  [
    'Music',
    'drum guitar piano violin flute trumpet harp melody rhythm chorus cello tuba banjo song tempo choir',
  ],
  [
    'British cities',
    'london leeds bristol cardiff glasgow york bath derby exeter oxford belfast coventry leicester durham bradford sheffield',
  ],
  [
    'Jobs',
    'doctor baker plumber nurse pilot farmer builder dentist chef lawyer postman vet gardener tailor fireman writer',
  ],
  [
    'Small creatures',
    'ant bee beetle ladybird spider wasp moth butterfly snail slug cricket worm hornet dragonfly earwig centipede',
  ],
  [
    'At the seaside',
    'sand bucket spade pier waves shells pebbles deckchair icecream lighthouse donkey rockpool towel kite seaweed cliff',
  ],
  [
    'Vegetables',
    'carrot potato onion pepper spinach broccoli cabbage leek parsnip celery turnip peas radish lettuce aubergine courgette',
  ],
  [
    'Spices',
    'cumin ginger turmeric saffron cinnamon paprika nutmeg clove cardamom chilli coriander garlic pepper sumac mustard vanilla',
  ],
  [
    'Toolbox',
    'hammer spanner drill saw pliers chisel screws nails ladder level sander clamp wrench tape bolt file',
  ],
  [
    'Camping',
    'tent torch campfire rucksack sleeping compass map pegs lantern blanket hiking stove marsh trail flask boots',
  ],
  [
    'Shapes',
    'circle square triangle oval hexagon cube sphere diamond pentagon cone pyramid rectangle star octagon cylinder spiral',
  ],
  [
    'Feelings',
    'happy calm proud nervous excited sleepy curious cheerful brave grumpy hopeful shy grateful bored cosy surprised',
  ],
  [
    'Time',
    'second minute hour week month year century decade morning evening clock calendar midnight autumn winter noon',
  ],
  [
    'Computers',
    'mouse keyboard screen printer laptop website email password cursor folder browser download pixel software battery cable',
  ],
  [
    'Puddings',
    'trifle custard crumble brownie cheesecake sponge scone flapjack tart sorbet pavlova fudge doughnut jelly cookie eclair',
  ],
  [
    'On the farm',
    'tractor barn sheep cow chicken hay field gate orchard lamb goose wheat plough stable turkey scarecrow',
  ],
]
export const WORDS = lists.map(([name, w]) => ({
  name,
  words: w
    .toUpperCase()
    .split(' ')
    .filter((x) => x.length <= 9),
}))
