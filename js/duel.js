// A small fight for this page. It uses the same random generator as the game,
// so a seed always gives the same events.
(function (root) {
  "use strict";
  const { createRandom } = typeof module !== "undefined" ? require("./payroll.js") : root.Payroll;

  const FIGHTERS = {
    jaguar: { hp: 134, every: 24, low: 11, high: 20, crit: 0.22, block: 0 },
    guardian: { hp: 158, every: 31, low: 12, high: 22, crit: 0.06, block: 0.24 },
  };

  function fight(seed) {
    const random = createRandom(seed);
    const hp = { jaguar: FIGHTERS.jaguar.hp, guardian: FIGHTERS.guardian.hp };
    const turn = { jaguar: FIGHTERS.jaguar.every, guardian: FIGHTERS.guardian.every };
    const events = [];
    while (hp.jaguar > 0 && hp.guardian > 0) {
      const actor = turn.jaguar <= turn.guardian ? "jaguar" : "guardian";
      const target = actor === "jaguar" ? "guardian" : "jaguar";
      const unit = FIGHTERS[actor];
      const crit = random.chance(unit.crit);
      const blocked = random.chance(FIGHTERS[target].block);
      let damage = random.between(unit.low, unit.high);
      if (crit) damage *= 2;
      if (blocked) damage = Math.floor(damage / 2);
      hp[target] = Math.max(0, hp[target] - damage);
      events.push({ tick: turn[actor], actor, target, damage, crit, blocked, hp: hp[target] });
      turn[actor] += unit.every;
    }
    return { seed, events, winner: hp.jaguar > 0 ? "jaguar" : "guardian", print: fingerprint(events) };
  }

  // FNV-1a over the whole fight: two equal fights share the same eight characters.
  function fingerprint(events) {
    let hash = 0x811c9dc5;
    for (const char of JSON.stringify(events)) {
      hash = Math.imul(hash ^ char.charCodeAt(0), 0x01000193) >>> 0;
    }
    return hash.toString(16).toUpperCase().padStart(8, "0");
  }

  const api = { FIGHTERS, fight };
  if (typeof module !== "undefined") module.exports = api;
  else root.Duel = api;
})(this);
