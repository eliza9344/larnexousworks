# WorkOps SRS Implementation Matrix

## Version 1 / Core Requirements

| Requirement | Status | Implementation |
|---|---|---|
| Company profile & logo | Implemented | Administration settings + protected logo upload |
| Multi-company architecture | Implemented | `company_id` scoped schema and route queries |
| Manager/employee accounts | Implemented | Users, roles, departments, status |
| Employee sees only own tasks | Implemented | Task route permission enforcement |
| Daily/weekly/monthly/yearly recurring tasks | Implemented | Recurrence engine + historical instances |
| Custom recurrence interval | Implemented | Interval, weekdays, day/month fields |
| Reusable client operational templates | Implemented | Template groups + client application |
| Every-1st invoice/report workflow | Implemented | Operational templates + recurring tasks/invoices |
| Every-25th content workflow | Implemented | Operational templates + content cycles |
| End-of-day pending-task employee emails | Implemented | Per-company timezone/schedule + SMTP + logs |
| Overdue task escalation | Implemented | Manager/admin in-app escalation |
| Task comments/checklists/files | Implemented | Task detail module |
| Task review workflow | Implemented | Employee completion becomes under-review when required |
| Clients/services/contracts | Implemented | Client module |
| Projects/team/progress | Implemented | Project module |
| Client reports | Implemented | Report workflow + uploads |
| Client content | Implemented | Content cycles/items/status + uploads |
| Internal employee tickets | Implemented | Ticket workflow + comments/notifications |
| In-app notifications | Implemented | Assignment, tickets, renewals, escalation |
| Invoices | Implemented | Line items, tax, discount, statuses |
| Invoice PDF | Implemented | PDFKit + company logo/details |
| Recurring invoice drafts | Implemented | Automation engine |
| Client payments/revenue | Implemented | Original/base currency tracking |
| General expenses | Implemented | Categories, recurring costs, files |
| Employee salaries | Implemented | Currency, frequency, generated periods, payment state |
| Tools/subscriptions | Implemented | Renewal dates, tool invoices, costs, files |
| Multiple currencies | Implemented | Historical manual exchange rates + base conversion |
| Profit & Loss | Implemented | Revenue minus general expenses/salaries/tools |
| Finance reports | Implemented | P&L, revenue by client, expenses by category |
| Employee task performance | Implemented | Assigned/completed/pending/overdue metrics |
| Internal calendar | Implemented | Tasks/invoices/reports/content/renewals |
| Global search | Implemented | Role-scoped search |
| CSV exports | Implemented | Tasks/employees/clients/invoices/expenses |
| Audit trail | Implemented | Sensitive action logging |
| Email delivery logs | Implemented | Sent/skipped/failed history |
| Notes | Implemented | Public/private management notes |
| Document storage | Implemented | Protected company file register |
| Password reset | Implemented | Tokenized one-hour SMTP reset flow |
| Responsive UI | Implemented | Desktop/tablet/mobile CSS |
| Security controls | Implemented | CSRF, rate limit, Helmet, auth, tenant/file access checks |

## Later SRS Phases

| Requirement | Current state |
|---|---|
| Gmail / Outlook direct mailbox integration | Integration registry ready; OAuth/provider credentials required |
| Google Drive / OneDrive | Integration registry ready; OAuth/provider credentials required |
| Google / Outlook Calendar sync | Internal calendar implemented; external OAuth sync remains later-phase |
| Automatic client invoice emails through Gmail/Outlook | SMTP system available; provider-specific mailbox integration later-phase |
| Client portal | Roadmap item from SRS Version 3 |
| Mobile native application | Responsive web app implemented; native app later-phase |
| CRM / leads / sales pipeline | Roadmap item from SRS Version 3 |
| Quotes / proposals / digital signatures | Roadmap item from SRS Version 3 |
| Attendance / full leave management | Leave can be ticketed; dedicated HR module later-phase |
| Full payroll / timesheets | Salary-cost management implemented; payroll compliance/timesheets later-phase |
| AI management assistant | Roadmap item from SRS Version 3 |
