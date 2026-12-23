# diegovinascodev.github.io

My personal site: https://diegovinascodev.github.io

Plain HTML, CSS and JavaScript, with no build step. The English text is in `index.html` and the Spanish text in `js/text.js`.

| File | What it does |
|---|---|
| `js/payroll.js` | Colombian payroll rules for 2026, the overtime hour by date and the rounding example, with whole pesos only |
| `js/duel.js` | A small fight that always gives the same result for the same seed |
| `js/text.js` | Spanish version, and the sentences that change while you use the page |
| `js/app.js` | Connects the calculations to the page |

To run it locally:

```bash
python3 -m http.server 4173
```

The minimum wage and the transport allowance change every January. Both are at the top of `js/payroll.js`.
