import { sql } from "drizzle-orm";
import { pgTable, text, varchar, integer, timestamp, index, jsonb } from "drizzle-orm/pg-core";
import { createInsertSchema } from "drizzle-zod";
import { z } from "zod";

// Session storage table (required for Replit Auth)
export const sessions = pgTable(
  "sessions",
  {
    sid: varchar("sid").primaryKey(),
    sess: jsonb("sess").notNull(),
    expire: timestamp("expire").notNull(),
  },
  (table) => [index("IDX_session_expire").on(table.expire)],
);

// Companies table - stores company-level rewards data
export const companies = pgTable("companies", {
  id: varchar("id").primaryKey().default(sql`gen_random_uuid()`),
  name: text("name").notNull().unique(),
  totalPoints: integer("total_points").notNull().default(0),
  currentTier: integer("current_tier").notNull().default(0),
  hubspotCompanyId: text("hubspot_company_id"),
  createdAt: timestamp("created_at").notNull().default(sql`now()`),
  updatedAt: timestamp("updated_at").notNull().default(sql`now()`),
});

// User storage table
export const users = pgTable("users", {
  id: varchar("id").primaryKey().default(sql`gen_random_uuid()`),
  email: varchar("email").notNull().unique(),
  passwordHash: varchar("password_hash").notNull(),
  firstName: varchar("first_name").notNull(),
  lastName: varchar("last_name").notNull(),
  profileImageUrl: varchar("profile_image_url"),
  companyId: varchar("company_id").notNull().references(() => companies.id),
  role: text("role").notNull().default("customer"), // 'customer', 'operations_admin', or 'admin'
  createdAt: timestamp("created_at").notNull().default(sql`now()`),
  updatedAt: timestamp("updated_at").notNull().default(sql`now()`),
  deletedAt: timestamp("deleted_at"),
});

export const tickets = pgTable("tickets", {
  id: varchar("id").primaryKey().default(sql`gen_random_uuid()`),
  userId: varchar("user_id").notNull().references(() => users.id, { onDelete: "cascade" }),
  companyId: varchar("company_id").notNull().references(() => companies.id),
  yardage: integer("yardage").notNull(),
  documentUrl: text("document_url").notNull(),
  status: text("status").notNull().default("pending"), // 'pending', 'approved', 'rejected'
  adminNotes: text("admin_notes"),
  pointsAwarded: integer("points_awarded"), // Actual points awarded (may differ from yardage if admin overrides)
  assignedAdminId: varchar("assigned_admin_id").references(() => users.id, { onDelete: "set null" }),
  submittedAt: timestamp("submitted_at").notNull().default(sql`now()`),
  reviewedAt: timestamp("reviewed_at"),
  reviewedBy: varchar("reviewed_by").references(() => users.id, { onDelete: "set null" }),
  // SharePoint backup fields
  backedUpAt: timestamp("backed_up_at"),
  sharepointUrl: text("sharepoint_url"),
  sharepointFolderPath: text("sharepoint_folder_path"),
  backupError: text("backup_error"), // Stores error message if backup fails
  backupAttempts: integer("backup_attempts").notNull().default(0), // Number of backup attempts
  lastBackupAttempt: timestamp("last_backup_attempt"), // When the last backup attempt was made
});

export const adminRoleEvents = pgTable("admin_role_events", {
  id: varchar("id").primaryKey().default(sql`gen_random_uuid()`),
  actorUserId: varchar("actor_user_id").notNull().references(() => users.id, { onDelete: "cascade" }),
  targetUserId: varchar("target_user_id").notNull().references(() => users.id, { onDelete: "cascade" }),
  action: text("action").notNull(), // 'promoted' or 'demoted'
  method: text("method").notNull(), // 'manual' or 'invite'
  note: text("note"),
  createdAt: timestamp("created_at").notNull().default(sql`now()`),
});

export const adminInvites = pgTable("admin_invites", {
  id: varchar("id").primaryKey().default(sql`gen_random_uuid()`),
  token: varchar("token").notNull().unique(),
  createdBy: varchar("created_by").notNull().references(() => users.id, { onDelete: "cascade" }),
  intendedEmail: varchar("intended_email"),
  expiresAt: timestamp("expires_at").notNull(),
  redeemedAt: timestamp("redeemed_at"),
  redeemedBy: varchar("redeemed_by").references(() => users.id, { onDelete: "set null" }),
  status: text("status").notNull().default("active"), // 'active', 'redeemed', 'expired', 'revoked'
  note: text("note"),
  createdAt: timestamp("created_at").notNull().default(sql`now()`),
});

export const rewards = pgTable("rewards", {
  id: varchar("id").primaryKey().default(sql`gen_random_uuid()`),
  name: text("name").notNull(),
  description: text("description").notNull(),
  pointsCost: integer("points_cost").notNull(),
  tierRequired: integer("tier_required").notNull(), // Minimum tier level (1-6)
  imageUrl: text("image_url"),
  productUrl: text("product_url"),
  isActive: integer("is_active").notNull().default(1), // 1 = active, 0 = inactive
  createdAt: timestamp("created_at").notNull().default(sql`now()`),
  updatedAt: timestamp("updated_at").notNull().default(sql`now()`),
});

export const redemptions = pgTable("redemptions", {
  id: varchar("id").primaryKey().default(sql`gen_random_uuid()`),
  userId: varchar("user_id").notNull().references(() => users.id, { onDelete: "cascade" }),
  companyId: varchar("company_id").notNull().references(() => companies.id),
  rewardId: varchar("reward_id").notNull().references(() => rewards.id),
  pointsSpent: integer("points_spent").notNull(),
  status: text("status").notNull().default("pending"), // 'pending', 'approved', 'rejected', 'shipped', 'fulfilled'
  shippingAddress: text("shipping_address"),
  adminNotes: text("admin_notes"),
  requestedAt: timestamp("requested_at").notNull().default(sql`now()`),
  reviewedAt: timestamp("reviewed_at"),
  reviewedBy: varchar("reviewed_by").references(() => users.id, { onDelete: "set null" }),
  shippedAt: timestamp("shipped_at"),
  shippedBy: varchar("shipped_by").references(() => users.id, { onDelete: "set null" }),
  trackingNumber: text("tracking_number"),
  carrier: text("carrier"), // 'usps', 'ups', 'fedex', 'dhl', 'other'
  shippingNotes: text("shipping_notes"),
  fulfilledAt: timestamp("fulfilled_at"),
});

export const passwordResetTokens = pgTable("password_reset_tokens", {
  id: varchar("id").primaryKey().default(sql`gen_random_uuid()`),
  token: varchar("token").notNull().unique(),
  userId: varchar("user_id").notNull().references(() => users.id, { onDelete: "cascade" }),
  expiresAt: timestamp("expires_at").notNull(),
  used: integer("used").notNull().default(0), // 0 = not used, 1 = used
  createdAt: timestamp("created_at").notNull().default(sql`now()`),
});

export const signupSchema = z.object({
  email: z.string().email("Invalid email address"),
  password: z.string().min(8, "Password must be at least 8 characters"),
  firstName: z.string().min(1, "First name is required"),
  lastName: z.string().min(1, "Last name is required"),
  companyName: z.string().min(1, "Company name is required"),
});

export const loginSchema = z.object({
  email: z.string().email("Invalid email address"),
  password: z.string().min(1, "Password is required"),
});

export const insertTicketSchema = createInsertSchema(tickets).pick({
  yardage: true,
  documentUrl: true,
}).extend({
  yardage: z.number().min(1, "Yardage must be at least 1"),
});

export const insertRewardSchema = createInsertSchema(rewards).omit({
  id: true,
  createdAt: true,
  updatedAt: true,
}).extend({
  pointsCost: z.number().min(1, "Points cost must be at least 1"),
  tierRequired: z.number().min(1).max(6, "Tier must be between 1 and 6"),
  imageUrl: z.preprocess(
    (val) => val === "" || val === null || val === undefined ? null : val,
    z.union([
      z.string().min(1).refine(
        (val) => val.startsWith('/') || val.startsWith('http://') || val.startsWith('https://'),
        { message: "Invalid image URL" }
      ),
      z.null()
    ]).optional()
  ),
  productUrl: z.preprocess(
    (val) => val === "" || val === null || val === undefined ? null : val,
    z.union([
      z.string().min(1).refine(
        (val) => val.startsWith('http://') || val.startsWith('https://'),
        { message: "Product URL must start with http:// or https://" }
      ),
      z.null()
    ]).optional()
  ),
});

export const insertRedemptionSchema = createInsertSchema(redemptions).pick({
  rewardId: true,
  shippingAddress: true,
}).extend({
  shippingAddress: z.string().min(1, "Shipping address is required"),
});

export const passwordResetRequestSchema = z.object({
  email: z.string().email("Invalid email address"),
});

export const passwordResetSchema = z.object({
  token: z.string().min(1, "Reset token is required"),
  newPassword: z.string().min(8, "Password must be at least 8 characters"),
});

export type SignupData = z.infer<typeof signupSchema>;
export type LoginData = z.infer<typeof loginSchema>;
export type Company = typeof companies.$inferSelect;
export type InsertCompany = typeof companies.$inferInsert;
export type User = typeof users.$inferSelect;
export type InsertTicket = z.infer<typeof insertTicketSchema>;
export type Ticket = typeof tickets.$inferSelect;
export type AdminRoleEvent = typeof adminRoleEvents.$inferSelect;
export type AdminInvite = typeof adminInvites.$inferSelect;
export type Reward = typeof rewards.$inferSelect;
export type Redemption = typeof redemptions.$inferSelect;
export type InsertReward = z.infer<typeof insertRewardSchema>;
export type InsertRedemption = z.infer<typeof insertRedemptionSchema>;
export type PasswordResetToken = typeof passwordResetTokens.$inferSelect;
export type PasswordResetRequest = z.infer<typeof passwordResetRequestSchema>;
export type PasswordReset = z.infer<typeof passwordResetSchema>;

export const TIER_THRESHOLDS = [
  { level: 1, points: 6000, name: "Bronze" },
  { level: 2, points: 35000, name: "Silver" },
  { level: 3, points: 60000, name: "Platinum" },
  { level: 4, points: 95000, name: "Diamond" },
  { level: 5, points: 115000, name: "Elite" },
  { level: 6, points: 130000, name: "Champion" },
] as const;
