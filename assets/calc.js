/**
 * SoloOps Calculators — pure calculation logic.
 * No DOM access, no network, no storage: every function is a plain
 * input → output mapping so the numbers can be tested on their own.
 *
 * All money values are USD. Percentages are given as percent numbers
 * (10 means 10%), matching what the user types into the form.
 */

/* ------------------------------------------------------------------ */
/* Constants                                                           */
/* ------------------------------------------------------------------ */

/** Average month length used for "per day" traffic estimates. */
export const DAYS_PER_MONTH = 30;

/** Conversion rates offered in the traffic estimate (percent). */
export const CONVERSION_RATES = [1, 2, 3];

/**
 * Gumroad fee defaults, checked against gumroad.com/pricing (November 2026):
 *  - direct sale:   10% + $0.50, plus card processing 2.9% + $0.30
 *  - Discover sale: 30% flat, processing included
 * Every value can be overridden from the "Fee assumptions" panel.
 */
export const GUMROAD_FEES = Object.freeze({
  platformPct: 10,
  fixedFee: 0.5,
  processingPct: 2.9,
  processingFixed: 0.3,
  discoverPct: 30,
});

/** Gumroad drops its direct cut to 5% above this much in one calendar month. */
export const GUMROAD_VOLUME_THRESHOLD = 20000;

/* ------------------------------------------------------------------ */
/* Small helpers                                                       */
/* ------------------------------------------------------------------ */

/**
 * Parse a user-typed value into a number, falling back when the field is
 * empty, half-typed ("-", ".") or not a number at all.
 */
export function num(value, fallback = 0) {
  if (typeof value === "number") return Number.isFinite(value) ? value : fallback;
  if (typeof value !== "string") return fallback;
  const cleaned = value.replace(/[^0-9.-]/g, "");
  if (cleaned === "" || cleaned === "-" || cleaned === "." || cleaned === "-.") return fallback;
  const parsed = Number(cleaned);
  return Number.isFinite(parsed) ? parsed : fallback;
}

/** Keep a value inside [min, max]. */
export function clamp(value, min, max) {
  const n = Number.isFinite(value) ? value : min;
  return Math.min(max, Math.max(min, n));
}

/** Round to two decimals (money). */
export function round2(value) {
  return Math.round((value + Number.EPSILON) * 100) / 100;
}

/** Round a number up to the next multiple of `step` (0 step is ignored). */
export function ceilTo(value, step) {
  if (!Number.isFinite(value)) return 0;
  if (!Number.isFinite(step) || step <= 0) return Math.ceil(value);
  return Math.ceil(value / step) * step;
}

/** True for a positive, finite number we can divide by. */
function usable(value) {
  return Number.isFinite(value) && value > 0;
}

/* ------------------------------------------------------------------ */
/* Formatting                                                          */
/* ------------------------------------------------------------------ */

const moneyCache = new Map();
function moneyFormatter(digits) {
  if (!moneyCache.has(digits)) {
    moneyCache.set(
      digits,
      new Intl.NumberFormat("en-US", {
        style: "currency",
        currency: "USD",
        minimumFractionDigits: digits,
        maximumFractionDigits: digits,
      })
    );
  }
  return moneyCache.get(digits);
}

/** $1,234.56 */
export function formatUSD(value, digits = 2) {
  const n = Number.isFinite(value) ? value : 0;
  return moneyFormatter(digits).format(n);
}

/** 1,234 */
export function formatCount(value) {
  const n = Number.isFinite(value) ? value : 0;
  return new Intl.NumberFormat("en-US", { maximumFractionDigits: 0 }).format(n);
}

/** 1,234.5 */
export function formatNumber(value, digits = 1) {
  const n = Number.isFinite(value) ? value : 0;
  return new Intl.NumberFormat("en-US", {
    minimumFractionDigits: digits,
    maximumFractionDigits: digits,
  }).format(n);
}

/** 12.3% */
export function formatPercent(value, digits = 1) {
  const n = Number.isFinite(value) ? value : 0;
  return `${formatNumber(n, digits)}%`;
}

/* ------------------------------------------------------------------ */
/* 1. Digital product profit & pricing                                 */
/* ------------------------------------------------------------------ */

/**
 * Fee breakdown for one sale.
 * @param {number} price sale price in USD
 * @param {number} extraPct affiliate / other cost as % of price
 * @param {object} fees optional overrides of GUMROAD_FEES
 */
export function saleBreakdown(price, extraPct = 0, fees = {}) {
  const f = { ...GUMROAD_FEES, ...fees };
  const p = Math.max(0, Number.isFinite(price) ? price : 0);
  const extra = (p * Math.max(0, Number.isFinite(extraPct) ? extraPct : 0)) / 100;

  const platformFee = (p * f.platformPct) / 100;
  const fixedFee = p > 0 ? f.fixedFee : 0;
  const processingFee = (p * f.processingPct) / 100;
  const processingFixed = p > 0 ? f.processingFixed : 0;

  const directFees = platformFee + fixedFee + processingFee + processingFixed + extra;
  const discoverFee = (p * f.discoverPct) / 100;

  const directNet = p - directFees;
  const discoverNet = p - discoverFee - extra;

  return {
    price: p,
    direct: {
      platformFee,
      fixedFee,
      processingFee,
      processingFixed,
      extraCost: extra,
      totalFees: directFees,
      net: directNet,
      takeRatePct: usable(p) ? (directFees / p) * 100 : 0,
    },
    discover: {
      platformFee: discoverFee,
      extraCost: extra,
      totalFees: discoverFee + extra,
      net: discoverNet,
      takeRatePct: usable(p) ? ((discoverFee + extra) / p) * 100 : 0,
    },
  };
}

/**
 * Monthly projection, per-sale comparison and the sales / traffic a
 * monthly profit goal needs.
 */
export function calcProductProfit(input = {}) {
  const price = Math.max(0, num(input.price));
  const units = Math.max(0, num(input.units));
  const extraCostPct = clamp(num(input.extraCostPct), 0, 100);
  const goal = Math.max(0, num(input.goal));
  const fees = { ...GUMROAD_FEES, ...(input.fees || {}) };

  const perSale = saleBreakdown(price, extraCostPct, fees);
  const directNet = perSale.direct.net;
  const discoverNet = perSale.discover.net;

  const gross = price * units;
  const directNetMonthly = directNet * units;
  const discoverNetMonthly = discoverNet * units;

  const salesForGoal = (net) => (usable(net) ? Math.ceil(goal / net) : null);
  const salesDirect = salesForGoal(directNet);
  const salesDiscover = salesForGoal(discoverNet);
  const perDayDirect = salesDirect === null ? null : salesDirect / DAYS_PER_MONTH;

  const traffic = CONVERSION_RATES.map((rate) => ({
    ratePct: rate,
    visitorsPerDay: perDayDirect === null ? null : perDayDirect / (rate / 100),
  }));

  const notes = [];
  if (price <= 0) {
    notes.push({ tone: "warn", text: "Add a price above $0 to see what a sale pays." });
  } else if (directNet <= 0) {
    notes.push({
      tone: "warn",
      text: `At ${formatUSD(price)} the fees and costs take the whole sale. Raise the price or bundle it with something else.`,
    });
  }
  if (units <= 0) {
    notes.push({ tone: "muted", text: "Add your monthly sales to project revenue." });
  }
  if (goal > 0 && salesDirect !== null && directNet > 0) {
    const months = directNetMonthly > 0 ? goal / directNetMonthly : null;
    if (months !== null && months <= 1) {
      notes.push({
        tone: "good",
        text: `At ${formatCount(units)} sales a month you are already past this goal.`,
      });
    }
  }

  return {
    price,
    units,
    extraCostPct,
    perSale,
    monthly: {
      gross,
      directFees: perSale.direct.totalFees * units,
      discoverFees: perSale.discover.totalFees * units,
      directNet: directNetMonthly,
      discoverNet: discoverNetMonthly,
      gapPerSale: directNet - discoverNet,
      gapMonthly: (directNet - discoverNet) * units,
    },
    goal: {
      goal,
      salesDirect,
      salesDiscover,
      salesPerDayDirect: perDayDirect,
      traffic,
      progressPct: goal > 0 ? (directNetMonthly / goal) * 100 : null,
    },
    notes,
  };
}

/* ------------------------------------------------------------------ */
/* 2. Freelance hourly rate & project quote                            */
/* ------------------------------------------------------------------ */

/**
 * Hourly rate needed for an income goal, then a fixed project quote.
 * The income goal is what the freelancer wants to *keep*; the tax and
 * overhead buffer is grossed up on top of it.
 */
export function calcFreelanceRate(input = {}) {
  const period = input.period === "month" ? "month" : "year";
  const goal = Math.max(0, num(input.goal));
  const weeks = clamp(num(input.weeks, 48), 0, 52);
  const weeklyHours = clamp(num(input.weeklyHours, 30), 0, 168);
  const nonBillablePct = clamp(num(input.nonBillablePct, 30), 0, 100);
  const bufferPct = clamp(num(input.bufferPct, 30), 0, 95);
  const projectHours = Math.max(0, num(input.projectHours, 20));
  const marginPct = clamp(num(input.marginPct, 15), 0, 200);

  const annualGoal = period === "month" ? goal * 12 : goal;
  const billableShare = 1 - nonBillablePct / 100;
  const billableHoursPerWeek = weeklyHours * billableShare;
  const billableHoursPerYear = billableHoursPerWeek * weeks;
  const unbilledHoursPerWeek = weeklyHours - billableHoursPerWeek;

  const bufferShare = 1 - bufferPct / 100;
  const grossRevenueNeeded = bufferShare > 0 ? annualGoal / bufferShare : null;

  const hourlyRate =
    usable(billableHoursPerYear) && grossRevenueNeeded !== null
      ? grossRevenueNeeded / billableHoursPerYear
      : null;

  const recommendedHourly = hourlyRate === null ? null : ceilTo(hourlyRate, 1);
  const dayRate = recommendedHourly === null ? null : recommendedHourly * 8;
  const weeklyBillableValue = recommendedHourly === null ? null : recommendedHourly * billableHoursPerWeek;

  const quoteRaw =
    recommendedHourly === null ? null : recommendedHourly * projectHours * (1 + marginPct / 100);
  const quote = quoteRaw === null ? null : ceilTo(quoteRaw, 50);

  const notes = [];
  if (annualGoal <= 0) {
    notes.push({ tone: "warn", text: "Set an income goal to get a rate." });
  }
  if (!usable(billableHoursPerYear)) {
    notes.push({
      tone: "warn",
      text: "Add the hours you can actually bill — the rate is impossible to work out at zero billable hours.",
    });
  }
  if (billableHoursPerYear > 0 && billableHoursPerYear < 500) {
    notes.push({
      tone: "muted",
      text: `${formatCount(billableHoursPerYear)} billable hours a year is a part-time load. Every hour has to carry more revenue, so the rate rises.`,
    });
  }
  if (bufferPct === 0) {
    notes.push({
      tone: "muted",
      text: "With no tax or overhead buffer the rate is what you must invoice per hour, not what you keep.",
    });
  }

  return {
    period,
    goal,
    weeks,
    weeklyHours,
    nonBillablePct,
    bufferPct,
    projectHours,
    marginPct,
    annualGoal,
    monthlyGoal: annualGoal / 12,
    billableHoursPerWeek,
    billableHoursPerYear,
    unbilledHoursPerWeek,
    grossRevenueNeeded,
    hourlyRate,
    recommendedHourly,
    dayRate,
    weeklyBillableValue,
    monthlyGrossAtRecommended: weeklyBillableValue === null ? null : weeklyBillableValue * 4.333,
    project: {
      hours: projectHours,
      marginPct,
      raw: quoteRaw,
      quote,
      effectiveHourly: quoteRaw !== null && projectHours > 0 ? quote / projectHours : null,
    },
    notes,
  };
}

/* ------------------------------------------------------------------ */
/* 3. AI API cost & workflow ROI                                       */
/* ------------------------------------------------------------------ */

/**
 * Monthly AI cost vs the value of the time it gives back.
 * Token mode prices input and output tokens per million; call mode takes
 * a flat price per AI call.
 */
export function calcAiRoi(input = {}) {
  const mode = input.mode === "call" ? "call" : "tokens";
  const tasks = Math.max(0, num(input.tasks, 0));
  const minutesSaved = Math.max(0, num(input.minutesSaved, 0));
  const hourlyRate = Math.max(0, num(input.hourlyRate, 0));
  const subscription = Math.max(0, num(input.subscription, 0));

  const inputTokens = Math.max(0, num(input.inputTokens, 0));
  const outputTokens = Math.max(0, num(input.outputTokens, 0));
  const pricePerMInput = Math.max(0, num(input.pricePerMInput, 0));
  const pricePerMOutput = Math.max(0, num(input.pricePerMOutput, 0));
  const pricePerCall = Math.max(0, num(input.pricePerCall, 0));

  const tokenCostPerTask = (inputTokens * pricePerMInput + outputTokens * pricePerMOutput) / 1_000_000;
  const costPerTask = mode === "call" ? pricePerCall : tokenCostPerTask;

  const taskCostMonthly = costPerTask * tasks;
  const monthlyAiCost = taskCostMonthly + subscription;

  const hoursSaved = (tasks * minutesSaved) / 60;
  const laborValueSaved = hoursSaved * hourlyRate;
  const netMonthlySavings = laborValueSaved - monthlyAiCost;
  const roiMultiple = usable(monthlyAiCost) ? laborValueSaved / monthlyAiCost : null;
  const costPerHourSaved = usable(hoursSaved) ? monthlyAiCost / hoursSaved : null;

  const laborPerTask = (minutesSaved / 60) * hourlyRate;
  const marginPerTask = laborPerTask - costPerTask;
  const breakEvenTasks = marginPerTask > 0 ? Math.ceil(subscription / marginPerTask) : null;

  const notes = [];
  if (monthlyAiCost <= 0) {
    notes.push({ tone: "warn", text: "Add your AI cost per call or per token to see a return." });
  }
  if (tasks <= 0) {
    notes.push({ tone: "muted", text: "Add the jobs you run per month." });
  }
  if (minutesSaved <= 0) {
    notes.push({ tone: "muted", text: "Add how many minutes the AI saves per job — that is the value side." });
  }
  if (hourlyRate <= 0) {
    notes.push({ tone: "muted", text: "Add what your hour is worth to turn saved time into money." });
  }
  if (monthlyAiCost > 0 && laborValueSaved > 0 && roiMultiple !== null && roiMultiple < 1) {
    notes.push({
      tone: "warn",
      text: "This setup costs more than the time it saves. Trim the tooling or use it on bigger jobs.",
    });
  }

  return {
    mode,
    tasks,
    minutesSaved,
    hourlyRate,
    subscription,
    tokenCostPerTask,
    costPerTask,
    taskCostMonthly,
    monthlyAiCost,
    hoursSaved,
    laborValueSaved,
    netMonthlySavings,
    roiMultiple,
    costPerHourSaved,
    breakEvenTasks,
    annualAiCost: monthlyAiCost * 12,
    annualNetSavings: netMonthlySavings * 12,
    notes,
  };
}
