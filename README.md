# Barangay Management System — React + Node.js + MySQL (Chairman / Secretary)

## Role design
- **Chairman portal:** Dashboard, announcements, projects, and secretary-submitted complaints. Chairman can post announcements (visible to secretary), review complaint statuses, and update project status.
- **Secretary portal:** Dashboard, resident records, certificate requests, complaints/blotter, projects, and chairman announcements. Secretary can submit complaints to the chairman and submit project proposals.
- API endpoints are protected with JWT authentication and role checks.

## Requirements
Node.js LTS, npm, XAMPP/MySQL, and VS Code.

## 1. Import database
1. Start MySQL in XAMPP.
2. Open `http://localhost/phpmyadmin`.
3. Import `backend/database.sql`.

## 2. Configure and start backend
```bash
cd backend
npm install
```
Copy `backend/.env.example` to `backend/.env` and set your MySQL credentials. Typical XAMPP defaults:
```env
PORT=5000
DB_HOST=localhost
DB_PORT=3306
DB_USER=root
DB_PASSWORD=
DB_NAME=barangay_db
JWT_SECRET=use-a-long-random-secret-here
```
Create the demo accounts:
```bash
npm run seed
```
Start the API:
```bash
npm run dev
```
Test `http://localhost:5000/api/health`.

## 3. Start React
Open a second terminal at the project root:
```bash
npm install
npm run dev
```
Open the Vite URL (usually `http://localhost:5173`).

## Demo login
| Role | Username | Password |
|---|---|---|
| Chairman | `chairman` | `Chairman123!` |
| Secretary | `secretary` | `Secretary123!` |

Run `npm run seed` again if you need to reset these demo passwords. Change them before any real deployment.

## Workflow
1. Secretary creates a complaint in **Complaints & Blotter**.
2. Secretary changes its status from **Draft** to **Sent to Chairman**.
3. The complaint then appears in the chairman's **Secretary Reports** page.
4. Chairman changes the complaint status to **Under Review**, **Resolved**, or **Referred**.
5. Chairman posts an announcement in the Chairman portal. It automatically appears in the Secretary portal's **Announcements** page.
6. Secretary can submit a project proposal; chairman can approve it and update its progress.

## Resident accounts and portal
Residents get their own login and a limited portal (role: `resident`).

### Creating a resident account (Secretary)
1. Go to **Residents → Add Resident** and save the resident.
2. A unique username (for example `maria.cruz2`) and a random temporary password are generated automatically and linked to the resident record. Passwords are stored as bcrypt hashes.
3. A dialog shows the credentials **once**, with **Copy** and **Print** buttons. Give them to the resident.
4. The **Account** column in the residents table shows each username. Use **Create account** for residents who have none yet, or **Reset password** to issue a new temporary password. Each resident can only ever have one account.
5. Deleting a resident also deletes their account.

### Resident login
- Residents sign in on the same login page.
- On first login they must change the temporary password (at least 8 characters, with a letter and a number) before anything else is accessible.
- Residents can only use resident features. The backend returns 403 for all Chairman and Secretary routes.

### Resident portal
- **Announcement Dashboard** (default page): read-only list of announcements, newest first, with a **View Details** popup.
- **Request Certificate**: submit a request for one of the existing certificate types with a purpose. Name, address, age and sex are filled in from the resident's own record. The page also shows **My Requests** with their status (Pending, Approved, Ready for Release, Released, Rejected). A resident only ever sees their own requests, and cannot have two pending requests for the same certificate.
- Secretary processes these requests in **Certificate Requests**, which now has a **Ready for Release** status and shows the request purpose.

### Database changes
The API upgrades the schema automatically on startup (`backend/src/migrate.js`), so existing databases need no manual import. It adds: the `resident` role, `users.resident_id` and `users.must_change_password`, `certificate_requests.resident_id` and `purpose`, and the **Ready for Release** status.

### New API endpoints
| Method | Endpoint | Who |
|---|---|---|
| POST | `/api/residents` (now also returns the generated credentials) | Secretary |
| POST | `/api/residents/:id/account` (create account or reset password) | Secretary |
| POST | `/api/auth/change-password` | Any signed-in user |
| GET | `/api/resident/me`, `/api/resident/certificate-types` | Resident |
| GET, POST | `/api/resident/requests` | Resident (own data only) |
| GET | `/api/announcements` (residents can now read) | Chairman, Secretary, Resident |

## Security note
This is a school/demo implementation. Before real barangay use, add account-management/password-reset flows, HTTPS, rate limiting, audit logs, CSRF/security hardening as appropriate, backups, data retention rules, and a privacy review. Never deploy with demo credentials or the fallback JWT secret. Limit staff access to only the records needed for their work.
