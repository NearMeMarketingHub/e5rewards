// Database storage implementation
import {
  companies,
  users,
  tickets,
  adminRoleEvents,
  adminInvites,
  rewards,
  redemptions,
  passwordResetTokens,
  TIER_THRESHOLDS,
  type Company,
  type InsertCompany,
  type User,
  type Ticket,
  type InsertTicket,
  type AdminRoleEvent,
  type AdminInvite,
  type Reward,
  type InsertReward,
  type Redemption,
  type InsertRedemption,
  type PasswordResetToken,
} from "@shared/schema";
import { db } from "./db";
import { eq, desc, and, or, isNull, sql, gte, lt } from "drizzle-orm";
import crypto from "crypto";

export interface IStorage {
  // Company operations
  getCompany(id: string): Promise<Company | undefined>;
  getCompanyByName(name: string): Promise<Company | undefined>;
  createCompany(name: string): Promise<Company>;
  getAllCompanies(): Promise<(Company & { userCount: number })[]>;
  getCompanyUsers(companyId: string): Promise<User[]>;
  updateCompanyName(companyId: string, newName: string): Promise<Company>;
  deleteCompany(companyId: string): Promise<void>;
  
  // User operations
  getUser(id: string): Promise<User | undefined>;
  getUserByEmail(email: string): Promise<User | undefined>;
  createUser(email: string, passwordHash: string, firstName: string, lastName: string, companyName: string): Promise<User>;
  getUserWithCompany(userId: string): Promise<(User & { company: Company }) | undefined>;
  updateUserCompany(userId: string, newCompanyId: string): Promise<User>;
  
  // Ticket operations
  createTicket(ticket: InsertTicket & { userId: string; companyId: string }): Promise<Ticket>;
  getTicketById(id: string): Promise<Ticket | undefined>;
  getUserTickets(userId: string): Promise<Ticket[]>;
  getCompanyTickets(companyId: string): Promise<Ticket[]>;
  getPendingTickets(): Promise<(Ticket & { user: User; company: Company })[]>;
  getReviewedTickets(): Promise<(Ticket & { user: User; company: Company })[]>;
  getAssignedTickets(adminId: string): Promise<(Ticket & { user: User; company: Company })[]>;
  assignTicket(ticketId: string, adminId: string): Promise<Ticket>;
  updateTicketStatus(
    ticketId: string,
    status: "approved" | "rejected",
    reviewedBy: string,
    adminNotes?: string,
    pointsAwarded?: number
  ): Promise<Ticket>;
  getTicketsReviewedInWeek(): Promise<Array<{
    user: User;
    company: Company;
    tickets: Array<{
      id: string;
      yardage: number;
      status: "approved" | "rejected";
      pointsAwarded: number;
      adminNotes: string | null;
      reviewedAt: Date;
    }>;
  }>>;
  getCompaniesWithMonthlyStats(): Promise<Array<{
    company: Company;
    users: User[];
    ticketsThisMonth: number;
    yardsThisMonth: number;
  }>>;
  
  // Admin management operations
  getAllUsers(): Promise<User[]>;
  getAdminUsers(): Promise<User[]>;
  getLeastLoadedAdmin(): Promise<User | null>;
  getOperationsAdminsWithPendingTickets(): Promise<Array<{
    admin: User;
    pendingTickets: Array<{
      id: string;
      customerName: string;
      companyName: string;
      yardage: number;
      daysOld: number;
    }>;
  }>>;
  updateUserRole(userId: string, newRole: 'customer' | 'operations_admin' | 'admin'): Promise<User>;
  softDeleteUser(userId: string): Promise<User>;
  restoreUser(userId: string): Promise<User>;
  countAdmins(): Promise<number>;
  logRoleChange(actorId: string, targetId: string, action: string, method: string, note?: string): Promise<void>;
  createAdminInvite(createdBy: string, expiresAt: Date, intendedEmail?: string, note?: string): Promise<AdminInvite>;
  getInviteByToken(token: string): Promise<AdminInvite | undefined>;
  claimInvite(token: string, userId: string): Promise<AdminInvite>;
  revokeInvite(inviteId: string): Promise<void>;
  
  // Rewards operations
  createReward(reward: InsertReward): Promise<Reward>;
  getReward(id: string): Promise<Reward | undefined>;
  getAllRewards(): Promise<Reward[]>;
  getActiveRewards(): Promise<Reward[]>;
  getRewardsForTier(tierLevel: number): Promise<Reward[]>;
  updateReward(id: string, reward: Partial<InsertReward>): Promise<Reward>;
  deleteReward(id: string): Promise<void>;
  
  // Redemption operations
  createRedemption(userId: string, companyId: string, redemption: InsertRedemption & { pointsSpent: number }): Promise<Redemption>;
  getRedemption(id: string): Promise<Redemption | undefined>;
  getUserRedemptions(userId: string): Promise<(Redemption & { reward: Reward })[]>;
  getCompanyRedemptions(companyId: string): Promise<(Redemption & { reward: Reward; user: User })[]>;
  getAllRedemptions(): Promise<(Redemption & { user: User; reward: Reward; company: Company })[]>;
  updateRedemptionStatus(
    redemptionId: string,
    status: "approved" | "rejected" | "shipped" | "fulfilled",
    reviewedBy: string,
    adminNotes?: string
  ): Promise<Redemption>;
  
  markRedemptionAsShipped(
    redemptionId: string,
    shippedBy: string,
    trackingNumber: string,
    carrier: string,
    shippingNotes?: string
  ): Promise<Redemption>;
  
  // Password reset operations
  createPasswordResetToken(userId: string): Promise<{ token: string; hashedToken: PasswordResetToken }>;
  getPasswordResetToken(token: string): Promise<PasswordResetToken | undefined>;
  markPasswordResetTokenUsed(token: string): Promise<void>;
  updateUserPassword(userId: string, passwordHash: string): Promise<User>;
  
  // SharePoint backup operations
  updateTicketBackupStatus(
    ticketId: string,
    sharepointUrl: string,
    sharepointFolderPath: string
  ): Promise<Ticket>;
  recordBackupFailure(ticketId: string, errorMessage: string): Promise<Ticket>;
  getTicketsWithBackupIssues(): Promise<(Ticket & { user: User; company: Company })[]>;
  getTicketsForRetention(daysOld: number): Promise<(Ticket & { user: User; company: Company })[]>;
  deleteTicketAndDocument(ticketId: string, objectStorageService?: any): Promise<void>;
}

export class DatabaseStorage implements IStorage {
  // Company operations
  async getCompany(id: string): Promise<Company | undefined> {
    const [company] = await db.select().from(companies).where(eq(companies.id, id));
    return company;
  }

  async getCompanyByName(name: string): Promise<Company | undefined> {
    // Case-insensitive, trimmed company name lookup to prevent duplicates
    const normalizedName = name.trim();
    const results = await db
      .select()
      .from(companies)
      .where(sql`LOWER(TRIM(${companies.name})) = LOWER(${normalizedName})`);
    return results[0];
  }

  async createCompany(name: string): Promise<Company> {
    // Normalize company name (trim whitespace) to prevent near-duplicates
    const normalizedName = name.trim();
    const [company] = await db
      .insert(companies)
      .values({ name: normalizedName })
      .returning();
    return company;
  }

  async getAllCompanies(): Promise<(Company & { userCount: number })[]> {
    const results = await db
      .select({
        id: companies.id,
        name: companies.name,
        totalPoints: companies.totalPoints,
        currentTier: companies.currentTier,
        hubspotCompanyId: companies.hubspotCompanyId,
        createdAt: companies.createdAt,
        updatedAt: companies.updatedAt,
        userCount: sql<number>`COUNT(${users.id})::int`,
      })
      .from(companies)
      .leftJoin(users, eq(companies.id, users.companyId))
      .groupBy(companies.id)
      .orderBy(companies.name);
    
    return results as (Company & { userCount: number })[];
  }

  async getCompanyUsers(companyId: string): Promise<User[]> {
    return await db
      .select()
      .from(users)
      .where(eq(users.companyId, companyId))
      .orderBy(users.email);
  }

  async updateCompanyName(companyId: string, newName: string): Promise<Company> {
    const normalizedName = newName.trim();
    
    // Check if another company already has this name
    const existing = await this.getCompanyByName(normalizedName);
    if (existing && existing.id !== companyId) {
      throw new Error("A company with this name already exists");
    }
    
    const [updated] = await db
      .update(companies)
      .set({ 
        name: normalizedName,
        updatedAt: new Date(),
      })
      .where(eq(companies.id, companyId))
      .returning();
    
    if (!updated) {
      throw new Error("Company not found");
    }
    
    return updated;
  }

  async deleteCompany(companyId: string): Promise<void> {
    // Check if company exists
    const company = await this.getCompany(companyId);
    if (!company) {
      throw new Error("Company not found");
    }
    
    // Check if company has users
    const companyUsers = await this.getCompanyUsers(companyId);
    if (companyUsers.length > 0) {
      throw new Error("Cannot delete company with existing users");
    }
    
    // Delete all tickets for this company first
    await db.delete(tickets).where(eq(tickets.companyId, companyId));
    
    // Delete all redemptions for this company
    await db.delete(redemptions).where(eq(redemptions.companyId, companyId));
    
    // Finally delete the company
    await db.delete(companies).where(eq(companies.id, companyId));
  }

  // User operations
  async getUser(id: string): Promise<User | undefined> {
    const [user] = await db.select().from(users).where(eq(users.id, id));
    return user;
  }

  async getUserByEmail(email: string): Promise<User | undefined> {
    const [user] = await db.select().from(users).where(eq(users.email, email));
    return user;
  }

  async getUserWithCompany(userId: string): Promise<(User & { company: Company }) | undefined> {
    const result = await db
      .select()
      .from(users)
      .innerJoin(companies, eq(users.companyId, companies.id))
      .where(eq(users.id, userId));
    
    if (result.length === 0) return undefined;
    return { ...result[0].users, company: result[0].companies };
  }

  async updateUserCompany(userId: string, newCompanyId: string): Promise<User> {
    // Verify the new company exists
    const company = await this.getCompany(newCompanyId);
    if (!company) {
      throw new Error("Company not found");
    }

    // Verify the user exists
    const user = await this.getUser(userId);
    if (!user) {
      throw new Error("User not found");
    }

    // Update the user's company
    const [updatedUser] = await db
      .update(users)
      .set({ companyId: newCompanyId })
      .where(eq(users.id, userId))
      .returning();

    if (!updatedUser) {
      throw new Error("Failed to update user company");
    }

    return updatedUser;
  }

  async createUser(
    email: string, 
    passwordHash: string, 
    firstName: string, 
    lastName: string, 
    companyName: string
  ): Promise<User> {
    // Find or create company
    let company = await this.getCompanyByName(companyName);
    if (!company) {
      company = await this.createCompany(companyName);
    }

    const [user] = await db
      .insert(users)
      .values({
        email,
        passwordHash,
        firstName,
        lastName,
        companyId: company.id,
        role: 'customer',
      })
      .returning();
    return user;
  }

  // Ticket operations
  async createTicket(ticketData: InsertTicket & { userId: string; companyId: string }): Promise<Ticket> {
    const [ticket] = await db.insert(tickets).values(ticketData).returning();
    return ticket;
  }

  async getTicketById(id: string): Promise<Ticket | undefined> {
    const [ticket] = await db.select().from(tickets).where(eq(tickets.id, id));
    return ticket;
  }

  async getUserTickets(userId: string): Promise<Ticket[]> {
    return await db
      .select()
      .from(tickets)
      .where(eq(tickets.userId, userId))
      .orderBy(desc(tickets.submittedAt));
  }

  async getCompanyTickets(companyId: string): Promise<Ticket[]> {
    return await db
      .select()
      .from(tickets)
      .where(eq(tickets.companyId, companyId))
      .orderBy(desc(tickets.submittedAt));
  }

  async getPendingTickets(): Promise<(Ticket & { user: User; company: Company })[]> {
    const results = await db
      .select()
      .from(tickets)
      .innerJoin(users, eq(tickets.userId, users.id))
      .innerJoin(companies, eq(tickets.companyId, companies.id))
      .where(eq(tickets.status, "pending"))
      .orderBy(desc(tickets.submittedAt));

    return results.map((r) => ({ ...r.tickets, user: r.users, company: r.companies }));
  }

  async getReviewedTickets(): Promise<(Ticket & { user: User; company: Company })[]> {
    const results = await db
      .select()
      .from(tickets)
      .innerJoin(users, eq(tickets.userId, users.id))
      .innerJoin(companies, eq(tickets.companyId, companies.id))
      .where(or(eq(tickets.status, "approved"), eq(tickets.status, "rejected")))
      .orderBy(desc(tickets.reviewedAt));

    return results.map((r) => ({ ...r.tickets, user: r.users, company: r.companies }));
  }

  async getAssignedTickets(adminId: string): Promise<(Ticket & { user: User; company: Company })[]> {
    const results = await db
      .select()
      .from(tickets)
      .innerJoin(users, eq(tickets.userId, users.id))
      .innerJoin(companies, eq(tickets.companyId, companies.id))
      .where(and(
        eq(tickets.assignedAdminId, adminId),
        eq(tickets.status, "pending")
      ))
      .orderBy(desc(tickets.submittedAt));

    return results.map((r) => ({ ...r.tickets, user: r.users, company: r.companies }));
  }

  async assignTicket(ticketId: string, adminId: string): Promise<Ticket> {
    const [ticket] = await db
      .update(tickets)
      .set({ assignedAdminId: adminId })
      .where(eq(tickets.id, ticketId))
      .returning();
    return ticket;
  }

  async updateTicketStatus(
    ticketId: string,
    status: "approved" | "rejected",
    reviewedBy: string,
    adminNotes?: string,
    pointsAwarded?: number
  ): Promise<Ticket> {
    // If rejecting, no need for transaction - just update ticket
    if (status === "rejected") {
      const [ticket] = await db
        .update(tickets)
        .set({
          status,
          reviewedBy,
          adminNotes,
          pointsAwarded: 0, // Rejected tickets get 0 points
          reviewedAt: new Date(),
        })
        .where(eq(tickets.id, ticketId))
        .returning();
      return ticket;
    }

    // For approval, use transaction with row locking to ensure atomicity
    const result = await db.transaction(async (tx) => {
      // Get the ticket to access companyId
      const [ticketData] = await tx
        .select()
        .from(tickets)
        .where(eq(tickets.id, ticketId));
      
      if (!ticketData) {
        throw new Error("Ticket not found");
      }

      const companyId = ticketData.companyId;

      // Default to ticket yardage if points not explicitly provided
      const pointsToAward = pointsAwarded ?? ticketData.yardage;
      
      // Lock company row and fetch current state (raw SQL returns snake_case columns)
      const companyRows = await tx.execute(
        sql`SELECT * FROM companies WHERE id = ${companyId} FOR UPDATE`
      );
      const company = companyRows.rows[0];
      
      if (!company) {
        throw new Error("Company not found");
      }

      // Use snake_case column name from raw SQL result
      const currentPoints = company.total_points as number;
      const oldTier = company.current_tier as number;
      const newPoints = currentPoints + pointsToAward;
      const newTier = this.calculateTier(newPoints);
      
      // Update company points
      await tx
        .update(companies)
        .set({
          totalPoints: newPoints,
          currentTier: newTier,
          updatedAt: new Date(),
        })
        .where(eq(companies.id, companyId));

      // Update ticket status and store actual points awarded
      const [updatedTicket] = await tx
        .update(tickets)
        .set({
          status,
          reviewedBy,
          adminNotes,
          pointsAwarded: pointsToAward, // Store the actual points awarded (may differ from yardage)
          reviewedAt: new Date(),
        })
        .where(eq(tickets.id, ticketId))
        .returning();

      // Return both ticket, companyId, and tier change info for post-transaction actions
      return { ticket: updatedTicket, companyId, oldTier, newTier };
    });

    // Sync to HubSpot outside transaction (only runs after successful commit)
    // Re-fetch company to get fresh data after transaction commit
    const company = await this.getCompany(result.companyId);
    if (company) {
      const { syncRewardsToHubSpotCompany } = await import('./hubspot');
      const hubspotCompanyId = await syncRewardsToHubSpotCompany(
        company.name,
        company.totalPoints,
        company.currentTier,
        company.hubspotCompanyId
      );
      
      // Update hubspotCompanyId if we got one back and didn't have it before
      if (hubspotCompanyId && !company.hubspotCompanyId) {
        await db
          .update(companies)
          .set({ hubspotCompanyId })
          .where(eq(companies.id, result.companyId));
      }

      // Send tier achievement emails if tier changed
      if (result.newTier > result.oldTier) {
        try {
          const companyUsers = await this.getCompanyUsers(result.companyId);
          const { sendTierAchievementEmail } = await import('./services/emailService');
          
          // Get tier name from tier level
          const tierInfo = TIER_THRESHOLDS.find(t => t.level === result.newTier);
          const tierName = tierInfo?.name || `Tier ${result.newTier}`;
          
          // Send email to all company users
          await Promise.all(
            companyUsers.map(user =>
              sendTierAchievementEmail(
                user.email,
                company.name,
                tierName,
                result.newTier
              ).catch(err => {
                console.error(`Failed to send tier achievement email to ${user.email}:`, err);
                // Don't throw - continue even if email fails
              })
            )
          );
          
          console.log(`Sent tier achievement emails to ${companyUsers.length} users for ${company.name} reaching tier ${result.newTier}`);
        } catch (emailError) {
          console.error("Failed to send tier achievement emails:", emailError);
          // Continue even if email sending fails
        }
      }
    }

    return result.ticket;
  }

  async getTicketsReviewedInWeek(): Promise<Array<{
    user: User;
    company: Company;
    tickets: Array<{
      id: string;
      yardage: number;
      status: "approved" | "rejected";
      pointsAwarded: number;
      adminNotes: string | null;
      reviewedAt: Date;
    }>;
  }>> {
    // Get tickets from the past 7 days (UTC)
    const now = new Date();
    const sevenDaysAgo = new Date(now);
    sevenDaysAgo.setDate(sevenDaysAgo.getDate() - 7);
    sevenDaysAgo.setUTCHours(0, 0, 0, 0);

    // Get all tickets reviewed in the past week with status approved or rejected
    const reviewedTickets = await db
      .select({
        ticket: tickets,
        user: users,
        company: companies,
      })
      .from(tickets)
      .innerJoin(users, eq(tickets.userId, users.id))
      .innerJoin(companies, eq(tickets.companyId, companies.id))
      .where(
        and(
          sql`${tickets.reviewedAt} >= ${sevenDaysAgo}`,
          or(
            eq(tickets.status, "approved"),
            eq(tickets.status, "rejected")
          )
        )
      )
      .orderBy(desc(tickets.reviewedAt));

    // Group tickets by user
    const groupedByUser = new Map<string, {
      user: User;
      company: Company;
      tickets: Array<{
        id: string;
        yardage: number;
        status: "approved" | "rejected";
        pointsAwarded: number;
        adminNotes: string | null;
        reviewedAt: Date;
      }>;
    }>();

    for (const row of reviewedTickets) {
      const userId = row.user.id;
      
      if (!groupedByUser.has(userId)) {
        groupedByUser.set(userId, {
          user: row.user,
          company: row.company,
          tickets: [],
        });
      }

      const userGroup = groupedByUser.get(userId)!;
      userGroup.tickets.push({
        id: row.ticket.id,
        yardage: row.ticket.yardage,
        status: row.ticket.status as "approved" | "rejected",
        pointsAwarded: row.ticket.pointsAwarded || 0, // Use stored pointsAwarded, default to 0 if null
        adminNotes: row.ticket.adminNotes,
        reviewedAt: row.ticket.reviewedAt!,
      });
    }

    return Array.from(groupedByUser.values());
  }

  async getCompaniesWithMonthlyStats(): Promise<Array<{
    company: Company;
    users: User[];
    ticketsThisMonth: number;
    yardsThisMonth: number;
  }>> {
    // Get all companies
    const allCompanies = await db.select().from(companies);
    
    // Calculate start and end of current month (UTC)
    const now = new Date();
    const monthStart = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), 1, 0, 0, 0, 0));
    const nextMonthStart = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth() + 1, 1, 0, 0, 0, 0));

    const results = [];
    
    for (const company of allCompanies) {
      // Get all users for this company
      const companyUsers = await db
        .select()
        .from(users)
        .where(
          and(
            eq(users.companyId, company.id),
            isNull(users.deletedAt)
          )
        );

      // Get approved tickets for this month only (between monthStart and nextMonthStart)
      const monthlyTickets = await db
        .select({
          yardage: tickets.yardage,
          pointsAwarded: tickets.pointsAwarded,
        })
        .from(tickets)
        .where(
          and(
            eq(tickets.companyId, company.id),
            eq(tickets.status, 'approved'),
            gte(tickets.reviewedAt, monthStart),
            lt(tickets.reviewedAt, nextMonthStart)
          )
        );

      const ticketsThisMonth = monthlyTickets.length;
      const yardsThisMonth = monthlyTickets.reduce((sum, t) => sum + (t.pointsAwarded ?? t.yardage), 0);

      // Only include companies that have users
      if (companyUsers.length > 0) {
        results.push({
          company,
          users: companyUsers,
          ticketsThisMonth,
          yardsThisMonth,
        });
      }
    }

    return results;
  }

  // Admin management operations
  async getAllUsers(): Promise<User[]> {
    return await db
      .select()
      .from(users)
      .where(isNull(users.deletedAt))
      .orderBy(desc(users.createdAt));
  }

  async getAdminUsers(): Promise<User[]> {
    return await db
      .select()
      .from(users)
      .where(
        and(
          isNull(users.deletedAt),
          or(
            eq(users.role, 'admin'),
            eq(users.role, 'operations_admin')
          )
        )
      );
  }

  async getLeastLoadedAdmin(): Promise<User | null> {
    // Get all operations_admin users with their ticket counts (EXCLUDE main admins)
    const adminsWithCounts = await db
      .select({
        id: users.id,
        email: users.email,
        firstName: users.firstName,
        lastName: users.lastName,
        role: users.role,
        ticketCount: sql<number>`count(${tickets.id})`,
      })
      .from(users)
      .leftJoin(
        tickets,
        and(
          eq(tickets.assignedAdminId, users.id),
          eq(tickets.status, 'pending')
        )
      )
      .where(
        and(
          isNull(users.deletedAt),
          eq(users.role, 'operations_admin') // Only operations_admin, NOT main admin
        )
      )
      .groupBy(users.id, users.email, users.firstName, users.lastName, users.role)
      .orderBy(sql`count(${tickets.id})`)
      .limit(1);

    if (adminsWithCounts.length === 0) {
      console.log('[AUTO-ASSIGN] No operations_admin users found for auto-assignment');
      return null;
    }

    // Return the operations_admin with the least tickets as a User object
    const admin = adminsWithCounts[0];
    console.log(`[AUTO-ASSIGN] Least loaded operations_admin: ${admin.email} (${admin.ticketCount} pending tickets)`);
    return {
      id: admin.id,
      email: admin.email,
      firstName: admin.firstName,
      lastName: admin.lastName,
      role: admin.role,
    } as User;
  }

  async getOperationsAdminsWithPendingTickets(): Promise<Array<{
    admin: User;
    pendingTickets: Array<{
      id: string;
      customerName: string;
      companyName: string;
      yardage: number;
      daysOld: number;
    }>;
  }>> {
    // Get all operations_admin users
    const operationsAdmins = await db
      .select()
      .from(users)
      .where(
        and(
          isNull(users.deletedAt),
          eq(users.role, 'operations_admin')
        )
      );

    // For each admin, get their assigned pending tickets
    const adminsWithTickets = await Promise.all(
      operationsAdmins.map(async (admin) => {
        const assignedTickets = await db
          .select({
            ticket: tickets,
            user: users,
            company: companies,
          })
          .from(tickets)
          .innerJoin(users, eq(tickets.userId, users.id))
          .innerJoin(companies, eq(tickets.companyId, companies.id))
          .where(
            and(
              eq(tickets.assignedAdminId, admin.id),
              eq(tickets.status, 'pending')
            )
          )
          .orderBy(tickets.submittedAt);

        const pendingTickets = assignedTickets.map((t) => {
          const daysOld = Math.floor(
            (Date.now() - new Date(t.ticket.submittedAt).getTime()) / (1000 * 60 * 60 * 24)
          );
          return {
            id: t.ticket.id,
            customerName: `${t.user.firstName} ${t.user.lastName}`,
            companyName: t.company.name,
            yardage: t.ticket.yardage,
            daysOld,
          };
        });

        return {
          admin,
          pendingTickets,
        };
      })
    );

    // Filter out admins with no pending tickets
    return adminsWithTickets.filter((item) => item.pendingTickets.length > 0);
  }

  async softDeleteUser(userId: string): Promise<User> {
    const [deletedUser] = await db
      .update(users)
      .set({ deletedAt: new Date() })
      .where(eq(users.id, userId))
      .returning();
    
    if (!deletedUser) {
      throw new Error("User not found");
    }
    
    return deletedUser;
  }

  async hardDeleteUser(userId: string): Promise<void> {
    await db.transaction(async (tx) => {
      // 1. Delete user's tickets (CASCADE)
      await tx.delete(tickets).where(eq(tickets.userId, userId));
      
      // 2. Delete user's redemptions (CASCADE)
      await tx.delete(redemptions).where(eq(redemptions.userId, userId));
      
      // 3. Delete user's password reset tokens (CASCADE)
      await tx.delete(passwordResetTokens).where(eq(passwordResetTokens.userId, userId));
      
      // 4. Delete admin role events where user is actor or target (CASCADE)
      await tx.delete(adminRoleEvents).where(
        or(
          eq(adminRoleEvents.actorUserId, userId),
          eq(adminRoleEvents.targetUserId, userId)
        )
      );
      
      // 5. Delete admin invites created by user (CASCADE)
      await tx.delete(adminInvites).where(eq(adminInvites.createdBy, userId));
      
      // 6. Set NULL on references where user is assigned/reviewed (SET NULL)
      await tx.update(tickets)
        .set({ assignedAdminId: null })
        .where(eq(tickets.assignedAdminId, userId));
      
      await tx.update(tickets)
        .set({ reviewedBy: null })
        .where(eq(tickets.reviewedBy, userId));
      
      await tx.update(redemptions)
        .set({ reviewedBy: null })
        .where(eq(redemptions.reviewedBy, userId));
      
      await tx.update(adminInvites)
        .set({ redeemedBy: null })
        .where(eq(adminInvites.redeemedBy, userId));
      
      // 7. Finally, delete the user
      const [deletedUser] = await tx.delete(users)
        .where(eq(users.id, userId))
        .returning();
      
      if (!deletedUser) {
        throw new Error("User not found");
      }
    });
  }

  async restoreUser(userId: string): Promise<User> {
    const [restoredUser] = await db
      .update(users)
      .set({ deletedAt: null })
      .where(eq(users.id, userId))
      .returning();
    
    if (!restoredUser) {
      throw new Error("User not found");
    }
    
    return restoredUser;
  }


  async updateUserRole(userId: string, newRole: 'customer' | 'operations_admin' | 'admin'): Promise<User> {
    const [user] = await db
      .update(users)
      .set({ role: newRole, updatedAt: new Date() })
      .where(eq(users.id, userId))
      .returning();
    return user;
  }

  async countAdmins(): Promise<number> {
    const admins = await db
      .select()
      .from(users)
      .where(eq(users.role, 'admin'));
    return admins.length;
  }

  async logRoleChange(
    actorId: string, 
    targetId: string, 
    action: string, 
    method: string, 
    note?: string
  ): Promise<void> {
    await db.insert(adminRoleEvents).values({
      actorUserId: actorId,
      targetUserId: targetId,
      action,
      method,
      note,
    });
  }

  async createAdminInvite(
    createdBy: string, 
    expiresAt: Date, 
    intendedEmail?: string, 
    note?: string
  ): Promise<AdminInvite> {
    const token = crypto.randomBytes(32).toString('hex');
    
    const [invite] = await db
      .insert(adminInvites)
      .values({
        token,
        createdBy,
        expiresAt,
        intendedEmail,
        note,
      })
      .returning();
    
    return invite;
  }

  async getInviteByToken(token: string): Promise<AdminInvite | undefined> {
    const [invite] = await db
      .select()
      .from(adminInvites)
      .where(eq(adminInvites.token, token));
    return invite;
  }

  async claimInvite(token: string, userId: string): Promise<AdminInvite> {
    const [invite] = await db
      .update(adminInvites)
      .set({
        status: 'redeemed',
        redeemedAt: new Date(),
        redeemedBy: userId,
      })
      .where(eq(adminInvites.token, token))
      .returning();
    
    return invite;
  }

  async revokeInvite(inviteId: string): Promise<void> {
    await db
      .update(adminInvites)
      .set({ status: 'revoked' })
      .where(eq(adminInvites.id, inviteId));
  }

  // Rewards operations
  async createReward(reward: InsertReward): Promise<Reward> {
    const [newReward] = await db.insert(rewards).values(reward).returning();
    return newReward;
  }

  async getReward(id: string): Promise<Reward | undefined> {
    const [reward] = await db.select().from(rewards).where(eq(rewards.id, id));
    return reward;
  }

  async getAllRewards(): Promise<Reward[]> {
    return await db.select().from(rewards).orderBy(rewards.tierRequired, rewards.pointsCost);
  }

  async getActiveRewards(): Promise<Reward[]> {
    return await db
      .select()
      .from(rewards)
      .where(eq(rewards.isActive, 1))
      .orderBy(rewards.tierRequired, rewards.pointsCost);
  }

  async getRewardsForTier(tierLevel: number): Promise<Reward[]> {
    return await db
      .select()
      .from(rewards)
      .where(and(eq(rewards.isActive, 1), eq(rewards.tierRequired, tierLevel)))
      .orderBy(rewards.pointsCost);
  }

  async updateReward(id: string, rewardData: Partial<InsertReward>): Promise<Reward> {
    const [reward] = await db
      .update(rewards)
      .set({ ...rewardData, updatedAt: new Date() })
      .where(eq(rewards.id, id))
      .returning();
    return reward;
  }

  async deleteReward(id: string): Promise<void> {
    await db.update(rewards).set({ isActive: 0 }).where(eq(rewards.id, id));
  }

  // Redemption operations
  async createRedemption(
    userId: string,
    companyId: string,
    redemptionData: InsertRedemption & { pointsSpent: number }
  ): Promise<Redemption> {
    const [redemption] = await db
      .insert(redemptions)
      .values({
        userId,
        companyId,
        ...redemptionData,
      })
      .returning();
    return redemption;
  }

  async getRedemption(id: string): Promise<Redemption | undefined> {
    const [redemption] = await db
      .select()
      .from(redemptions)
      .where(eq(redemptions.id, id));
    return redemption;
  }

  async getUserRedemptions(userId: string): Promise<(Redemption & { reward: Reward })[]> {
    const results = await db
      .select()
      .from(redemptions)
      .leftJoin(rewards, eq(redemptions.rewardId, rewards.id))
      .where(eq(redemptions.userId, userId))
      .orderBy(desc(redemptions.requestedAt));

    return results.map(({ redemptions: redemption, rewards: reward }) => ({
      ...redemption,
      reward: reward!,
    }));
  }

  async getCompanyRedemptions(companyId: string): Promise<(Redemption & { reward: Reward; user: User })[]> {
    const results = await db
      .select()
      .from(redemptions)
      .leftJoin(rewards, eq(redemptions.rewardId, rewards.id))
      .leftJoin(users, eq(redemptions.userId, users.id))
      .where(eq(redemptions.companyId, companyId))
      .orderBy(desc(redemptions.requestedAt));

    return results.map(({ redemptions: redemption, rewards: reward, users: user }) => ({
      ...redemption,
      reward: reward!,
      user: user!,
    }));
  }

  async getAllRedemptions(): Promise<(Redemption & { user: User; reward: Reward; company: Company })[]> {
    const results = await db
      .select()
      .from(redemptions)
      .leftJoin(users, eq(redemptions.userId, users.id))
      .leftJoin(rewards, eq(redemptions.rewardId, rewards.id))
      .leftJoin(companies, eq(redemptions.companyId, companies.id))
      .orderBy(desc(redemptions.requestedAt));

    return results.map(({ redemptions: redemption, users: user, rewards: reward, companies: company }) => ({
      ...redemption,
      user: user!,
      reward: reward!,
      company: company!,
    }));
  }

  async updateRedemptionStatus(
    redemptionId: string,
    status: "approved" | "rejected" | "shipped" | "fulfilled",
    reviewedBy: string,
    adminNotes?: string
  ): Promise<Redemption> {
    const redemption = await this.getRedemption(redemptionId);
    if (!redemption) {
      throw new Error("Redemption not found");
    }

    // Validate state transitions
    const validTransitions: Record<string, string[]> = {
      "pending": ["approved", "rejected"],
      "approved": ["shipped"],
      "shipped": ["fulfilled"],
    };
    
    const allowedStatuses = validTransitions[redemption.status] || [];
    if (!allowedStatuses.includes(status)) {
      throw new Error(
        `Invalid status transition from ${redemption.status} to ${status}`
      );
    }

    // If approving from pending, validate and deduct points atomically
    if (status === "approved" && redemption.status === "pending") {
      // Use transaction with row locking to ensure atomicity and prevent race conditions
      const [updated] = await db.transaction(async (tx) => {
        // Lock company row and fetch current state (raw SQL returns snake_case columns)
        const companyRows = await tx.execute(
          sql`SELECT * FROM companies WHERE id = ${redemption.companyId} FOR UPDATE`
        );
        const company = companyRows.rows[0];
        
        if (!company) {
          throw new Error("Company not found");
        }
        
        // Validate company still has sufficient points at approval time (use snake_case from raw SQL)
        const currentPoints = company.total_points as number;
        if (currentPoints < redemption.pointsSpent) {
          throw new Error(
            `Company has insufficient points. Required: ${redemption.pointsSpent}, Available: ${currentPoints}`
          );
        }
        
        // Calculate new points and tier
        const newPoints = currentPoints - redemption.pointsSpent;
        const newTier = this.calculateTier(newPoints);
        
        // Deduct points from company
        await tx
          .update(companies)
          .set({
            totalPoints: newPoints,
            currentTier: newTier,
            updatedAt: new Date(),
          })
          .where(eq(companies.id, redemption.companyId));
        
        // Update redemption status
        return await tx
          .update(redemptions)
          .set({
            status,
            reviewedBy,
            reviewedAt: new Date(),
            adminNotes,
          })
          .where(eq(redemptions.id, redemptionId))
          .returning();
      });
      
      return updated;
    }

    // For other transitions (reject or fulfill), just update status
    const [updated] = await db
      .update(redemptions)
      .set({
        status,
        reviewedBy,
        reviewedAt: new Date(),
        adminNotes,
        fulfilledAt: status === "fulfilled" ? new Date() : undefined,
      })
      .where(eq(redemptions.id, redemptionId))
      .returning();

    return updated;
  }

  private calculateTier(points: number): number {
    let tier = 0;
    for (const threshold of TIER_THRESHOLDS) {
      if (points >= threshold.points) {
        tier = threshold.level;
      }
    }
    return tier;
  }

  async markRedemptionAsShipped(
    redemptionId: string,
    shippedBy: string,
    trackingNumber: string,
    carrier: string,
    shippingNotes?: string
  ): Promise<Redemption> {
    const redemption = await this.getRedemption(redemptionId);
    if (!redemption) {
      throw new Error("Redemption not found");
    }

    if (redemption.status !== "approved") {
      throw new Error("Only approved redemptions can be marked as shipped");
    }

    const [updated] = await db
      .update(redemptions)
      .set({
        status: "shipped",
        shippedBy,
        shippedAt: new Date(),
        trackingNumber,
        carrier,
        shippingNotes,
      })
      .where(eq(redemptions.id, redemptionId))
      .returning();

    return updated;
  }

  // Password reset operations
  async createPasswordResetToken(userId: string): Promise<{ token: string; hashedToken: PasswordResetToken }> {
    const token = crypto.randomBytes(32).toString('hex');
    const tokenHash = crypto.createHash('sha256').update(token).digest('hex');
    const expiresAt = new Date(Date.now() + 60 * 60 * 1000); // 1 hour from now

    const [resetToken] = await db
      .insert(passwordResetTokens)
      .values({
        token: tokenHash,
        userId,
        expiresAt,
      })
      .returning();

    // Return both plain token (for email) and hashed version (for DB)
    return { token, hashedToken: resetToken };
  }

  async getPasswordResetToken(token: string): Promise<PasswordResetToken | undefined> {
    const tokenHash = crypto.createHash('sha256').update(token).digest('hex');
    const [resetToken] = await db
      .select()
      .from(passwordResetTokens)
      .where(eq(passwordResetTokens.token, tokenHash));
    return resetToken;
  }

  async markPasswordResetTokenUsed(token: string): Promise<void> {
    const tokenHash = crypto.createHash('sha256').update(token).digest('hex');
    await db
      .update(passwordResetTokens)
      .set({ used: 1 })
      .where(eq(passwordResetTokens.token, tokenHash));
  }

  async updateUserPassword(userId: string, passwordHash: string): Promise<User> {
    const [user] = await db
      .update(users)
      .set({ passwordHash, updatedAt: new Date() })
      .where(eq(users.id, userId))
      .returning();
    return user;
  }

  // SharePoint backup operations
  async updateTicketBackupStatus(
    ticketId: string,
    sharepointUrl: string,
    sharepointFolderPath: string
  ): Promise<Ticket> {
    const [ticket] = await db
      .update(tickets)
      .set({
        backedUpAt: new Date(),
        sharepointUrl,
        sharepointFolderPath,
        backupError: null, // Clear any previous error
        lastBackupAttempt: new Date(),
      })
      .where(eq(tickets.id, ticketId))
      .returning();
    return ticket;
  }

  async recordBackupFailure(ticketId: string, errorMessage: string): Promise<Ticket> {
    const [ticket] = await db
      .update(tickets)
      .set({
        backupError: errorMessage,
        backupAttempts: sql`COALESCE(${tickets.backupAttempts}, 0) + 1`,
        lastBackupAttempt: new Date(),
      })
      .where(eq(tickets.id, ticketId))
      .returning();
    return ticket;
  }

  async getTicketsWithBackupIssues(): Promise<(Ticket & { user: User; company: Company })[]> {
    const results = await db
      .select()
      .from(tickets)
      .innerJoin(users, eq(tickets.userId, users.id))
      .innerJoin(companies, eq(tickets.companyId, companies.id))
      .where(
        and(
          // Only reviewed tickets (approved or rejected)
          sql`${tickets.status} IN ('approved', 'rejected')`,
          // Not yet backed up successfully
          sql`${tickets.backedUpAt} IS NULL`
        )
      )
      .orderBy(tickets.reviewedAt);

    return results.map((r) => ({ ...r.tickets, user: r.users, company: r.companies }));
  }

  async getTicketsForRetention(daysOld: number): Promise<(Ticket & { user: User; company: Company })[]> {
    const cutoffDate = new Date();
    cutoffDate.setDate(cutoffDate.getDate() - daysOld);
    
    const results = await db
      .select()
      .from(tickets)
      .innerJoin(users, eq(tickets.userId, users.id))
      .innerJoin(companies, eq(tickets.companyId, companies.id))
      .where(
        and(
          // Only tickets that have been backed up (backed_up_at set means SharePoint backup succeeded)
          sql`${tickets.backedUpAt} IS NOT NULL`,
          // Must also have a SharePoint URL confirming the backup location
          sql`${tickets.sharepointUrl} IS NOT NULL`,
          // Submitted more than daysOld days ago
          lt(tickets.submittedAt, cutoffDate)
        )
      )
      .orderBy(tickets.submittedAt);

    return results.map((r) => ({ ...r.tickets, user: r.users, company: r.companies }));
  }

  async deleteTicketAndDocument(ticketId: string, objectStorageService?: any): Promise<void> {
    // Get ticket first to preserve document URL for cleanup
    const ticket = await this.getTicketById(ticketId);
    if (!ticket) {
      throw new Error("Ticket not found");
    }
    
    // Delete document from Object Storage first (if service provided and document exists)
    // This ensures we don't orphan files if ticket deletion fails
    if (objectStorageService && ticket.documentUrl) {
      await objectStorageService.deleteObjectEntity(ticket.documentUrl);
    }
    
    // Only delete ticket after Object Storage deletion succeeds
    await db.delete(tickets).where(eq(tickets.id, ticketId));
  }
}

export const storage = new DatabaseStorage();
