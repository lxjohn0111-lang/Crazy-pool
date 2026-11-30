// 8-ball rules (casual WPA flavour) evaluated per shot.

export const SOLIDS = [1, 2, 3, 4, 5, 6, 7];
export const STRIPES = [9, 10, 11, 12, 13, 14, 15];
export const groupOf = (num) => (num >= 1 && num <= 7 ? 'solids' : num >= 9 && num <= 15 ? 'stripes' : num === 8 ? 'eight' : null);
export const otherGroup = (g) => (g === 'solids' ? 'stripes' : g === 'stripes' ? 'solids' : null);

export class Rules {
  constructor() {
    this.groups = [null, null];
    this.breakShot = true;
    this.pottedOrder = []; // nums in potting order (for necromancer etc.)
  }

  get open() {
    return !this.groups[0];
  }

  // nums still on the table of a group
  remaining(world, group) {
    const list = group === 'solids' ? SOLIDS : group === 'stripes' ? STRIPES : [];
    return list.filter((n) => world.balls.some((b) => b.num === n && b.onTable));
  }

  onEight(world, p) {
    const g = this.groups[p];
    return !!g && this.remaining(world, g).length === 0;
  }

  // Which ball numbers may be hit first by player p
  targets(world, p) {
    if (this.open) return [...SOLIDS, ...STRIPES].filter((n) => world.balls.some((b) => b.num === n && b.onTable));
    if (this.onEight(world, p)) return [8];
    return this.remaining(world, this.groups[p]);
  }

  isTarget(world, p, num) {
    return this.targets(world, p).includes(num);
  }

  /**
   * rec: { shooter, firstContact (num|null), potted: [nums in order], cuePotted, cueOff, offTable: [nums], groupsBefore }
   * mods: { noFouls, eightSafe, anyBallFirst, potAnyContinues }
   * returns { foul, reason, continueTurn, winner, assigned, respot: [nums] }
   */
  evaluate(world, rec, mods = {}) {
    const p = rec.shooter;
    const o = 1 - p;
    const res = { foul: false, reason: '', continueTurn: false, winner: null, assigned: false, respot: [], lossReason: '' };
    const wasBreak = this.breakShot;
    this.breakShot = false;
    const objPotted = rec.potted.filter((n) => n >= 1 && n <= 15);
    const eightPotted = objPotted.includes(8);
    const groupNums = objPotted.filter((n) => n !== 8);
    this.pottedOrder.push(...objPotted);

    // ---- fouls
    if (rec.cuePotted) {
      res.foul = true;
      res.reason = 'SCRATCH!';
    } else if (rec.cueOff) {
      res.foul = true;
      res.reason = 'CUE BALL OFF THE TABLE!';
    } else if (rec.firstContact == null) {
      res.foul = true;
      res.reason = 'NO BALL HIT';
    } else if (!mods.anyBallFirst) {
      const legal = rec.targetsBefore;
      if (legal && legal.length && !legal.includes(rec.firstContact)) {
        res.foul = true;
        res.reason = rec.firstContact === 8 ? 'HIT THE 8 FIRST!' : 'WRONG BALL FIRST';
      }
    }
    if (rec.offTable.some((n) => n >= 1 && n <= 15) && !res.foul) {
      res.foul = true;
      res.reason = 'BALL OFF THE TABLE!';
    }
    for (const n of rec.offTable) if (n >= 1 && n <= 15) res.respot.push(n);
    if (mods.noFouls && res.foul) {
      res.forgiven = res.reason;
      res.foul = false;
      res.reason = '';
    }

    // ---- 8 ball
    if (eightPotted) {
      if (wasBreak) {
        res.respot.push(8);
        res.eightRespot = true;
      } else {
        // were all group balls down before the 8 dropped?
        const g = this.groups[p];
        const idx8 = rec.potted.indexOf(8);
        const beforeEight = rec.potted.slice(0, idx8);
        let cleared = false;
        if (g) {
          const remainingNow = this.remaining(world, g);
          // remaining after shot is 0 and none of the group balls dropped after the 8
          const afterEight = rec.potted.slice(idx8 + 1).filter((n) => (g === 'solids' ? SOLIDS : STRIPES).includes(n));
          cleared = remainingNow.length === 0 && afterEight.length === 0;
          void beforeEight;
        }
        if (cleared && !res.foul && !rec.cuePotted) {
          res.winner = p;
          return res;
        }
        if (mods.eightSafe) {
          res.respot.push(8);
          res.eightRespot = true;
          res.eightSaved = true;
        } else {
          res.winner = o;
          res.lossReason = !g || !cleared ? '8-BALL POTTED EARLY!' : 'SCRATCHED ON THE 8!';
          if (res.foul && cleared) res.lossReason = 'FOUL ON THE 8!';
          return res;
        }
      }
    }

    // ---- group assignment
    if (this.open && !wasBreak && !res.foul && groupNums.length) {
      const g = groupNums[0] <= 7 ? 'solids' : 'stripes';
      this.groups[p] = g;
      this.groups[o] = g === 'solids' ? 'stripes' : 'solids';
      res.assigned = true;
    }

    // ---- turn continuation
    if (!res.foul) {
      if (wasBreak) res.continueTurn = groupNums.length > 0;
      else if (this.open) res.continueTurn = groupNums.length > 0;
      else {
        const g = this.groups[p];
        res.continueTurn = groupNums.some((n) => (g === 'solids' ? n <= 7 : n >= 9)) || (mods.potAnyContinues && groupNums.length > 0);
      }
    }
    return res;
  }

  swapGroups() {
    if (this.open) return false;
    this.groups = [this.groups[1], this.groups[0]];
    return true;
  }
}
