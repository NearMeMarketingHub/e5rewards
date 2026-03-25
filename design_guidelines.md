# E5 Nano Silica Rewards Program - Design Guidelines

## Design Approach
**System-Based Approach** drawing from modern SaaS dashboard patterns (Linear, Notion, Stripe) with construction industry professionalism. Focus on clarity, trust, and efficient data presentation for both customer self-service and admin workflows.

## Core Design Principles
- **Industrial Professionalism**: Clean, structured layouts that convey reliability and trustworthiness appropriate for construction industry
- **Data Clarity**: Clear hierarchy for points, tiers, and submission status information
- **Efficient Workflows**: Streamlined ticket submission and admin review processes
- **Progress Transparency**: Visual feedback on tier advancement and submission status

## Typography System
- **Primary Font**: Inter or IBM Plex Sans (professional, highly legible)
- **Headings**: 
  - H1: 2.5rem/3rem, semi-bold (dashboard titles)
  - H2: 1.875rem/2.25rem, semi-bold (section headers)
  - H3: 1.25rem/1.5rem, medium (card titles, tier levels)
- **Body**: 1rem, regular (forms, descriptions)
- **Captions**: 0.875rem, regular (metadata, helper text)
- **Data Display**: Tabular nums for points/yards (monospace alignment)

## Layout System
**Spacing Primitives**: Use Tailwind units of 4, 6, 8, 12, and 16 for consistent rhythm
- Component padding: p-6 to p-8
- Section spacing: gap-8 to gap-12
- Page margins: px-4 md:px-8 lg:px-12
- Card spacing: space-y-6

## Component Library

### Customer Dashboard Layout
**Unified Single-Page Dashboard** with three main zones:
1. **Top Stats Bar**: Current points (large display), current tier badge, progress to next tier
2. **Main Content Area (2-column on desktop, stacked mobile)**:
   - Left: Ticket submission form (prominent, always visible)
   - Right: Points history and tier information
3. **Bottom Section**: Submission history table

### Tier Progress Visualization
- **Progress Bar**: Horizontal bar showing current position between tier thresholds
- **Tier Badges**: Visual indicators (numbered 1-6) with point requirements
- **Current Tier Highlight**: Emphasized with subtle treatment
- **Next Milestone**: Clear display of points needed to advance

### Ticket Submission Form
- **Upload Zone**: Large drag-and-drop area for PDF/images (generous click target)
- **File Preview**: Thumbnail preview of uploaded documents
- **Yardage Input**: Prominent number input field
- **Submit Button**: Primary action, clear call-to-action
- **Status Feedback**: Real-time upload progress, success/error states

### Admin Dashboard Layout
**Two-Panel Interface**:
1. **Left Sidebar (30% width)**: Pending tickets queue with preview cards
2. **Main Panel (70% width)**: Selected ticket detail view with large image preview, approval controls, point adjustment interface

### Admin Review Interface
- **Document Viewer**: Large preview of submitted ticket image/PDF
- **Customer Info Card**: Name, current tier, total points
- **Approval Actions**: Approve/Reject buttons with optional note field
- **Point Override**: Manual adjustment capability for special cases

### Data Tables (Submission History)
- **Columns**: Date, Yardage, Points Awarded, Status (badge), Document (preview icon)
- **Status Badges**: Pending (yellow), Approved (green), Rejected (red)
- **Sortable Headers**: Click to sort by date, points, status
- **Pagination**: Bottom-aligned, showing total records

### Navigation
- **Customer Portal**: Simple top nav with Logo, Dashboard, Profile, Logout
- **Admin Portal**: Sidebar navigation with Dashboard, Pending Reviews, All Submissions, Settings

### Forms & Inputs
- **Input Fields**: Border treatment, clear labels above, helper text below
- **Buttons**: 
  - Primary (submit, approve): Solid, medium size
  - Secondary (cancel, back): Outlined
  - Danger (reject): Outlined with warning treatment
- **File Upload**: Dashed border drop zone, file type indicators

### Cards & Containers
- **Dashboard Cards**: Subtle border, slight elevation, rounded corners (rounded-lg)
- **Info Cards**: Minimal padding (p-6), clear internal hierarchy
- **Stat Cards**: Large number display, smaller label text, optional icon

### Status & Feedback
- **Loading States**: Skeleton screens for data tables, spinners for actions
- **Success Messages**: Toast notifications (top-right)
- **Error Handling**: Inline validation messages, toast for system errors
- **Empty States**: Helpful messaging with clear next actions

## Animations
**Minimal, purposeful motion only**:
- Tier progress bar: Smooth fill animation on load
- File upload: Fade-in preview after successful upload
- Status changes: Subtle badge color transition
- Toast notifications: Slide-in from top-right

## Images
- **No hero image** - This is a functional dashboard application
- **Document Thumbnails**: Small previews in submission history (aspect ratio preserved)
- **Admin Document Viewer**: Large, zoomable preview of submitted tickets
- **Logo Placement**: Top-left of navigation (E5 Nano Silica branding)

## Responsive Behavior
- **Desktop (lg+)**: Two-column layouts, sidebar navigation for admin
- **Tablet (md)**: Single column with stacked sections, collapsible sidebar
- **Mobile (base)**: Fully stacked, hamburger menu, simplified table views (card-based)

## Accessibility
- Clear focus states on all interactive elements
- ARIA labels for icon-only buttons
- Keyboard navigation support for admin review queue
- Sufficient contrast ratios for tier badges and status indicators
- Form validation with clear error messaging