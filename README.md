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

## Security note
This is a school/demo implementation. Before real barangay use, add account-management/password-reset flows, HTTPS, rate limiting, audit logs, CSRF/security hardening as appropriate, backups, data retention rules, and a privacy review. Never deploy with demo credentials or the fallback JWT secret. Limit staff access to only the records needed for their work.
