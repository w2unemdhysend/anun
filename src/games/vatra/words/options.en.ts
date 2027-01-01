import type { ActionId, Refusal } from '../player/binds';

export interface Options {
  graphics: string;
  controls: string;
  back: string;
  /** What stands at the top while the picture is made anew, and when it did not work. */
  building: string;
  failed: string;
  picture: {
    preset: string;
    presetHint: string;
    own: (preset: string) => string;
    clear: string;
    /** For whoever listens: this row is not as the preset has it. */
    mine: string;
    groups: { size: string; light: string; land: string; film: string; meter: string };
    scale: [name: string, about: string];
    dynamic: [name: string, about: string];
    fps: [name: string, about: string];
    max: string;
    edges: [name: string, about: string];
    edge: Record<'off' | 'msaa' | 'fxaa', string>;
    shadows: [name: string, about: string];
    shadowFar: [name: string, about: string];
    bounce: [name: string, about: string];
    bounces: Record<'off' | 'sky' | 'full', string>;
    ao: [name: string, about: string];
    aos: Record<'off' | 'light' | 'full', string>;
    rays: [name: string, about: string];
    ray: readonly [string, string, string, string];
    glow: [name: string, about: string];
    stone: [name: string, about: string];
    stones: Record<'flat' | 'slopes' | 'deep', string>;
    sharp: [name: string, about: string];
    plants: [name: string, about: string];
    far: [name: string, about: string];
    fars: Record<'near' | 'balanced' | 'far' | 'horizon', string>;
    grain: [name: string, about: string];
    vignette: [name: string, about: string];
    shake: string;
    hitstop: [name: string, about: string];
    meter: [name: string, about: string];
    off: string;
    metres: (n: number) => string;
    times: (n: number) => string;
    size: (w: number, h: number) => string;
    /** Why something here does nothing just now. */
    needs: { shadows: string; slopes: string; last: string; beams: string; calm: string };
    read: (fps: number, ms: number, calls: number) => string;
  };
  keys: {
    title: string;
    sets: string;
    fresh: string;
    classic: string;
    setsHint: string;
    reset: string;
    all: string;
    hint: string;
    first: (action: string, key: string) => string;
    second: (action: string, key: string) => string;
    none: string;
    press: string;
    cancel: string;
    drop: string;
    groups: { walk: string; fight: string; pages: string; view: string };
    resets: (action: string) => string;
    /** All four ways to walk in one line. */
    walk: string;
    taken: (key: string, by: string) => string;
    take: string;
    leave: string;
    refused: Record<Refusal, string>;
    actions: Record<ActionId, string>;
    fixed: readonly (readonly [string, string])[];
  };
  hands: {
    look: string;
    moves: string;
    feel: string;
    thumb: string;
    gamepad: string;
    mouseX: [name: string, about: string];
    mouseY: string;
    invert: string;
    soft: [name: string, about: string];
    fov: [name: string, about: string];
    degrees: (n: number) => string;
    arm: string;
    side: string;
    sides: { right: string; middle: string; left: string };
    runs: [name: string, about: string];
    strikes: [name: string, about: string];
    ways: { hold: string; toggle: string };
    climbs: [name: string, about: string];
    climb: { jump: string; hold: string; always: string };
    dodges: [name: string, about: string];
    dodge: { walk: string; aim: string };
    thumbs: string;
    rests: [name: string, about: string];
    pad: string;
    reset: string;
  };
}

export const en: Options = {
  graphics: 'Graphics',
  controls: 'Controls',
  back: 'Back',
  building: 'Building the new picture. The old one stays until it is ready.',
  failed: 'The new picture could not be built. The old one stays.',
  picture: {
    preset: 'Preset',
    presetHint: 'The same preset works in all of ADUN.io. Choosing one clears what you changed on this page.',
    own: (preset) => `Your own settings, based on ${preset}`,
    clear: 'Back to the preset',
    mine: 'changed by you',
    groups: { size: 'Resolution and speed', light: 'Light', land: 'Stone and land', film: 'Picture', meter: 'Meter' },
    scale: ['Resolution', 'How many pixels are drawn. This changes the speed the most.'],
    dynamic: ['Lower the resolution when it gets slow', 'The picture gets softer for a while when frames take too long.'],
    fps: ['Frames per second', 'At most this many. Fewer keep the device cooler.'],
    max: 'No limit',
    edges: ['Smooth edges', 'MSAA keeps leaves and thin things clean. FXAA is cheaper and a little softer.'],
    edge: { off: 'Off', msaa: 'MSAA', fxaa: 'FXAA' },
    shadows: ['Shadows', 'A larger number gives sharper edges.'],
    shadowFar: ['Shadow distance', 'The same shadow is spread over more ground, so farther ones are softer.'],
    bounce: ['Reflected light', 'Light that comes back from the sky, the ground and polished things.'],
    bounces: { off: 'None', sky: 'From the sky', full: 'All of it' },
    ao: ['Dark corners', 'Darkens places where things touch.'],
    aos: { off: 'Off', light: 'Simple', full: 'Fine' },
    rays: ['Beams and mist', 'Light one can see in the air.'],
    ray: ['Off', 'Painted', 'With dust', 'Followed'],
    glow: ['Glow', 'The same slider as in ADUN.io.'],
    stone: ['Stone', 'Flat is the fastest. With depth, joints move as you walk past.'],
    stones: { flat: 'Flat', slopes: 'With relief', deep: 'With depth' },
    sharp: ['Sharpness of floors', 'How clear stone stays when seen at a flat angle. Costs little.'],
    plants: ['Plants', 'Grass, bushes and small things on the ground.'],
    far: ['View distance', 'How far the land is drawn.'],
    fars: { near: 'Near', balanced: 'Medium', far: 'Far', horizon: 'To the horizon' },
    grain: ['Film grain', 'Fine noise in dark places.'],
    vignette: ['Dark edges', 'Darkens the picture towards its corners.'],
    shake: 'Camera shake',
    hitstop: ['Pause on heavy hits', 'The picture stands still for a blink when a heavy blow lands.'],
    meter: ['Speed in the corner', 'Frames per second, milliseconds and draw calls.'],
    off: 'Off',
    metres: (n) => `${n} m`,
    times: (n) => `${n}×`,
    size: (w, h) => `${w} × ${h}`,
    needs: { shadows: 'Shadows are off.', slopes: 'Needs stone with relief.', last: 'Works from the High preset on, or with dark corners.', beams: 'Without shadows the beams are painted.', calm: 'Eye-Comfort is on and keeps the picture still.' },
    read: (fps, ms, calls) => `${fps} FPS   ${ms.toFixed(1)} ms   ${calls} calls`,
  },
  keys: {
    title: 'Keys',
    sets: 'Ready sets',
    fresh: 'New',
    classic: 'Classic',
    setsHint: 'New: Space jumps, Shift dodges and runs. Classic: Space dodges, F jumps, Shift runs.',
    reset: 'Reset',
    all: 'Reset all keys',
    hint: 'Choose a key, then press the new one. Mouse buttons work too.',
    first: (action, key) => `${action}, first key: ${key}`,
    second: (action, key) => `${action}, second key: ${key}`,
    none: 'none',
    press: 'Press a key',
    cancel: 'Escape leaves it as it is, Backspace takes the key away.',
    drop: 'No key',
    groups: { walk: 'Moving', fight: 'Fighting', pages: 'Pages', view: 'View' },
    resets: (action) => `Reset: ${action}`,
    walk: 'Walk',
    taken: (key, by) => `${key} already does this: ${by}`,
    take: 'Take it',
    leave: 'Leave it',
    refused: { pause: 'Escape always opens the pause.', browser: 'The browser needs this key itself.', ctrl: 'With Ctrl one slip closes the page: Ctrl and W.', numbers: 'Numbers are for elements, flasks and cards.', unknown: 'This key has no name the game could remember.' },
    actions: {
      ahead: 'Walk forward', back: 'Walk back', left: 'Walk left', right: 'Walk right', jump: 'Jump', roll: 'Dodge, dash in the air', sprint: 'Run', climb: 'Climb only',
      primary: 'Strike', heavy: 'Heavy strike', special: 'Special skill', use: 'Open, buy, finish off', gift: 'Gift of the class', heal: 'Health flask', swift: 'Speed flask',
      bag: 'Bag', skills: 'Skills', ways: 'Two paths', stones: 'Waystones', home: 'Sanctuary', camera: 'Change the camera', shoulder: 'Other shoulder', auto: 'Strike automatically', pause: 'Pause',
    },
    fixed: [['1 – 5', 'elements of the Weaver'], ['1, 2', 'flasks of everyone else'], ['Escape', 'pause and back']],
  },
  hands: {
    look: 'Mouse and camera',
    moves: 'Moves',
    feel: 'Movement and view',
    thumb: 'Touch screen',
    gamepad: 'Gamepad',
    mouseX: ['Turning speed, sideways', 'For the mouse and the thumb behind the shoulder.'],
    mouseY: 'Turning speed, up and down',
    invert: 'Invert up and down',
    soft: ['Smoothing', 'Evens out a shaky hand. The view then answers later.'],
    fov: ['Field of view', 'Behind the shoulder. A wider one shows more and looks faster.'],
    degrees: (n) => `${n}°`,
    arm: 'Camera distance',
    side: 'Camera shoulder',
    sides: { right: 'Right', middle: 'Middle', left: 'Left' },
    runs: ['Running', 'After one press you run until you stand still.'],
    strikes: ['Striking', 'After one press you strike until the next one.'],
    ways: { hold: 'Hold', toggle: 'One press' },
    climbs: ['Grabbing ledges', 'When the hero pulls up on an edge without the climbing key.'],
    climb: { jump: 'After a jump', hold: 'While jump is held', always: 'Always' },
    dodges: ['Dodge goes', 'If you stand still, it goes where you look.'],
    dodge: { walk: 'Where I walk', aim: 'Where I aim' },
    thumbs: 'Button size',
    rests: ['Dead zone', 'The middle of the stick that does nothing.'],
    pad: 'Turning speed',
    reset: 'Reset this group',
  },
};
