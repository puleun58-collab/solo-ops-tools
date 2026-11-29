/**
 * Smoke tests: load the real index.html in jsdom, run the real app.js and
 * check that the three calculators render, react to input and never print
 * NaN / undefined / a leaked template string.
 *
 * jsdom has no ES-module loader, so the two scripts are inlined in the same
 * order the browser would run them (calc.js first, then app.js).
 */
import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { JSDOM } from "jsdom";

const html = readFileSync(new URL("../index.html", import.meta.url), "utf8");
const calcSource = readFileSync(new URL("../assets/calc.js", import.meta.url), "utf8");
const appSource = readFileSync(new URL("../assets/app.js", import.meta.url), "utf8");

function inlineScripts() {
  const calc = calcSource.replace(/^export\s+/gm, "");
  const app = appSource
    .replace(/^import\s+[\s\S]*?from\s+"\.\/calc\.js";\s*/m, "")
    .replace(/^export\s+/gm, "");
  return `${calc}\n;\n${app}`;
}

function boot() {
  const stripped = html.replace(/<script[\s\S]*?<\/script>/g, "");
  const dom = new JSDOM(stripped, {
    url: "https://puleun58-collab.github.io/solo-ops-tools/",
    runScripts: "dangerously",
    pretendToBeVisual: true,
  });
  dom.window.eval(inlineScripts());
  if (!dom.window.document.getElementById("out-product").textContent.trim()) {
    dom.window.document.dispatchEvent(new dom.window.Event("DOMContentLoaded"));
  }
  return dom;
}

const text = (dom, selector) => {
  const el = dom.window.document.querySelector(selector);
  return el ? el.textContent.replace(/\s+/g, " ").trim() : "";
};

function setValue(dom, id, value, eventName = "input") {
  const el = dom.window.document.getElementById(id);
  assert.ok(el, `missing input #${id}`);
  el.value = value;
  el.dispatchEvent(new dom.window.Event(eventName, { bubbles: true }));
}

function click(dom, selector) {
  const el = dom.window.document.querySelector(selector);
  assert.ok(el, `missing element ${selector}`);
  el.dispatchEvent(new dom.window.MouseEvent("click", { bubbles: true }));
}

test("the page loads with three tabs and the first one open", () => {
  const dom = boot();
  const tabs = dom.window.document.querySelectorAll('[role="tab"]');
  assert.equal(tabs.length, 3);

  const product = dom.window.document.getElementById("panel-product");
  const rate = dom.window.document.getElementById("panel-rate");
  const ai = dom.window.document.getElementById("panel-ai");
  assert.equal(product.hidden, false);
  assert.equal(rate.hidden, true);
  assert.equal(ai.hidden, true);
  assert.equal(dom.window.document.getElementById("tab-product").getAttribute("aria-selected"), "true");
});

test("product calculator renders the default $29 / 20 sales / $1,000 case", () => {
  const dom = boot();
  const out = text(dom, "#out-product");
  assert.ok(out.includes("$24.46"), out);
  assert.ok(out.includes("15.7%"), out);
  assert.ok(out.includes("$20.30"), out);
  assert.ok(out.includes("$489.18"), out);
  assert.ok(out.includes("$406.00"), out);
  assert.ok(out.includes("41 sales / month"), out);
  assert.ok(out.includes("50 sales"), out);
  assert.ok(out.includes("137"), "1% conversion visitors");
  assert.ok(out.includes("Discover"));
});

test("product calculator recalculates on input", () => {
  const dom = boot();
  setValue(dom, "p-price", "49");
  const out = text(dom, "#out-product");
  assert.ok(out.includes("$41.88"), out);
  assert.ok(!out.includes("$24.46"), "old value should be gone");

  setValue(dom, "p-units", "100");
  assert.ok(text(dom, "#out-product").includes("$4,187.90"), text(dom, "#out-product"));
});

test("a custom fee in the advanced block is applied", () => {
  const dom = boot();
  setValue(dom, "p-fee-discover", "0");
  assert.ok(text(dom, "#out-product").includes("$29.00"));
  setValue(dom, "p-extra", "30");
  assert.ok(text(dom, "#out-product").includes("$20.30"), text(dom, "#out-product"));
});

test("rate calculator renders $86/hr and a $2,000 quote by default", () => {
  const dom = boot();
  click(dom, "#tab-rate");
  const panel = dom.window.document.getElementById("panel-rate");
  assert.equal(panel.hidden, false);
  assert.equal(dom.window.document.getElementById("panel-product").hidden, true);

  const out = text(dom, "#out-rate");
  assert.ok(out.includes("$86"), out);
  assert.ok(out.includes("$2,000"), out);
  assert.ok(out.includes("1,008"), out);
  assert.ok(out.includes("$85,714"), out);
});

test("switching the income goal to monthly keeps the same rate", () => {
  const dom = boot();
  click(dom, "#tab-rate");
  const monthly = dom.window.document.querySelector('input[name="r-period"][value="month"]');
  monthly.checked = true;
  monthly.dispatchEvent(new dom.window.Event("change", { bubbles: true }));
  setValue(dom, "r-goal", "5000");
  const out = text(dom, "#out-rate");
  assert.ok(out.includes("$86"), out);
  assert.ok(out.includes("$60,000"), out);
});

test("zero hours shows a dash instead of NaN", () => {
  const dom = boot();
  click(dom, "#tab-rate");
  setValue(dom, "r-hours", "0");
  const out = text(dom, "#out-rate");
  assert.ok(out.includes("—"), out);
  assert.ok(!out.includes("NaN"));
  assert.ok(!out.includes("Infinity"));
});

test("AI calculator renders the default ROI case", () => {
  const dom = boot();
  click(dom, "#tab-ai");
  const out = text(dom, "#out-ai");
  assert.ok(out.includes("$1,977.78"), out);
  assert.ok(out.includes("$22.22"), out);
  assert.ok(out.includes("33.3"), out);
  assert.ok(out.includes("90.0×"), out);
  assert.ok(out.includes("3 jobs a month"), out);
});

test("switching to per-call pricing hides the token fields", () => {
  const dom = boot();
  click(dom, "#tab-ai");
  const call = dom.window.document.querySelector('input[name="a-mode"][value="call"]');
  call.checked = true;
  call.dispatchEvent(new dom.window.Event("change", { bubbles: true }));

  const tokenGroup = dom.window.document.querySelector('[data-mode="tokens"]');
  const callGroup = dom.window.document.querySelector('[data-mode="call"]');
  assert.equal(tokenGroup.hidden, true);
  assert.equal(callGroup.hidden, false);
  assert.ok(text(dom, "#out-ai").includes("$30.00"));
});

test("reset puts every default back", () => {
  const dom = boot();
  setValue(dom, "p-price", "999");
  assert.ok(text(dom, "#out-product").includes("$999.00"));
  click(dom, '[data-reset="product"]');
  assert.equal(dom.window.document.getElementById("p-price").value, "29");
  assert.ok(text(dom, "#out-product").includes("$24.46"));
});

test("the hash selects a tab and the tabs move with the arrow keys", () => {
  const dom = boot();
  dom.window.location.hash = "#ai";
  dom.window.dispatchEvent(new dom.window.Event("hashchange"));
  assert.equal(dom.window.document.getElementById("panel-ai").hidden, false);

  click(dom, "#tab-ai");
  dom.window.document.getElementById("tab-ai").focus();
  dom.window.document.querySelector('[role="tablist"]').dispatchEvent(
    new dom.window.KeyboardEvent("keydown", { key: "ArrowRight", bubbles: true })
  );
  assert.equal(dom.window.document.getElementById("panel-product").hidden, false);
});

test("copy buttons exist for all three calculators", () => {
  const dom = boot();
  const buttons = dom.window.document.querySelectorAll("[data-copy]");
  assert.equal(buttons.length, 3);
  dom.window.document.querySelector('[data-copy="rate"]').dispatchEvent(
    new dom.window.MouseEvent("click", { bubbles: true })
  );
  assert.ok(dom.window.document.querySelector('[data-copy="rate"]').textContent.length > 0);
});

test("nothing renders NaN, undefined or a leaked template literal", () => {
  const dom = boot();
  ["#tab-rate", "#tab-ai"].forEach((tab) => click(dom, tab));
  const body = dom.window.document.body.textContent;
  ["NaN", "undefined", "Infinity", "${", "[object"].forEach((bad) => {
    assert.ok(!body.includes(bad), `found ${bad} in the page text`);
  });

  ["", "abc", "-", "0", "99999999"].forEach((value) => {
    ["p-price", "p-units", "p-goal", "r-goal", "r-hours", "a-tasks", "a-minutes", "a-in"].forEach((id) => {
      setValue(dom, id, value);
    });
    const after = dom.window.document.body.textContent;
    assert.ok(!after.includes("NaN"), `NaN after typing ${JSON.stringify(value)}`);
    assert.ok(!after.includes("Infinity"), `Infinity after typing ${JSON.stringify(value)}`);
  });
});

test("brand, links and disclaimer are the expected ones", () => {
  const dom = boot();
  const body = dom.window.document.body.textContent;
  assert.ok(body.includes("SoloOps"));
  assert.ok(!/[\uac00-\ud7a3]/.test(body), "no Korean characters on an English page");
  assert.ok(body.includes("Estimates are for planning purposes only; actual platform fees and taxes vary by region."));
  assert.ok(body.includes("not affiliated with Gumroad"));

  const links = [...dom.window.document.querySelectorAll("a[href]")].map((a) => a.getAttribute("href"));
  assert.ok(links.includes("https://puleun.gumroad.com"));
  assert.ok(links.includes("https://puleun.gumroad.com/l/creator-content-os"));
  assert.ok(links.includes("https://puleun.gumroad.com/l/freelancer-os"));
  assert.ok(links.includes("https://puleun.gumroad.com/l/automation-blueprints"));
  assert.ok(links.includes("https://puleun.gumroad.com/l/office-ai-prompts-starter"));

  const external = [...dom.window.document.querySelectorAll('a[target="_blank"]')];
  assert.ok(external.length >= 5);
  external.forEach((a) => assert.ok((a.getAttribute("rel") || "").includes("noopener")));

  // No inline event handlers or remote resources: the page must run offline.
  const markup = dom.window.document.documentElement.outerHTML;
  assert.ok(!/onclick=|onload=|onerror=/i.test(markup));
  assert.ok(!/src="http/i.test(markup));
  assert.ok(!/url\(["']?http/i.test(markup));
});

test("every input has a label and every panel has one h2", () => {
  const dom = boot();
  const doc = dom.window.document;
  const inputs = [...doc.querySelectorAll("input")];
  assert.ok(inputs.length >= 20);
  inputs.forEach((input) => {
    const hasLabel = input.closest("label") || (input.id && doc.querySelector(`label[for="${input.id}"]`));
    assert.ok(hasLabel, `input ${input.id || input.name} has no label`);
  });

  ["panel-product", "panel-rate", "panel-ai"].forEach((id) => {
    const headings = doc.querySelectorAll(`#${id} h2`);
    assert.ok(headings.length >= 1, `${id} needs a heading`);
  });
});
