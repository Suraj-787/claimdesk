# ClaimDesk

## Run it (3 commands or fewer)

```bash
# TODO
```

## Architecture

```mermaid
flowchart LR
  C[Customer app :3000] -->|REST/JSON| B[Backend API :8000]
  O[Ops app :3001] -->|REST/JSON| B
  B --> D[(SQLite)]
```

| Part | Port |
|---|---|
| Customer app | 3000 |
| Ops app | 3001 |
| Backend API | 8000 |

## API documentation

Base URL: `http://localhost:8000`

### POST /api/admin/reset
- What it does:
- Request body:
- Response:
- Example:

### POST /api/claims
- What it does:
- Request body:
- Response:
- Example:

### POST /api/admin/run-sla
- What it does:
- Request body:
- Response:
- Example:

## Level 3 option chosen: 3A / 3B

## What's done, what isn't
- [ ] Level 1
- [ ] Level 2 (`python3 check_practice.py http://localhost:8000` → x/7)
- [ ] Level 3
