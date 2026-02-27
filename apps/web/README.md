# @civitas/web — Research Dashboard

## Development

```bash
pnpm --filter @civitas/web dev
```

Runs on http://localhost:3000.

## API Mode

Set `NEXT_PUBLIC_API_MODE` in `.env.local`:

- `mock` (default) — uses built-in mock data, no backend needed
- `live` — connects to the researcher API at `NEXT_PUBLIC_API_URL`
