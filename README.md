# SoloOps Calculators

Three free, no-signup calculators for solo creators and freelancers, in plain
HTML/CSS/JS with no build step. Everything runs in the browser — no accounts,
no cookies, no analytics, no uploads.

Live: <https://puleun58-collab.github.io/solo-ops-tools/>

## The three tools

| Tab | What it answers |
| --- | --- |
| **Product profit** | What one Gumroad sale really pays after the 10% + $0.50 cut, card processing and any affiliate share; Direct vs Discover; and the sales and daily visitors a monthly profit goal needs. |
| **Freelance rate** | The hourly rate an income goal requires once non-billable time, taxes and overhead are taken into account, plus a fixed-price project quote. |
| **AI ROI** | Monthly AI cost (per-token or per-call pricing) against the value of the hours it saves, with ROI multiple, cost per hour saved and break-even volume. |

## Files

```
index.html            the whole page (three tabs)
assets/style.css      mobile-first stylesheet, light and dark
assets/calc.js        pure calculation functions (exported, testable)
assets/app.js         form wiring and result rendering
assets/og.png         1200×630 social preview card (made by make_og.py)
tests/calc.test.mjs   unit tests for every formula
tests/smoke.test.mjs  jsdom tests that run the real page
```

## Run locally

Any static server works:

```bash
python3 -m http.server 4173     # then open http://localhost:4173
```

Opening `index.html` directly from disk also works for the markup and CSS.
The page uses ES modules, so `file://` will block `assets/app.js` in most
browsers — use the server above when you need the calculators to run.

## Tests

```bash
npm install          # only jsdom, for the smoke tests
npm test             # node --test tests/
```

`tests/calc.test.mjs` checks the formulas against values computed separately
with Python's `Decimal` (including Gumroad's own published fee table: $10 →
$2.09, $25 → $4.03, $100 → $13.70). `tests/smoke.test.mjs` boots the real
`index.html` in jsdom, types into the forms and checks that the rendered
numbers update, that dashed placeholders replace impossible divisions, and
that no `NaN` / `undefined` ever reaches the page.

## Fee assumptions

Gumroad's published rates (checked November 2026): 10% + $0.50 on direct
sales, card processing 2.9% + $0.30 on top, 30% flat on Discover sales with
processing included, and 5% + $0.50 on direct sales above $20,000 in a
calendar month. Every rate is editable in the “Fee assumptions” panel, so the
calculator still works if the platform changes its pricing.

## Licence

MIT.
