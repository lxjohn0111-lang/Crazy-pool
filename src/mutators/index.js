// Registry of every mutator in the game.
import physics from './list_physics.js';
import table from './list_table.js';
import balls from './list_balls.js';
import visual from './list_visual.js';
import control from './list_control.js';
import rules from './list_rules.js';

export const MUTATORS = [...physics, ...table, ...balls, ...visual, ...control, ...rules];

// spectacular-but-friendly mutators used for the very first round a new player sees
export const STARTERS = ['blacklight', 'mega_pockets', 'disco', 'hungry_pockets', 'golden_pocket'];

// sanity: unique ids
const seen = new Set();
for (const m of MUTATORS) {
  if (seen.has(m.id)) console.warn('duplicate mutator id', m.id);
  seen.add(m.id);
}
