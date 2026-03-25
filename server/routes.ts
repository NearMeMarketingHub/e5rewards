import express, { type Express } from "express";
import { createServer, type Server } from "http";
import { storage } from "./storage";
import { setupAuth, isAuthenticated, hashPassword, verifyPassword } from "./localAuth";
import multer from "multer";
import path from "path";
import { z } from "zod";
import { signupSchema, loginSchema, insertRewardSchema, insertRedemptionSchema } from "@shared/schema";
import { ObjectStorageService, ObjectNotFoundError } from "./objectStorage";
import { sendPasswordResetEmail, sendTicketStatusEmail, sendTierAchievementEmail, sendMonthlyUpdateEmail, sendTicketAssignmentEmail, sendWelcomeEmail, sendWeeklyTicketReminderEmail, sendRedemptionApprovalEmail, sendRedemptionShippedEmail, sendBackupRequestEmail } from "./services/emailService";

// Utility function to map tier level to tier name
function getTierName(tierLevel: number): string {
  if (tierLevel === 0) return 'Not Enrolled';
  return `Level ${tierLevel}`;
}

// File upload configuration (using memory storage for Object Storage)
const upload = multer({
  storage: multer.memoryStorage(),
  limits: {
    fileSize: 50 * 1024 * 1024, // 50MB limit for large PDFs
  },
  fileFilter: (req, file, cb) => {
    const allowedTypes = /jpeg|jpg|png|pdf/;
    const extname = allowedTypes.test(path.extname(file.originalname).toLowerCase());
    const mimetype = allowedTypes.test(file.mimetype);
    
    if (mimetype && extname) {
      return cb(null, true);
    } else {
      cb(new Error('Only .png, .jpg, .jpeg, and .pdf files are allowed!'));
    }
  },
});

// Middleware to check if user is admin
// NOTE: This middleware revalidates the user's role from the database on every request
// to prevent privilege escalation from stale sessions after role changes
const isAdmin = async (req: any, res: any, next: any) => {
  try {
    const userId = req.session?.userId;
    if (!userId) {
      return res.status(401).json({ message: "Unauthorized" });
    }
    
    // Fetch fresh user record from database to verify current role
    const user = await storage.getUser(userId);
    
    if (!user || user.role !== 'admin') {
      return res.status(403).json({ message: "Admin access required" });
    }
    
    req.adminUser = user;
    next();
  } catch (error) {
    console.error("Admin auth error:", error);
    res.status(500).json({ message: "Server error" });
  }
};

const isAdminOrOperations = async (req: any, res: any, next: any) => {
  try {
    const userId = req.session?.userId;
    if (!userId) {
      return res.status(401).json({ message: "Unauthorized" });
    }
    
    // Fetch fresh user record from database to verify current role
    const user = await storage.getUser(userId);
    
    if (!user || (user.role !== 'admin' && user.role !== 'operations_admin')) {
      return res.status(403).json({ message: "Admin or Operations access required" });
    }
    
    req.adminUser = user;
    next();
  } catch (error) {
    console.error("Error checking admin status:", error);
    res.status(500).json({ message: "Failed to verify admin status" });
  }
};

export async function registerRoutes(app: Express): Promise<Server> {
  // Setup authentication
  await setupAuth(app);

  // Public config endpoint for Turnstile site key
  app.get('/api/config/turnstile', (req, res) => {
    const siteKey = process.env.VITE_TURNSTILE_SITE_KEY;
    res.json({ siteKey: siteKey || null });
  });

  // Auth routes
  app.post('/api/auth/signup', async (req: any, res) => {
    try {
      const { turnstileToken, ...signupData } = req.body;
      
      // Verify Cloudflare Turnstile if secret key is configured
      const turnstileSecretKey = process.env.TURNSTILE_SECRET_KEY;
      if (turnstileSecretKey) {
        if (!turnstileToken) {
          return res.status(400).json({ message: "Security verification required" });
        }
        
        try {
          const verifyResponse = await fetch('https://challenges.cloudflare.com/turnstile/v0/siteverify', {
            method: 'POST',
            headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
            body: `secret=${turnstileSecretKey}&response=${turnstileToken}`,
          });
          
          const verifyResult = await verifyResponse.json() as { success: boolean; 'error-codes'?: string[] };
          if (!verifyResult.success) {
            console.error('Turnstile verification failed:', verifyResult['error-codes']);
            return res.status(400).json({ message: "Security verification failed. Please try again." });
          }
          
          console.log('Turnstile verification passed');
        } catch (captchaError) {
          console.error('Turnstile verification error:', captchaError);
          return res.status(500).json({ message: "Failed to verify security check" });
        }
      }
      
      const data = signupSchema.parse(signupData);
      
      // Check if user already exists
      const existingUser = await storage.getUserByEmail(data.email);
      if (existingUser) {
        return res.status(400).json({ message: "Email already registered" });
      }
      
      // Hash password and create user
      const passwordHash = await hashPassword(data.password);
      const user = await storage.createUser(
        data.email,
        passwordHash,
        data.firstName,
        data.lastName,
        data.companyName
      );
      
      // Set session
      req.session.userId = user.id;
      
      // Send welcome email
      try {
        await sendWelcomeEmail(user.email, user.firstName, data.companyName);
        console.log(`Welcome email sent to ${user.email}`);
      } catch (emailError) {
        console.error("Failed to send welcome email:", emailError);
        // Continue even if email fails - user is already created
      }
      
      res.json({ id: user.id, email: user.email, firstName: user.firstName, lastName: user.lastName });
    } catch (error) {
      if (error instanceof z.ZodError) {
        return res.status(400).json({ message: error.errors[0].message });
      }
      console.error("Signup error:", error);
      res.status(500).json({ message: "Failed to create account" });
    }
  });

  app.post('/api/auth/login', async (req: any, res) => {
    try {
      const data = loginSchema.parse(req.body);
      
      // Find user by email
      const user = await storage.getUserByEmail(data.email);
      if (!user) {
        return res.status(401).json({ message: "Invalid email or password" });
      }
      
      // Verify password
      const isValid = await verifyPassword(data.password, user.passwordHash);
      if (!isValid) {
        return res.status(401).json({ message: "Invalid email or password" });
      }
      
      // Set session
      req.session.userId = user.id;
      
      res.json({ id: user.id, email: user.email, firstName: user.firstName, lastName: user.lastName });
    } catch (error) {
      if (error instanceof z.ZodError) {
        return res.status(400).json({ message: error.errors[0].message });
      }
      console.error("Login error:", error);
      res.status(500).json({ message: "Failed to log in" });
    }
  });

  app.post('/api/auth/logout', (req: any, res) => {
    req.session.destroy((err: any) => {
      if (err) {
        return res.status(500).json({ message: "Failed to log out" });
      }
      res.json({ message: "Logged out successfully" });
    });
  });

  app.post('/api/auth/request-password-reset', async (req: any, res) => {
    try {
      const { passwordResetRequestSchema } = await import("@shared/schema");
      const { sendPasswordResetEmail } = await import("./services/emailService");
      
      const data = passwordResetRequestSchema.parse(req.body);
      
      // Find user by email
      const user = await storage.getUserByEmail(data.email);
      
      // Always return success to prevent email enumeration
      if (!user) {
        return res.json({ message: "If an account exists with this email, a password reset link has been sent" });
      }
      
      // Create reset token
      const { token: plainToken } = await storage.createPasswordResetToken(user.id);
      
      // Send email with plain token
      await sendPasswordResetEmail(user.email, plainToken);
      
      res.json({ message: "If an account exists with this email, a password reset link has been sent" });
    } catch (error) {
      console.error("Password reset request error:", error);
      res.status(500).json({ message: "Failed to process password reset request" });
    }
  });

  app.post('/api/auth/reset-password', async (req: any, res) => {
    try {
      const { passwordResetSchema } = await import("@shared/schema");
      const data = passwordResetSchema.parse(req.body);
      
      // Get reset token
      const resetToken = await storage.getPasswordResetToken(data.token);
      
      if (!resetToken) {
        return res.status(400).json({ message: "Invalid or expired reset token" });
      }
      
      // Check if token is expired
      if (new Date() > resetToken.expiresAt) {
        return res.status(400).json({ message: "Invalid or expired reset token" });
      }
      
      // Check if token has been used
      if (resetToken.used === 1) {
        return res.status(400).json({ message: "This reset link has already been used" });
      }
      
      // Hash new password
      const passwordHash = await hashPassword(data.newPassword);
      
      // Update user password
      await storage.updateUserPassword(resetToken.userId, passwordHash);
      
      // Mark token as used
      await storage.markPasswordResetTokenUsed(data.token);
      
      res.json({ message: "Password has been reset successfully" });
    } catch (error) {
      console.error("Password reset error:", error);
      if (error instanceof z.ZodError) {
        return res.status(400).json({ message: error.errors[0].message });
      }
      res.status(500).json({ message: "Failed to reset password" });
    }
  });

  app.get('/api/auth/user', isAuthenticated, async (req: any, res) => {
    try {
      const userId = req.session?.userId;
      const userWithCompany = await storage.getUserWithCompany(userId);
      if (!userWithCompany) {
        return res.status(404).json({ message: "User not found" });
      }
      
      // Return user with company data joined
      res.json(userWithCompany);
    } catch (error) {
      console.error("Error fetching user:", error);
      res.status(500).json({ message: "Failed to fetch user" });
    }
  });

  // File upload endpoint (uploads to Object Storage)
  app.post('/api/upload', isAuthenticated, (req: any, res, next) => {
    upload.single('document')(req, res, (err: any) => {
      if (err instanceof multer.MulterError) {
        if (err.code === 'LIMIT_FILE_SIZE') {
          return res.status(400).json({ message: "File is too large. Maximum size is 50MB." });
        }
        return res.status(400).json({ message: `Upload error: ${err.message}` });
      } else if (err) {
        return res.status(400).json({ message: err.message || "Failed to upload file" });
      }
      next();
    });
  }, async (req: any, res) => {
    try {
      if (!req.file) {
        return res.status(400).json({ message: "No file uploaded" });
      }
      
      const userId = req.session?.userId;
      const objectStorageService = new ObjectStorageService();
      
      // Get signed upload URL
      const uploadURL = await objectStorageService.getObjectEntityUploadURL();
      
      // Upload file to signed URL
      const uploadResponse = await fetch(uploadURL, {
        method: 'PUT',
        body: req.file.buffer,
        headers: {
          'Content-Type': req.file.mimetype,
        },
      });
      
      if (!uploadResponse.ok) {
        throw new Error(`Upload failed with status: ${uploadResponse.status}`);
      }
      
      // Normalize the path and set ACL policy
      const objectPath = await objectStorageService.trySetObjectEntityAclPolicy(uploadURL, {
        owner: userId,
        visibility: "public",
      });
      
      res.json({ url: objectPath });
    } catch (error) {
      console.error("Error uploading file:", error);
      res.status(500).json({ message: "Failed to upload file. Please try again." });
    }
  });

  // Serve objects from Object Storage (no authentication required - filenames are random/unguessable)
  app.get("/objects/:objectPath(*)", async (req, res) => {
    const objectStorageService = new ObjectStorageService();
    try {
      const objectFile = await objectStorageService.getObjectEntityFile(req.path);
      objectStorageService.downloadObject(objectFile, res);
    } catch (error) {
      console.error("Error fetching object:", error);
      if (error instanceof ObjectNotFoundError) {
        return res.sendStatus(404);
      }
      return res.sendStatus(500);
    }
  });
  
  // Keep /uploads route for backwards compatibility with old tickets
  app.use('/uploads', express.static('uploads'));

  // Customer ticket routes
  app.post('/api/tickets', isAuthenticated, async (req: any, res) => {
    try {
      const userId = req.session?.userId;
      const user = await storage.getUser(userId);
      
      if (!user) {
        return res.status(404).json({ message: "User not found" });
      }

      const schema = z.object({
        yardage: z.number().min(1),
        documentUrl: z.string(),
      });

      const data = schema.parse(req.body);
      
      // Create ticket
      const ticket = await storage.createTicket({
        userId,
        companyId: user.companyId,
        yardage: data.yardage,
        documentUrl: data.documentUrl,
      });

      // Auto-assign to least-loaded admin
      try {
        const leastLoadedAdmin = await storage.getLeastLoadedAdmin();
        if (leastLoadedAdmin) {
          await storage.assignTicket(ticket.id, leastLoadedAdmin.id);
          console.log(`[AUTO-ASSIGN] Ticket ${ticket.id} auto-assigned to ${leastLoadedAdmin.email} (least loaded admin)`);
          
          // Send assignment notification email
          try {
            const company = await storage.getCompany(user.companyId);
            await sendTicketAssignmentEmail(
              leastLoadedAdmin.email,
              leastLoadedAdmin.firstName,
              ticket.id,
              `${user.firstName} ${user.lastName}`,
              company?.name || 'Unknown Company',
              ticket.yardage
            );
            console.log(`Assignment email sent to ${leastLoadedAdmin.email} for ticket ${ticket.id}`);
          } catch (emailError) {
            console.error("Failed to send assignment email:", emailError);
            // Continue even if email fails
          }
        } else {
          console.log(`[AUTO-ASSIGN] No admins available for auto-assignment`);
        }
      } catch (assignError) {
        // Log error but don't fail ticket creation if assignment fails
        console.error("[AUTO-ASSIGN] Failed to auto-assign ticket:", assignError);
      }

      res.json(ticket);
    } catch (error) {
      console.error("Error creating ticket:", error);
      if (error instanceof z.ZodError) {
        return res.status(400).json({ message: "Invalid ticket data", errors: error.errors });
      }
      res.status(500).json({ message: "Failed to create ticket" });
    }
  });

  app.get('/api/tickets', isAuthenticated, async (req: any, res) => {
    try {
      const userId = req.session?.userId;
      const tickets = await storage.getUserTickets(userId);
      res.json(tickets);
    } catch (error) {
      console.error("Error fetching tickets:", error);
      res.status(500).json({ message: "Failed to fetch tickets" });
    }
  });

  // Admin routes
  app.get('/api/admin/tickets/pending', isAuthenticated, isAdminOrOperations, async (req: any, res) => {
    try {
      const tickets = await storage.getPendingTickets();
      res.json(tickets);
    } catch (error) {
      console.error("Error fetching pending tickets:", error);
      res.status(500).json({ message: "Failed to fetch pending tickets" });
    }
  });

  app.get('/api/admin/tickets/reviewed', isAuthenticated, isAdminOrOperations, async (req: any, res) => {
    try {
      const tickets = await storage.getReviewedTickets();
      res.json(tickets);
    } catch (error) {
      console.error("Error fetching reviewed tickets:", error);
      res.status(500).json({ message: "Failed to fetch reviewed tickets" });
    }
  });

  app.get('/api/admin/tickets/assigned', isAuthenticated, isAdminOrOperations, async (req: any, res) => {
    try {
      const adminId = req.session?.userId;
      if (!adminId) {
        return res.status(401).json({ message: "Not authenticated" });
      }
      const tickets = await storage.getAssignedTickets(adminId);
      console.log(`[DEBUG] getAssignedTickets for user ${adminId} returned ${tickets.length} ticket(s)`);
      res.json(tickets);
    } catch (error) {
      console.error("Error fetching assigned tickets:", error);
      res.status(500).json({ message: "Failed to fetch assigned tickets" });
    }
  });

  // Only Full Admins can manually assign tickets (OAs cannot)
  app.post('/api/admin/tickets/:id/assign', isAuthenticated, isAdmin, async (req: any, res) => {
    try {
      const ticketId = req.params.id;
      const { adminId } = req.body;
      
      console.log(`[DEBUG] Assigning ticket ${ticketId} to admin ${adminId}`);
      
      if (!adminId) {
        return res.status(400).json({ message: "Admin ID is required" });
      }
      
      // Validate that the target user is actually an admin or operations admin
      const targetUser = await storage.getUser(adminId);
      if (!targetUser || (targetUser.role !== 'admin' && targetUser.role !== 'operations_admin')) {
        return res.status(400).json({ message: "Can only assign tickets to admin or operations admin users" });
      }
      
      const ticket = await storage.assignTicket(ticketId, adminId);
      console.log(`[DEBUG] Ticket ${ticketId} assigned successfully to ${targetUser.email}`);
      
      // Send assignment notification email
      try {
        const ticketDetails = await storage.getTicketById(ticketId);
        if (ticketDetails) {
          const submittingUser = await storage.getUser(ticketDetails.userId);
          const company = await storage.getCompany(ticketDetails.companyId);
          
          await sendTicketAssignmentEmail(
            targetUser.email,
            targetUser.firstName,
            ticketDetails.id,
            submittingUser ? `${submittingUser.firstName} ${submittingUser.lastName}` : 'Unknown Customer',
            company?.name || 'Unknown Company',
            ticketDetails.yardage
          );
          console.log(`Assignment email sent to ${targetUser.email} for ticket ${ticketId}`);
        }
      } catch (emailError) {
        console.error("Failed to send assignment email:", emailError);
        // Continue even if email fails
      }
      
      res.json(ticket);
    } catch (error) {
      console.error("Error assigning ticket:", error);
      res.status(500).json({ message: "Failed to assign ticket" });
    }
  });

  app.get('/api/admin/users/admins', isAuthenticated, isAdminOrOperations, async (req: any, res) => {
    try {
      const admins = await storage.getAdminUsers();
      console.log(`[DEBUG] getAdminUsers returned ${admins.length} admin(s):`, admins.map(a => ({ id: a.id, email: a.email, role: a.role })));
      res.json(admins);
    } catch (error) {
      console.error("Error fetching admin users:", error);
      res.status(500).json({ message: "Failed to fetch admin users" });
    }
  });

  app.post('/api/admin/tickets/:id/review', isAuthenticated, isAdminOrOperations, async (req: any, res) => {
    try {
      const userId = req.adminUser.id;
      const ticketId = req.params.id;
      const schema = z.object({
        status: z.enum(['approved', 'rejected']),
        points: z.number().optional(),
        notes: z.string().optional(),
      });

      const data = schema.parse(req.body);
      
      // Get ticket details before update for email notification
      const ticketBefore = await storage.getTicketById(ticketId);
      if (!ticketBefore) {
        return res.status(404).json({ message: "Ticket not found" });
      }
      
      const submittingUser = await storage.getUser(ticketBefore.userId);
      const company = await storage.getCompany(ticketBefore.companyId);
      const reviewer = await storage.getUser(userId);
      
      const ticket = await storage.updateTicketStatus(
        ticketId,
        data.status,
        userId,
        data.notes,
        data.points
      );

      // NOTE: Individual ticket status emails have been replaced with daily digest emails
      // The daily digest is sent at 5pm showing all tickets reviewed that day
      // See /api/admin/send-daily-digest and /api/cron/send-daily-digest endpoints

      // Trigger SharePoint backup asynchronously (don't block response)
      if (submittingUser && company) {
        (async () => {
          try {
            const { sharepointService } = await import('./services/sharepointService');
            const objectStorageService = new ObjectStorageService();
            
            // Get document buffer if available
            let documentBuffer: Buffer | undefined;
            let documentContentType: string | undefined;
            
            if (ticketBefore.documentUrl) {
              try {
                const docData = await objectStorageService.getObjectBuffer(ticketBefore.documentUrl);
                documentBuffer = docData.buffer;
                documentContentType = docData.contentType;
              } catch (docErr) {
                console.error(`Failed to retrieve document for ticket ${ticketId}:`, docErr);
              }
            }
            
            const backupResult = await sharepointService.backupTicket({
              ticketId: ticket.id,
              companyName: company.name,
              customerFirstName: submittingUser.firstName,
              customerLastName: submittingUser.lastName,
              customerEmail: submittingUser.email,
              yardage: ticket.yardage,
              pointsAwarded: ticket.pointsAwarded,
              status: ticket.status,
              submittedAt: ticket.submittedAt,
              reviewedAt: ticket.reviewedAt,
              reviewedBy: reviewer ? `${reviewer.firstName} ${reviewer.lastName}` : null,
              adminNotes: ticket.adminNotes,
              documentUrl: ticketBefore.documentUrl,
              documentBuffer,
              documentContentType,
            });
            
            // Determine if backup is complete:
            // - If ticket had a document, the document must have been uploaded
            // - If ticket had no document, metadata-only backup is sufficient
            const documentRequired = !!ticketBefore.documentUrl;
            const backupComplete = backupResult.success && 
              backupResult.sharepointUrl && 
              (!documentRequired || backupResult.documentUploaded);
            
            if (backupComplete && backupResult.sharepointUrl) {
              // Determine folder path for storage
              const sanitizeName = (name: string) => name.replace(/[<>:"/\\|?*#%]/g, '_').replace(/\s+/g, '_').trim() || 'Unknown';
              const basePath = 'E5 Nano Silica/Rewards Program';
              const folderPath = `${basePath}/${sanitizeName(company.name)}/${sanitizeName(`${submittingUser.firstName}_${submittingUser.lastName}`)}/${sanitizeName(ticket.id)}`;
              
              await storage.updateTicketBackupStatus(
                ticket.id,
                backupResult.sharepointUrl,
                folderPath
              );
              console.log(`SharePoint backup completed for ticket ${ticket.id} (document: ${documentRequired ? 'uploaded' : 'not required'})`);
            } else {
              // Log detailed failure info and record in database for admin review
              const errorDetails = backupResult.error || 
                `Backup incomplete (success: ${backupResult.success}, docUploaded: ${backupResult.documentUploaded}, docRequired: ${documentRequired})`;
              console.error(`SharePoint backup incomplete for ticket ${ticket.id}:`, errorDetails);
              await storage.recordBackupFailure(ticket.id, errorDetails);
            }
          } catch (backupError: any) {
            const errorMsg = backupError.message || 'Unknown backup error';
            console.error(`SharePoint backup error for ticket ${ticketId}:`, errorMsg);
            await storage.recordBackupFailure(ticketId, errorMsg);
            // Don't fail the request - backup is non-critical
          }
        })();
      }

      res.json(ticket);
    } catch (error) {
      console.error("Error reviewing ticket:", error);
      if (error instanceof z.ZodError) {
        return res.status(400).json({ message: "Invalid review data", errors: error.errors });
      }
      res.status(500).json({ message: "Failed to review ticket" });
    }
  });

  // Admin user management routes
  app.get('/api/admin/users', isAuthenticated, isAdminOrOperations, async (req: any, res) => {
    try {
      const users = await storage.getAllUsers();
      res.json(users);
    } catch (error) {
      console.error("Error fetching users:", error);
      res.status(500).json({ message: "Failed to fetch users" });
    }
  });

  app.delete('/api/admin/users/:id', isAuthenticated, isAdmin, async (req: any, res) => {
    try {
      const targetId = req.params.id;
      const actorId = req.adminUser.id;
      
      // Prevent deleting yourself
      if (targetId === actorId) {
        return res.status(400).json({ message: "Cannot delete your own account" });
      }
      
      const targetUser = await storage.getUser(targetId);
      if (!targetUser) {
        return res.status(404).json({ message: "User not found" });
      }

      // Prevent deleting the last admin
      if (targetUser.role === 'admin') {
        const adminCount = await storage.countAdmins();
        if (adminCount <= 1) {
          return res.status(400).json({ message: "Cannot delete the last admin" });
        }
      }

      await storage.hardDeleteUser(targetId);
      
      res.json({ message: "User deleted successfully" });
    } catch (error) {
      console.error("Error deleting user:", error);
      res.status(500).json({ message: "Failed to delete user" });
    }
  });

  app.post('/api/admin/users/:id/restore', isAuthenticated, isAdmin, async (req: any, res) => {
    try {
      const targetId = req.params.id;
      const actorId = req.adminUser.id;
      
      const restoredUser = await storage.restoreUser(targetId);
      await storage.logRoleChange(actorId, targetId, 'restored', 'restore');
      
      res.json(restoredUser);
    } catch (error) {
      console.error("Error restoring user:", error);
      res.status(500).json({ message: "Failed to restore user" });
    }
  });

  app.patch('/api/admin/users/:id/role', isAuthenticated, isAdmin, async (req: any, res) => {
    try {
      const actorId = req.adminUser.id;
      const targetId = req.params.id;
      
      const schema = z.object({
        role: z.enum(['customer', 'operations_admin', 'admin']),
      });

      const data = schema.parse(req.body);
      const targetUser = await storage.getUser(targetId);
      
      if (!targetUser) {
        return res.status(404).json({ message: "User not found" });
      }

      // Prevent demoting the last admin
      if (targetUser.role === 'admin' && data.role === 'customer') {
        const adminCount = await storage.countAdmins();
        if (adminCount <= 1) {
          return res.status(400).json({ message: "Cannot demote the last admin" });
        }
      }

      const updatedUser = await storage.updateUserRole(targetId, data.role);
      
      // Log the role change
      const action = data.role === 'admin' ? 'promoted' : 'demoted';
      await storage.logRoleChange(actorId, targetId, action, 'manual');

      res.json(updatedUser);
    } catch (error) {
      console.error("Error updating user role:", error);
      if (error instanceof z.ZodError) {
        return res.status(400).json({ message: "Invalid role data", errors: error.errors });
      }
      res.status(500).json({ message: "Failed to update user role" });
    }
  });

  app.patch('/api/admin/users/:id/company', isAuthenticated, isAdmin, async (req: any, res) => {
    try {
      const userId = req.params.id;
      
      const schema = z.object({
        companyId: z.string().min(1, "Company ID is required"),
      });

      const data = schema.parse(req.body);
      const updatedUser = await storage.updateUserCompany(userId, data.companyId);
      
      res.json(updatedUser);
    } catch (error: any) {
      console.error("Error updating user company:", error);
      if (error instanceof z.ZodError) {
        return res.status(400).json({ message: "Invalid company data", errors: error.errors });
      }
      if (error.message === "User not found") {
        return res.status(404).json({ message: "User not found" });
      }
      if (error.message === "Company not found") {
        return res.status(404).json({ message: "Company not found" });
      }
      res.status(500).json({ message: "Failed to update user company" });
    }
  });

  // Admin company management routes
  app.get('/api/admin/companies', isAuthenticated, isAdminOrOperations, async (req: any, res) => {
    try {
      const companies = await storage.getAllCompanies();
      res.json(companies);
    } catch (error) {
      console.error("Error fetching companies:", error);
      res.status(500).json({ message: "Failed to fetch companies" });
    }
  });

  app.get('/api/admin/companies/:id/users', isAuthenticated, isAdminOrOperations, async (req: any, res) => {
    try {
      const companyId = req.params.id;
      const users = await storage.getCompanyUsers(companyId);
      res.json(users);
    } catch (error) {
      console.error("Error fetching company users:", error);
      res.status(500).json({ message: "Failed to fetch company users" });
    }
  });

  // Weekly reminder endpoint - sends emails to operations admins with pending tickets
  app.post('/api/admin/send-weekly-reminders', isAuthenticated, isAdmin, async (req: any, res) => {
    try {
      const adminsWithTickets = await storage.getOperationsAdminsWithPendingTickets();
      
      if (adminsWithTickets.length === 0) {
        return res.json({ 
          message: "No operations admins with pending tickets",
          emailsSent: 0 
        });
      }

      // Send reminder emails
      const emailResults = await Promise.allSettled(
        adminsWithTickets.map(async ({ admin, pendingTickets }) => {
          try {
            await sendWeeklyTicketReminderEmail(
              admin.email,
              admin.firstName,
              pendingTickets
            );
            console.log(`Weekly reminder sent to ${admin.email} (${pendingTickets.length} pending tickets)`);
            return { success: true, email: admin.email, ticketCount: pendingTickets.length };
          } catch (error) {
            console.error(`Failed to send reminder to ${admin.email}:`, error);
            return { success: false, email: admin.email, error };
          }
        })
      );

      const successCount = emailResults.filter(r => r.status === 'fulfilled').length;
      
      res.json({
        message: `Weekly reminders sent to ${successCount} of ${adminsWithTickets.length} operations admins`,
        emailsSent: successCount,
        totalAdmins: adminsWithTickets.length,
      });
    } catch (error) {
      console.error("Error sending weekly reminders:", error);
      res.status(500).json({ message: "Failed to send weekly reminders" });
    }
  });

  // Cron endpoint for automated weekly reminders (uses secret token instead of session)
  app.post('/api/cron/send-weekly-reminders', async (req, res) => {
    try {
      const cronSecret = req.headers['x-cron-secret'];
      
      if (!cronSecret || cronSecret !== process.env.CRON_SECRET) {
        console.error('❌ Invalid or missing cron secret');
        return res.status(401).json({ message: "Unauthorized" });
      }

      const adminsWithTickets = await storage.getOperationsAdminsWithPendingTickets();
      
      if (adminsWithTickets.length === 0) {
        console.log('ℹ️ No operations admins with pending tickets');
        return res.json({ 
          message: "No operations admins with pending tickets",
          emailsSent: 0 
        });
      }

      // Send reminder emails
      const emailResults = await Promise.allSettled(
        adminsWithTickets.map(async ({ admin, pendingTickets }) => {
          try {
            await sendWeeklyTicketReminderEmail(
              admin.email,
              admin.firstName,
              pendingTickets
            );
            console.log(`✅ Weekly reminder sent to ${admin.email} (${pendingTickets.length} pending tickets)`);
            return { success: true, email: admin.email, ticketCount: pendingTickets.length };
          } catch (error) {
            console.error(`❌ Failed to send reminder to ${admin.email}:`, error);
            return { success: false, email: admin.email, error };
          }
        })
      );

      const successCount = emailResults.filter(r => r.status === 'fulfilled').length;
      
      console.log(`📧 Weekly reminders: ${successCount}/${adminsWithTickets.length} emails sent`);
      
      res.json({
        message: `Weekly reminders sent to ${successCount} of ${adminsWithTickets.length} operations admins`,
        emailsSent: successCount,
        totalAdmins: adminsWithTickets.length,
      });
    } catch (error) {
      console.error("❌ Error sending weekly reminders:", error);
      res.status(500).json({ message: "Failed to send weekly reminders" });
    }
  });

  // Weekly ticket status digest endpoint - sends digest of tickets reviewed in the past week
  app.post('/api/admin/send-weekly-digest', isAuthenticated, isAdmin, async (req: any, res) => {
    try {
      const { sendWeeklyTicketStatusDigestEmail } = await import('./services/emailService');
      
      const usersWithTickets = await storage.getTicketsReviewedInWeek();
      
      if (usersWithTickets.length === 0) {
        return res.json({ 
          message: "No tickets were reviewed this week",
          emailsSent: 0 
        });
      }

      // Send digest emails to each user
      const emailResults = await Promise.allSettled(
        usersWithTickets.map(async ({ user, company, tickets }) => {
          try {
            const approvedTickets = tickets.filter(t => t.status === 'approved');
            const rejectedTickets = tickets.filter(t => t.status === 'rejected');

            await sendWeeklyTicketStatusDigestEmail(
              user.email,
              user.firstName,
              company.name,
              approvedTickets,
              rejectedTickets
            );
            console.log(`Weekly digest sent to ${user.email} (${approvedTickets.length} approved, ${rejectedTickets.length} rejected)`);
            return { success: true, email: user.email, ticketCount: tickets.length };
          } catch (error) {
            console.error(`Failed to send digest to ${user.email}:`, error);
            return { success: false, email: user.email, error };
          }
        })
      );

      const successCount = emailResults.filter(r => r.status === 'fulfilled').length;
      
      res.json({
        message: `Weekly digests sent to ${successCount} of ${usersWithTickets.length} customers`,
        emailsSent: successCount,
        totalCustomers: usersWithTickets.length,
      });
    } catch (error) {
      console.error("Error sending weekly digests:", error);
      res.status(500).json({ message: "Failed to send weekly digests" });
    }
  });

  // Admin endpoint to manually send monthly updates to all customers
  app.post('/api/admin/send-monthly-updates', isAuthenticated, isAdmin, async (req: any, res) => {
    try {
      const companiesWithStats = await storage.getCompaniesWithMonthlyStats();
      
      if (companiesWithStats.length === 0) {
        return res.json({ 
          message: "No companies found",
          emailsSent: 0,
          totalCompanies: 0
        });
      }

      // Send monthly update emails to all users in each company
      const emailResults = await Promise.allSettled(
        companiesWithStats.flatMap(({ company, users, ticketsThisMonth, yardsThisMonth }) =>
          users.map(async (user) => {
            const tierName = getTierName(company.currentTier);
            await sendMonthlyUpdateEmail(
              user.email,
              company.name,
              company.totalPoints,
              tierName,
              ticketsThisMonth,
              yardsThisMonth
            );
            console.log(`Monthly update sent to ${user.email} (${company.name})`);
          })
        )
      );

      // Count successful sends and collect failures
      const successCount = emailResults.filter(r => r.status === 'fulfilled').length;
      const failures = emailResults.filter(r => r.status === 'rejected');
      
      // Log any failures for debugging
      if (failures.length > 0) {
        console.error(`Failed to send ${failures.length} monthly update email(s):`);
        failures.forEach(r => {
          if (r.status === 'rejected') {
            console.error('-', r.reason);
          }
        });
      }
      
      res.json({
        message: `Monthly updates sent to ${successCount} users across ${companiesWithStats.length} companies`,
        emailsSent: successCount,
        totalCompanies: companiesWithStats.length,
      });
    } catch (error) {
      console.error("Error sending monthly updates:", error);
      res.status(500).json({ message: "Failed to send monthly updates" });
    }
  });

  // Cron endpoint for automated weekly digests (uses secret token instead of session)
  app.post('/api/cron/send-weekly-digest', async (req, res) => {
    try {
      const cronSecret = req.headers['x-cron-secret'];
      
      if (!cronSecret || cronSecret !== process.env.CRON_SECRET) {
        console.error('❌ Invalid or missing cron secret');
        return res.status(401).json({ message: "Unauthorized" });
      }

      const { sendWeeklyTicketStatusDigestEmail } = await import('./services/emailService');
      
      const usersWithTickets = await storage.getTicketsReviewedInWeek();
      
      if (usersWithTickets.length === 0) {
        console.log('ℹ️ No tickets were reviewed this week');
        return res.json({ 
          message: "No tickets were reviewed this week",
          emailsSent: 0 
        });
      }

      // Send digest emails to each user
      const emailResults = await Promise.allSettled(
        usersWithTickets.map(async ({ user, company, tickets }) => {
          try {
            const approvedTickets = tickets.filter(t => t.status === 'approved');
            const rejectedTickets = tickets.filter(t => t.status === 'rejected');

            await sendWeeklyTicketStatusDigestEmail(
              user.email,
              user.firstName,
              company.name,
              approvedTickets,
              rejectedTickets
            );
            console.log(`✅ Weekly digest sent to ${user.email} (${approvedTickets.length} approved, ${rejectedTickets.length} rejected)`);
            return { success: true, email: user.email, ticketCount: tickets.length };
          } catch (error) {
            console.error(`❌ Failed to send digest to ${user.email}:`, error);
            return { success: false, email: user.email, error };
          }
        })
      );

      const successCount = emailResults.filter(r => r.status === 'fulfilled').length;
      
      console.log(`📧 Weekly digests: ${successCount}/${usersWithTickets.length} emails sent`);
      
      res.json({
        message: `Weekly digests sent to ${successCount} of ${usersWithTickets.length} customers`,
        emailsSent: successCount,
        totalCustomers: usersWithTickets.length,
      });
    } catch (error) {
      console.error("❌ Error sending weekly digests:", error);
      res.status(500).json({ message: "Failed to send weekly digests" });
    }
  });

  app.patch('/api/admin/companies/:id', isAuthenticated, isAdmin, async (req: any, res) => {
    try {
      const companyId = req.params.id;
      
      const schema = z.object({
        name: z.string().trim().min(1, "Company name cannot be empty").max(255),
      });

      const data = schema.parse(req.body);
      const updatedCompany = await storage.updateCompanyName(companyId, data.name);
      
      res.json(updatedCompany);
    } catch (error: any) {
      console.error("Error updating company:", error);
      if (error instanceof z.ZodError) {
        return res.status(400).json({ message: "Invalid company data", errors: error.errors });
      }
      if (error.message?.includes("not found")) {
        return res.status(404).json({ message: error.message });
      }
      if (error.message?.includes("already exists")) {
        return res.status(400).json({ message: error.message });
      }
      res.status(500).json({ message: "Failed to update company" });
    }
  });

  app.delete('/api/admin/companies/:id', isAuthenticated, isAdmin, async (req: any, res) => {
    try {
      const companyId = req.params.id;
      await storage.deleteCompany(companyId);
      res.json({ message: "Company deleted successfully" });
    } catch (error: any) {
      console.error("Error deleting company:", error);
      if (error.message?.includes("not found")) {
        return res.status(404).json({ message: error.message });
      }
      if (error.message?.includes("existing users")) {
        return res.status(400).json({ message: error.message });
      }
      res.status(500).json({ message: "Failed to delete company" });
    }
  });

  // Admin invite routes
  app.post('/api/admin/invites', isAuthenticated, isAdmin, async (req: any, res) => {
    try {
      const createdBy = req.adminUser.id;
      
      const schema = z.object({
        expiryHours: z.number().min(1).max(168).default(24),
        intendedEmail: z.string().email().optional(),
        note: z.string().optional(),
      });

      const data = schema.parse(req.body);
      
      const expiresAt = new Date();
      expiresAt.setHours(expiresAt.getHours() + data.expiryHours);

      const invite = await storage.createAdminInvite(
        createdBy,
        expiresAt,
        data.intendedEmail,
        data.note
      );

      res.json(invite);
    } catch (error) {
      console.error("Error creating invite:", error);
      if (error instanceof z.ZodError) {
        return res.status(400).json({ message: "Invalid invite data", errors: error.errors });
      }
      res.status(500).json({ message: "Failed to create invite" });
    }
  });

  app.post('/api/admin/invites/:token/claim', isAuthenticated, async (req: any, res) => {
    try {
      const userId = req.session?.userId;
      const token = req.params.token;
      const user = await storage.getUser(userId);
      
      if (!user) {
        return res.status(404).json({ message: "User not found" });
      }

      const invite = await storage.getInviteByToken(token);
      
      if (!invite) {
        return res.status(404).json({ message: "Invalid invite token" });
      }

      if (invite.status !== 'active') {
        return res.status(400).json({ message: "Invite has already been used or revoked" });
      }

      if (new Date() > invite.expiresAt) {
        return res.status(400).json({ message: "Invite has expired" });
      }

      if (invite.intendedEmail && invite.intendedEmail !== user.email) {
        return res.status(403).json({ message: "This invite is for a different email address" });
      }

      await storage.claimInvite(token, userId);
      await storage.updateUserRole(userId, 'admin');
      
      const creator = await storage.getUser(invite.createdBy);
      await storage.logRoleChange(
        invite.createdBy, 
        userId, 
        'promoted', 
        'invite',
        `Invited by ${creator?.email || 'unknown'}`
      );

      const updatedUser = await storage.getUser(userId);
      res.json(updatedUser);
    } catch (error) {
      console.error("Error claiming invite:", error);
      res.status(500).json({ message: "Failed to claim invite" });
    }
  });

  app.post('/api/admin/invites/:id/revoke', isAuthenticated, isAdmin, async (req: any, res) => {
    try {
      const inviteId = req.params.id;
      await storage.revokeInvite(inviteId);
      res.json({ message: "Invite revoked successfully" });
    } catch (error) {
      console.error("Error revoking invite:", error);
      res.status(500).json({ message: "Failed to revoke invite" });
    }
  });

  // Rewards routes (customer-facing)
  app.get('/api/rewards', async (req: any, res) => {
    try {
      const rewards = await storage.getActiveRewards();
      res.json(rewards);
    } catch (error) {
      console.error("Error fetching rewards:", error);
      res.status(500).json({ message: "Failed to fetch rewards" });
    }
  });

  app.get('/api/rewards/tier/:tierLevel', async (req: any, res) => {
    try {
      const tierLevel = parseInt(req.params.tierLevel);
      const rewards = await storage.getRewardsForTier(tierLevel);
      res.json(rewards);
    } catch (error) {
      console.error("Error fetching tier rewards:", error);
      res.status(500).json({ message: "Failed to fetch tier rewards" });
    }
  });

  // Redemption routes (customer-facing)
  app.post('/api/redemptions', isAuthenticated, async (req: any, res) => {
    try {
      const userId = req.session.userId;
      const user = await storage.getUser(userId);
      
      if (!user) {
        return res.status(404).json({ message: "User not found" });
      }

      // Fetch company data for validation
      const company = await storage.getCompany(user.companyId);
      if (!company) {
        return res.status(404).json({ message: "Company not found" });
      }

      const data = insertRedemptionSchema.parse(req.body);
      
      // Server-side validation: fetch reward from database
      const reward = await storage.getReward(data.rewardId);

      if (!reward) {
        return res.status(404).json({ message: "Reward not found" });
      }

      if (!reward.isActive) {
        return res.status(400).json({ message: "This reward is no longer available" });
      }

      // Server-side validation: verify tier requirement (use company tier)
      if (company.currentTier < reward.tierRequired) {
        return res.status(400).json({ 
          message: `Your company needs to reach Level ${reward.tierRequired} to redeem this reward` 
        });
      }

      // Server-side validation: verify sufficient points (use company points)
      // Note: Points are not deducted until admin approval, but we check availability
      if (company.totalPoints < reward.pointsCost) {
        return res.status(400).json({ 
          message: `Insufficient points. Your company needs ${reward.pointsCost} Yards but has ${company.totalPoints}` 
        });
      }

      // Check for duplicate pending requests for the same reward by this company
      const companyRedemptions = await storage.getCompanyRedemptions(user.companyId);
      const hasPendingForSameReward = companyRedemptions.some(
        r => r.rewardId === data.rewardId && r.status === 'pending'
      );
      
      if (hasPendingForSameReward) {
        return res.status(400).json({ 
          message: "Your company already has a pending request for this reward" 
        });
      }

      // Create redemption request with server-validated pointsCost
      const redemption = await storage.createRedemption(userId, user.companyId, {
        rewardId: data.rewardId,
        shippingAddress: data.shippingAddress,
        pointsSpent: reward.pointsCost, // Use server-fetched value, not client-supplied
      });

      res.json(redemption);
    } catch (error: any) {
      console.error("Error creating redemption:", error);
      if (error.name === 'ZodError') {
        return res.status(400).json({ message: "Invalid redemption data", errors: error.errors });
      }
      res.status(500).json({ message: "Failed to create redemption" });
    }
  });

  app.get('/api/redemptions', isAuthenticated, async (req: any, res) => {
    try {
      const userId = req.session.userId;
      const user = await storage.getUser(userId);
      
      if (!user) {
        return res.status(404).json({ message: "User not found" });
      }
      
      // Fetch all redemptions for the user's company
      const redemptions = await storage.getCompanyRedemptions(user.companyId);
      res.json(redemptions);
    } catch (error) {
      console.error("Error fetching redemptions:", error);
      res.status(500).json({ message: "Failed to fetch redemptions" });
    }
  });

  // Admin rewards management routes
  app.get('/api/admin/rewards', isAuthenticated, isAdmin, async (req: any, res) => {
    try {
      const rewards = await storage.getAllRewards();
      res.json(rewards);
    } catch (error) {
      console.error("Error fetching all rewards:", error);
      res.status(500).json({ message: "Failed to fetch rewards" });
    }
  });

  app.post('/api/admin/rewards', isAuthenticated, isAdmin, async (req: any, res) => {
    try {
      const data = insertRewardSchema.parse(req.body);
      const reward = await storage.createReward(data);
      res.json(reward);
    } catch (error: any) {
      console.error("Error creating reward:", error);
      if (error.name === 'ZodError') {
        return res.status(400).json({ message: "Invalid reward data", errors: error.errors });
      }
      res.status(500).json({ message: "Failed to create reward" });
    }
  });

  app.patch('/api/admin/rewards/:id', isAuthenticated, isAdmin, async (req: any, res) => {
    try {
      const rewardId = req.params.id;
      
      if (req.body.imageUrl === "") {
        req.body.imageUrl = null;
      }
      if (req.body.productUrl === "") {
        req.body.productUrl = null;
      }
      
      const data = insertRewardSchema.partial().parse(req.body);
      
      const existingReward = await storage.getReward(rewardId);
      if (!existingReward) {
        return res.status(404).json({ message: "Reward not found" });
      }
      
      if (data.imageUrl && typeof data.imageUrl === 'string' && data.imageUrl.trim() !== '') {
        if (existingReward.imageUrl && existingReward.imageUrl.trim() !== '' && existingReward.imageUrl !== data.imageUrl) {
          try {
            const objectStorageService = new ObjectStorageService();
            await objectStorageService.deleteObjectEntity(existingReward.imageUrl);
            console.log(`Deleted old reward image: ${existingReward.imageUrl}`);
          } catch (error) {
            if (error instanceof ObjectNotFoundError) {
              console.log("Old image not found in storage, continuing");
            } else {
              const errorMessage = error instanceof Error ? error.message : "Unknown error";
              console.error("Error deleting old reward image from storage:", error);
              return res.status(500).json({ 
                message: "Failed to delete old image from storage. Please try again.",
                details: errorMessage 
              });
            }
          }
        }
      }
      
      const reward = await storage.updateReward(rewardId, data);
      res.json(reward);
    } catch (error: any) {
      console.error("Error updating reward:", error);
      if (error.name === 'ZodError') {
        return res.status(400).json({ message: "Invalid reward data", errors: error.errors });
      }
      res.status(500).json({ message: "Failed to update reward" });
    }
  });

  app.delete('/api/admin/rewards/:id/image', isAuthenticated, isAdmin, async (req: any, res) => {
    try {
      const rewardId = req.params.id;
      
      const reward = await storage.getReward(rewardId);
      if (!reward) {
        return res.status(404).json({ message: "Reward not found" });
      }

      if (reward.imageUrl && reward.imageUrl.trim() !== '') {
        try {
          const objectStorageService = new ObjectStorageService();
          await objectStorageService.deleteObjectEntity(reward.imageUrl);
          console.log(`Deleted reward image: ${reward.imageUrl}`);
        } catch (error) {
          if (error instanceof ObjectNotFoundError) {
            console.log("Image not found in storage, continuing with database update");
          } else {
            const errorMessage = error instanceof Error ? error.message : "Unknown error";
            console.error("Error deleting reward image from storage:", error);
            return res.status(500).json({ 
              message: "Failed to delete image from storage. Please try again or contact support.",
              details: errorMessage 
            });
          }
        }
      }

      const updatedReward = await storage.updateReward(rewardId, { imageUrl: null });
      res.json(updatedReward);
    } catch (error) {
      const errorMessage = error instanceof Error ? error.message : "Unknown error";
      console.error("Error deleting reward image:", error);
      res.status(500).json({ message: "Failed to delete reward image", details: errorMessage });
    }
  });

  app.delete('/api/admin/rewards/:id', isAuthenticated, isAdmin, async (req: any, res) => {
    try {
      const rewardId = req.params.id;
      
      const reward = await storage.getReward(rewardId);
      if (!reward) {
        return res.status(404).json({ message: "Reward not found" });
      }

      if (reward.imageUrl) {
        try {
          const objectStorageService = new ObjectStorageService();
          await objectStorageService.deleteObjectEntity(reward.imageUrl);
        } catch (error) {
          console.error("Error deleting reward image from storage:", error);
        }
      }

      await storage.deleteReward(rewardId);
      res.json({ message: "Reward deleted successfully" });
    } catch (error) {
      console.error("Error deleting reward:", error);
      res.status(500).json({ message: "Failed to delete reward" });
    }
  });

  // Admin redemption management routes (OAs can view and process redemptions)
  app.get('/api/admin/redemptions', isAuthenticated, isAdminOrOperations, async (req: any, res) => {
    try {
      const redemptions = await storage.getAllRedemptions();
      res.json(redemptions);
    } catch (error) {
      console.error("Error fetching redemptions:", error);
      res.status(500).json({ message: "Failed to fetch redemptions" });
    }
  });

  // OAs can approve/reject redemptions (but cannot edit rewards catalog)
  app.post('/api/admin/redemptions/:id/review', isAuthenticated, isAdminOrOperations, async (req: any, res) => {
    try {
      const redemptionId = req.params.id;
      const adminUserId = req.session.userId;
      const { status, adminNotes } = req.body;

      if (!['approved', 'rejected', 'fulfilled'].includes(status)) {
        return res.status(400).json({ message: "Invalid status" });
      }

      // Get redemption details before update for email
      const existingRedemption = await storage.getRedemption(redemptionId);
      
      const redemption = await storage.updateRedemptionStatus(
        redemptionId,
        status,
        adminUserId,
        adminNotes
      );

      // Send approval email if status is approved
      if (status === 'approved' && existingRedemption) {
        try {
          const user = await storage.getUser(existingRedemption.userId);
          const reward = await storage.getReward(existingRedemption.rewardId);
          
          if (user && reward) {
            const userName = `${user.firstName || ''} ${user.lastName || ''}`.trim() || 'Valued Customer';
            await sendRedemptionApprovalEmail(
              user.email,
              userName,
              reward.name,
              existingRedemption.pointsSpent,
              adminNotes
            );
          }
        } catch (emailError) {
          console.error("Error sending redemption approval email:", emailError);
          // Don't fail the request if email fails
        }
      }

      res.json(redemption);
    } catch (error: any) {
      console.error("Error reviewing redemption:", error);
      res.status(500).json({ message: error.message || "Failed to review redemption" });
    }
  });

  // Mark redemption as shipped with tracking info
  app.post('/api/admin/redemptions/:id/ship', isAuthenticated, isAdminOrOperations, async (req: any, res) => {
    try {
      const redemptionId = req.params.id;
      const adminUserId = req.session.userId;
      const { trackingNumber, carrier, shippingNotes } = req.body;

      if (!trackingNumber || !carrier) {
        return res.status(400).json({ message: "Tracking number and carrier are required" });
      }

      const validCarriers = ['usps', 'ups', 'fedex', 'dhl', 'other'];
      if (!validCarriers.includes(carrier)) {
        return res.status(400).json({ message: "Invalid carrier" });
      }

      // Get redemption details before update for email
      const existingRedemption = await storage.getRedemption(redemptionId);

      const redemption = await storage.markRedemptionAsShipped(
        redemptionId,
        adminUserId,
        trackingNumber,
        carrier,
        shippingNotes
      );

      // Send shipping notification email
      if (existingRedemption) {
        try {
          const user = await storage.getUser(existingRedemption.userId);
          const reward = await storage.getReward(existingRedemption.rewardId);
          
          if (user && reward) {
            const userName = `${user.firstName || ''} ${user.lastName || ''}`.trim() || 'Valued Customer';
            await sendRedemptionShippedEmail(
              user.email,
              userName,
              reward.name,
              trackingNumber,
              carrier,
              shippingNotes
            );
          }
        } catch (emailError) {
          console.error("Error sending redemption shipped email:", emailError);
          // Don't fail the request if email fails
        }
      }

      res.json(redemption);
    } catch (error: any) {
      console.error("Error marking redemption as shipped:", error);
      res.status(500).json({ message: error.message || "Failed to mark as shipped" });
    }
  });

  // Retention cleanup - delete tickets older than 60 days that have been backed up
  app.post('/api/admin/retention/cleanup', isAuthenticated, isAdmin, async (req: any, res) => {
    try {
      const daysOld = req.body.daysOld || 60;
      const dryRun = req.body.dryRun !== false; // Default to dry run for safety
      
      const ticketsToDelete = await storage.getTicketsForRetention(daysOld);
      
      if (dryRun) {
        return res.json({
          dryRun: true,
          ticketsFound: ticketsToDelete.length,
          tickets: ticketsToDelete.map(t => ({
            id: t.id,
            companyName: t.company.name,
            customerName: `${t.user.firstName} ${t.user.lastName}`,
            submittedAt: t.submittedAt,
            status: t.status,
            sharepointUrl: t.sharepointUrl,
          })),
          message: `Found ${ticketsToDelete.length} ticket(s) eligible for cleanup. Set dryRun: false to delete.`
        });
      }
      
      const objectStorageService = new ObjectStorageService();
      const deleted: string[] = [];
      const errors: { id: string; error: string }[] = [];
      
      for (const ticket of ticketsToDelete) {
        try {
          // Delete ticket and document atomically (Object Storage first, then DB)
          await storage.deleteTicketAndDocument(ticket.id, objectStorageService);
          deleted.push(ticket.id);
        } catch (err: any) {
          errors.push({ id: ticket.id, error: err.message || 'Unknown error' });
        }
      }
      
      res.json({
        dryRun: false,
        ticketsDeleted: deleted.length,
        ticketsWithErrors: errors.length,
        deletedIds: deleted,
        errors,
        message: `Successfully deleted ${deleted.length} ticket(s), ${errors.length} error(s)`
      });
    } catch (error) {
      console.error("Error running retention cleanup:", error);
      res.status(500).json({ message: "Failed to run retention cleanup" });
    }
  });

  // Get retention status - shows tickets eligible for cleanup
  app.get('/api/admin/retention/status', isAuthenticated, isAdmin, async (req: any, res) => {
    try {
      const daysOld = parseInt(req.query.daysOld as string) || 60;
      const ticketsToDelete = await storage.getTicketsForRetention(daysOld);
      
      res.json({
        daysOld,
        eligibleCount: ticketsToDelete.length,
        tickets: ticketsToDelete.map(t => ({
          id: t.id,
          companyName: t.company.name,
          customerName: `${t.user.firstName} ${t.user.lastName}`,
          submittedAt: t.submittedAt,
          backedUpAt: t.backedUpAt,
          status: t.status,
          sharepointUrl: t.sharepointUrl,
        }))
      });
    } catch (error) {
      console.error("Error fetching retention status:", error);
      res.status(500).json({ message: "Failed to fetch retention status" });
    }
  });

  // Get tickets with backup issues (admin only)
  app.get('/api/admin/backup/status', isAuthenticated, isAdmin, async (req: any, res) => {
    try {
      const ticketsWithIssues = await storage.getTicketsWithBackupIssues();
      
      res.json({
        count: ticketsWithIssues.length,
        tickets: ticketsWithIssues.map(t => ({
          id: t.id,
          companyName: t.company.name,
          customerName: `${t.user.firstName} ${t.user.lastName}`,
          customerEmail: t.user.email,
          status: t.status,
          yardage: t.yardage,
          submittedAt: t.submittedAt,
          reviewedAt: t.reviewedAt,
          documentUrl: t.documentUrl,
          backupError: t.backupError,
          backupAttempts: t.backupAttempts,
          lastBackupAttempt: t.lastBackupAttempt,
        }))
      });
    } catch (error) {
      console.error("Error fetching backup status:", error);
      res.status(500).json({ message: "Failed to fetch backup status" });
    }
  });

  // Retry backup for a single ticket (admin only)
  app.post('/api/admin/backup/retry/:ticketId', isAuthenticated, isAdmin, async (req: any, res) => {
    try {
      const { ticketId } = req.params;
      
      const ticket = await storage.getTicketById(ticketId);
      if (!ticket) {
        return res.status(404).json({ message: "Ticket not found" });
      }
      
      if (!['approved', 'rejected'].includes(ticket.status)) {
        return res.status(400).json({ message: "Only reviewed tickets can be backed up" });
      }
      
      if (ticket.backedUpAt) {
        return res.status(400).json({ message: "Ticket is already backed up" });
      }
      
      // Get user and company info
      const submittingUser = await storage.getUser(ticket.userId);
      const company = await storage.getCompany(ticket.companyId);
      const reviewer = ticket.reviewedBy ? await storage.getUser(ticket.reviewedBy) : null;
      
      if (!submittingUser || !company) {
        return res.status(400).json({ message: "Could not find ticket user or company" });
      }
      
      // Try to get document
      let documentBuffer: Buffer | undefined;
      let documentContentType: string | undefined;
      
      if (ticket.documentUrl) {
        try {
          const objectStorageService = new ObjectStorageService();
          const docData = await objectStorageService.getObjectBuffer(ticket.documentUrl);
          documentBuffer = docData.buffer;
          documentContentType = docData.contentType;
        } catch (docErr: any) {
          const errorMsg = `Document retrieval failed: ${docErr.message || 'Unknown error'}`;
          await storage.recordBackupFailure(ticketId, errorMsg);
          return res.status(400).json({ 
            success: false,
            message: errorMsg,
            error: docErr.message
          });
        }
      }
      
      // Perform backup
      const { sharepointService } = await import('./services/sharepointService');
      
      const backupResult = await sharepointService.backupTicket({
        ticketId: ticket.id,
        companyName: company.name,
        customerFirstName: submittingUser.firstName,
        customerLastName: submittingUser.lastName,
        customerEmail: submittingUser.email,
        yardage: ticket.yardage,
        pointsAwarded: ticket.pointsAwarded,
        status: ticket.status,
        submittedAt: ticket.submittedAt,
        reviewedAt: ticket.reviewedAt,
        reviewedBy: reviewer ? `${reviewer.firstName} ${reviewer.lastName}` : null,
        adminNotes: ticket.adminNotes,
        documentUrl: ticket.documentUrl,
        documentBuffer,
        documentContentType,
      });
      
      const documentRequired = !!ticket.documentUrl;
      const backupComplete = backupResult.success && 
        backupResult.sharepointUrl && 
        (!documentRequired || backupResult.documentUploaded);
      
      if (backupComplete && backupResult.sharepointUrl) {
        const sanitizeName = (name: string) => name.replace(/[<>:"/\\|?*#%]/g, '_').replace(/\s+/g, '_').trim() || 'Unknown';
        const basePath = 'E5 Nano Silica/Rewards Program';
        const folderPath = `${basePath}/${sanitizeName(company.name)}/${sanitizeName(`${submittingUser.firstName}_${submittingUser.lastName}`)}/${sanitizeName(ticket.id)}`;
        
        await storage.updateTicketBackupStatus(ticket.id, backupResult.sharepointUrl, folderPath);
        
        res.json({ 
          success: true, 
          message: "Backup completed successfully",
          sharepointUrl: backupResult.sharepointUrl
        });
      } else {
        const errorMsg = backupResult.error || 'Backup incomplete - unknown reason';
        await storage.recordBackupFailure(ticketId, errorMsg);
        res.json({ 
          success: false, 
          message: "Backup failed",
          error: errorMsg
        });
      }
    } catch (error: any) {
      console.error("Error retrying backup:", error);
      await storage.recordBackupFailure(req.params.ticketId, error.message || 'Unknown error');
      res.status(500).json({ message: "Failed to retry backup", error: error.message });
    }
  });

  // Retry backup for all failed tickets (admin only)
  app.post('/api/admin/backup/retry-all', isAuthenticated, isAdmin, async (req: any, res) => {
    try {
      const ticketsWithIssues = await storage.getTicketsWithBackupIssues();
      
      if (ticketsWithIssues.length === 0) {
        return res.json({ message: "No tickets need backup", succeeded: 0, failed: 0 });
      }
      
      const { sharepointService } = await import('./services/sharepointService');
      const objectStorageService = new ObjectStorageService();
      
      const results = {
        succeeded: [] as string[],
        failed: [] as { id: string; error: string }[]
      };
      
      for (const ticket of ticketsWithIssues) {
        try {
          // Get reviewer info
          const reviewer = ticket.reviewedBy ? await storage.getUser(ticket.reviewedBy) : null;
          
          // Try to get document
          let documentBuffer: Buffer | undefined;
          let documentContentType: string | undefined;
          
          if (ticket.documentUrl) {
            try {
              const docData = await objectStorageService.getObjectBuffer(ticket.documentUrl);
              documentBuffer = docData.buffer;
              documentContentType = docData.contentType;
            } catch (docErr: any) {
              const errorMsg = `Document retrieval failed: ${docErr.message || 'Unknown error'}`;
              await storage.recordBackupFailure(ticket.id, errorMsg);
              results.failed.push({ id: ticket.id, error: errorMsg });
              continue;
            }
          }
          
          const backupResult = await sharepointService.backupTicket({
            ticketId: ticket.id,
            companyName: ticket.company.name,
            customerFirstName: ticket.user.firstName,
            customerLastName: ticket.user.lastName,
            customerEmail: ticket.user.email,
            yardage: ticket.yardage,
            pointsAwarded: ticket.pointsAwarded,
            status: ticket.status,
            submittedAt: ticket.submittedAt,
            reviewedAt: ticket.reviewedAt,
            reviewedBy: reviewer ? `${reviewer.firstName} ${reviewer.lastName}` : null,
            adminNotes: ticket.adminNotes,
            documentUrl: ticket.documentUrl,
            documentBuffer,
            documentContentType,
          });
          
          const documentRequired = !!ticket.documentUrl;
          const backupComplete = backupResult.success && 
            backupResult.sharepointUrl && 
            (!documentRequired || backupResult.documentUploaded);
          
          if (backupComplete && backupResult.sharepointUrl) {
            const sanitizeName = (name: string) => name.replace(/[<>:"/\\|?*#%]/g, '_').replace(/\s+/g, '_').trim() || 'Unknown';
            const basePath = 'E5 Nano Silica/Rewards Program';
            const folderPath = `${basePath}/${sanitizeName(ticket.company.name)}/${sanitizeName(`${ticket.user.firstName}_${ticket.user.lastName}`)}/${sanitizeName(ticket.id)}`;
            
            await storage.updateTicketBackupStatus(ticket.id, backupResult.sharepointUrl, folderPath);
            results.succeeded.push(ticket.id);
          } else {
            const errorMsg = backupResult.error || 'Backup incomplete';
            await storage.recordBackupFailure(ticket.id, errorMsg);
            results.failed.push({ id: ticket.id, error: errorMsg });
          }
        } catch (err: any) {
          await storage.recordBackupFailure(ticket.id, err.message || 'Unknown error');
          results.failed.push({ id: ticket.id, error: err.message || 'Unknown error' });
        }
      }
      
      res.json({
        message: `Backup retry completed: ${results.succeeded.length} succeeded, ${results.failed.length} failed`,
        succeeded: results.succeeded.length,
        failed: results.failed.length,
        failedDetails: results.failed
      });
    } catch (error: any) {
      console.error("Error retrying all backups:", error);
      res.status(500).json({ message: "Failed to retry backups", error: error.message });
    }
  });

  // Cron endpoint for automated retention cleanup
  app.post('/api/cron/retention-cleanup', async (req, res) => {
    try {
      const cronSecret = req.headers['x-cron-secret'];
      
      if (!cronSecret || cronSecret !== process.env.CRON_SECRET) {
        console.error('Invalid or missing cron secret');
        return res.status(401).json({ error: 'Unauthorized' });
      }
      
      const daysOld = 60;
      const ticketsToDelete = await storage.getTicketsForRetention(daysOld);
      
      if (ticketsToDelete.length === 0) {
        console.log('No tickets eligible for retention cleanup');
        return res.json({ message: 'No tickets eligible for cleanup', ticketsDeleted: 0 });
      }
      
      const objectStorageService = new ObjectStorageService();
      const deleted: string[] = [];
      const errors: { id: string; error: string }[] = [];
      
      for (const ticket of ticketsToDelete) {
        try {
          // Delete ticket and document atomically (Object Storage first, then DB)
          await storage.deleteTicketAndDocument(ticket.id, objectStorageService);
          deleted.push(ticket.id);
        } catch (err: any) {
          errors.push({ id: ticket.id, error: err.message || 'Unknown error' });
        }
      }
      
      console.log(`Retention cleanup completed: ${deleted.length} deleted, ${errors.length} errors`);
      
      res.json({
        ticketsDeleted: deleted.length,
        ticketsWithErrors: errors.length,
        deletedIds: deleted,
        errors: errors.length > 0 ? errors : undefined,
        message: `Retention cleanup completed: ${deleted.length} ticket(s) deleted`
      });
    } catch (error) {
      console.error('Retention cleanup cron error:', error);
      res.status(500).json({ error: 'Internal server error' });
    }
  });

  // Scheduler heartbeat endpoint - external cron services call this to keep app awake
  // The internal scheduler handles when tasks should actually run
  app.post('/api/cron/heartbeat', async (req, res) => {
    try {
      const cronSecret = req.headers['x-cron-secret'];
      
      if (!cronSecret || cronSecret !== process.env.CRON_SECRET) {
        console.error('Invalid or missing cron secret for heartbeat');
        return res.status(401).json({ error: 'Unauthorized' });
      }
      
      // Import scheduler dynamically to avoid circular dependencies
      const { scheduler } = await import('./services/schedulerService');
      
      // Run heartbeat - scheduler will check if any tasks are due
      const result = await scheduler.heartbeat();
      
      console.log(`Scheduler heartbeat: ${result.tasksRun.length} tasks executed`);
      
      res.json({
        message: 'Heartbeat processed',
        tasksRun: result.tasksRun,
        results: result.results,
        timestamp: new Date().toISOString()
      });
    } catch (error) {
      console.error('Scheduler heartbeat error:', error);
      res.status(500).json({ error: 'Internal server error' });
    }
  });

  // Get scheduler status
  app.get('/api/cron/status', isAdmin, async (req, res) => {
    try {
      const { scheduler } = await import('./services/schedulerService');
      const status = scheduler.getStatus();
      res.json(status);
    } catch (error) {
      console.error('Scheduler status error:', error);
      res.status(500).json({ error: 'Internal server error' });
    }
  });

  // Backup request endpoint - sends email to admins with backup request details
  app.post('/api/admin/backup-request', isAuthenticated, isAdmin, async (req: any, res) => {
    try {
      const schema = z.object({
        requesterName: z.string().min(1, "Requester name is required"),
        requesterEmail: z.string().email("Valid email is required"),
        customerName: z.string().min(1, "Customer name is required"),
        companyName: z.string().min(1, "Company name is required"),
      });

      const data = schema.parse(req.body);
      
      // Get all admin emails
      const admins = await storage.getAdminUsers();
      const adminEmails = admins
        .filter(admin => admin.role === 'admin')
        .map(admin => admin.email);
      
      if (adminEmails.length === 0) {
        return res.status(400).json({ message: "No admin emails found to send notification" });
      }
      
      // Send backup request email to all admins
      await sendBackupRequestEmail(adminEmails, {
        requesterName: data.requesterName,
        requesterEmail: data.requesterEmail,
        customerName: data.customerName,
        companyName: data.companyName,
      });
      
      console.log(`Backup request email sent to ${adminEmails.length} admin(s) for customer ${data.customerName}`);
      
      res.json({ 
        message: "Backup request submitted successfully",
        emailsSent: adminEmails.length
      });
    } catch (error) {
      if (error instanceof z.ZodError) {
        return res.status(400).json({ message: error.errors[0].message });
      }
      console.error("Error submitting backup request:", error);
      res.status(500).json({ message: "Failed to submit backup request" });
    }
  });

  const httpServer = createServer(app);
  return httpServer;
}
