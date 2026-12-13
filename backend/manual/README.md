# Monday Review — manual overrides

1. Copy `manual_overrides.example.json` → `manual_overrides.json` (gitignored).
2. Fill non-null values for KPIs DigiLog does not capture (budgets, peer mills, CAPEX, plans, etc.).
3. Run `npm run spe:monday-slides` from `backend/`.
4. Open `exports/monday_manual_checklist.xlsx` for paths still empty after DigiLog extract.

Merge rule: DigiLog first; non-empty override wins. Null/omit keeps DigiLog (or blank).
