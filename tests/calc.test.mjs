/**
 * Unit tests for the calculation logic.
 * Run with: node --test tests/
 *
 * Expected values were computed independently with Python's Decimal so the
 * tests do not simply repeat the implementation's own arithmetic.
 */
import test from "node:test";
import assert from "node:assert/strict";

import {
  DAYS_PER_MONTH,
  GUMROAD_FEES,
  num,
  clamp,
  round2,
  ceilTo,
  formatUSD,
  formatCount,
  formatNumber,
  formatPercent,
  saleBreakdown,
  calcProductProfit,
  calcFreelanceRate,
  calcAiRoi,
} from "../assets/calc.js";

const approx = (actual, expected, tolerance = 1e-9) =>
  assert.ok(Math.abs(actual - expected) < tolerance, `expected ${expected}, got ${actual}`);

/* ================================================================== */
/* helpers                                                             */
/* ================================================================== */

test("num parses typed input and survives half-typed values", () => {
  assert.equal(num("1,200"), 1200);
  assert.equal(num("$29"), 29);
  assert.equal(num(" 12.5 % "), 12.5);
  assert.equal(num(""), 0);
  assert.equal(num("", 7), 7);
  assert.equal(num("-"), 0);
  assert.equal(num("."), 0);
  assert.equal(num("abc", 5), 5);
  assert.equal(num(42), 42);
  assert.equal(num(NaN, 3), 3);
  assert.equal(num(undefined, 9), 9);
});

test("round2 and ceilTo round the way the UI expects", () => {
  assert.equal(round2(24.459), 24.46);
  assert.equal(round2(489.18000000000006), 489.18);
  assert.equal(ceilTo(85.034, 1), 86);
  assert.equal(ceilTo(1978, 50), 2000);
  assert.equal(ceilTo(2000, 50), 2000);
  assert.equal(ceilTo(3, 0), 3);
  assert.equal(clamp(-5, 0, 100), 0);
  assert.equal(clamp(180, 0, 100), 100);
});

test("formatters produce US money, counts and percentages", () => {
  assert.equal(formatUSD(24.459), "$24.46");
  assert.equal(formatUSD(1234.5), "$1,234.50");
  assert.equal(formatUSD(-3), "-$3.00");
  assert.equal(formatUSD(0.0111, 3), "$0.011");
  assert.equal(formatCount(12345.6), "12,346");
  assert.equal(formatNumber(1.3666), "1.4");
  assert.equal(formatPercent(15.6586), "15.7%");
  assert.equal(formatPercent(10, 0), "10%");
});

/* ================================================================== */
/* 1. Product profit                                                   */
/* ================================================================== */

test("Gumroad fee defaults match the published rate card", () => {
  assert.equal(GUMROAD_FEES.platformPct, 10);
  assert.equal(GUMROAD_FEES.fixedFee, 0.5);
  assert.equal(GUMROAD_FEES.processingPct, 2.9);
  assert.equal(GUMROAD_FEES.processingFixed, 0.3);
  assert.equal(GUMROAD_FEES.discoverPct, 30);
});

test("known sale prices match Gumroad's published fee table", () => {
  // gumroad.com/pricing: $10 → $2.09 fees, $25 → $4.03, $100 → $13.70
  assert.equal(round2(saleBreakdown(10).direct.totalFees), 2.09);
  assert.equal(round2(saleBreakdown(25).direct.totalFees), 4.03);
  assert.equal(round2(saleBreakdown(100).direct.totalFees), 13.7);
  assert.equal(round2(saleBreakdown(100).direct.net), 86.3);
  // Discover is a flat 30%, processing included — never 42.9%.
  assert.equal(round2(saleBreakdown(100).discover.totalFees), 30);
  assert.equal(round2(saleBreakdown(100).discover.net), 70);
});

test("$29 product, 20 sales a month, $1,000 goal", () => {
  const r = calcProductProfit({ price: 29, units: 20, goal: 1000 });

  approx(r.perSale.direct.totalFees, 4.541);
  approx(r.perSale.direct.net, 24.459);
  approx(r.perSale.direct.takeRatePct, 15.658620689655172);
  approx(r.perSale.discover.net, 20.3);

  approx(r.monthly.gross, 580);
  approx(r.monthly.directNet, 489.18);
  approx(r.monthly.discoverNet, 406);
  approx(r.monthly.gapPerSale, 4.159);
  approx(r.monthly.gapMonthly, 83.18);

  // 1000 / 24.459 = 40.88 → 41 sales; 1000 / 20.30 = 49.26 → 50 sales
  assert.equal(r.goal.salesDirect, 41);
  assert.equal(r.goal.salesDiscover, 50);
  approx(r.goal.salesPerDayDirect, 41 / DAYS_PER_MONTH);

  const [one, two, three] = r.goal.traffic;
  approx(one.visitorsPerDay, 41 / 30 / 0.01);
  approx(two.visitorsPerDay, 41 / 30 / 0.02);
  approx(three.visitorsPerDay, 41 / 30 / 0.03);
  assert.deepEqual(
    r.goal.traffic.map((t) => t.ratePct),
    [1, 2, 3]
  );
  approx(r.goal.progressPct, (489.18 / 1000) * 100);
});

test("an affiliate cut comes out of both channels", () => {
  const r = calcProductProfit({ price: 25, units: 1, goal: 0, extraCostPct: 30 });
  approx(r.perSale.direct.extraCost, 7.5);
  approx(r.perSale.direct.totalFees, 11.525);
  approx(r.perSale.direct.net, 13.475);
  // Discover: 30% + the affiliate 30%
  approx(r.perSale.discover.totalFees, 15);
  approx(r.perSale.discover.net, 10);
});

test("fee overrides change the result (zero fees keep the whole price)", () => {
  const r = calcProductProfit({
    price: 50,
    units: 10,
    goal: 500,
    fees: { platformPct: 0, fixedFee: 0, processingPct: 0, processingFixed: 0, discoverPct: 0 },
  });
  approx(r.perSale.direct.net, 50);
  approx(r.perSale.discover.net, 50);
  approx(r.monthly.directNet, 500);
  assert.equal(r.goal.salesDirect, 10);
});

test("a price the fees eat produces a warning and no sales target", () => {
  const r = calcProductProfit({ price: 0.2, units: 10, goal: 500 });
  assert.ok(r.perSale.direct.net < 0);
  assert.equal(r.goal.salesDirect, null);
  assert.equal(r.goal.salesPerDayDirect, null);
  assert.ok(r.notes.some((n) => n.tone === "warn"));
});

test("a zero price is reported instead of divided by zero", () => {
  const r = calcProductProfit({ price: 0, units: 0, goal: 100 });
  assert.equal(r.perSale.direct.net, 0);
  assert.equal(r.perSale.direct.takeRatePct, 0);
  assert.equal(r.goal.salesDirect, null);
  assert.ok(r.notes.length >= 2);
});

test("a goal already met is called out", () => {
  const r = calcProductProfit({ price: 29, units: 100, goal: 1000 });
  assert.ok(r.goal.progressPct > 100);
  assert.ok(r.notes.some((n) => n.tone === "good"));
});

test("negative or missing inputs are treated as zero", () => {
  const r = calcProductProfit({ price: -10, units: -5, goal: -100, extraCostPct: -20 });
  assert.equal(r.price, 0);
  assert.equal(r.units, 0);
  assert.equal(r.goal.goal, 0);
  assert.equal(r.extraCostPct, 0);
  assert.equal(r.monthly.gross, 0);
});

/* ================================================================== */
/* 2. Freelance rate                                                   */
/* ================================================================== */

test("$60k goal, 30 hours a week, 30% non-billable, 30% buffer, 48 weeks", () => {
  const r = calcFreelanceRate({
    period: "year",
    goal: 60000,
    weeks: 48,
    weeklyHours: 30,
    nonBillablePct: 30,
    bufferPct: 30,
    projectHours: 20,
    marginPct: 15,
  });

  approx(r.billableHoursPerWeek, 21);
  approx(r.billableHoursPerYear, 1008);
  approx(r.unbilledHoursPerWeek, 9);
  approx(r.grossRevenueNeeded, 85714.28571428571);
  approx(r.hourlyRate, 85.03401360544218);
  assert.equal(r.recommendedHourly, 86);
  assert.equal(r.dayRate, 688);
  approx(r.weeklyBillableValue, 1806);
  approx(r.project.raw, 1978);
  assert.equal(r.project.quote, 2000);
  assert.equal(r.project.effectiveHourly, 100);
});

test("a monthly goal is annualised", () => {
  const yearly = calcFreelanceRate({ period: "year", goal: 60000 });
  const monthly = calcFreelanceRate({ period: "month", goal: 5000 });
  approx(monthly.annualGoal, 60000);
  approx(monthly.hourlyRate, yearly.hourlyRate);
  approx(monthly.monthlyGoal, 5000);
});

test("no buffer means the rate is exactly what must be invoiced", () => {
  const r = calcFreelanceRate({
    period: "year",
    goal: 60000,
    weeks: 48,
    weeklyHours: 30,
    nonBillablePct: 30,
    bufferPct: 0,
  });
  approx(r.grossRevenueNeeded, 60000);
  approx(r.hourlyRate, 60000 / 1008);
  assert.equal(r.recommendedHourly, 60);
  assert.ok(r.notes.some((n) => n.tone === "muted"));
});

test("zero billable hours returns null rather than Infinity", () => {
  const r = calcFreelanceRate({ goal: 60000, weeklyHours: 0, weeks: 48, nonBillablePct: 30 });
  assert.equal(r.billableHoursPerYear, 0);
  assert.equal(r.hourlyRate, null);
  assert.equal(r.recommendedHourly, null);
  assert.equal(r.dayRate, null);
  assert.equal(r.project.quote, null);
  assert.ok(r.notes.some((n) => n.tone === "warn"));
});

test("100% non-billable time is treated as zero billable hours", () => {
  const r = calcFreelanceRate({ goal: 50000, weeklyHours: 40, nonBillablePct: 100 });
  assert.equal(r.billableHoursPerYear, 0);
  assert.equal(r.hourlyRate, null);
});

test("weeks and percentages are clamped to sane ranges", () => {
  const r = calcFreelanceRate({ goal: 60000, weeks: 99, weeklyHours: 20, nonBillablePct: 60, bufferPct: 150 });
  assert.equal(r.weeks, 52);
  assert.equal(r.nonBillablePct, 60);
  assert.equal(r.bufferPct, 95);
  assert.ok(r.hourlyRate > 0);

  const noTime = calcFreelanceRate({ goal: 60000, weeklyHours: 20, nonBillablePct: 120 });
  assert.equal(noTime.nonBillablePct, 100);
  assert.equal(noTime.billableHoursPerYear, 0);
  assert.equal(noTime.hourlyRate, null);
});

test("a project quote always rounds up to the next $50", () => {
  const r = calcFreelanceRate({
    period: "year",
    goal: 60000,
    weeks: 48,
    weeklyHours: 30,
    nonBillablePct: 30,
    bufferPct: 30,
    projectHours: 10,
    marginPct: 0,
  });
  // 86 × 10 = 860 → 900
  assert.equal(r.project.quote, 900);
});

/* ================================================================== */
/* 3. AI ROI                                                           */
/* ================================================================== */

test("token pricing: 1,200 in + 500 out at $3 / $15 per million", () => {
  const r = calcAiRoi({
    mode: "tokens",
    tasks: 200,
    inputTokens: 1200,
    outputTokens: 500,
    pricePerMInput: 3,
    pricePerMOutput: 15,
    minutesSaved: 10,
    hourlyRate: 60,
    subscription: 20,
  });

  approx(r.costPerTask, 0.0111);
  approx(r.taskCostMonthly, 2.22);
  approx(r.monthlyAiCost, 22.22);
  approx(r.hoursSaved, 33.333333333333336);
  approx(r.laborValueSaved, 2000);
  approx(r.netMonthlySavings, 1977.78);
  approx(r.roiMultiple, 90.00900090009002);
  approx(r.costPerHourSaved, 0.6666);
  assert.equal(r.breakEvenTasks, 3);
  approx(r.annualNetSavings, 23733.36);
});

test("per-call pricing skips the token arithmetic", () => {
  const r = calcAiRoi({
    mode: "call",
    tasks: 200,
    pricePerCall: 0.05,
    minutesSaved: 10,
    hourlyRate: 60,
    subscription: 20,
  });
  approx(r.costPerTask, 0.05);
  approx(r.monthlyAiCost, 30);
  approx(r.netMonthlySavings, 1970);
  approx(r.roiMultiple, 2000 / 30);
});

test("a setup that costs more than it saves is flagged", () => {
  const r = calcAiRoi({
    mode: "call",
    tasks: 100,
    pricePerCall: 1,
    minutesSaved: 1,
    hourlyRate: 10,
    subscription: 100,
  });
  assert.ok(r.monthlyAiCost > r.laborValueSaved);
  assert.ok(r.netMonthlySavings < 0);
  assert.ok(r.notes.some((n) => n.tone === "warn"));
});

test("no saved time means no break-even and no divide by zero", () => {
  const r = calcAiRoi({ mode: "tokens", tasks: 50, minutesSaved: 0, hourlyRate: 50, subscription: 20 });
  assert.equal(r.hoursSaved, 0);
  assert.equal(r.costPerHourSaved, null);
  assert.equal(r.breakEvenTasks, null);
  assert.ok(Number.isFinite(r.netMonthlySavings));
});

test("zero AI cost returns a null multiple instead of Infinity", () => {
  const r = calcAiRoi({ mode: "tokens", tasks: 0, minutesSaved: 0, hourlyRate: 0, subscription: 0 });
  assert.equal(r.monthlyAiCost, 0);
  assert.equal(r.roiMultiple, null);
  assert.ok(r.notes.length >= 1);
});

test("tasks and minutes never go negative", () => {
  const r = calcAiRoi({ mode: "tokens", tasks: -20, minutesSaved: -5, hourlyRate: -10, subscription: -5 });
  assert.equal(r.tasks, 0);
  assert.equal(r.minutesSaved, 0);
  assert.equal(r.hourlyRate, 0);
  assert.equal(r.subscription, 0);
});
