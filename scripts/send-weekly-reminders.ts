#!/usr/bin/env tsx

console.log('Starting weekly reminder job...');

const API_URL = process.env.REPL_SLUG 
  ? 'https://rewards.e5nanosilica.com'
  : 'http://localhost:5000';

const CRON_SECRET = process.env.CRON_SECRET;

if (!CRON_SECRET) {
  console.error('❌ CRON_SECRET environment variable is required');
  process.exit(1);
}

async function sendWeeklyReminders() {
  try {
    const response = await fetch(`${API_URL}/api/cron/send-weekly-reminders`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'X-Cron-Secret': CRON_SECRET as string
      }
    });

    if (!response.ok) {
      const errorText = await response.text();
      throw new Error(`HTTP ${response.status}: ${errorText}`);
    }

    const result = await response.json();
    console.log('✅ Weekly reminders sent successfully!');
    console.log(`📧 Emails sent: ${result.emailsSent}`);
    console.log(`👥 Total admins: ${result.totalAdmins}`);
    console.log(`📝 Message: ${result.message}`);
  } catch (error) {
    console.error('❌ Failed to send weekly reminders:', error);
    process.exit(1);
  }
}

sendWeeklyReminders();
