(function () {
  "use strict";
  const { RULES, payslip, overtimeHour, inventSalaries, runningDifference } = window.Payroll;
  const { FIGHTERS, fight } = window.Duel;
  const { page, live } = window.Texts;

  const $ = (selector, from = document) => from.querySelector(selector);
  const $$ = (selector, from = document) => [...from.querySelectorAll(selector)];
  const calm = matchMedia("(prefers-reduced-motion: reduce)");
  const el = (tag, text, className) => {
    const node = document.createElement(tag);
    if (text != null) node.textContent = text;
    if (className) node.className = className;
    return node;
  };

  let lang = "en";
  let t = live.en;
  const number = (value, digits = 0) =>
    new Intl.NumberFormat(t.locale, { minimumFractionDigits: digits, maximumFractionDigits: digits })
      .format(value).replace("-", "−");

  /* ---------- payslip ---------- */
  const slip = $("#slip");
  const salaryInput = $("#salary");
  const range = $("#range");
  const MAX = 12000000;
  const atLimit = payslip(RULES.minimumWage * RULES.transportLimit);
  let salary = 4200000;
  let clamped = "";

  const fromRange = (step) => (step === 0 ? RULES.minimumWage : 1750000 + step * 50000);
  const toRange = (value) => Math.round((value - 1750000) / 50000);

  function setSalary(value, source) {
    const wanted = Number.isFinite(value) ? Math.round(value) : salary;
    clamped = wanted < RULES.minimumWage ? "min" : wanted > MAX ? "max" : "";
    salary = Math.min(MAX, Math.max(RULES.minimumWage, wanted));
    if (source !== "range") range.value = toRange(salary);
    drawSlip();
  }

  function drawRow(id, value, sign) {
    const row = $("#r-" + id);
    const text = value ? sign + number(value) : "0";
    const off = value === 0;
    if (row.classList.contains("off") && !off) {
      row.classList.add("hit");
      setTimeout(() => row.classList.remove("hit"), 260);
    }
    row.classList.toggle("off", off);
    $("td", row).textContent = text;
  }

  function drawSlip() {
    const p = payslip(salary);
    salaryInput.value = number(salary);
    range.setAttribute("aria-valuetext", t.pesos(number(salary)));
    const share = range.value / range.max;
    range.style.setProperty("--fill", `calc(15px + ${share} * (100% - 30px))`);
    drawRow("salary", p.salary, "");
    drawRow("transport", p.transportAllowance, "");
    drawRow("health", p.health, "−");
    drawRow("pension", p.pension, "−");
    drawRow("solidarity", p.solidarityFund, "−");
    $("#r-net td").textContent = number(p.netPay);

    let note = t.noteMid;
    if (clamped === "min") note = t.noteMin(number(RULES.minimumWage));
    else if (clamped === "max") note = t.noteMax(number(MAX));
    else if (p.transportAllowance) note = t.noteLow;
    else if (p.netPay < atLimit.netPay) note = t.noteCliff(number(p.netPay), number(atLimit.netPay));
    else if (p.solidarityFund) note = t.noteHigh;
    if ($("#note").textContent !== note) $("#note").textContent = note;

    const answer = `GET /api/payslips/preview?salary=${salary}&year=${RULES.year}\n\n` + JSON.stringify(p, null, 2);
    paint($("#json"), answer, "json");
  }

  range.addEventListener("input", () => setSalary(fromRange(+range.value), "range"));
  salaryInput.addEventListener("focus", () => salaryInput.select());
  salaryInput.addEventListener("change", () => {
    const digits = salaryInput.value.replace(/\D/g, "");
    setSalary(digits ? Number(digits) : NaN);
  });
  $("#marks").addEventListener("click", (event) => {
    const button = event.target.closest("button");
    if (button) setSalary(RULES.minimumWage * button.dataset.times);
  });
  slip.addEventListener("submit", (event) => {
    event.preventDefault();
    salaryInput.blur();
  });

  /* ---------- code colours ---------- */
  const WORDS = {
    sql: "CREATE|TABLE|INSERT|INTO|VALUES|NOT|NULL|PRIMARY|KEY|INT|DECIMAL|DROP",
    java: "public|private|static|final|class|return|async|function|try|await|catch|if|instanceof|throw|true|false",
    ts: "export|class|private|readonly|new|true|false|this",
    json: "GET|true|false",
  };
  function paint(code, source, kind) {
    const pattern = new RegExp(
      `(?<c>--.*|//.*)|(?<s>"[^"]*"|'[^']*')|(?<a>@\\w+)|(?<k>\\b(?:${WORDS[kind]})\\b)|(?<n>\\b\\d[\\d_.]*\\b)`, "g");
    const parts = [];
    let last = 0;
    for (const match of source.matchAll(pattern)) {
      parts.push(source.slice(last, match.index));
      const type = Object.keys(match.groups).find((key) => match.groups[key] !== undefined);
      parts.push(el("span", match[0], type));
      last = match.index + match[0].length;
    }
    parts.push(source.slice(last));
    code.replaceChildren(...parts);
  }
  $$("code[data-hl]").forEach((code) => code.textContent && paint(code, code.textContent, code.dataset.hl));

  /* ---------- rounding chart ---------- */
  const PEOPLE = 1000;
  const plot = $("#plot");
  const svg = $("svg", plot);
  const tip = $(".tip", plot);
  let peopleSeed = 2026;
  let mode = "round";
  let series = {};
  let shown = PEOPLE;
  let point = null;
  let frame = 0;
  let scale = null;

  function calculate() {
    const salaries = inventSalaries(PEOPLE, peopleSeed);
    for (const name of ["truncate", "round", "payslips"]) {
      series[name] = [0, ...runningDifference(salaries, name)].map((d) => d / 100);
    }
  }
  const signed = (value) => (value > 0 ? "+" : "") + number(value, Number.isInteger(value) ? 0 : 2);

  function niceTicks(low, high) {
    const raw = (high - low) / 4;
    const power = 10 ** Math.floor(Math.log10(raw));
    const step = [1, 2, 5, 10].map((m) => m * power).find((s) => s >= raw);
    const ticks = [];
    for (let v = Math.ceil(low / step) * step; v <= high + 1e-9; v += step) ticks.push(Math.round(v * 100) / 100);
    return ticks;
  }

  const shape = (name, attributes, text) => {
    const node = document.createElementNS("http://www.w3.org/2000/svg", name);
    for (const key in attributes) node.setAttribute(key, attributes[key]);
    if (text != null) node.textContent = text;
    return node;
  };

  function drawChart() {
    const width = plot.clientWidth;
    const height = plot.clientHeight;
    if (!width) return;
    const data = series[mode];
    let low = Math.min(0, ...data);
    let high = Math.max(0, ...data);
    if (high - low < 20) { const pad = (20 - (high - low)) / 2; low -= pad; high += pad; }
    const room = (high - low) * 0.08;
    low -= room; high += room;
    const left = 58, right = 16, top = 12, bottom = 28;
    const x = (i) => left + (i / PEOPLE) * (width - left - right);
    const y = (v) => top + ((high - v) / (high - low)) * (height - top - bottom);
    scale = { x, y, left, right, width };

    const nodes = [];
    for (const tick of niceTicks(low, high)) {
      nodes.push(shape("line", { x1: left, x2: width - right, y1: y(tick), y2: y(tick), stroke: tick === 0 ? "#9dbbae" : "#27473c", "stroke-width": 1 }));
      nodes.push(shape("text", { x: left - 10, y: y(tick) + 5, "text-anchor": "end" }, number(tick)));
    }
    for (const i of width < 460 ? [0, 500, 1000] : [0, 250, 500, 750, 1000]) {
      nodes.push(shape("text", { x: x(i), y: height - 4, "text-anchor": i === 0 ? "start" : i === PEOPLE ? "end" : "middle" }, number(i)));
    }
    let path = "";
    for (let i = 0; i <= shown; i++) path += (i ? "L" : "M") + x(i).toFixed(1) + " " + y(data[i]).toFixed(1);
    nodes.push(shape("path", { d: path, fill: "none", stroke: "#f2b84b", "stroke-width": 2, "stroke-linejoin": "round", "stroke-linecap": "round" }));

    const at = point ?? shown;
    if (point != null) nodes.push(shape("line", { x1: x(at), x2: x(at), y1: top, y2: height - bottom, stroke: "#9dbbae", "stroke-width": 1 }));
    nodes.push(shape("circle", { cx: x(at), cy: y(data[at]), r: 6, fill: "#f2b84b", stroke: "#0f1f1a", "stroke-width": 2 }));
    if (point == null && shown === PEOPLE) {
      const end = data[PEOPLE];
      const label = end === 0 ? t.match : signed(end);
      const below = y(end) < height / 2;
      nodes.push(shape("text", { x: width - right, y: y(end) + (below ? 30 : -16), "text-anchor": "end", class: "end" }, label));
    }
    svg.replaceChildren(...nodes);

    tip.hidden = point == null;
    if (point != null) {
      tip.replaceChildren(el("b", signed(data[point])), document.createTextNode(t.payslipN(number(point))));
      const half = tip.offsetWidth;
      const spot = x(point) + 14 + half > width ? x(point) - half - 14 : x(point) + 14;
      tip.style.transform = `translate(${Math.max(0, spot)}px, 8px)`;
    }
    plot.setAttribute("aria-label", t.chartLabel(signed(data[PEOPLE])));
  }

  function runChart() {
    cancelAnimationFrame(frame);
    point = null;
    for (const name in series) $("#d-" + name).textContent = signed(series[name][PEOPLE]);
    if (calm.matches) { shown = PEOPLE; drawChart(); return; }
    let start = null;
    const step = (now) => {
      start ??= now;
      const progress = Math.min(1, (now - start) / 1100);
      shown = Math.round(progress * PEOPLE);
      drawChart();
      if (progress < 1) frame = requestAnimationFrame(step);
    };
    shown = 0;
    frame = requestAnimationFrame(step);
  }

  $("#modes").addEventListener("change", (event) => { mode = event.target.value; runChart(); });
  $("#rerun").addEventListener("click", () => { peopleSeed += 1; calculate(); runChart(); });
  const readPoint = (event) => {
    if (!scale || shown < PEOPLE) return;
    const box = plot.getBoundingClientRect();
    const ratio = (event.clientX - box.left - scale.left) / (scale.width - scale.left - scale.right);
    point = Math.round(Math.min(1, Math.max(0, ratio)) * PEOPLE);
    drawChart();
  };
  plot.addEventListener("pointermove", readPoint);
  plot.addEventListener("pointerdown", readPoint);
  const leave = () => { point = null; drawChart(); };
  plot.addEventListener("pointerleave", leave);
  plot.addEventListener("blur", leave);
  plot.addEventListener("keydown", (event) => {
    const move = { ArrowLeft: -25, ArrowRight: 25, Home: -PEOPLE, End: PEOPLE }[event.key];
    if (!move) return;
    event.preventDefault();
    point = Math.min(PEOPLE, Math.max(0, (point ?? PEOPLE) + move));
    drawChart();
  });
  const chartSize = new ResizeObserver(() => drawChart());
  chartSize.observe(plot);

  /* ---------- steps ---------- */
  const tabs = $$("#steps [role=tab]");
  function openTab(index, focus) {
    tabs.forEach((tab, i) => {
      tab.setAttribute("aria-selected", i === index);
      tab.tabIndex = i === index ? 0 : -1;
      tab.classList.toggle("done", i < index);
      $("#" + tab.getAttribute("aria-controls")).hidden = i !== index;
    });
    if (focus) tabs[index].focus();
  }
  tabs.forEach((tab, i) => {
    tab.addEventListener("click", () => openTab(i));
    tab.addEventListener("keydown", (event) => {
      const next = { ArrowRight: i + 1, ArrowLeft: i - 1, Home: 0, End: tabs.length - 1 }[event.key];
      if (next === undefined) return;
      event.preventDefault();
      openTab((next + tabs.length) % tabs.length, true);
    });
  });

  /* ---------- webhooks ---------- */
  const KEEP_DAYS = 30;
  const CUSTOMERS = [["Laura Gómez", "laura@example.com"], ["Mateo Ruiz", "mateo@example.com"], ["Emily Clark", "emily@example.com"], ["Samuel Ortiz", "samuel@example.com"]];
  const hook = { day: 1, next: 1001, rows: [], last: null, hit: null, verdict: ["ready"] };

  const noticeId = (n) => {
    const value = (Math.imul(n, 2654435761) >>> 0).toString(16).padStart(8, "0");
    return value.slice(0, 4) + "-" + value.slice(4);
  };
  function newOrder() {
    const n = hook.next++;
    const [name, mail] = CUSTOMERS[n % CUSTOMERS.length];
    return { id: noticeId(n), order: "#" + n, day: hook.day, name, mail, valid: true };
  }
  // Same decision as createWebhookEvent in the project: the notice number is unique.
  function receive(event) {
    hook.last = event;
    if (!event.valid) { hook.hit = null; hook.verdict = ["fake"]; return; }
    const repeated = hook.rows.some((row) => row.id === event.id);
    if (!repeated) hook.rows.push({ id: event.id, order: event.order, day: hook.day });
    hook.hit = event.id;
    hook.verdict = [repeated ? "dup" : "new", event.order];
  }
  function passDays(days) {
    hook.day += days;
    const before = hook.rows.length;
    hook.rows = hook.rows.filter((row) => hook.day - row.day <= KEEP_DAYS);
    hook.hit = null;
    hook.verdict = ["days", before - hook.rows.length];
  }
  function drawHook() {
    const e = hook.last;
    const k = t.reqKeys;
    const body = $("#reqBody");
    body.replaceChildren();
    const line = (label, value, dropped) => {
      const dd = el("dd");
      dd.append(el("span", value, dropped ? "drop" : ""));
      if (dropped) dd.append(el("em", t.dropped));
      body.append(el("dt", label), dd);
    };
    line(k.signature, e.valid ? t.valid : t.invalid);
    line(k.from, e.id);
    line(k.order, e.order);
    line(k.at, t.day(e.day));
    line(k.name, e.name, true);
    line(k.mail, e.mail, true);

    const [kind, value] = hook.verdict;
    const text = { ready: t.vReady, new: t.vNew(value), dup: t.vDup(value), fake: t.vFake, days: t.vDays(value) }[kind];
    const box = $("#verdict");
    box.className = "verdict " + ({ new: "ok", dup: "dup", fake: "no" }[kind] || "");
    $("b", box).textContent = text[0];
    $("span", box).textContent = text[1];

    $("#day").textContent = t.day(hook.day);
    const rows = hook.rows.slice(-6).reverse().map((row) => {
      const tr = el("tr", null, row.id === hook.hit ? "hit" : "");
      tr.append(el("td", row.order), el("td", row.id), el("td", t.age(hook.day - row.day)));
      return tr;
    });
    if (!rows.length) {
      const tr = el("tr", null, "gone");
      const td = el("td", t.empty);
      td.colSpan = 3;
      tr.append(td);
      rows.push(tr);
    }
    $("#db").replaceChildren(...rows);
  }
  let lastReal = null;
  $("#actions").addEventListener("click", (event) => {
    const act = event.target.closest("button")?.dataset.act;
    if (!act) return;
    if (act === "new") receive((lastReal = newOrder()));
    if (act === "again") receive(lastReal);
    if (act === "fake") receive({ ...lastReal, id: "0000-0000", order: "#9999", day: hook.day, valid: false });
    if (act === "days") passDays(10);
    drawHook();
  });
  lastReal = newOrder();
  receive(lastReal);
  hook.hit = null;
  hook.verdict = ["ready"];

  /* ---------- fight ---------- */
  const log = $("#log");
  const seedInput = $("#seed");
  const history = [];
  let current = null;
  let timer = 0;

  function logLine(e) {
    const li = el("li");
    li.append(el("span", number(e.tick / 10, 1) + " s"), el("span", t.hits(e, t.short[e.actor], t.short[e.target])));
    return li;
  }
  function drawFight(count) {
    const hp = { jaguar: FIGHTERS.jaguar.hp, guardian: FIGHTERS.guardian.hp };
    const seen = current.events.slice(0, count);
    for (const e of seen) hp[e.target] = e.hp;
    for (const who of ["jaguar", "guardian"]) {
      $(`#b-${who} output`).textContent = `${hp[who]}/${FIGHTERS[who].hp}`;
      $(`#b-${who} u`).style.transform = `scaleX(${hp[who] / FIGHTERS[who].hp})`;
    }
    const lines = seen.map(logLine);
    if (count >= current.events.length) {
      const li = el("li", null, "win");
      li.append(el("span", ""), el("span", t.wins(t.short[current.winner])));
      lines.push(li);
    }
    log.replaceChildren(...lines);
    log.scrollTop = log.scrollHeight;
  }
  function drawHistory() {
    $("#prints").replaceChildren(...history.map((h) =>
      el("li", t.print(h.seed, h.print) + (h.again ? ` (${t.same})` : ""), h.again ? "same" : "")));
  }
  function startFight(seed, instant) {
    clearInterval(timer);
    current = fight(seed);
    const again = history.some((h) => h.seed === seed && h.print === current.print);
    history.unshift({ seed, print: current.print, again });
    history.length = Math.min(history.length, 4);
    let count = instant || calm.matches ? current.events.length : 0;
    current.shown = count;
    drawFight(count);
    drawHistory();
    if (count) return;
    timer = setInterval(() => {
      current.shown = ++count;
      drawFight(count);
      if (count >= current.events.length) clearInterval(timer);
    }, 170);
  }
  $("#duelForm").addEventListener("submit", (event) => {
    event.preventDefault();
    const seed = Number(seedInput.value.replace(/\D/g, "")) || 0;
    seedInput.value = seed;
    startFight(seed);
  });
  $("#other").addEventListener("click", () => {
    const seed = 1 + Math.floor(Math.random() * 9999);
    seedInput.value = seed;
    startFight(seed);
  });

  /* ---------- one hour of overtime, by date ---------- */
  const HOUR_SALARY = 2310000;
  const WEEKDAY = { 1: "2026-06-30", 2: "2026-07-14" }; // last ordinary day before each change
  const SUNDAY = { 1: "2026-06-28", 2: "2026-07-12" };
  const daysBox = $("#days");
  const utc = (day) => new Date(day + "T00:00Z");
  const say = (day, options) => {
    const text = new Intl.DateTimeFormat(t.locale, { ...options, timeZone: "UTC" }).format(utc(day));
    return text[0].toUpperCase() + text.slice(1);
  };
  const DAYS = Array.from({ length: 35 }, (_, i) => new Date(Date.UTC(2026, 5, 22 + i)).toISOString().slice(0, 10));
  let chosenDay = "2026-07-15";

  for (const day of DAYS.slice(0, 7)) daysBox.append(Object.assign(el("span", "", "wd"), { ariaHidden: "true" }));
  for (const day of DAYS) {
    const { period, special } = overtimeHour(HOUR_SALARY, day);
    const label = el("label", null, `p${period}${special ? " special" : ""}`);
    const input = Object.assign(el("input"), { type: "radio", name: "day", value: day, checked: day === chosenDay });
    label.append(input, el("b", String(utc(day).getUTCDate())), el("small"));
    daysBox.append(label);
  }
  daysBox.addEventListener("change", (event) => {
    chosenDay = event.target.value;
    drawHour();
  });

  function drawHour() {
    const pay = overtimeHour(HOUR_SALARY, chosenDay);
    $("#hourDay").textContent = say(chosenDay, { weekday: "long", month: "long", day: "numeric" });
    $("#h-salary").textContent = number(HOUR_SALARY);
    $("#h-hours").textContent = t.hHours(pay.monthHours);
    $("#h-hour").textContent = number(pay.hour);
    $("#h-overtime").textContent = "+" + number(pay.overtime);
    $("#h-sunday").classList.toggle("off", !pay.special);
    $("#h-sunday th").textContent = pay.special ? t.hSunday(pay.sunday) : t.hPlain;
    $("#h-sunday td").textContent = pay.special ? "+" + number(pay.surcharge) : "0";
    $("#h-total").textContent = number(pay.total);
    const last = (pay.special ? SUNDAY : WEEKDAY)[pay.period];
    const before = last && { special: pay.special, total: number(overtimeHour(HOUR_SALARY, last).total) };
    $("#hourNote").textContent = t.hourNotes[pay.period](before);
  }
  function drawDays() {
    $$(".wd", daysBox).forEach((node, i) => { node.textContent = say(DAYS[i], { weekday: "short" }).replace(".", ""); });
    $$("label", daysBox).forEach((label, i) => {
      const date = utc(DAYS[i]);
      const first = i === 0 || date.getUTCDate() === 1;
      $("small", label).textContent = first ? t.monthShort[date.getUTCMonth() - 5] : "";
      const holiday = label.classList.contains("special") && date.getUTCDay() !== 0;
      $("input", label).ariaLabel = say(DAYS[i], { weekday: "long", month: "long", day: "numeric" }) + (holiday ? `, ${t.holiday}` : "");
    });
    drawHour();
  }

  /* ---------- a block at night ---------- */
  // Same drawing as the progress bar of Luz en mi cuadra. x, width, height and color of each house.
  const HOUSES = [[0, 25, 17, 0], [27, 21, 22, 1], [50, 28, 14, 2], [82, 24, 19, 1], [108, 20, 24, 0], [130, 26, 16, 2], [158, 24, 20, 0], [184, 19, 13, 1], [205, 19, 21, 2]];
  const STARS = [[14, 4], [39, 9], [61, 3], [88, 7], [119, 2], [141, 8], [170, 4], [196, 7], [215, 3]];
  const LAMPS = Array.from({ length: 8 }, (_, i) => ({ x: 28 * i + 10, on: i < 2 }));
  const GROUND = 42;
  const street = $("#street");
  const rect = (className, x, y, width, height) => shape("rect", { class: className, x, y, width, height });

  function buildStreet() {
    const view = shape("svg", { viewBox: "0 0 224 46", "shape-rendering": "crispEdges", "aria-hidden": "true" });
    view.append(...STARS.map(([x, y]) => rect("star", x, y, 1, 1)));
    for (const [x, width, height, color] of HOUSES) {
      const house = shape("g", { class: `house h${color}`, "data-middle": x + width / 2 });
      house.append(rect("wall", x, GROUND - height, width, height), rect("roof", x - 1, GROUND - height - 2, width + 2, 2),
        rect("door", x + width - 8, GROUND - 8, 5, 8), rect("pane", x + 3, GROUND - 9, 5, 4));
      view.append(house);
    }
    view.append(rect("road", 0, GROUND, 224, 4));
    street.append(view);
    LAMPS.forEach((lamp, i) => {
      const { x } = lamp;
      lamp.drawing = shape("g");
      lamp.drawing.append(shape("path", { class: "beam", d: `M${x + 5} 14h4v4h1v4h1v4h1v4h1v4h1v4h1v4h-16v-4h1v-4h1v-4h1v-4h1v-4h1v-4h1z` }),
        shape("path", { class: "post", d: `M${x} 11h8v1h-7v30h-1z` }), rect("bulb", x + 5, 12, 4, 2));
      view.append(lamp.drawing);
      lamp.button = Object.assign(el("button"), { type: "button" });
      lamp.button.style.left = `${i * 12.5}%`;
      lamp.button.addEventListener("click", () => { lamp.on = !lamp.on; drawStreet(); });
      street.append(lamp.button);
    });
  }
  function drawStreet() {
    LAMPS.forEach((lamp, i) => {
      lamp.drawing.setAttribute("class", lamp.on ? "on" : "");
      lamp.button.setAttribute("aria-pressed", lamp.on);
      lamp.button.setAttribute("aria-label", t.lamp(i + 1));
    });
    for (const house of $$(".house", street)) {
      house.classList.toggle("warm", LAMPS.some((lamp) => lamp.on && Math.abs(lamp.x + 5 - house.dataset.middle) < 17));
    }
    $("#blockNote").textContent = t.block(LAMPS.filter((lamp) => lamp.on).length, LAMPS.length);
  }
  buildStreet();

  /* ---------- time in Neiva ---------- */
  function drawClock() {
    const now = new Date();
    const time = new Intl.DateTimeFormat(t.locale, { hour: "numeric", minute: "2-digit", timeZone: "America/Bogota" }).format(now)
      .replace(/\s/g, "\u00a0");
    $("#clock").textContent = t.clock(time);
  }
  setInterval(drawClock, 15000);

  /* ---------- language ---------- */
  const english = {};
  const TARGETS = [["data-t", null], ["data-t-label", "aria-label"], ["data-t-alt", "alt"], ["data-t-src", "src"], ["data-t-href", "href"]];
  for (const [mark, attribute] of TARGETS) {
    for (const node of $$(`[${mark}]`)) {
      english[node.getAttribute(mark)] = attribute ? node.getAttribute(attribute) : node.textContent;
    }
  }
  function setLanguage(next, remember) {
    lang = next === "es" ? "es" : "en";
    t = live[lang];
    const words = lang === "es" ? page : english;
    for (const [mark, attribute] of TARGETS) {
      for (const node of $$(`[${mark}]`)) {
        const text = words[node.getAttribute(mark)];
        if (attribute) node.setAttribute(attribute, text);
        else node.textContent = text;
      }
    }
    document.documentElement.lang = lang;
    document.title = t.title;
    $("#lang").textContent = t.toggle;
    $("#lang").lang = t.toggleLang;
    $$("#marks button").forEach((b) => b.setAttribute("aria-label", t.times(+b.dataset.times)));
    drawSlip();
    for (const name in series) $("#d-" + name).textContent = signed(series[name][PEOPLE]);
    drawChart();
    drawHook();
    drawFight(current.shown);
    drawHistory();
    drawDays();
    drawStreet();
    drawClock();
    if (!remember) return;
    try { localStorage.setItem("lang", lang); } catch { /* private mode */ }
    const url = new URL(location);
    if (lang === "es") url.searchParams.set("lang", "es");
    else url.searchParams.delete("lang");
    try { window.history.replaceState(null, "", url); } catch { /* opened as a file */ }
  }
  $("#lang").addEventListener("click", () => setLanguage(lang === "en" ? "es" : "en", true));

  calculate();
  startFight(42, true);
  let saved = null;
  try { saved = localStorage.getItem("lang"); } catch { /* private mode */ }
  setLanguage(new URLSearchParams(location.search).get("lang") || saved || "en");

  // The payslip prints itself only when somebody is looking; the timer makes sure it never stays blank.
  if (!calm.matches && !document.hidden && scrollY < 40) {
    slip.classList.add("printing");
    setTimeout(() => slip.classList.remove("printing"), 1300);
  }
})();
