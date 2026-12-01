// Registry of every mutator in the game.
import physics from './list_physics.js';
import table from './list_table.js';
import balls from './list_balls.js';
import visual from './list_visual.js';
import control from './list_control.js';
import rules from './list_rules.js';

export const MUTATORS = [...physics, ...table, ...balls, ...visual, ...control, ...rules];

// Spectacle score: how visually striking a mutator is. The roll weights each mutator by
// its rarity AND its spectacle, so the jaw-dropping ones show up far more often.
const SPECTACLE = [
  'black_hole', 'meteor_shower', 'light_cycles', 'deep_space', 'volcano', 'kraken', 'tornado', 'lava_floor',
  'rainbow_road', 'disco', 'thunderstorm', 'ufo', 'haunted', 'galaxy_swirl', 'underwater', 'chain_reaction',
  'dynamite_cue', 'multiball', 'superstar', 'pac_table', 'portals', 'pinball', 'tsunami', 'moon_gravity', 'shark',
  'time_freeze', 're_rack', 'triple_chaos', 'mini_golf', 'snowball', 'jelly_table', 'blacklight', 'lights_out',
  'bouncy_castle', 'rc_cue', 'time_machine', 'switcheroo',
];
const VISUAL = [
  'ice_rink', 'molasses', 'flubber', 'bowling_ball', 'beach_balls', 'popcorn', 'heavy_metal', 'hyperdrive',
  'bullet_time', 'high_seas', 'earthquake', 'hurricane', 'gravity_flip', 'magnetism', 'force_field', 'on_fire',
  'shrink_ray', 'inflation', 'white_hole', 'gravity_wells', 'boost_pads', 'trampolines', 'conveyor', 'bumper_cars',
  'laser_fence', 'wandering_hole', 'golf_hole', 'cursed_pocket', 'golden_pocket', 'marbles', 'bowling_pins',
  'coin_rush', 'gem_hunt', 'glass_cannon', 'freeze_ray', 'sticky_balls', 'chain_gang', 'bubble_balls', 'eyeballs',
  'emoji_balls', 'hamster', 'split_shot', 'bomb_ball', 'golden_ball', 'pucks', 'paint_party', 'eight_bit',
  'comic_book', 'film_noir', 'predator', 'upside_down', 'carousel', 'happy_hour', 'sniper', 'glitch', 'blizzard',
  'rocket_cue', 'double_tap', 'force_push', 'tractor_tap', 'jump_shot', 'necromancer', 'mega_pockets', 'phantom_cue',
  'oracle', 'tilted', 'magnetic_cue', 'yo_yo', 'body_swap', 'decoys', 'invisible', 'hungry_pockets', 'double_down',
  'shuffle',
];
const SUBTLE = [
  'blindfolded', 'wild_power', 'mirror', 'amnesty', 'free_for_all', 'lucky_eight', 'shot_clock', 'needle_pockets',
  'velcro_rails', 'heavy_eight', 'spin_doctor', 'fisheye', 'ping_pong', 'mega_cue', 'tiny_balls', 'featherweight',
  'fast_forward', 'cue_cam', 'stun_gun', 'jelly_cue', 'full_send', 'air_brake', 'banana_spin', 'pocket_roulette',
];
// 0 subtle, 1 normal, 2 visual, 3 spectacle
for (const m of MUTATORS) m.flair = SPECTACLE.includes(m.id) ? 3 : VISUAL.includes(m.id) ? 2 : SUBTLE.includes(m.id) ? 0 : 1;
export const FLAIR_WEIGHT = [0.4, 1, 1.45, 2.1];

// spectacular-but-friendly mutators used for the very first round a new player sees
export const STARTERS = ['disco', 'black_hole', 'meteor_shower', 'light_cycles', 'rainbow_road', 'galaxy_swirl'];

// sanity: unique ids
const seen = new Set();
for (const m of MUTATORS) {
  if (seen.has(m.id)) console.warn('duplicate mutator id', m.id);
  seen.add(m.id);
}
