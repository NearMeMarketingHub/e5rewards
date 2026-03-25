// Internal Scheduler Service
// Manages scheduled tasks and runs them when due
// External service just needs to ping /api/cron/heartbeat to keep the app awake

import { storage } from '../storage';
import { ObjectStorageService } from '../objectStorage';

interface ScheduledTask {
  name: string;
  schedule: {
    type: 'daily' | 'weekly' | 'hourly' | 'monthly';
    hour?: number; // 0-23 for daily/weekly/monthly
    dayOfWeek?: number; // 0-6 (Sunday-Saturday) for weekly
    dayOfMonth?: number; // 1-28 for monthly
    minute?: number; // 0-59
  };
  lastRun: Date | null;
  run: () => Promise<{ success: boolean; message: string }>;
}

class SchedulerService {
  private tasks: Map<string, ScheduledTask> = new Map();
  private lastHeartbeat: Date | null = null;

  constructor() {
    this.registerDefaultTasks();
  }

  private registerDefaultTasks() {
    // Daily retention cleanup at 2 AM
    this.registerTask({
      name: 'retention-cleanup',
      schedule: { type: 'daily', hour: 2, minute: 0 },
      lastRun: null,
      run: async () => {
        const daysOld = 60;
        const ticketsToDelete = await storage.getTicketsForRetention(daysOld);
        
        if (ticketsToDelete.length === 0) {
          return { success: true, message: 'No tickets eligible for cleanup' };
        }

        const objectStorageService = new ObjectStorageService();
        let deletedCount = 0;
        const errors: string[] = [];

        for (const ticket of ticketsToDelete) {
          try {
            await storage.deleteTicketAndDocument(ticket.id, objectStorageService);
            deletedCount++;
          } catch (error: any) {
            errors.push(`${ticket.id}: ${error.message}`);
          }
        }

        return {
          success: errors.length === 0,
          message: `Deleted ${deletedCount} tickets. ${errors.length > 0 ? `Errors: ${errors.join(', ')}` : ''}`
        };
      }
    });

    // Weekly reminder to operations admins - Monday at 9 AM
    this.registerTask({
      name: 'weekly-ops-reminder',
      schedule: { type: 'weekly', dayOfWeek: 1, hour: 9, minute: 0 },
      lastRun: null,
      run: async () => {
        try {
          // Get operations admins with pending tickets
          const adminsWithPending = await storage.getOperationsAdminsWithPendingTickets();
          
          const { sendWeeklyTicketReminderEmail } = await import('./emailService');
          
          let sent = 0;
          for (const item of adminsWithPending) {
            if (item.pendingTickets.length > 0) {
              await sendWeeklyTicketReminderEmail(
                item.admin.email,
                item.admin.firstName,
                item.pendingTickets
              );
              sent++;
            }
          }
          
          return { success: true, message: `Sent reminders to ${sent} admins` };
        } catch (error: any) {
          return { success: false, message: error.message };
        }
      }
    });

    // Weekly ticket digest - Friday at 10 AM
    this.registerTask({
      name: 'weekly-ticket-digest',
      schedule: { type: 'weekly', dayOfWeek: 5, hour: 10, minute: 0 },
      lastRun: null,
      run: async () => {
        try {
          const { sendWeeklyDigestEmail } = await import('./emailService');
          
          // Get weekly reviewed tickets from storage (grouped by user)
          const weeklyReviewed = await storage.getTicketsReviewedInWeek();
          
          // Flatten all tickets and count stats
          let totalSubmitted = 0;
          let approved = 0;
          let rejected = 0;
          let totalYardage = 0;
          
          for (const userGroup of weeklyReviewed) {
            for (const ticket of userGroup.tickets) {
              totalSubmitted++;
              if (ticket.status === 'approved') {
                approved++;
                totalYardage += ticket.yardage || 0;
              } else if (ticket.status === 'rejected') {
                rejected++;
              }
            }
          }
          
          // Get operations admins (they receive digests)
          const adminsWithPending = await storage.getOperationsAdminsWithPendingTickets();
          let sent = 0;
          
          for (const item of adminsWithPending) {
            await sendWeeklyDigestEmail(
              item.admin.email,
              item.admin.firstName,
              {
                totalSubmitted,
                approved,
                rejected,
                pending: item.pendingTickets.length,
                totalYardage
              }
            );
            sent++;
          }
          
          return { success: true, message: `Sent digest to ${sent} admins` };
        } catch (error: any) {
          return { success: false, message: error.message };
        }
      }
    });

    // Monthly company update - 1st of each month at 10 AM
    this.registerTask({
      name: 'monthly-company-update',
      schedule: { type: 'monthly', dayOfMonth: 1, hour: 10, minute: 0 },
      lastRun: null,
      run: async () => {
        try {
          const { sendMonthlyCompanyUpdateEmail } = await import('./emailService');
          
          // Get all companies with their stats
          const companies = await storage.getAllCompanies();
          let sent = 0;
          
          for (const company of companies) {
            // Get users for this company
            const companyUsers = await storage.getCompanyUsers(company.id);
            
            if (companyUsers.length > 0) {
              // Get the primary contact (first user)
              const primaryContact = companyUsers[0];
              
              await sendMonthlyCompanyUpdateEmail(
                primaryContact.email,
                primaryContact.firstName,
                {
                  companyName: company.name,
                  currentPoints: company.totalPoints,
                  tierLevel: company.currentTier,
                  employeeCount: company.userCount
                }
              );
              sent++;
            }
          }
          
          return { success: true, message: `Sent updates to ${sent} companies` };
        } catch (error: any) {
          return { success: false, message: error.message };
        }
      }
    });
  }

  registerTask(task: ScheduledTask) {
    this.tasks.set(task.name, task);
    console.log(`Scheduler: Registered task "${task.name}"`);
  }

  private shouldRunTask(task: ScheduledTask, now: Date): boolean {
    const { schedule, lastRun } = task;
    
    // If never run, check if we're past the scheduled time today
    if (!lastRun) {
      return this.isScheduledTime(schedule, now);
    }

    // Check if enough time has passed since last run
    const hoursSinceLastRun = (now.getTime() - lastRun.getTime()) / (1000 * 60 * 60);
    
    switch (schedule.type) {
      case 'hourly':
        return hoursSinceLastRun >= 1 && this.isScheduledTime(schedule, now);
      case 'daily':
        return hoursSinceLastRun >= 20 && this.isScheduledTime(schedule, now); // 20 hours buffer
      case 'weekly':
        return hoursSinceLastRun >= 144 && this.isScheduledTime(schedule, now); // 6 days buffer
      case 'monthly':
        return hoursSinceLastRun >= 672 && this.isScheduledTime(schedule, now); // 28 days buffer
      default:
        return false;
    }
  }

  private isScheduledTime(schedule: ScheduledTask['schedule'], now: Date): boolean {
    const currentHour = now.getHours();
    const currentDay = now.getDay();
    const currentDate = now.getDate();

    // Check hour (allow 1 hour window)
    if (schedule.hour !== undefined) {
      if (currentHour < schedule.hour || currentHour > schedule.hour + 1) {
        return false;
      }
    }

    // Check day of week for weekly tasks
    if (schedule.type === 'weekly' && schedule.dayOfWeek !== undefined) {
      if (currentDay !== schedule.dayOfWeek) {
        return false;
      }
    }

    // Check day of month for monthly tasks
    if (schedule.type === 'monthly' && schedule.dayOfMonth !== undefined) {
      if (currentDate !== schedule.dayOfMonth) {
        return false;
      }
    }

    return true;
  }

  async heartbeat(): Promise<{ tasksRun: string[]; results: Record<string, { success: boolean; message: string }> }> {
    const now = new Date();
    this.lastHeartbeat = now;
    
    const tasksRun: string[] = [];
    const results: Record<string, { success: boolean; message: string }> = {};

    for (const [name, task] of Array.from(this.tasks.entries())) {
      if (this.shouldRunTask(task, now)) {
        console.log(`Scheduler: Running task "${name}"`);
        try {
          const result = await task.run();
          task.lastRun = now;
          tasksRun.push(name);
          results[name] = result;
          console.log(`Scheduler: Task "${name}" completed - ${result.message}`);
        } catch (error: any) {
          results[name] = { success: false, message: error.message };
          console.error(`Scheduler: Task "${name}" failed:`, error);
        }
      }
    }

    return { tasksRun, results };
  }

  start() {
    console.log('Scheduler: Starting internal scheduler...');

    // Run an initial check 60 seconds after boot so tasks aren't missed on restart
    setTimeout(async () => {
      console.log('Scheduler: Running initial heartbeat check on boot');
      await this.heartbeat();
    }, 60 * 1000);

    // Check every hour whether any tasks are due
    setInterval(async () => {
      await this.heartbeat();
    }, 60 * 60 * 1000);

    console.log('Scheduler: Internal scheduler started — checking tasks every hour');
  }

  getStatus(): { tasks: { name: string; schedule: string; lastRun: string | null }[]; lastHeartbeat: string | null } {
    const tasks = Array.from(this.tasks.values()).map(task => ({
      name: task.name,
      schedule: this.formatSchedule(task.schedule),
      lastRun: task.lastRun?.toISOString() || null
    }));

    return {
      tasks,
      lastHeartbeat: this.lastHeartbeat?.toISOString() || null
    };
  }

  private formatSchedule(schedule: ScheduledTask['schedule']): string {
    const hour = schedule.hour !== undefined ? `${schedule.hour}:00` : '';
    const days = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'];
    
    switch (schedule.type) {
      case 'hourly':
        return 'Every hour';
      case 'daily':
        return `Daily at ${hour}`;
      case 'weekly':
        return `Weekly on ${days[schedule.dayOfWeek || 0]} at ${hour}`;
      case 'monthly':
        return `Monthly on day ${schedule.dayOfMonth || 1} at ${hour}`;
      default:
        return 'Unknown';
    }
  }
}

export const scheduler = new SchedulerService();
