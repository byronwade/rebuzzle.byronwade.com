# API Documentation

Complete API reference for Rebuzzle.

## Base URL

- Production: `https://yourdomain.com`
- Development: `http://localhost:3000`

## Authentication

Most endpoints require authentication via:
- **Header**: `Authorization: Bearer <user-id>` (current implementation)
- **Future**: JWT tokens in HTTP-only cookies

## Rate Limits

- **Auth endpoints**: 5 requests per 15 minutes
- **API endpoints**: 60 requests per minute
- **Public endpoints**: 100 requests per minute
- **AI endpoints**: 10 requests per minute

Rate limit headers:
- `X-RateLimit-Limit`: Maximum requests
- `X-RateLimit-Remaining`: Remaining requests
- `X-RateLimit-Reset`: Reset timestamp
- `Retry-After`: Seconds to wait (when rate limited)

## Error Responses

All errors follow this format:

```json
{
  "success": false,
  "error": "Error message",
  "details": "Additional details (development only)"
}
```

Status codes:
- `400`: Bad Request (validation error)
- `401`: Unauthorized
- `403`: Forbidden
- `404`: Not Found
- `429`: Too Many Requests (rate limited)
- `500`: Internal Server Error
- `503`: Service Unavailable

## Endpoints

### Health Check

#### `GET /api/health`

Check application health status.

**Response:**
```json
{
  "status": "healthy",
  "timestamp": "2025-01-18T12:00:00.000Z",
  "responseTime": 45,
  "checks": {
    "environment": {
      "status": "healthy"
    },
    "database": {
      "status": "healthy",
      "latency": 12
    }
  },
  "version": "0.1.0",
  "environment": "production"
}
```

**Status Codes:**
- `200`: All checks passed
- `503`: One or more checks failed

---

### Authentication

#### `POST /api/auth/signup`

Create a new user account.

**Request Body:**
```json
{
  "email": "user@example.com",
  "password": "securepassword",
  "username": "username"
}
```

**Response:**
```json
{
  "success": true,
  "user": {
    "id": "user_id",
    "email": "user@example.com",
    "username": "username"
  }
}
```

**Rate Limit:** 5 requests per 15 minutes

---

#### `POST /api/auth/login`

Authenticate user and get session.

**Request Body:**
```json
{
  "email": "user@example.com",
  "password": "securepassword"
}
```

**Response:**
```json
{
  "success": true,
  "user": {
    "id": "user_id",
    "email": "user@example.com",
    "username": "username"
  }
}
```

**Rate Limit:** 5 requests per 15 minutes

---

#### `GET /api/auth/session`

Get current user session.

**Headers:**
- `Authorization: Bearer <user-id>`

**Response:**
```json
{
  "authenticated": true,
  "user": {
    "id": "user_id",
    "email": "user@example.com",
    "username": "username",
    "createdAt": "2025-01-18T12:00:00.000Z",
    "lastLogin": "2025-01-18T12:00:00.000Z"
  }
}
```

---

#### `POST /api/auth/logout`

Log out current user.

**Response:**
```json
{
  "success": true
}
```

---

#### `POST /api/auth/forgot-password`

Request password reset email.

**Request Body:**
```json
{
  "email": "user@example.com"
}
```

**Response:**
```json
{
  "success": true,
  "message": "Password reset email sent"
}
```

---

#### `POST /api/auth/reset-password`

Reset password with token.

**Request Body:**
```json
{
  "token": "reset_token",
  "password": "newpassword"
}
```

**Response:**
```json
{
  "success": true,
  "message": "Password reset successfully"
}
```

---

#### `POST /api/auth/change-password`

Change password (authenticated).

**Headers:**
- `Authorization: Bearer <user-id>`

**Request Body:**
```json
{
  "currentPassword": "oldpassword",
  "newPassword": "newpassword"
}
```

**Response:**
```json
{
  "success": true,
  "message": "Password changed successfully"
}
```

---

### Puzzles

#### `GET /api/puzzle/today`

Get today's puzzle.

**Response:**
```json
{
  "success": true,
  "puzzle": {
    "id": "puzzle_id",
    "answer": "answer",
    "hints": ["hint1", "hint2", "hint3"],
    "difficulty": 3,
    "category": "compound_words"
  }
}
```

---

#### `GET /api/puzzle/preview`

Get preview of upcoming puzzles.

**Query Parameters:**
- `days` (optional): Number of days to preview (default: 7)

**Response:**
```json
{
  "success": true,
  "puzzles": [
    {
      "id": "puzzle_id",
      "date": "2025-01-19",
      "difficulty": 3,
      "category": "compound_words"
    }
  ]
}
```

---

#### `GET /api/puzzle/stats`

Get puzzle statistics.

**Response:**
```json
{
  "success": true,
  "stats": {
    "total": 100,
    "byDifficulty": {
      "1": 20,
      "2": 30,
      "3": 25,
      "4": 15,
      "5": 10
    }
  }
}
```

---

### Progress

#### `GET /api/user/progress`

The signed-in player's level, rank, medals, closest goals, recent puzzles and what is new since they last looked. Everything is worked out from stored puzzles, so nothing in the request can add XP. The fields are described in [`docs/ios-api.md`](../../../docs/ios-api.md#journey-progress), and the rules in [`docs/product/levels-and-medals.md`](../../../docs/product/levels-and-medals.md).

**Status Codes:** `200`, `401` without a session

#### `PATCH /api/user/progress`

Records how far the player has been shown, so no reward is announced twice.

**Request Body:**
```json
{
  "seenThrough": "2026-12-28T12:00:00.000Z"
}
```

**Status Codes:** `200`, `400` if the value is not a date, `401` without a session

#### `GET /api/user/achievements`

The first medal catalogue with the player's unlocks, for app versions that still read it. Nothing is added to it: medals are earned through the daily puzzle. `POST` always answers `403`.

---

### AI Endpoints

Puzzle generation uses the Eve tool agent + Vercel AI Gateway
(`generateMasterPuzzle` → `ToolLoopAgent`). Prefer difficulty targets in the
canonical bands: Hard 4–5 · Difficult 6 · Evil 7 · Impossible 8–9.
See `docs/DIFFICULTY_AND_GENERATION.md`.

Puzzle generation uses the in-process Eve ToolLoopAgent + AI Gateway (server actions / cron). Durable `/eve/v1/*` HTTP sessions are not mounted in production.

#### `POST /api/ai/generate-puzzle` / admin generate routes

Generate a new puzzle using the tool agent.

**Request Body:**
```json
{
  "difficulty": 6,
  "category": "compound_words",
  "theme": "nature",
  "puzzleType": "rebus"
}
```

**Response (shape):**
```json
{
  "success": true,
  "puzzle": {
    "rebusPuzzle": "☀️ + 🌻",
    "answer": "sunflower",
    "hints": ["hint1", "hint2", "hint3"],
    "difficulty": 6,
    "difficultyLevel": "Difficult"
  }
}
```

**Rate Limit:** 10 requests per minute

---

#### `POST /api/ai/validate-answer`

Validate an answer using AI.

**Request Body:**
```json
{
  "answer": "user_answer",
  "correctAnswer": "correct_answer",
  "puzzleId": "puzzle_id"
}
```

**Response:**
```json
{
  "success": true,
  "correct": true,
  "confidence": 0.95,
  "feedback": "Great job!"
}
```

**Rate Limit:** 10 requests per minute

---

#### `POST /api/ai/generate-hints`

Generate progressive hints.

**Request Body:**
```json
{
  "puzzleId": "puzzle_id",
  "level": 2
}
```

**Response:**
```json
{
  "success": true,
  "hint": "Hint text"
}
```

**Rate Limit:** 10 requests per minute

---

### Notifications

#### `POST /api/notifications/email/subscribe`

Choose one scheduled email. The player comes from the session. `preference` is `daily`, `recap` or
`streak`; leave it out to keep the saved choice. `streak` needs a session.

**Request Body:**
```json
{
  "email": "user@example.com",
  "preference": "daily"
}
```

**Response:** the same for new and existing addresses.
```json
{
  "success": true,
  "message": "Email notifications enabled",
  "subscriptionId": "subscription_id"
}
```

---

#### `POST /api/notifications/email/unsubscribe`

Turn off every subscription that belongs to the signed-in player. A form post to
`/api/notifications/email/unsubscribe?email=…` turns off that one address without a session: mail apps
send `List-Unsubscribe=One-Click` and get JSON, and the `/unsubscribe` page is redirected back to
itself. `GET` changes nothing, because mail scanners open links: it leads to that page, which asks
first.

**Request Body (JSON):** the player's own `userId` or `email`.

**Response:**
```json
{
  "success": true,
  "message": "Email notifications disabled"
}
```

---

#### `GET /api/notifications/email/status`

The signed-in player's subscription. `email` is present only while it is on.

**Response:**
```json
{
  "success": true,
  "enabled": true,
  "email": "user@example.com",
  "preference": "daily",
  "subscriptionId": "subscription_id"
}
```

---

#### Browser reminders

`GET /api/notifications/vapid-public-key` returns `{ "vapidPublicKey": "…" }`, or 503 when browser
reminders are not configured. The routes below need a session and take JSON from the same origin.

| Route | Body | Result |
| --- | --- | --- |
| `POST /api/notifications/subscribe` | `subscription`, `dailyOptIn: true`, `hour` (9, 13 or 19), `timeZone` | `enabled`, `hour`, `timeZone`, `subscriptionId` |
| `POST /api/notifications/verify` | `subscription` | `enabled`, plus the saved details when on |
| `POST /api/notifications/unsubscribe` | `endpoint` | `enabled: false` |
| `POST /api/notifications/test` | `subscriptionId` | Sends one test notification |

---

#### `GET /api/notifications/in-app`

The signed-in player’s unread notes, newest first, 50 at most. At most one of them is a
`puzzle_ready` note: it leaves after a day, or as soon as the player takes a turn.

**Response:**
```json
{
  "success": true,
  "notifications": [
    {
      "id": "notification_id",
      "type": "puzzle_ready",
      "title": "Today’s puzzle",
      "message": "Ready when you are.",
      "link": "https://example.com/",
      "createdAt": "2025-01-18T16:00:00.000Z"
    }
  ],
  "unreadCount": 1
}
```

---

#### `PATCH /api/notifications/in-app`

Mark notification as read.

**Request Body:**
```json
{
  "notificationId": "notification_id"
}
```

**Response:**
```json
{
  "success": true,
  "message": "Notification marked as read"
}
```

---

### Leaderboard

#### `GET /api/leaderboard`

The players with the most points, or the longest streaks still running. The answer can be up to two
minutes old.

**Query Parameters:**
- `limit` (optional): Number of results, 1 to 100 (default: 10)
- `sortBy` (optional): `points` or `streak` (default: `points`)
- `timeframe` (optional): Who counts, by when they last finished a daily puzzle: `today` (the last
  24 hours), `week` (7 days), `month` (30 days) or `allTime` (default). It doesn't change the
  figures, which are always lifetime totals, and it is ignored with `sortBy=streak`.

An account without points isn't listed by points, and one without a running streak isn't listed by
streak.

**Response:**
```json
{
  "success": true,
  "sortBy": "points",
  "leaderboard": [
    {
      "rank": 1,
      "user": {
        "id": "user_id",
        "username": "username",
        "createdAt": "2026-01-15T00:00:00.000Z"
      },
      "stats": {
        "points": 1000,
        "streak": 5,
        "maxStreak": 12,
        "totalGames": 14,
        "wins": 10,
        "level": 4,
        "dailyChallengeStreak": 5,
        "lastPlayDate": "2026-02-01T09:30:00.000Z"
      }
    }
  ]
}
```

---

### Cron Jobs

#### `GET /api/cron/generate-puzzles`

Generate daily puzzles (cron job).

**Headers:**
- `Authorization: Bearer <CRON_SECRET>`
- OR `x-vercel-cron-secret: <VERCEL_CRON_SECRET>`

**Response:**
```json
{
  "success": true,
  "message": "Workflow triggered successfully",
  "triggeredAt": "2025-01-18T12:00:00.000Z"
}
```

**Note:** Only callable by Vercel cron or with valid secret.

---

#### `POST /api/cron/send-notifications`

Send the daily puzzle email and inbox notes. With `?channel=browser` it sends only the browser
reminders that are due this hour. Returns 503 if anything failed, so a retry is safe: every message is
claimed first.

**Headers:**
- `Authorization: Bearer <CRON_SECRET>`

**Response:**
```json
{
  "success": true,
  "results": {
    "emails": { "sent": 100, "failed": 0, "skipped": 12 },
    "inApp": { "created": 50, "failed": 0, "skipped": 3 }
  }
}
```

---

## Webhooks

### Scheduled jobs

The Worker's scheduled handler calls the cron routes. `src/server/scheduled.ts` and the triggers in
`wrangler.jsonc` hold the schedule, and the web README lists it.

---

## Best Practices

1. **Always check rate limits** before making requests
2. **Handle errors gracefully** - check `success` field
3. **Use appropriate HTTP methods** - GET for reads, POST for writes
4. **Include authentication headers** for protected endpoints
5. **Validate input** on client side before sending
6. **Respect rate limits** - implement exponential backoff
7. **Cache responses** when appropriate
8. **Monitor error responses** for API changes

---

## Changelog

### v0.1.0
- Initial API release
- Authentication endpoints
- Puzzle endpoints
- AI endpoints
- Notification endpoints
- Health check endpoint


