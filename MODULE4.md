# Module 4 — Event Registration & Attendance Management

Author: Wee Jun Ze

How to run, demo and test Module 4 of the TAR UMT Event Management System.
Backend: `tarumt-ems-api` (Laravel 12). Frontend: `tarumt-ems-web` (React + Vite).

Module 4 uses the group's shared schema as-is (`event_registrations`,
`attendance_logs`, `event_schedules`, …) and adds **one new table**,
`event_staff` (`2026_12_09_000001_create_event_staff_table.php`), for Event
Staff. No existing table is changed. Run `php artisan migrate` once.

It also follows Module 2's event changes (its migrations, copied unchanged
from `Module/EventPlanningApproval`):

- **No seat limit** is `max_capacity = null` (older events use `0`); both
  mean unlimited.
- **Event cancelled in Module 2**: everyone with a seat or a queue place
  is emailed straight away (`app/Providers/Module4ServiceProvider.php`,
  listening for the event's status turning `cancelled`; Module 2's code is
  untouched).
- **Event browsing** is served at `/api/registration/events` so it doesn't
  clash with Module 2's own `GET /api/events`.
- **Event series**: the series owner runs every edition in it, like that
  edition's organizer (see the role table). `EventSeries` is Module 2's
  model, copied unchanged.
- **`requires_registration = false`** marks an event open to all. Module 4
  takes no registrations, walk-ins or seat changes for it, and the event
  pages say "No registration needed" instead of offering a Register button.

---

## 1. Run it

Prerequisites: XAMPP with **MySQL started**, PHP 8.2+, Composer, Node.js.

```powershell
# API — http://localhost:8000
cd tarumt-ems-api
composer install
php artisan serve
```

```powershell
# Upcoming event reminders (optional, a second terminal) — runs the
# scheduler, which checks every minute who is due a reminder
cd tarumt-ems-api
php artisan schedule:work
```

```powershell
# Web app — http://localhost:5173 (this computer only)
cd tarumt-ems-web
npm install
npm run dev
```

The browser never calls the API directly: the Vite dev server forwards
`/api` and `/sanctum` to `http://localhost:8000` (`vite.config.js`), so the
app and API share one origin and the login cookie works the same everywhere.
**After changing `vite.config.js`, restart `npm run dev`.**

### Demo accounts

Seeded by `Module4DemoSeeder` (password for all: `password`):

| Account | Role |
|---|---|
| `organizer@tarumt.edu.my` | organizer — runs every demo event |
| `staff@tarumt.edu.my` | member — already approved to help run event #3, for trying Event Staff (`Module4StaffDemoSeeder`) |
| any other seeded member email (see the `users` table) | member |
| `admin@tarc.edu.com` | admin — read-only oversight. Created by Module 1's `AdminSeeder`; its password is `SEED_ADMIN_PASSWORD` in the API's `.env` (at least 12 characters) |

`php artisan db:seed` runs Module 1's `RoleSeeder` and `AdminSeeder`, then
`Module4DemoSeeder` (local only), so set `SEED_ADMIN_PASSWORD` first.
`RoleSeeder`, `AdminSeeder` and `EnsureAccountIsActive` are Module 1's files,
copied unchanged; `User` and `UserFactory` are Module 1's with Module 4's
few additions marked at the end, so merging the two branches stays simple.

More demo events (open, full with a queue, ended with attendance, cancelled,
draft, multi-week): `php artisan db:seed --class=Module4MoreEventsSeeder`.

---

## 2. Scan tickets with a phone

Phone browsers only allow the camera on an **https** page, so there is a
separate mode for it.

1. Stop `npm run dev`, then in `tarumt-ems-web` run `npm run dev:lan`.
   It serves over https (self-signed certificate) on your Wi-Fi address,
   printed as `Network: https://192.168.x.x:5173/`.
2. Allow Node.js on **private networks** if Windows Firewall asks.
3. **Computer** — open `https://localhost:5173`, accept the certificate
   warning, sign in as a member, open *My registrations* → the event → the
   ticket's QR code.
4. **Phone** (same Wi-Fi) — open the `Network:` address, accept the warning,
   sign in as `organizer@tarumt.edu.my`, open *My events* → **Check-in**,
   allow the camera, and point it at the ticket.

If the phone can't open the page: check both devices are on the same Wi-Fi
(campus Wi-Fi often blocks device-to-device traffic — use a phone hotspot
instead) and that the firewall allowed Node.js.

### API `.env` settings used by this

| Key | Value | Why |
|---|---|---|
| `SANCTUM_STATEFUL_DOMAINS` | `localhost:5173,…,192.168.*,10.*,172.*` | keeps you signed in when the app is opened by LAN address |
| `SESSION_DOMAIN` | `null` | cookie follows whichever address you opened (localhost or IP) |
| `CHECKIN_OPENS_BEFORE_MINUTES` | `30` (default) | how early check-in opens before a session |
| `CHECKIN_LATE_AFTER_MINUTES` | `5` (default) | a check-in more than this long after its session started is shown as late |

> **Demo only:** the local `.env` may set `CHECKIN_OPENS_BEFORE_MINUTES=4320`
> (3 days) so the seeded events can be scanned before their real date.
> Remove that line for real use.

---

## 3. Who can do what

The roles are the three Module 1 (Account Management) defines: **member**
(students and university staff alike), **organizer** and **admin**.
"Event staff" below is not a role: it is a member the organizer approved
to help run one event.

| Module 4 function | Member | Member approved as event staff | Organizer | Admin |
|---|---|---|---|---|
| Browse events, event details | ✅ | ✅ | ✅ | ✅ |
| Register / join the waiting list | ✅ | ✅ | ✅ ¹ | ❌ |
| My registrations, place in the queue | ✅ | ✅ | ✅ ¹ | ❌ |
| Ticket (QR code), add to calendar, get a new ticket | ✅ own | ✅ own | ✅ own | ❌ |
| Cancel registration / leave the queue | ✅ own | ✅ own | ✅ own, or remove from own event (until it ends) | ❌ |
| Apply to help run an event, withdraw, *Staff events* page | ✅ | ✅ | ❌ | ❌ |
| Approve / decline / remove event staff | ❌ | ❌ | ✅ ² | ✅ read-only |
| My events / all-events overview | ❌ | ❌ | ✅ ² | ✅ read-only |
| Participant list, check-in log | ❌ | ✅ ³ (no emails) | ✅ ² | ✅ read-only |
| QR / manual check-in | ❌ | ✅ ³ | ✅ ² | ❌ |
| Change number of seats | ❌ | ❌ | ✅ ² | ❌ |
| Undo a mistaken check-in (audited) | ❌ | ❌ | ✅ ² | ❌ |
| Add a walk-in at the door | ❌ | ❌ | ✅ ² | ❌ |
| Export participant roster (CSV) | ❌ | ❌ | ✅ ² | ✅ read-only |
| Attendance report, CSV export | ❌ | ❌ | ✅ ² | ✅ read-only |

¹ Only events organised by someone else. ² Only events they organise —
which, following Module 2, includes every edition of an event series they
own (`Event::canBeManagedBy`; Module 4's `Event::isRunBy` is the same check
without the admin, who only oversees).
³ Only events whose organizer approved them as staff, and only while the session is on — adding attendance after a session has ended is the organizer's alone.

Enforced in three layers:

1. **Route middleware** `role:` — `routes/api.php` groups the API into
   attendee / read-management / run-event routes (`EnsureUserHasRole`).
2. **Policies** — `RegistrationPolicy`, `AttendancePolicy` check *which*
   event or registration ("is this your event?").
3. **Frontend** — `src/lib/roles.js` + `RoleRoute` show each account only
   the pages it can use; the API is still what stops a request.

### Event Staff

A member applies to help run an event from the event page (with an
optional note). The organizer sees it under **Participants → Staff** and
approves or declines; both sides are emailed. Approved staff get the event
under **Staff events** and can scan tickets and check people in by hand at
that event only — nothing else (no removing people, walk-ins, undo, seats,
roster export, report or contact details).

```
apply ─> pending ─┬─> approved ──(organizer removes)──> revoked
                  └─> rejected
pending / approved ──(staff withdraws)──> withdrawn ──(apply again)──> pending
```

- A decline or removal is final for that event (no re-applying to spam the
  organizer); a withdrawal can be undone by applying again.
- Only a published event that hasn't ended takes staff.
- Nobody can check themselves in — staff who also hold a ticket must be
  checked in by someone else.
- Code: `EventStaffService`, `EventStaffController`, `EventStaff` model,
  `AttendancePolicy::checkIn()` / `RegistrationPolicy::viewParticipants()`;
  tests in `tests/Feature/EventStaffTest.php`.

---

## 4. Rules worth knowing when demoing

- **Waiting list:** when an event is full you join the queue at the next
  position. When a confirmed attendee cancels, the person at the front gets
  the seat automatically and is emailed (`MAIL_MAILER=log` → mail is written
  to `storage/logs/laravel.log`). Raising capacity fills the new seats from
  the queue first.
- **Waiting list freeze:** 24 h before the first session — the same moment
  attendees can no longer cancel themselves — the queue stops moving by
  itself. Otherwise someone handed a seat at the last minute couldn't give
  it back and often can't come. Seats freed after that are given out at the
  door (*Add walk-in*), to whoever from the queue turns up first, or to a
  walk-in. Waiting attendees are told on their queue page.
- **Cancellation policy:** free cancellation until 24 h before the first
  session; after that only the organizer can release the seat. No deadline
  if the event itself was cancelled. A checked-in registration can't be
  cancelled.
- **Check-in window:** a ticket can be scanned from 30 min before a session
  until it ends; after the end, only a *manual* check-in (correction) is
  accepted. Each person is checked in once per session.
- **Timetable clashes:** registering for an event that overlaps one you
  already hold a seat for asks you to confirm first.
- **Event lifecycle:** a cancelled or not-yet-published event takes no
  check-ins. Once an event has ended or been cancelled, freed seats are not
  handed to the waiting list and capacity can no longer be changed; people
  still waiting are shown "No seat". Ended events leave the *Upcoming
  events* list (still reachable under *When → Past events*).
- **At the door:** an organizer can add a *walk-in* by university ID — even
  after online registration closed or the event started — but only into a
  free seat (never overbooking), and can check them in at the same time.
  Before the freeze the waiting list comes first; after it, someone from
  the list who turned up can take the free seat this way too. A check-in recorded by mistake can be
  *undone*; each undo is written to `storage/logs/attendance-audit.log`
  (what, who recorded it, who undid it, when, why).
- **Ticket reissue:** if a ticket's QR code was shared, its holder can get
  a new one; the old code stops working immediately.
- **Notifications:** confirmed, joined the waiting list, moved off the
  waiting list into a seat, cancelled (own), removed by the organizer.
- **Upcoming event reminder:** everyone holding a seat (not the waiting
  list, not suspended accounts) is emailed 24 h before each session and
  again in its last hour. Each reminder is recorded in `event_reminder_logs`
  first, so it is never sent twice; a failed send is retried up to 3 times,
  5 min apart. If the organiser moves a session, fresh reminders go out for
  the new time. Needs `php artisan schedule:work` running (section 1); to
  try it at once: `php artisan events:send-reminders` (add `--dry-run` to
  only count who is due).
- **Calendar view:** the third layout button on *Events* shows a month
  calendar; a multi-session event appears on each day it runs, and your
  own sessions that overlap are marked *Time clash*.
- **Analytics** (organizer: own events; admin: all): registrations,
  waiting lists, attendance and no-show rates across events, by month and
  by category, with a date filter and CSV download. Rates count only
  events that have ended.

---

## 5. API (exposed web service, consumed by the React app)

| Method & path | Who |
|---|---|
| `GET /api/registration/events`, `GET /api/registration/events/{event}` (under `/registration` so they don't clash with Module 2's `GET /api/events`), `GET /api/events/{event}/schedules` | public |
| `GET /api/events/{event}/registration-preview` | attendee roles |
| `POST /api/events/{event}/register` | attendee roles |
| `GET /api/my/registrations` | attendee roles |
| `GET /api/registrations/{id}`, `…/queue` | owner, admin (read) |
| `GET /api/registrations/{id}/qr-code`, `…/calendar.ics` | owner |
| `DELETE /api/registrations/{id}` | owner, event organizer |
| `GET /api/organizer/events` | organizer (own), admin (all) |
| `GET /api/events/{event}/participants`, `…/attendance`, `…/check-in-stats` | event organizer, approved event staff, admin (read) |
| `GET /api/events/{event}/attendance-report`, `…/export` | event organizer, admin (read) |
| `GET /api/registration/analytics`, `…/export` (`?from=&to=` YYYY-MM-DD) | organizer (own events), admin (all) |
| `GET /api/events/{event}/participants/export` | event organizer, admin (read) |
| `PATCH /api/events/{event}/capacity` | event organizer |
| `GET /api/events/{event}/walk-ins/lookup`, `POST /api/events/{event}/walk-ins` | event organizer |
| `DELETE /api/events/{event}/attendance/{log}` | event organizer |
| `POST /api/registrations/{id}/reissue` | owner |
| `POST /api/events/{event}/check-in` | event organizer, approved event staff |
| `POST /api/events/{event}/staff-applications`, `DELETE …` (withdraw), `GET /api/my/staff-events` | member |
| `GET /api/events/{event}/staff` | event organizer, admin (read) |
| `PATCH /api/events/{event}/staff/{application}` `{decision: approve\|reject\|revoke}` | event organizer |

`POST /api/login`, `POST /api/logout`, `GET /api/me` are a minimal sign-in
shim for testing Module 4; account management belongs to Module 1.

---

## 5a. Web services between modules

Module 4 both **exposes** a web service to the other modules and
**consumes** one from Module 3. Module-to-module calls are server-to-server
HTTP + JSON, authenticated by a per-module key in the `X-Service-Key` header
(not a user login), read-only, and versioned under `/api/integration/v1`.

### Exposed by Module 4 (other modules call these)

Each calling module gets its own key, set in Module 4's `.env`
(`M4_SERVICE_KEY_MODULE1/2/3/5`, at least 32 characters). Give each teammate
only their module's key.

| Endpoint | For | Returns |
|---|---|---|
| `GET /api/integration/v1/events/{event}/attendance/{user}` | Module 5 Feedback — only attendees may give feedback | `{event_id, user_id, registration_status, attended, sessions_attended, session_count}` |
| `GET /api/integration/v1/events/{event}/attendees` | Module 5 Feedback — invite everyone who attended | `{event_id, session_count, event_ended, attendees: [{user_id, sessions_attended}]}` |
| `GET /api/integration/v1/events/{event}/summary` | Module 2 Event Planning — turnout on the event page | `{event_id, max_capacity, registered, waitlisted, cancelled, attended, attendance_rate}` |
| `GET /api/integration/v1/users/{user}/attendance` | Module 1 Accounts — attendance record on a profile | `{user_id, events_attended: [{event_id, title, category, starts_at, ends_at, sessions_attended, session_count}]}` |

Every answer, success or failure, also carries the Interface Agreement's
`status` (`S` / `F`), `timeStamp` (UTC, `YYYY-MM-DD HH:MM:SS`) and `requestID`
beside the fields above. `requestID` echoes the caller's `X-Request-ID` UUID, or
is generated when none is sent. A failure adds `message`.

`401` without a valid key, `404` for an unknown event or user. No emails,
phone numbers or ticket tokens are ever returned.

Calling it from another module (Laravel):

```php
$res = Http::withHeaders(['X-Service-Key' => config('services.module4.key')])
    ->acceptJson()->timeout(3)
    ->get(config('services.module4.url')."/api/integration/v1/events/{$eventId}/attendance/{$userId}");

$mayGiveFeedback = $res->ok() && $res->json('attended') === true;
```

### Registration summary for Module 1 (called with the user's own login)

Module 1's `EventRegistrationSummaryService` (already on its branch) asks
Module 4 for the signed-in person's figures, to show on their account page.
This one is authenticated by **that user's Sanctum token**, which Module 1
forwards — not a service key — so the answer is always about the person
asking; there is no user id in the URL to swap.

```
GET /api/integration/v1/me/registration-summary
Authorization: Bearer <the user's token from Module 1's login>
X-Request-ID: <uuid>              echoed back as request_id
X-Request-Timestamp: <ISO 8601>   refused (400) if more than 5 minutes off — no replays

200 {"request_id": "…", "status": "success", "status_code": 200,
     "response_timestamp": "2026-12-12T11:00:00+08:00",
     "data": {"total_registered": 2, "total_attended": 1,
              "upcoming_events": 1, "cancelled_registrations": 1}}
```

- `total_registered` — seats held (`registered`), not counting events Module 2 cancelled or the waiting list
- `total_attended` — of those, checked in to at least one session
- `upcoming_events` — of those, published events with a session still to come
- `cancelled_registrations` — registrations the person (or the organiser) cancelled

`401` without a valid token, `403` for a suspended account, throttled at
60/min, `Cache-Control: no-store`. Only the four counts are returned.
To connect it, set Module 1's `EVENT_REGISTRATION_SUMMARY_URL` (in `.env`)
to this URL. Code: `app/Http/Controllers/Api/Integration/RegistrationSummaryController.php`;
tests: `tests/Feature/RegistrationSummaryServiceTest.php`, which check every
condition Module 1's client checks. It was also run end to end with Module
1's client file unchanged, calling the endpoint over HTTP.

### Hand-off to Module 5 (Feedback) in the app

Once an event has ended, an attendee's ticket shows **Give feedback** when
Module 5 has an open form for that event (`feedback_forms.is_open`, before
`closes_at`), and **Feedback sent** once they've answered it. People who
didn't check in are never asked. A one-line reminder also appears under the
navigation bar until they open it or dismiss it.

Module 4 gets form availability from Module 5's
`GET /api/webservices/events/{eventId}/rating-summary`, which is registered
on the `Module/VenueManagement` branch. Set `FEEDBACK_SERVICE_URL` in the
Laravel backend's `.env` to the base URL of the running backend that serves
that route (for example, `http://127.0.0.1:8001`). The client appends the API path.
The service must use the same event and form IDs as Module 4, which checks the
student's submission in the shared database. If the service is unavailable,
the ticket still loads with the feedback section hidden. The reminder under
the navigation bar links straight to the feedback form, like the ticket's
button.

The **Analytics** page uses the same service for each ended event's
`average_rating` and `total_responses`: a Rating column per event, an
overall average weighted by the number of ratings, and two more CSV columns.
Events still to come are never asked about; if Module 5 doesn't answer, the
ratings show as "—" and the rest of the page is unaffected. Code:
`EventAnalyticsController::ratingOf`.

### Consumed by Module 4 (Module 1 provides this): member search at the walk-in desk

When an organizer types a walk-in's university ID, Module 4 asks Module 1,
which owns the accounts, who it belongs to — through Module 1's member
search web service, with the organizer's own login:

```
GET {MEMBER_SEARCH_URL}?match=university_id&search=24WMR12345
Authorization: Bearer <the organizer's token>
X-Request-ID: <uuid>              Module 1 echoes it back as request_id
X-Request-Timestamp: <ISO 8601>   echoed back as request_timestamp

200 {"request_id": "…", "request_timestamp": "…", "status": "success",
     "data": [{"id": 7, "university_id": "24WMR12345", "full_name": "…", "faculty": "FOCS"}]}
```

Module 1 answers only for active member and organizer accounts. Module 4
accepts the answer only if both values are echoed and the university ID
matches exactly, then carries on with its own rules (free seat, queue,
already registered). The lookup and add responses say which was used:
`"directory": "module1"`, or `"local"` when `MEMBER_SEARCH_URL` isn't set or
Module 1 is down or answers badly — Module 4 then looks the ID up itself, so
the desk never stops working. Code: `app/Services/Integration/MemberDirectoryClient.php`,
`WalkInController`. Tests: `tests/Feature/ModuleConsumptionTest.php`.

The feedback form page address is set separately in the web app's `.env`:

```
VITE_FEEDBACK_URL=/events/{eventId}/feedback   # default; or a full https:// address
```

### Consumed by Module 4 (Module 3 provides this)

When an organizer changes the number of seats, Module 4 asks Module 3 how
many people the event's booked venue holds, and refuses more seats than
that (or "unlimited").

**Module 3 endpoint:**

```
GET /api/integration/v1/events/{event}/venue
Header: X-Service-Key: <key Module 3 issued to Module 4>

200 {"event_id": 1, "venue": {"id": 3, "name": "DK A", "capacity": 120}}
404 when the event does not exist or has no approved venue booking
```

The endpoint takes the earliest approved booking, breaking ties by booking ID. It maps the venue's database ID, name and max capacity to the response shown above.

Module 4's side (`.env`): `VENUE_SERVICE_URL` (Module 3's base URL) and
`VENUE_SERVICE_KEY`. Code: `app/Services/Integration/VenueServiceClient.php`.

If Module 3 isn't configured, is down, slow (>3 s) or answers badly, Module 4
still saves the change and tells the organizer the room size couldn't be
checked — one module being unavailable never blocks another.

> **Running both in one Laravel project on Windows:** `php artisan serve`
> handles one request at a time, so the app calling itself over HTTP would
> wait forever. Run a second copy for the provider, e.g.
> `php artisan serve --port=8001`, and point `VENUE_SERVICE_URL` at
> `http://localhost:8001` (or serve the project through XAMPP Apache).

## 6. Where to look (for the report)

| Topic | Code |
|---|---|
| Design pattern — **Strategy** (QR vs manual check-in) | `app/Services/Attendance/CheckIn/` (`CheckInStrategyInterface`, `QrCheckInStrategy`, `ManualCheckInStrategy`), chosen in `AttendanceController::checkIn`, used by `AttendanceService` |
| Security threat 1 — forged / misused QR tickets | 64-char random token (`QrCodeGenerator`) that only its owner ever receives, check-in only by the event's organizer or staff they approved (`AttendancePolicy`), nobody checks themselves in, rate-limited check-in route (60/min), name + ID + photo shown on scan for identity checks, `checked_in_by` recorded on every check-in, one check-in per session, only inside the session's time window |
| Security threat 2 — overbooking under concurrent registrations | `RegistrationService` — DB transaction + `lockForUpdate()` on the event row for register / cancel / capacity changes |
| Access control | `EnsureUserHasRole`, `RegistrationPolicy`, `AttendancePolicy` |
| Input validation | `RegisterForEventRequest`, `CheckInRequest` (client can't set status, queue position or user) |
| Web service — between modules | Expose: `app/Http/Controllers/Api/Integration/AttendanceServiceController.php`, `AuthenticateService` (per-module keys, constant-time compare); `RegistrationSummaryController` — consumed by Module 1's `EventRegistrationSummaryService` (user's Bearer token, echoed request id, 5-minute timestamp window). Consume: `app/Services/Integration/VenueServiceClient.php` (Module 3). Tests: `tests/Feature/ModuleIntegrationTest.php` |
| Attendance report | `AttendanceReportController` (figures, per-session and per-faculty breakdown, late arrivals worked out by `AttendanceLog::minutesLate()` from stored times, CSV with a Minutes Late column). Page: `tarumt-ems-web/src/pages/AttendanceReportPage.jsx` (CSS bar charts, "Print or save as PDF" uses the `@media print` layout in `module4.css`) |
| Calendar, reminders, analytics | Calendar: `tarumt-ems-web/src/components/EventCalendar.jsx` (sessions from `EventBrowseController` → `calendar_sessions`). Reminders: `app/Console/Commands/SendEventReminders.php`, `EventReminderLog`, `Notifications/EventReminder.php`, scheduled in `Module4ServiceProvider`. Analytics: `EventAnalyticsController`, page `EventAnalyticsPage.jsx`. Tests: `tests/Feature/CalendarReminderAnalyticsTest.php` |
| Web service — app API | `routes/api.php` + controllers, consumed by `tarumt-ems-web/src/api/client.js` |

---

## 7. Tests

```powershell
cd tarumt-ems-api
php artisan test
```

Feature tests run against an in-memory SQLite database (`phpunit.xml`), so
they never touch the MySQL data. They cover registration rules, the waiting
list, cancellation policy, capacity, check-in (window, duplicates, strategies),
reports, calendar export and role access.

```powershell
cd tarumt-ems-web
npm run lint
npm run build
```
