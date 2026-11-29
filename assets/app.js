/**
 * SoloOps Calculators — UI wiring.
 * Reads the forms, calls the pure functions in calc.js and renders the
 * result cards. No network, no storage, no cookies.
 */
import {
  GUMROAD_FEES,
  calcProductProfit,
  calcFreelanceRate,
  calcAiRoi,
  formatUSD,
  formatCount,
  formatNumber,
  formatPercent,
  num,
} from "./calc.js";

const SITE_URL = "https://puleun58-collab.github.io/solo-ops-tools/";

const TABS = ["product", "rate", "ai"];

const DEFAULTS = {
  product: {
    "p-price": "29",
    "p-units": "20",
    "p-goal": "1000",
    "p-extra": "0",
    "p-fee-platform": "10",
    "p-fee-fixed": "0.50",
    "p-fee-proc": "2.9",
    "p-fee-procfix": "0.30",
    "p-fee-discover": "30",
  },
  rate: {
    "r-goal": "60000",
    "r-weeks": "48",
    "r-hours": "30",
    "r-nonbill": "30",
    "r-buffer": "30",
    "r-projhours": "20",
    "r-margin": "15",
  },
  ai: {
    "a-tasks": "200",
    "a-minutes": "10",
    "a-rate": "60",
    "a-sub": "20",
    "a-in": "1200",
    "a-out": "500",
    "a-inprice": "3",
    "a-outprice": "15",
    "a-callprice": "0.05",
  },
};

const state = { product: null, rate: null, ai: null };

/* ------------------------------------------------------------------ */
/* Tiny DOM helpers                                                    */
/* ------------------------------------------------------------------ */

const byId = (id) => document.getElementById(id);

function readNum(id, fallback = 0) {
  const el = byId(id);
  return el ? num(el.value, fallback) : fallback;
}

function radioValue(name, fallback) {
  const checked = document.querySelector(`input[name="${name}"]:checked`);
  return checked ? checked.value : fallback;
}

function money(value) {
  return value === null || value === undefined || !Number.isFinite(value) ? "—" : formatUSD(value);
}

function money0(value) {
  return value === null || value === undefined || !Number.isFinite(value) ? "—" : formatUSD(value, 0);
}

/** 10 → "10%", 2.9 → "2.9%" (never "3%"). */
function pctLabel(value) {
  const n = Number.isFinite(value) ? Math.round(value * 10) / 10 : 0;
  return formatPercent(n, Number.isInteger(n) ? 0 : 1);
}

/** 21 → "21", 33.333 → "33.3" (no trailing ".0"). */
function numLabel(value) {
  const n = Number.isFinite(value) ? Math.round(value * 10) / 10 : 0;
  return formatNumber(n, Number.isInteger(n) ? 0 : 1);
}

function row(label, value, cls = "") {
  return `<div class="kv-row"><span>${label}</span><span class="${cls}">${value}</span></div>`;
}

function bar(label, value, pct, cls = "") {
  const width = Math.max(0, Math.min(100, Number.isFinite(pct) ? pct : 0)).toFixed(1);
  return (
    `<div class="bar-row">` +
    `<div class="bar-top"><span>${label}</span><strong>${value}</strong></div>` +
    `<div class="bar-track"><span class="bar-fill ${cls}" style="width:${width}%"></span></div>` +
    `</div>`
  );
}

function mini(label, value) {
  return `<div class="mini"><p class="mini-label">${label}</p><p class="mini-value">${value}</p></div>`;
}

function notesBlock(notes) {
  if (!notes || !notes.length) return "";
  const items = notes.map((n) => `<p class="note note-${n.tone}">${n.text}</p>`).join("");
  return `<div class="notes">${items}</div>`;
}

function setHTML(id, html) {
  const el = byId(id);
  if (el) el.innerHTML = html;
}

/* ------------------------------------------------------------------ */
/* 1. Product profit                                                   */
/* ------------------------------------------------------------------ */

function renderProduct() {
  const fees = {
    platformPct: readNum("p-fee-platform", GUMROAD_FEES.platformPct),
    fixedFee: readNum("p-fee-fixed", GUMROAD_FEES.fixedFee),
    processingPct: readNum("p-fee-proc", GUMROAD_FEES.processingPct),
    processingFixed: readNum("p-fee-procfix", GUMROAD_FEES.processingFixed),
    discoverPct: readNum("p-fee-discover", GUMROAD_FEES.discoverPct),
  };

  const r = calcProductProfit({
    price: readNum("p-price"),
    units: readNum("p-units"),
    goal: readNum("p-goal"),
    extraCostPct: readNum("p-extra"),
    fees,
  });
  state.product = r;

  const direct = r.perSale.direct;
  const discover = r.perSale.discover;
  const price = r.perSale.price;
  const directKeepPct = price > 0 ? Math.max(0, (direct.net / price) * 100) : 0;
  const discoverKeepPct = price > 0 ? Math.max(0, (discover.net / price) * 100) : 0;

  const heroSub =
    price > 0
      ? `of a ${formatUSD(price)} sale · ${formatPercent(direct.takeRatePct)} goes to fees and costs`
      : "Add a price to see what a sale pays.";

  let html = "";
  html += `<div class="hero-metric">
    <p class="hero-label">You keep per direct sale</p>
    <p class="hero-value">${money(direct.net)}</p>
    <p class="hero-sub">${heroSub}</p>
  </div>`;

  html += `<div class="bars">
    ${bar("Direct sale (your link)", `${money(direct.net)} · keeps ${pctLabel(directKeepPct)}`, directKeepPct)}
    ${bar("Discover sale", `${money(discover.net)} · keeps ${pctLabel(discoverKeepPct)}`, discoverKeepPct, "is-muted")}
  </div>`;

  html += `<div class="kv">
    ${row(`Gumroad cut (${pctLabel(fees.platformPct)} + ${formatUSD(fees.fixedFee)})`, `−${formatUSD(direct.platformFee + direct.fixedFee)}`, "neg")}
    ${row(`Card processing (${pctLabel(fees.processingPct)} + ${formatUSD(fees.processingFixed)})`, `−${formatUSD(direct.processingFee + direct.processingFixed)}`, "neg")}
    ${direct.extraCost > 0 ? row(`Affiliate / extra cost (${pctLabel(r.extraCostPct)})`, `−${formatUSD(direct.extraCost)}`, "neg") : ""}
    ${row("Net per direct sale", formatUSD(direct.net), direct.net >= 0 ? "pos" : "neg")}
    ${row("Net per Discover sale", formatUSD(discover.net), discover.net >= 0 ? "pos" : "neg")}
  </div>`;

  html += `<div class="mini-grid">
    ${mini("Sales / month", formatCount(r.units))}
    ${mini("Net / month, direct", money(r.monthly.directNet))}
    ${mini("Net / month, Discover", money(r.monthly.discoverNet))}
  </div>`;

  if (r.goal.goal > 0 && r.goal.salesDirect !== null && direct.net > 0) {
    const visitors = r.goal.traffic
      .map((t) => row(`Visitors a day at ${pctLabel(t.ratePct)} conversion`, formatCount(t.visitorsPerDay)))
      .join("");
    html += `<div class="goal">
      <h3>To net ${money0(r.goal.goal)} a month</h3>
      <p class="goal-big">${formatCount(r.goal.salesDirect)} sales / month</p>
      <p class="goal-sub">≈ ${formatNumber(r.goal.salesPerDayDirect)} a day · ${formatCount(r.goal.salesDiscover)} sales if every order came through Discover</p>
      <div class="kv">
        ${row("Your current volume", `${pctLabel(r.goal.progressPct)} of the goal`)}
        ${visitors}
      </div>
    </div>`;
  } else if (r.goal.goal > 0) {
    html += `<div class="goal">
      <h3>To net ${money0(r.goal.goal)} a month</h3>
      <p class="goal-big">—</p>
      <p class="goal-sub">At this price no sale leaves a profit, so the goal cannot be reached by selling more.</p>
    </div>`;
  }

  html += notesBlock(r.notes);

  html += `<p class="inline-cta">Selling templates or a Notion kit? <a href="https://puleun.gumroad.com/l/creator-content-os" target="_blank" rel="noopener">Creator &amp; Short-form Content OS</a> ships 60 hooks, 5 trackers and a launch checklist.</p>`;

  setHTML("out-product", html);
}

/* ------------------------------------------------------------------ */
/* 2. Freelance rate                                                   */
/* ------------------------------------------------------------------ */

function renderRate() {
  const r = calcFreelanceRate({
    period: radioValue("r-period", "year"),
    goal: readNum("r-goal"),
    weeks: readNum("r-weeks", 48),
    weeklyHours: readNum("r-hours", 30),
    nonBillablePct: readNum("r-nonbill", 30),
    bufferPct: readNum("r-buffer", 30),
    projectHours: readNum("r-projhours", 20),
    marginPct: readNum("r-margin", 15),
  });
  state.rate = r;

  const hourly = r.recommendedHourly;
  const periodLabel = r.period === "month" ? "per month" : "per year";

  let html = "";
  html += `<div class="hero-metric">
    <p class="hero-label">Charge this per hour</p>
    <p class="hero-value">${hourly === null ? "—" : `${formatUSD(hourly, 0)}<span class="unit">/hr</span>`}</p>
    <p class="hero-sub">${hourly === null
      ? "Add your billable hours and income goal."
      : `≈ ${money0(r.dayRate)} for an 8-hour day · ${money0(r.weeklyBillableValue)} a week at ${numLabel(r.billableHoursPerWeek)} billable hours`}</p>
  </div>`;

  if (r.project.quote !== null && r.project.hours > 0) {
    html += `<div class="goal">
      <h3>Quote for a ${formatNumber(r.project.hours, 0)}-hour project</h3>
      <p class="goal-big">${money0(r.project.quote)}</p>
      <p class="goal-sub">${formatUSD(r.project.effectiveHourly, 0)} per hour once the ${pctLabel(r.marginPct)} risk buffer is included</p>
    </div>`;
  }

  html += `<div class="kv">
    ${row(`Income goal (${periodLabel})`, formatUSD(r.annualGoal, 0))}
    ${row("Revenue you must invoice", r.grossRevenueNeeded === null ? "—" : formatUSD(r.grossRevenueNeeded, 0))}
    ${row("Billable hours a year", formatCount(r.billableHoursPerYear))}
    ${row("Non-billable hours a week", `${numLabel(r.unbilledHoursPerWeek)} hrs`)}
    ${row("Exact rate before rounding", r.hourlyRate === null ? "—" : formatUSD(r.hourlyRate))}
    ${row("Each unbilled hour costs", hourly === null ? "—" : formatUSD(hourly, 0))}
  </div>`;

  html += `<div class="mini-grid">
    ${mini("Per day (8 hrs)", money0(r.dayRate))}
    ${mini("Per week", money0(r.weeklyBillableValue))}
    ${mini("Gross / month", money0(r.monthlyGrossAtRecommended))}
  </div>`;

  html += notesBlock(r.notes);

  html += `<p class="inline-cta">Billing by the project? <a href="https://puleun.gumroad.com/l/freelancer-os" target="_blank" rel="noopener">Freelancer &amp; Solopreneur OS</a> has the rate card, quote template and invoice tracker to go with this number.</p>`;

  setHTML("out-rate", html);
}

/* ------------------------------------------------------------------ */
/* 3. AI ROI                                                           */
/* ------------------------------------------------------------------ */

function renderAi() {
  const mode = radioValue("a-mode", "tokens");
  const r = calcAiRoi({
    mode,
    tasks: readNum("a-tasks"),
    minutesSaved: readNum("a-minutes"),
    hourlyRate: readNum("a-rate"),
    subscription: readNum("a-sub"),
    inputTokens: readNum("a-in"),
    outputTokens: readNum("a-out"),
    pricePerMInput: readNum("a-inprice"),
    pricePerMOutput: readNum("a-outprice"),
    pricePerCall: readNum("a-callprice"),
  });
  state.ai = r;

  const profitable = r.netMonthlySavings >= 0;
  const heroSub = `${formatUSD(r.monthlyAiCost)} of AI cost · ${numLabel(r.hoursSaved)} hours saved at ${formatUSD(r.hourlyRate, 0)}/hr`;

  let html = "";
  html += `<div class="hero-metric">
    <p class="hero-label">${profitable ? "Back in your time, per month" : "Costing you more than it saves"}</p>
    <p class="hero-value">${money(profitable ? r.netMonthlySavings : Math.abs(r.netMonthlySavings))}</p>
    <p class="hero-sub">${heroSub}</p>
  </div>`;

  const ratioPct = r.laborValueSaved > 0 ? (r.monthlyAiCost / r.laborValueSaved) * 100 : 0;
  html += `<div class="bars">
    ${bar("Value of the time saved", money0(r.laborValueSaved), r.laborValueSaved > 0 ? 100 : 0, "is-good")}
    ${bar("AI cost", money(r.monthlyAiCost), ratioPct, "is-warn")}
  </div>`;

  html += `<div class="mini-grid">
    ${mini("Cost per job", formatUSD(r.costPerTask, 3))}
    ${mini("AI cost / month", money(r.monthlyAiCost))}
    ${mini("Hours saved / month", numLabel(r.hoursSaved))}
    ${mini("Return on spend", r.roiMultiple === null ? "—" : `${formatNumber(r.roiMultiple, 1)}×`)}
    ${mini("Cost per hour saved", r.costPerHourSaved === null ? "—" : formatUSD(r.costPerHourSaved))}
    ${mini("Net savings / year", money0(r.annualNetSavings))}
  </div>`;

  let breakEvenBig;
  let breakEvenSub;
  if (r.breakEvenTasks === null) {
    breakEvenBig = "—";
    breakEvenSub = "Each job costs more than the time it saves, so more volume will not fix it.";
  } else if (r.breakEvenTasks === 0) {
    breakEvenBig = "Every job clears its cost";
    breakEvenSub = "There is no subscription to cover — each run pays for itself.";
  } else {
    breakEvenBig = `${formatCount(r.breakEvenTasks)} jobs a month`;
    breakEvenSub = `covers the ${money0(r.subscription)} of subscriptions; everything after that is margin.`;
  }

  html += `<div class="goal">
    <h3>Break-even</h3>
    <p class="goal-big">${breakEvenBig}</p>
    <p class="goal-sub">${breakEvenSub}</p>
  </div>`;

  const kvRows = [];
  if (mode === "tokens") {
    kvRows.push(row("Input tokens per job", `${formatCount(readNum("a-in"))} × ${formatUSD(readNum("a-inprice"), 2)}/M`));
    kvRows.push(row("Output tokens per job", `${formatCount(readNum("a-out"))} × ${formatUSD(readNum("a-outprice"), 2)}/M`));
  } else {
    kvRows.push(row("Price per AI call", formatUSD(readNum("a-callprice"), 2)));
  }
  kvRows.push(row(`Jobs per month × ${formatUSD(r.costPerTask, 3)}`, formatUSD(r.taskCostMonthly)));
  kvRows.push(row("Subscriptions", formatUSD(r.subscription)));
  kvRows.push(row("Total AI cost per month", formatUSD(r.monthlyAiCost)));

  html += `<div class="kv">${kvRows.join("")}</div>`;

  html += notesBlock(r.notes);

  html += `<p class="inline-cta">Running the same jobs every week? <a href="https://puleun.gumroad.com/l/automation-blueprints" target="_blank" rel="noopener">Automation Blueprints</a> has 8 ready n8n / Make workflows, and the <a href="https://puleun.gumroad.com/l/office-ai-prompts-starter" target="_blank" rel="noopener">15-prompt starter kit</a> is free.</p>`;

  setHTML("out-ai", html);
}

/* ------------------------------------------------------------------ */
/* Tabs                                                                */
/* ------------------------------------------------------------------ */

function activateTab(name, options = {}) {
  if (!TABS.includes(name)) name = "product";
  const { focus = false, updateHash = true } = options;

  TABS.forEach((tab) => {
    const button = byId(`tab-${tab}`);
    const panel = byId(`panel-${tab}`);
    const active = tab === name;
    if (button) {
      button.classList.toggle("is-active", active);
      button.setAttribute("aria-selected", active ? "true" : "false");
      button.tabIndex = active ? 0 : -1;
    }
    if (panel) {
      panel.classList.toggle("is-active", active);
      panel.hidden = !active;
    }
  });

  if (focus) {
    const activeButton = byId(`tab-${name}`);
    if (activeButton) activeButton.focus();
  }

  if (updateHash && typeof history !== "undefined" && history.replaceState) {
    try {
      history.replaceState(null, "", name === "product" ? "#product-profit" : `#${name}`);
    } catch (error) {
      /* file:// or sandboxed contexts can refuse this — the tabs still work */
    }
  }

  renderAll();
}

function tabFromHash() {
  const hash = (typeof location !== "undefined" && location.hash ? location.hash : "").replace("#", "");
  if (hash === "rate") return "rate";
  if (hash === "ai") return "ai";
  return "product";
}

function wireTabs() {
  const list = document.querySelector('[role="tablist"]');
  TABS.forEach((tab) => {
    const button = byId(`tab-${tab}`);
    if (!button) return;
    button.addEventListener("click", () => activateTab(tab, { updateHash: true }));
  });

  if (!list) return;
  list.addEventListener("keydown", (event) => {
    const current = TABS.findIndex((tab) => byId(`tab-${tab}`) === document.activeElement);
    if (current === -1) return;
    let next = null;
    if (event.key === "ArrowRight") next = (current + 1) % TABS.length;
    else if (event.key === "ArrowLeft") next = (current - 1 + TABS.length) % TABS.length;
    else if (event.key === "Home") next = 0;
    else if (event.key === "End") next = TABS.length - 1;
    if (next === null) return;
    event.preventDefault();
    activateTab(TABS[next], { focus: true, updateHash: true });
  });

  window.addEventListener("hashchange", () => {
    const name = tabFromHash();
    if (!byId(`panel-${name}`)) return;
    activateTab(name, { updateHash: false });
  });
}

/* ------------------------------------------------------------------ */
/* Mode switch (AI tab)                                                */
/* ------------------------------------------------------------------ */

function wireAiMode() {
  const sync = () => {
    const mode = radioValue("a-mode", "tokens");
    document.querySelectorAll("[data-mode]").forEach((group) => {
      group.hidden = group.getAttribute("data-mode") !== mode;
    });
    renderAi();
  };
  document.querySelectorAll('input[name="a-mode"]').forEach((input) => {
    input.addEventListener("change", sync);
  });
  sync();
}

/* ------------------------------------------------------------------ */
/* Copy summary                                                        */
/* ------------------------------------------------------------------ */

function summaryFor(kind) {
  if (kind === "product" && state.product) {
    const r = state.product;
    const lines = [
      "SoloOps — product profit",
      `Price ${formatUSD(r.price)} · ${formatCount(r.units)} sales/mo`,
      `Direct: ${formatUSD(r.perSale.direct.net)} net per sale (${formatPercent(r.perSale.direct.takeRatePct)} fees) → ${formatUSD(r.monthly.directNet)}/mo`,
      `Discover: ${formatUSD(r.perSale.discover.net)} net per sale → ${formatUSD(r.monthly.discoverNet)}/mo`,
    ];
    if (r.goal.goal > 0 && r.goal.salesDirect !== null) {
      lines.push(
        `Goal ${formatUSD(r.goal.goal)}/mo: ${formatCount(r.goal.salesDirect)} sales (${formatNumber(r.goal.salesPerDayDirect)}/day) · ${formatCount(r.goal.traffic[0].visitorsPerDay)} visitors/day at 1%`
      );
    }
    lines.push(SITE_URL);
    return lines.join("\n");
  }
  if (kind === "rate" && state.rate) {
    const r = state.rate;
    const lines = [
      "SoloOps — freelance rate",
      `Charge ${money0(r.recommendedHourly)}/hr (${formatNumber(r.billableHoursPerYear)} billable hrs/yr)`,
      `Income goal ${formatUSD(r.annualGoal, 0)}/yr · invoice ${r.grossRevenueNeeded === null ? "—" : formatUSD(r.grossRevenueNeeded, 0)}`,
    ];
    if (r.project.quote !== null) {
      lines.push(`Quote ${money0(r.project.quote)} for ${formatNumber(r.project.hours, 0)} hrs`);
    }
    lines.push(SITE_URL);
    return lines.join("\n");
  }
  if (kind === "ai" && state.ai) {
    const r = state.ai;
    return [
      "SoloOps — AI ROI",
      `AI cost ${formatUSD(r.monthlyAiCost)}/mo · ${formatNumber(r.hoursSaved)} hrs saved`,
      `Net ${formatUSD(r.netMonthlySavings)}/mo · ${r.roiMultiple === null ? "—" : `${formatNumber(r.roiMultiple, 1)}×`} return`,
      SITE_URL,
    ].join("\n");
  }
  return SITE_URL;
}

function fallbackCopy(text) {
  const area = document.createElement("textarea");
  area.value = text;
  area.setAttribute("readonly", "");
  area.style.position = "fixed";
  area.style.opacity = "0";
  document.body.appendChild(area);
  area.select();
  let ok = false;
  try {
    ok = document.execCommand && document.execCommand("copy");
  } catch (error) {
    ok = false;
  }
  document.body.removeChild(area);
  return ok;
}

function wireCopy() {
  document.querySelectorAll("[data-copy]").forEach((button) => {
    button.addEventListener("click", async () => {
      const text = summaryFor(button.getAttribute("data-copy"));
      let ok = false;
      try {
        if (navigator.clipboard && navigator.clipboard.writeText) {
          await navigator.clipboard.writeText(text);
          ok = true;
        } else {
          ok = fallbackCopy(text);
        }
      } catch (error) {
        ok = fallbackCopy(text);
      }
      const original = button.textContent;
      button.textContent = ok ? "Copied" : "Select & copy";
      button.classList.toggle("is-done", ok);
      window.setTimeout(() => {
        button.textContent = original;
        button.classList.remove("is-done");
      }, 1600);
    });
  });
}

/* ------------------------------------------------------------------ */
/* Wiring                                                              */
/* ------------------------------------------------------------------ */

function renderAll() {
  renderProduct();
  renderRate();
  renderAi();
}

function wireForms() {
  const product = byId("form-product");
  const rate = byId("form-rate");
  const ai = byId("form-ai");

  if (product) {
    product.addEventListener("input", renderProduct);
    product.addEventListener("change", renderProduct);
  }
  if (rate) {
    rate.addEventListener("input", renderRate);
    rate.addEventListener("change", renderRate);
  }
  if (ai) {
    ai.addEventListener("input", renderAi);
    ai.addEventListener("change", renderAi);
  }

  document.querySelectorAll("[data-reset]").forEach((button) => {
    button.addEventListener("click", () => {
      const kind = button.getAttribute("data-reset");
      const values = DEFAULTS[kind];
      if (values) {
        Object.keys(values).forEach((id) => {
          const el = byId(id);
          if (el) el.value = values[id];
        });
      }
      if (kind === "rate") {
        const yearly = document.querySelector('input[name="r-period"][value="year"]');
        if (yearly) yearly.checked = true;
      }
      if (kind === "ai") {
        const tokens = document.querySelector('input[name="a-mode"][value="tokens"]');
        if (tokens) tokens.checked = true;
        document.querySelectorAll("[data-mode]").forEach((group) => {
          group.hidden = group.getAttribute("data-mode") !== "tokens";
        });
      }
      renderAll();
    });
  });
}

function init() {
  wireTabs();
  wireForms();
  wireCopy();
  wireAiMode();
  activateTab(tabFromHash(), { updateHash: false });
}

if (document.readyState === "loading") {
  document.addEventListener("DOMContentLoaded", init, { once: true });
} else {
  init();
}
