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

  // Rules that changed in the middle of 2026, each one with the first day it applies.
  const LAW = [
    { from: "2026-01-01", monthHours: 220, sunday: 80 },
    { from: "2026-07-01", monthHours: 220, sunday: 90 },
    { from: "2026-07-15", monthHours: 210, sunday: 90 },
  ];
  const HOLIDAYS = ["2026-06-29", "2026-07-13", "2026-07-20"];
  const OVERTIME = 25;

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

  // One hour of daytime overtime, paid with the rules of the day it was worked.
  function overtimeHour(salary, day) {
    const period = LAW.findLastIndex((law) => law.from <= day);
    const { monthHours, sunday } = LAW[period];
    const special = HOLIDAYS.includes(day) || new Date(day + "T00:00Z").getUTCDay() === 0;
    const part = (percent) => halfUp((salary * percent) / monthHours);
    const hour = part(100);
    const overtime = part(OVERTIME);
    const surcharge = special ? part(sunday) : 0;
    return { period, monthHours, sunday, special, hour, overtime, surcharge, total: hour + overtime + surcharge };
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

  const api = { RULES, LAW, payslip, overtimeHour, createRandom, inventSalaries, runningDifference };
  if (typeof module !== "undefined") module.exports = api;
  else root.Payroll = api;
})(this);
