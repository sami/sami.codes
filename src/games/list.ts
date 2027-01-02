// The 20 games, in the order they show on /games.
export interface Info {
  slug: string
  name: string
  blurb: string
  how: string[]
  /** Keyboard help, shown on screens with a mouse. */
  keys: string
}

const move = 'Arrow keys to move.'
const point = 'Arrow keys to choose, Enter to tap.'
const drag = 'Arrow keys to choose, Enter to pick up and let go.'

export const GAMES: Info[] = [
  {
    slug: 'pour',
    name: 'Pour',
    blurb: 'Sort the colours into their own tubes.',
    how: [
      'Tap a tube, then tap where to pour it.',
      'You can only pour onto the same colour, or into an empty tube.',
    ],
    keys: point,
  },
  {
    slug: 'mini-golf',
    name: 'Mini Golf',
    blurb: '99 holes. Mind the water.',
    how: [
      'Drag back from anywhere and let go to hit the ball.',
      'Sand slows you down, water costs a shot, and arrows push the ball.',
    ],
    keys: 'Arrow keys to aim and set the power, Space to hit.',
  },
  {
    slug: 'brick-breaker',
    name: 'Brick Breaker',
    blurb: 'Keep the ball up and clear the wall.',
    how: [
      'Slide to move the bat. Tap to launch the ball.',
      'Catch what falls: a wider bat, a slower ball or two extra balls.',
    ],
    keys: 'Left and right arrows to move, Space to launch.',
  },
  {
    slug: 'parking-jam',
    name: 'Parking Jam',
    blurb: 'Shuffle the cars and get the red one out.',
    how: [
      'Drag cars forwards or backwards.',
      'Get the red car to the gap on the right.',
    ],
    keys: drag,
  },
  {
    slug: 'bubble-pop',
    name: 'Bubble Pop',
    blurb: 'Match three and bring the lot down.',
    how: [
      'Drag to aim and let go to shoot. Three or more of a colour will pop.',
      'Shots that pop nothing bring the ceiling down. Tap the small bubble to swap.',
    ],
    keys: 'Left and right arrows to aim, Space to shoot, down arrow to swap.',
  },
  {
    slug: 'road-hop',
    name: 'Road Hop',
    blurb: 'Get the duck across in one piece.',
    how: [
      'Tap to hop forward. Swipe to hop any other way.',
      'Dodge the traffic and ride the logs over water.',
    ],
    keys: move,
  },
  {
    slug: 'pipes',
    name: 'Pipes',
    blurb: 'Turn the pipes until the water reaches everywhere.',
    how: [
      'Tap a pipe to turn it.',
      'Join every pipe to the tap in the middle, with no open ends.',
    ],
    keys: point,
  },
  {
    slug: 'snake',
    name: 'Snake',
    blurb: 'The old phone one, with walls in the way.',
    how: [
      'Swipe to steer. Eat all the apples to finish the level.',
      'Don’t hit the walls or your own tail.',
    ],
    keys: 'Arrow keys to steer.',
  },
  {
    slug: 'join-up',
    name: 'Join Up',
    blurb: 'Link every pair without crossing a line.',
    how: [
      'Drag from a dot to its match.',
      'Lines can’t cross, and every square has to be filled.',
    ],
    keys: drag,
  },
  {
    slug: 'pin-wheel',
    name: 'Pin Wheel',
    blurb: 'One tap, one pin. Don’t touch the others.',
    how: [
      'Tap to throw a pin at the wheel.',
      'Use them all without hitting one that’s already there.',
    ],
    keys: 'Space to throw.',
  },
  {
    slug: 'box-push',
    name: 'Box Push',
    blurb: 'Push every box onto a mark. No pulling.',
    how: [
      'Swipe to walk. Walk into a box to push it.',
      'Get every box onto a mark. Undo is there if one gets stuck.',
    ],
    keys: move,
  },
  {
    slug: 'word-hunt',
    name: 'Word Hunt',
    blurb: 'Find the words hiding in the letters.',
    how: [
      'Drag across a word to mark it.',
      'Words start off going across and down. Later they go every way.',
    ],
    keys: drag,
  },
  {
    slug: 'slippy',
    name: 'Slippy',
    blurb: 'You can’t stop on ice until something stops you.',
    how: [
      'Swipe to slide. The penguin keeps going until it hits something.',
      'Pick up every fish, then reach the igloo.',
    ],
    keys: move,
  },
  {
    slug: 'picture-grid',
    name: 'Picture Grid',
    blurb: 'Use the numbers to find the little creature.',
    how: [
      'The numbers say how many squares in a row are filled, in order.',
      'Fill those squares. Use crosses to mark the ones you know are empty.',
    ],
    keys: 'Arrow keys to choose, Enter to fill, X to switch to crosses.',
  },
  {
    slug: 'mines',
    name: 'Mines',
    blurb: 'You never have to guess. Honest.',
    how: [
      'A number says how many mines touch that square.',
      'Tap to dig. Hold, or switch to flags, to mark a mine.',
    ],
    keys: 'Arrow keys to choose, Enter to dig, X to switch to flags.',
  },
  {
    slug: 'one-line',
    name: 'One Line',
    blurb: 'Cover every square in a single line.',
    how: [
      'Drag from the dot through every square once.',
      'Drag back over the line to undo it.',
    ],
    keys: move,
  },
  {
    slug: 'add-up',
    name: 'Add Up',
    blurb: 'Hit the number before the clock runs out.',
    how: [
      'Tap tiles that add up to the number at the top.',
      'Clear them all before time runs out. The clock starts on your first tap.',
    ],
    keys: point,
  },
  {
    slug: 'sudoku',
    name: 'Sudoku',
    blurb: 'Starts tiny, ends properly hard.',
    how: [
      'Every row, column and box needs each number once.',
      'Tap a square, then a number. Use notes for the ones you’re not sure about.',
    ],
    keys: 'Arrow keys to choose, number keys to fill, X for notes.',
  },
  {
    slug: 'pairs',
    name: 'Pairs',
    blurb: 'Remember where you saw it.',
    how: [
      'Turn over two cards at a time and find the matches.',
      'Look closely, because some are the same shape in another colour.',
    ],
    keys: point,
  },
  {
    slug: 'lights-off',
    name: 'Lights Off',
    blurb: 'Turn one off and its neighbours flip too.',
    how: [
      'Tap a light to flip it and the ones around it.',
      'The pattern at the bottom shows which ones flip. Turn them all off.',
    ],
    keys: point,
  },
]
