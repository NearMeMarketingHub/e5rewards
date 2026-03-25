# E5 Nano Silica Rewards Program

## Overview

The E5 Nano Silica Rewards Program is a web application for the construction industry designed to enhance customer loyalty and engagement. It allows employees from the same company to submit delivery tickets, earning points based on cubic yards delivered, which accumulate in a shared company account. Companies progress through six tier levels (Bronze to Champion) based on their points. Employees can monitor company progress and redeem rewards. The application also integrates with HubSpot CRM for bidirectional company-level data synchronization.

## User Preferences

Preferred communication style: Simple, everyday language.

## System Architecture

### Frontend Architecture

**Technology Stack:** React with TypeScript, Wouter for routing, TanStack Query for server state, Shadcn UI (Radix UI) for components, Tailwind CSS for styling, and Vite as the build tool.

**Design Philosophy:** A system-based design inspired by modern SaaS dashboards, focusing on data clarity, efficient workflows, and progress transparency.

**Component Architecture:** Employs an atomic design pattern with reusable UI, feature-specific, and page-level components.

**Routing Strategy:** Supports unauthenticated and authenticated users, with role-based access control for `/admin` routes.

### Backend Architecture

**Technology Stack:** Node.js with TypeScript, Express.js, Drizzle ORM, Neon Serverless (PostgreSQL) as the database driver, bcrypt for password hashing, and `express-session` with `connect-pg-simple` for session management.

**API Design:** RESTful API endpoints organized by resource, covering authentication, ticket operations, and admin functionalities.

**File Upload Handling:** Multer middleware manages file uploads (JPEG, PNG, PDF, up to 50MB) using memory storage, with files uploaded to Replit Object Storage (Google Cloud Storage) via publicly visible presigned URLs.

**Authentication Flow:** Email/password authentication with bcrypt hashing and PostgreSQL-backed sessions, enforcing role-based access control via middleware.

**Data Model:** Core tables include `companies`, `users`, `tickets`, `rewards`, `redemptions`, `sessions`, `admin_role_events`, and `admin_invites`. The system supports a company-based rewards model.

### System Design Choices

**Admin Management System:** Provides an interface for managing users, generating admin invite links, and maintaining an audit trail. Includes company management capabilities like viewing, editing, deleting companies, and reassigning users.

**Tier-Based Rewards Redemption System:** Offers a rewards catalog where customers redeem points for tier-specific rewards. Admins manage the catalog and approve redemption requests, with automatic point deduction and fulfillment tracking.

**Multi-Step Redemption Shipping Workflow (Updated Dec 9, 2025):** Redemptions follow a structured workflow:
1. **Pending** - Customer submits redemption request
2. **Approved** - Admin approves request (points deducted, approval email sent with optional notes)
3. **Shipped** - Admin marks as shipped with tracking info (shipping email sent with clickable tracking link)
4. **Fulfilled** - Admin confirms delivery completion

Shipping features include:
- Carrier selection (USPS, UPS, FedEx, DHL, Other)
- Tracking number entry with carrier-specific tracking URLs
- Optional shipping notes
- Automatic email notifications with tracking links
- Customer redemption history shows tracking info with "Track Package" links

**Reward Image Management:** Admins can upload, replace, and delete reward images stored in Replit Object Storage. The system includes:
- Image upload via `/api/upload` endpoint with automatic storage management
- "Remove Image" button in the reward form for explicit image deletion
- Automatic cleanup of old images when uploading replacements (via PATCH `/api/admin/rewards/:id`)
- Dedicated DELETE endpoint `/api/admin/rewards/:id/image` for removing images without affecting other reward data
- Proper null handling in database (imageUrl set to null when deleted, not empty string)
- Error handling for Object Storage failures with informative messages to admins

**Company-Based Architecture:** Centralizes rewards management at the company level. All point-modifying operations use PostgreSQL transactions with row-level locking to ensure atomicity and concurrency safety.

**Access Control:** Implements a three-tier role system (customer, operations_admin, admin) for granular access. Operations Admins (OA) can review tickets and process redemption requests, but cannot assign tickets or manage the rewards catalog. Full Admins have complete system control including ticket assignment, rewards catalog management, company management, and bulk email sending. Middleware includes `isAdmin` (Full Admins only), `isAdminOrOperations` (both OAs and Full Admins), and `isAuthenticated` (all logged-in users).

**Email Service:** Utilizes Resend for transactional emails, including welcome, password reset, ticket status notifications, tier achievements, assignment notifications, and weekly reminders for operations admins.

**Auto-Assignment System:** Automatically assigns new tickets to the least loaded `operations_admin` user. Only Full Admins can manually reassign tickets; Operations Admins cannot perform manual ticket assignments.

**Operations Admin Permissions (Updated Nov 26, 2025):**
- ✅ View and review pending tickets
- ✅ View tickets assigned to them
- ✅ Approve/reject ticket submissions
- ✅ View and process redemption requests (approve/reject/fulfill)
- ✅ View all users and companies
- ✅ Access admin dashboard
- ❌ Cannot manually assign tickets (Full Admins only)
- ❌ Cannot manage rewards catalog (Full Admins only)
- ❌ Cannot create admin invites (Full Admins only)
- ❌ Cannot change user roles (Full Admins only)
- ❌ Cannot edit/delete companies (Full Admins only)
- ❌ Cannot send bulk emails (Full Admins only)
- ❌ Cannot access Settings/Retention management (Full Admins only)

**SharePoint Backup & Retention System (Added Dec 12, 2025):** Automatic backup of reviewed tickets to SharePoint with 60-day retention policy.

*Backup Features:*
- Triggered automatically when a ticket is approved or rejected
- Creates folder structure: `Rewards/CompanyName/CustomerName/TicketID/`
- Uploads original document (PDF/image) and metadata text file with ticket details
- Uses Microsoft Graph API via `@microsoft/microsoft-graph-client` with Replit Connectors

*Retention Cleanup Features:*
- Tickets older than 60 days that have been backed up are eligible for cleanup
- Admin UI in Settings tab to view and manage retention
- Dry-run mode to preview cleanup without deleting
- Cron endpoint `/api/cron/retention-cleanup` for automated cleanup
- Documents deleted from Object Storage after cleanup (backups remain in SharePoint)

*Database Fields for Backup:*
- `backed_up_at` - Timestamp when ticket was backed up
- `sharepoint_url` - URL to SharePoint folder for the backup
- `sharepoint_folder_path` - Full folder path in SharePoint

*API Endpoints:*
- `GET /api/admin/retention/status` - Get tickets eligible for cleanup
- `POST /api/admin/retention/cleanup` - Run cleanup (supports dryRun parameter)
- `POST /api/cron/retention-cleanup` - Cron endpoint for automated cleanup

## External Dependencies

**HubSpot CRM:** Integrated using `@hubspot/api-client` with OAuth token management via Replit Connectors for company-level data synchronization.

**Replit Services:** Utilizes Replit Connectors for OAuth credentials, environment variables, and Replit Object Storage for file uploads.

**Database:** Neon Serverless PostgreSQL, with Drizzle Kit for migrations and `shared/schema.ts` for schema definition.

**Third-Party Libraries:** Shadcn UI and Radix UI for accessible components, TanStack Query for server state management, Zod for runtime type validation, and React Hook Form for form management.

**Typography:** Employs Inter or IBM Plex Sans for primary text and monospace fonts for tabular data, loaded via Google Fonts.