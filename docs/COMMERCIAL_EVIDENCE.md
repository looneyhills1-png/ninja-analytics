# Commercial evidence (read-only pilot)

The Portfolio overview now has a local-only Book advertising contribution card. Select a single Amazon Ads Search Terms CSV export — it is parsed in the browser, never uploaded or persisted. The same calculation runs from an existing local file without AI:

```sh
npm run commercial:report -- "search-terms.csv"
npm run commercial:report -- "search-terms.csv" GBP 2.22
```

The second form supplies an illustrative per-promoted-unit author royalty, not an actual KDP payment. Use only an assumption appropriate to the promoted formats and currency. Spend, promoted units and halo units remain separate. Review high-spend and zero-promoted-unit terms rather than automatically changing bids. Do not merge overlapping exports or mix currencies. Missing required values fail closed. The number of reported date-range labels is displayed because rows can cover different periods.

This is a first reporting component, not an integrated advertising API or a complete profit statement. Next: approved direct Amazon Ads read access (or an authorised existing export workflow), actual KDP royalty/ASIN reconciliation, then eligible affiliate commission evidence. Do not use retail sales as author revenue, submit ad changes, schedule new jobs, or pay for a model. Preserve the existing read-only MCP and dashboard authentication.

No third-party code or branding was copied. Original deterministic implementation, with synthetic fixtures only in the repository.
