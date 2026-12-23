// Payroll rules used by the payslip and by the rounding example.
// Every amount is a whole number of Colombian pesos, so there are no floating point errors.
(function (root) {
  "use strict";

  const RULES = {
    year: 2026,
    minimumWage: 1750905,
    transportAllowance: 249095,
    transportLimit: 2, // paid up to this many minimum wages
    solidarityFrom: 4, // charged from this many minimum wages
    health: 4, // percent paid by the employee
    pension: 4,
    solidarity: 1,
  };

  const halfUp = (hundredths) => Math.floor((hundredths + 50) / 100);
  const truncate = (hundredths) => Math.floor(hundredths / 100);

  const paysSolidarity = (salary) => salary >= RULES.minimumWage * RULES.solidarityFrom;

  function payslip(salary) {
    const transportAllowance =
      salary <= RULES.minimumWage * RULES.transportLimit ? RULES.transportAllowance : 0;
    const health = halfUp(salary * RULES.health);
    const pension = halfUp(salary * RULES.pension);
    const solidarityFund = paysSolidarity(salary) ? halfUp(salary * RULES.solidarity) : 0;
    const netPay = salary + transportAllowance - health - pension - solidarityFund;
    return { salary, transportAllowance, health, pension, solidarityFund, netPay };
  }

  // Same 32-bit generator as the game: a seed always produces the same numbers.
  function createRandom(seed) {
    let state = seed >>> 0;
    const next = () => {
      state = (Math.imul(state, 1664525) + 1013904223) >>> 0;
      let x = state;
      x = (x ^ (x >>> 16)) >>> 0;
      x = Math.imul(x, 0x45d9f3b) >>> 0;
      return (x ^ (x >>> 16)) >>> 0;
    };
    const float = () => next() / 4294967296;
    return {
      next,
      float,
      between: (low, high) => low + Math.floor(float() * (high - low + 1)),
      chance: (p) => float() < p,
    };
  }

  function inventSalaries(count, seed) {
    const random = createRandom(seed);
    return Array.from({ length: count }, () => random.between(RULES.minimumWage, 12000000));
  }

  // Running difference, in hundredths of a peso, between adding up the payslips
  // and applying the same percentages to the total without rounding.
  function runningDifference(salaries, mode) {
    const round = mode === "truncate" ? truncate : halfUp;
    let difference = 0;
    return salaries.map((salary) => {
      if (mode === "payslips") return 0; // the ledger adds up the payslips themselves
      const rates = [RULES.health, RULES.pension];
      if (paysSolidarity(salary)) rates.push(RULES.solidarity);
      for (const rate of rates) difference += round(salary * rate) * 100 - salary * rate;
      return difference;
    });
  }

  const api = { RULES, payslip, createRandom, inventSalaries, runningDifference };
  if (typeof module !== "undefined") module.exports = api;
  else root.Payroll = api;
})(this);
