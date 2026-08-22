# WorkOps Business Management System

WorkOps is a full-stack web application implementing the final SRS for business operations, project management, employee task tracking, client operations, finance, internal tickets, recurring workflows and management reporting.

## Stack

- Node.js 20+
- Express 5
- EJS server-rendered UI
- SQLite via `better-sqlite3`
- Session authentication + bcrypt password hashing
- Nodemailer SMTP email delivery
- node-cron automation engine
- Luxon time-zone/recurrence handling
- PDFKit invoice PDF generation
- Multer protected file uploads

SQLite is used so the project can be started with almost no infrastructure. The schema is multi-tenant (`company_id` isolation throughout) and can later be migrated to MySQL/PostgreSQL if required.

## Implemented modules

### Work & project management
- Management and employee dashboards
- My Day / requires-attention view
- Employee-only task visibility
- Task priorities and statuses
- Task checklists
- Comments
- Protected attachments
- Review-required task flow
- Daily, weekly, monthly, quarterly and yearly recurring task templates
- Reusable client operational templates
- Internal calendar
- Global search
- Project management and team members
- Client/project task history

### Daily pending-task email automation
Every five minutes the scheduler checks each company's configured local time. At the configured end-of-day reminder time it:

1. Finds active employees.
2. Finds incomplete overdue, due-today and optionally upcoming tasks.
3. Sends a summary only to employees who have work requiring attention.
4. Adds secure links back to WorkOps.
5. Records delivery, skipped and failed email attempts.
6. Prevents duplicate successful/skipped daily summaries.
7. Creates overdue management escalations according to configured rules.

### Clients & operations
- Client profiles
- Account manager
- Client services
- Contracts and renewal alerts
- Monthly client value and billing cycle
- Client reports workflow
- Report file uploads
- Client content cycles
- Posts/stories/reels/video/caption/design items
- Internal review / client approval workflow
- Content package uploads

### Employees & administration
- Employee and manager accounts
- Roles
- Departments
- Manager assignment
- Working days/hours/time zone
- Account status/suspension
- Operational performance metrics
- Password reset by email
- Admin password reset
- Login history
- Management notes/private notes
- Company document register
- Audit log
- Email delivery logs

### Internal ticketing
- Employee-created tickets
- Categories and priorities
- Manager assignment
- Status workflow
- Comments
- Employee notifications

### Finance
- Finance dashboard
- Client invoices
- Automatic invoice numbering
- Recurring monthly invoice templates
- Invoice line items
- Discount and tax/VAT
- Invoice PDF generation with company logo
- Payment/revenue tracking
- Partial and full payments
- Outstanding balances
- Automatic overdue invoice state
- Expense management
- Expense categories
- Recurring expense generation
- Expense receipt/document uploads
- Employee salary definitions
- Weekly, biweekly, monthly, quarterly and annual salary periods
- Salary payment status
- Sensitive salary permissions
- Tools & subscriptions
- Monthly tool invoice records
- Tool invoice uploads
- Renewal notifications
- Multiple currencies
- Historical exchange rates
- Base-currency conversion
- Profit & Loss
- Revenue by client
- Expense by category
- CSV exports

### Security
- Password hashing with bcrypt
- Session authentication
- CSRF checks
- Helmet security headers
- Rate limiting
- Input-scoped SQL parameters
- Tenant isolation by `company_id`
- Role/manager/finance access guards
- Entity-level file authorization
- Upload MIME and size restrictions
- Audit history for sensitive changes

## Quick start

```bash
cp .env.example .env
npm install
npm run seed
npm start
```

Then open:

`http://localhost:3000`

### Demo accounts

Admin:

- Email: `admin@workops.local`
- Password: `Admin123!`

Employee:

- Email: `employee@workops.local`
- Password: `Employee123!`

Change these passwords immediately outside a local demo environment.

## Email / end-of-day reminders

Configure SMTP in `.env`:

```env
SMTP_HOST=smtp.example.com
SMTP_PORT=587
SMTP_SECURE=false
SMTP_USER=your-user
SMTP_PASS=your-password
SMTP_FROM="WorkOps <no-reply@yourcompany.com>"
BASE_URL=https://workops.yourcompany.com
```

If SMTP is not configured, WorkOps records the email as `skipped` instead of crashing the application.

Configure the company's daily reminder time and time zone under **Administration → Company Settings**.

## Multi-currency accounting

Each company has one base reporting currency. Every payment/expense/salary/tool cost keeps:

- original amount
- original currency
- exchange rate used
- converted base-currency amount

For accurate P&L when using non-base currencies, add the applicable rate under **Finance → Exchange Rates** before recording the transaction.

## Reusable monthly client workflow

Go to **Tasks → Operational Templates**.

A typical template can contain:

- Day 1: Generate Client Invoice
- Day 1: Send Client Bill
- Day 1: Update Finance / review payment status
- Day 1: Prepare Monthly Client Report
- Day 25: Prepare & Send Next Month Content

Apply the template to a client once. WorkOps converts those rules into client-linked recurring task templates.

## Files and documents

Files are stored below `UPLOAD_DIR` by company. File access is not public: every download/view goes through an authenticated route and is checked against tenant and entity permissions.

The default maximum upload size is 25 MB.

## Data location

Default database:

`./data/workops.db`

Default uploaded files:

`./uploads/<company_id>/`

Back up both locations in production.

## Production deployment checklist

- Set a long random `SESSION_SECRET`.
- Use HTTPS.
- Put the application behind a reverse proxy such as Nginx/Apache.
- Configure SMTP.
- Replace the default in-memory session store with Redis/database-backed sessions for multi-instance production deployments.
- Back up the SQLite database and upload directory automatically.
- If scaling to many companies/users or high write volume, migrate SQLite to PostgreSQL/MySQL.
- Run the Node process using a service manager such as systemd or PM2.
- Restrict filesystem permissions on `.env`, `data/` and `uploads/`.

## Future-phase SRS integrations

The SRS explicitly places the following in later phases, so the current build includes an integration registry/configuration screen but does not hard-code third-party OAuth credentials:

- Gmail
- Outlook
- Google Drive
- OneDrive
- Google Calendar
- Outlook Calendar

The later SRS roadmap also identifies client portal, mobile application, CRM/leads/sales pipeline, quotes/proposals, digital signatures, attendance, leave management, full payroll/timesheets and AI management assistance as future product phases rather than Version 1 production requirements.

See `docs/FEATURE_MATRIX.md` for the implementation mapping.
