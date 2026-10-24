# Build IT/OT Support Ticket Platform

This plan outlines the steps to build the IT/OT Support Ticket Platform exactly as provided in the instructions. 

## User Review Required

> [!IMPORTANT]
> The provided guide contains some partial code snippets (like `ticketController.ts`, `RichTextEditor.tsx`, `App.tsx`) and skips the full implementation of some React components (like `CreateTicket.tsx`, `MyTickets.tsx`, and the actual `/upload-image` endpoint in the backend).
> 
> I will implement the missing endpoints and complete the missing React components based on standard practices to ensure the platform is "fully working" as requested.
> I will run the necessary commands locally to set up the backend and frontend. Note that this requires your approval for running shell commands.

## Open Questions

> [!WARNING]  
> Are there any specific styling preferences for the missing pages, or should I proceed with a clean Ant Design layout as implied by the instructions?
> Also, I will use Windows PowerShell commands (e.g. `mkdir` or `New-Item`) since you are on Windows, but the provided instructions use bash/linux commands. This should not be an issue but let me know if you are running this in WSL.

## Proposed Changes

### Phase 1: Environment & Services Setup
- Create project directory `it-ot-ticketing`
- Create `docker-compose.yml` for PostgreSQL and MinIO
- Start docker containers

### Phase 2: Backend Setup
- Initialize Node.js backend with TypeScript, Express, and Prisma
- Install all necessary dependencies
- Create `.env` file and `prisma/schema.prisma`
- Run Prisma migrations and seed the database
- Implement Express server (`src/index.ts`), authentication (`src/middleware/auth.ts`, `src/api/auth.ts`), tickets API (`src/controllers/ticketController.ts`, `src/api/tickets.ts`), and admin API (`src/api/admin.ts`).
- Add the missing image upload route `/upload-image` for the rich text editor.

### Phase 3: Frontend Setup
- Create React + TypeScript app using Vite
- Install Ant Design, TipTap, and other dependencies
- Setup Contexts and API configurations
- Implement pages: `Login`, `CreateTicket`, `MyTickets`, `AdminDashboard`
- Implement `RichTextEditor` component.

## Verification Plan

### Automated/Manual Testing
- Verify Docker containers are running.
- Start backend and frontend development servers.
- Log in as the seeded admin user (`admin@example.com` / `admin123`).
- Create a ticket with a rich text description and an image attachment.
- Verify department assignment and ticket status updates.
