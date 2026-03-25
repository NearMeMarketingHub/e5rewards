import { Resend } from 'resend';

// Get the base URL for email links - defaults to custom domain
function getBaseUrl(): string {
  return 'https://rewards.e5nanosilica.com';
}

// WARNING: Never cache credentials - access tokens expire
// Always fetch fresh credentials for each request
async function getCredentials() {
  const hostname = process.env.REPLIT_CONNECTORS_HOSTNAME;
  const xReplitToken = process.env.REPL_IDENTITY 
    ? 'repl ' + process.env.REPL_IDENTITY 
    : process.env.WEB_REPL_RENEWAL 
    ? 'depl ' + process.env.WEB_REPL_RENEWAL 
    : null;

  if (!xReplitToken) {
    throw new Error('Resend connector not configured: X_REPLIT_TOKEN not found');
  }

  if (!hostname) {
    throw new Error('Resend connector not configured: REPLIT_CONNECTORS_HOSTNAME not set');
  }

  try {
    const response = await fetch(
      'https://' + hostname + '/api/v2/connection?include_secrets=true&connector_names=resend',
      {
        headers: {
          'Accept': 'application/json',
          'X_REPLIT_TOKEN': xReplitToken
        }
      }
    );

    if (!response.ok) {
      throw new Error(`Failed to fetch Resend credentials: ${response.status}`);
    }

    const data = await response.json();
    const connectionSettings = data.items?.[0];

    if (!connectionSettings || !connectionSettings.settings?.api_key) {
      throw new Error('Resend connector not set up. Please configure Resend integration.');
    }

    return {
      apiKey: connectionSettings.settings.api_key, 
      fromEmail: connectionSettings.settings.from_email
    };
  } catch (error) {
    console.error('Error fetching Resend credentials:', error);
    throw new Error('Resend email service not available. Please contact support.');
  }
}

// WARNING: Never cache this client - always get a fresh instance
async function getResendClient() {
  const { apiKey } = await getCredentials();
  return new Resend(apiKey);
}

async function getFromEmail() {
  const { fromEmail } = await getCredentials();
  return fromEmail || 'noreply@e5nanosilica.com';
}

export interface EmailOptions {
  to: string;
  subject: string;
  html: string;
}

export async function sendEmail(options: EmailOptions): Promise<void> {
  try {
    const resend = await getResendClient();
    const fromEmail = await getFromEmail();

    await resend.emails.send({
      from: fromEmail,
      to: options.to,
      subject: options.subject,
      html: options.html,
    });

    console.log(`Email sent successfully to ${options.to}`);
  } catch (error) {
    console.error('Failed to send email:', error);
    throw new Error('Failed to send email');
  }
}

export async function sendPasswordResetEmail(email: string, resetToken: string): Promise<void> {
  const resetUrl = `${getBaseUrl()}/reset-password?token=${resetToken}`;
  
  await sendEmail({
    to: email,
    subject: 'Reset Your Password - E5 Nano Silica Rewards',
    html: `
      <div style="font-family: Arial, sans-serif; max-width: 600px; margin: 0 auto;">
        <h2 style="color: #333;">Password Reset Request</h2>
        <p>You requested to reset your password for your E5 Nano Silica Rewards account.</p>
        <p>Click the button below to reset your password:</p>
        <a href="${resetUrl}" style="display: inline-block; background-color: #007bff; color: white; padding: 12px 24px; text-decoration: none; border-radius: 4px; margin: 20px 0;">Reset Password</a>
        <p>Or copy and paste this link into your browser:</p>
        <p style="word-break: break-all; color: #666;">${resetUrl}</p>
        <p style="color: #666; font-size: 14px; margin-top: 30px;">This link will expire in 1 hour.</p>
        <p style="color: #666; font-size: 14px;">If you didn't request this, please ignore this email.</p>
      </div>
    `,
  });
}

export async function sendTicketStatusEmail(
  email: string, 
  companyName: string,
  ticketId: string,
  status: 'approved' | 'rejected',
  yardage?: number,
  adminNotes?: string
): Promise<void> {
  const subject = status === 'approved' 
    ? 'Ticket Approved - E5 Nano Silica Rewards'
    : 'Ticket Rejected - E5 Nano Silica Rewards';

  const html = status === 'approved' 
    ? `
      <div style="font-family: Arial, sans-serif; max-width: 600px; margin: 0 auto;">
        <h2 style="color: #28a745;">Ticket Approved!</h2>
        <p>Great news! Your delivery ticket has been approved.</p>
        <p><strong>Ticket ID:</strong> ${ticketId}</p>
        <p><strong>Yards Credited:</strong> ${yardage} yards</p>
        <p><strong>Company:</strong> ${companyName}</p>
        <p style="margin-top: 30px;">Your company's points have been updated. Log in to view your progress!</p>
        <a href="${getBaseUrl()}" style="display: inline-block; background-color: #28a745; color: white; padding: 12px 24px; text-decoration: none; border-radius: 4px; margin: 20px 0;">View Dashboard</a>
      </div>
    `
    : `
      <div style="font-family: Arial, sans-serif; max-width: 600px; margin: 0 auto;">
        <h2 style="color: #dc3545;">Ticket Rejected</h2>
        <p>Your delivery ticket has been rejected.</p>
        <p><strong>Ticket ID:</strong> ${ticketId}</p>
        <p><strong>Company:</strong> ${companyName}</p>
        ${adminNotes ? `<p><strong>Reason:</strong> ${adminNotes}</p>` : ''}
        <p style="margin-top: 30px;">Please contact support if you have questions about this decision.</p>
      </div>
    `;

  await sendEmail({
    to: email,
    subject,
    html,
  });
}

export async function sendTierAchievementEmail(
  email: string,
  companyName: string,
  tierName: string,
  tierLevel: number
): Promise<void> {
  await sendEmail({
    to: email,
    subject: `Congratulations! ${tierName} Tier Achieved - E5 Nano Silica Rewards`,
    html: `
      <div style="font-family: Arial, sans-serif; max-width: 600px; margin: 0 auto;">
        <h2 style="color: #28a745;">🎉 Tier Achievement!</h2>
        <p>Congratulations! <strong>${companyName}</strong> has reached <strong>${tierName}</strong> tier (Level ${tierLevel})!</p>
        <p>You now have access to exclusive rewards in the ${tierName} tier catalog.</p>
        <a href="${getBaseUrl()}/rewards" style="display: inline-block; background-color: #007bff; color: white; padding: 12px 24px; text-decoration: none; border-radius: 4px; margin: 20px 0;">Browse Rewards</a>
        <p style="margin-top: 30px;">Keep up the great work!</p>
      </div>
    `,
  });
}

export async function sendMonthlyUpdateEmail(
  email: string,
  companyName: string,
  totalPoints: number,
  currentTier: string,
  ticketsThisMonth: number,
  yardsThisMonth: number
): Promise<void> {
  await sendEmail({
    to: email,
    subject: `Monthly Update - ${companyName} - E5 Nano Silica Rewards`,
    html: `
      <div style="font-family: Arial, sans-serif; max-width: 600px; margin: 0 auto;">
        <h2 style="color: #333;">Monthly Rewards Update</h2>
        <p>Hello from E5 Nano Silica!</p>
        <p>Here's your company's progress this month:</p>
        <div style="background-color: #f8f9fa; padding: 20px; border-radius: 8px; margin: 20px 0;">
          <p style="margin: 5px 0;"><strong>Company:</strong> ${companyName}</p>
          <p style="margin: 5px 0;"><strong>Current Tier:</strong> ${currentTier}</p>
          <p style="margin: 5px 0;"><strong>Total Points:</strong> ${totalPoints.toLocaleString()} yards</p>
          <p style="margin: 5px 0;"><strong>Tickets This Month:</strong> ${ticketsThisMonth}</p>
          <p style="margin: 5px 0;"><strong>Yards This Month:</strong> ${yardsThisMonth.toLocaleString()}</p>
        </div>
        <a href="${getBaseUrl()}" style="display: inline-block; background-color: #007bff; color: white; padding: 12px 24px; text-decoration: none; border-radius: 4px; margin: 20px 0;">View Dashboard</a>
      </div>
    `,
  });
}

export async function sendTicketAssignmentEmail(
  email: string,
  adminName: string,
  ticketId: number | string,
  customerName: string,
  companyName: string,
  yardage: number
): Promise<void> {
  const dashboardUrl = `${getBaseUrl()}/admin`;
  
  await sendEmail({
    to: email,
    subject: 'New Ticket Assigned - E5 Nano Silica Rewards',
    html: `
      <div style="font-family: Arial, sans-serif; max-width: 600px; margin: 0 auto;">
        <h2 style="color: #333;">New Ticket Assigned to You</h2>
        <p>Hi ${adminName},</p>
        <p>A new delivery ticket has been assigned to you for review.</p>
        <div style="background-color: #f8f9fa; padding: 20px; border-radius: 8px; margin: 20px 0;">
          <p style="margin: 5px 0;"><strong>Ticket ID:</strong> #${ticketId}</p>
          <p style="margin: 5px 0;"><strong>Customer:</strong> ${customerName}</p>
          <p style="margin: 5px 0;"><strong>Company:</strong> ${companyName}</p>
          <p style="margin: 5px 0;"><strong>Cubic Yards:</strong> ${yardage} yards</p>
        </div>
        <p>Please review the ticket and supporting documentation at your earliest convenience.</p>
        <a href="${dashboardUrl}" style="display: inline-block; background-color: #007bff; color: white; padding: 12px 24px; text-decoration: none; border-radius: 4px; margin: 20px 0;">Review Ticket</a>
      </div>
    `,
  });
}

export async function sendWeeklyTicketReminderEmail(
  email: string,
  adminName: string,
  pendingTickets: Array<{
    id: number | string;
    customerName: string;
    companyName: string;
    yardage: number;
    daysOld: number;
  }>
): Promise<void> {
  const dashboardUrl = `${getBaseUrl()}/admin`;
  
  const ticketsList = pendingTickets.map(ticket => `
    <div style="background-color: #fff3cd; padding: 15px; border-left: 4px solid #ffc107; margin: 10px 0;">
      <p style="margin: 5px 0;"><strong>Ticket #${ticket.id}</strong></p>
      <p style="margin: 5px 0;">${ticket.customerName} - ${ticket.companyName}</p>
      <p style="margin: 5px 0;">${ticket.yardage} yards</p>
      <p style="margin: 5px 0; color: #856404;"><strong>${ticket.daysOld} days old</strong></p>
    </div>
  `).join('');
  
  await sendEmail({
    to: email,
    subject: `Weekly Reminder: ${pendingTickets.length} Pending Ticket${pendingTickets.length !== 1 ? 's' : ''} - E5 Nano Silica`,
    html: `
      <div style="font-family: Arial, sans-serif; max-width: 600px; margin: 0 auto;">
        <h2 style="color: #333;">Weekly Ticket Review Reminder</h2>
        <p>Hi ${adminName},</p>
        <p>You have <strong>${pendingTickets.length}</strong> pending ticket${pendingTickets.length !== 1 ? 's' : ''} waiting for review:</p>
        ${ticketsList}
        <p style="margin-top: 30px;">Please review these tickets when you get a chance to keep our customers happy!</p>
        <a href="${dashboardUrl}" style="display: inline-block; background-color: #007bff; color: white; padding: 12px 24px; text-decoration: none; border-radius: 4px; margin: 20px 0;">Review Tickets</a>
      </div>
    `,
  });
}

export async function sendWelcomeEmail(
  email: string,
  userName: string,
  companyName: string
): Promise<void> {
  const portalUrl = getBaseUrl();
  
  await sendEmail({
    to: email,
    subject: 'Welcome to E5 Rewards',
    html: `
      <div style="font-family: Arial, sans-serif; max-width: 600px; margin: 0 auto; line-height: 1.6;">
        <p>Hi there,</p>
        
        <p><strong>Welcome to E5 Rewards—your account is active and ready to use.</strong></p>
        
        <h3 style="color: #333; margin-top: 30px;">What you can do in your portal today</h3>
        <ul style="line-height: 1.8;">
          <li>Submit batch tickets & yardage directly on the site</li>
          <li>Track submission status in one place: Pending, Approved, or Rejected</li>
          <li>See total Yards for your entire company (company-wide points)</li>
          <li>View your current points and level</li>
          <li>Redeem rewards in the Rewards Redemption tab and track reward status end-to-end</li>
        </ul>
        
        <h3 style="color: #333; margin-top: 30px;">Quick start (2 minutes)</h3>
        <ol style="line-height: 1.8;">
          <li>Sign in to the portal</li>
          <li>Submit your first batch ticket (attach a clear image/PDF; include project name & date)</li>
          <li>Check the Submissions area to watch approvals roll in</li>
          <li>Visit Rewards Redemption to see what's available</li>
        </ol>
        
        <h3 style="color: #333; margin-top: 30px;">Automatic updates you'll receive</h3>
        <ul style="line-height: 1.8;">
          <li>Monthly points summary</li>
          <li>Submission updates whenever a ticket moves from Pending → Approved/Rejected</li>
        </ul>
        
        <a href="${portalUrl}" style="display: inline-block; background-color: #007bff; color: white; padding: 12px 24px; text-decoration: none; border-radius: 4px; margin: 30px 0;">Sign In to Portal</a>
        
        <p style="margin-top: 30px;">Need a hand? Reply to this email and our team will help you out.</p>
        
        <p style="margin-top: 30px; color: #666;">—Team E5</p>
      </div>
    `,
  });
}

// Carrier tracking URL mapping
function getCarrierTrackingUrl(carrier: string, trackingNumber: string): string {
  const trackingUrls: Record<string, string> = {
    usps: `https://tools.usps.com/go/TrackConfirmAction?tLabels=${trackingNumber}`,
    ups: `https://www.ups.com/track?tracknum=${trackingNumber}`,
    fedex: `https://www.fedex.com/fedextrack/?trknbr=${trackingNumber}`,
    dhl: `https://www.dhl.com/en/express/tracking.html?AWB=${trackingNumber}`,
    other: '',
  };
  return trackingUrls[carrier] || '';
}

function getCarrierDisplayName(carrier: string): string {
  const names: Record<string, string> = {
    usps: 'USPS',
    ups: 'UPS',
    fedex: 'FedEx',
    dhl: 'DHL',
    other: 'Carrier',
  };
  return names[carrier] || 'Carrier';
}

export async function sendRedemptionApprovalEmail(
  email: string,
  userName: string,
  rewardName: string,
  pointsSpent: number,
  adminNotes?: string
): Promise<void> {
  const dashboardUrl = getBaseUrl();
  
  await sendEmail({
    to: email,
    subject: 'Reward Approved - E5 Nano Silica Rewards',
    html: `
      <div style="font-family: Arial, sans-serif; max-width: 600px; margin: 0 auto; line-height: 1.6;">
        <h2 style="color: #28a745;">Your Reward Has Been Approved!</h2>
        <p>Hi ${userName},</p>
        <p>Great news! Your reward redemption request has been approved and is now awaiting shipment.</p>
        
        <div style="background-color: #d4edda; padding: 20px; border-radius: 8px; margin: 20px 0; border-left: 4px solid #28a745;">
          <p style="margin: 5px 0;"><strong>Reward:</strong> ${rewardName}</p>
          <p style="margin: 5px 0;"><strong>Points Redeemed:</strong> ${pointsSpent.toLocaleString()} yards</p>
          <p style="margin: 5px 0;"><strong>Status:</strong> Approved - Awaiting Shipment</p>
        </div>
        
        ${adminNotes ? `
          <div style="background-color: #f8f9fa; padding: 15px; border-radius: 8px; margin: 20px 0;">
            <p style="margin: 0;"><strong>Note from Admin:</strong></p>
            <p style="margin: 10px 0 0 0; color: #666;">${adminNotes}</p>
          </div>
        ` : ''}
        
        <p>We'll send you another email with tracking information once your reward ships.</p>
        
        <a href="${dashboardUrl}" style="display: inline-block; background-color: #007bff; color: white; padding: 12px 24px; text-decoration: none; border-radius: 4px; margin: 20px 0;">View Dashboard</a>
        
        <p style="margin-top: 30px; color: #666; font-size: 14px;">Thank you for being a valued E5 Rewards member!</p>
      </div>
    `,
  });
}

export async function sendRedemptionShippedEmail(
  email: string,
  userName: string,
  rewardName: string,
  trackingNumber: string,
  carrier: string,
  shippingNotes?: string
): Promise<void> {
  const dashboardUrl = getBaseUrl();
  const trackingUrl = getCarrierTrackingUrl(carrier, trackingNumber);
  const carrierName = getCarrierDisplayName(carrier);
  
  await sendEmail({
    to: email,
    subject: 'Your Reward Has Shipped! - E5 Nano Silica Rewards',
    html: `
      <div style="font-family: Arial, sans-serif; max-width: 600px; margin: 0 auto; line-height: 1.6;">
        <h2 style="color: #007bff;">Your Reward Is On Its Way!</h2>
        <p>Hi ${userName},</p>
        <p>Exciting news! Your reward has been shipped and is on its way to you.</p>
        
        <div style="background-color: #cce5ff; padding: 20px; border-radius: 8px; margin: 20px 0; border-left: 4px solid #007bff;">
          <p style="margin: 5px 0;"><strong>Reward:</strong> ${rewardName}</p>
          <p style="margin: 5px 0;"><strong>Carrier:</strong> ${carrierName}</p>
          <p style="margin: 5px 0;"><strong>Tracking Number:</strong> ${trackingNumber}</p>
        </div>
        
        ${trackingUrl ? `
          <a href="${trackingUrl}" style="display: inline-block; background-color: #28a745; color: white; padding: 12px 24px; text-decoration: none; border-radius: 4px; margin: 20px 0;">Track Your Package</a>
          <p style="font-size: 14px; color: #666;">Or copy this tracking link: <a href="${trackingUrl}" style="color: #007bff;">${trackingUrl}</a></p>
        ` : `
          <p>Please use your tracking number <strong>${trackingNumber}</strong> on the ${carrierName} website to track your package.</p>
        `}
        
        ${shippingNotes ? `
          <div style="background-color: #f8f9fa; padding: 15px; border-radius: 8px; margin: 20px 0;">
            <p style="margin: 0;"><strong>Shipping Notes:</strong></p>
            <p style="margin: 10px 0 0 0; color: #666;">${shippingNotes}</p>
          </div>
        ` : ''}
        
        <a href="${dashboardUrl}" style="display: inline-block; background-color: #007bff; color: white; padding: 12px 24px; text-decoration: none; border-radius: 4px; margin: 20px 0;">View Dashboard</a>
        
        <p style="margin-top: 30px; color: #666; font-size: 14px;">Thank you for being a valued E5 Rewards member!</p>
      </div>
    `,
  });
}

export async function sendWeeklyTicketStatusDigestEmail(
  email: string,
  userName: string,
  companyName: string,
  approvedTickets: Array<{
    id: string;
    yardage: number;
    pointsAwarded: number;
    adminNotes: string | null;
  }>,
  rejectedTickets: Array<{
    id: string;
    yardage: number;
    pointsAwarded: number;
    adminNotes: string | null;
  }>
): Promise<void> {
  const dashboardUrl = getBaseUrl();
  
  const totalApproved = approvedTickets.length;
  const totalRejected = rejectedTickets.length;
  const totalPoints = approvedTickets.reduce((sum, t) => sum + t.pointsAwarded, 0);

  let approvedSection = '';
  if (totalApproved > 0) {
    const approvedList = approvedTickets.map(ticket => `
      <div style="background-color: #d4edda; padding: 12px; border-left: 4px solid #28a745; margin: 8px 0; border-radius: 4px;">
        <p style="margin: 3px 0;"><strong>Ticket #${ticket.id.substring(0, 8)}</strong></p>
        <p style="margin: 3px 0;">${ticket.yardage} cubic yards → ${ticket.pointsAwarded} points</p>
        ${ticket.adminNotes ? `<p style="margin: 3px 0; font-size: 14px; color: #155724;">Admin Note: ${ticket.adminNotes}</p>` : ''}
      </div>
    `).join('');

    approvedSection = `
      <div style="margin: 20px 0;">
        <h3 style="color: #28a745; margin-bottom: 10px;">${totalApproved} Ticket${totalApproved !== 1 ? 's' : ''} Approved</h3>
        <p style="margin-bottom: 15px;">The following tickets have been approved and ${totalPoints} point${totalPoints !== 1 ? 's' : ''} ${totalPoints !== 1 ? 'have' : 'has'} been added to your company account:</p>
        ${approvedList}
      </div>
    `;
  }

  let rejectedSection = '';
  if (totalRejected > 0) {
    const rejectedList = rejectedTickets.map(ticket => `
      <div style="background-color: #f8d7da; padding: 12px; border-left: 4px solid #dc3545; margin: 8px 0; border-radius: 4px;">
        <p style="margin: 3px 0;"><strong>Ticket #${ticket.id.substring(0, 8)}</strong></p>
        <p style="margin: 3px 0;">${ticket.yardage} cubic yards</p>
        ${ticket.adminNotes ? `<p style="margin: 3px 0; font-size: 14px; color: #721c24;">Reason: ${ticket.adminNotes}</p>` : '<p style="margin: 3px 0; font-size: 14px; color: #721c24;">Please contact support for more information.</p>'}
      </div>
    `).join('');

    rejectedSection = `
      <div style="margin: 20px 0;">
        <h3 style="color: #dc3545; margin-bottom: 10px;">${totalRejected} Ticket${totalRejected !== 1 ? 's' : ''} Not Approved</h3>
        <p style="margin-bottom: 15px;">The following tickets were not approved. Please review the notes below and resubmit if needed:</p>
        ${rejectedList}
      </div>
    `;
  }

  await sendEmail({
    to: email,
    subject: `Weekly Ticket Review Summary - ${totalApproved + totalRejected} Ticket${totalApproved + totalRejected !== 1 ? 's' : ''} Processed - E5 Nano Silica`,
    html: `
      <div style="font-family: Arial, sans-serif; max-width: 600px; margin: 0 auto; line-height: 1.6;">
        <h2 style="color: #333; border-bottom: 2px solid #007bff; padding-bottom: 10px;">Weekly Ticket Review Summary</h2>
        <p>Hi ${userName},</p>
        <p>Your tickets have been reviewed this week for <strong>${companyName}</strong>. Here's a summary:</p>
        
        ${approvedSection}
        ${rejectedSection}
        
        <div style="background-color: #f8f9fa; padding: 20px; border-radius: 8px; margin: 30px 0;">
          <p style="margin: 0 0 10px 0;"><strong>Weekly Summary</strong></p>
          <table style="width: 100%; border-collapse: collapse;">
            <tr>
              <td style="padding: 5px 0;">Approved:</td>
              <td style="padding: 5px 0; text-align: right;"><strong>${totalApproved} ticket${totalApproved !== 1 ? 's' : ''}</strong></td>
            </tr>
            <tr>
              <td style="padding: 5px 0;">Points Earned:</td>
              <td style="padding: 5px 0; text-align: right;"><strong>+${totalPoints} point${totalPoints !== 1 ? 's' : ''}</strong></td>
            </tr>
            <tr>
              <td style="padding: 5px 0; border-top: 1px solid #dee2e6; padding-top: 10px;">Not Approved:</td>
              <td style="padding: 5px 0; text-align: right; border-top: 1px solid #dee2e6; padding-top: 10px;"><strong>${totalRejected} ticket${totalRejected !== 1 ? 's' : ''}</strong></td>
            </tr>
          </table>
        </div>

        <a href="${dashboardUrl}" style="display: inline-block; background-color: #007bff; color: white; padding: 12px 24px; text-decoration: none; border-radius: 4px; margin: 20px 0;">View Full Dashboard</a>
        
        <p style="margin-top: 30px; color: #666; font-size: 14px; border-top: 1px solid #dee2e6; padding-top: 20px;">You receive this weekly summary only when tickets are reviewed during the week. Questions? Contact our support team.</p>
      </div>
    `,
  });
}

// Weekly digest email for admins - summary of all ticket activity
export async function sendWeeklyDigestEmail(
  email: string,
  adminName: string,
  stats: {
    totalSubmitted: number;
    approved: number;
    rejected: number;
    pending: number;
    totalYardage: number;
  }
): Promise<void> {
  const dashboardUrl = `${getBaseUrl()}/admin`;
  
  await sendEmail({
    to: email,
    subject: `Weekly Ticket Digest - E5 Nano Silica Rewards`,
    html: `
      <div style="font-family: Arial, sans-serif; max-width: 600px; margin: 0 auto; line-height: 1.6;">
        <h2 style="color: #333; border-bottom: 2px solid #007bff; padding-bottom: 10px;">Weekly Ticket Digest</h2>
        <p>Hi ${adminName},</p>
        <p>Here's your weekly summary of ticket activity:</p>
        
        <div style="background-color: #f8f9fa; padding: 20px; border-radius: 8px; margin: 20px 0;">
          <table style="width: 100%; border-collapse: collapse;">
            <tr>
              <td style="padding: 8px 0;">Total Submitted:</td>
              <td style="padding: 8px 0; text-align: right;"><strong>${stats.totalSubmitted}</strong></td>
            </tr>
            <tr>
              <td style="padding: 8px 0; color: #28a745;">Approved:</td>
              <td style="padding: 8px 0; text-align: right; color: #28a745;"><strong>${stats.approved}</strong></td>
            </tr>
            <tr>
              <td style="padding: 8px 0; color: #dc3545;">Rejected:</td>
              <td style="padding: 8px 0; text-align: right; color: #dc3545;"><strong>${stats.rejected}</strong></td>
            </tr>
            <tr>
              <td style="padding: 8px 0; color: #ffc107;">Still Pending:</td>
              <td style="padding: 8px 0; text-align: right; color: #ffc107;"><strong>${stats.pending}</strong></td>
            </tr>
            <tr style="border-top: 2px solid #dee2e6;">
              <td style="padding: 12px 0 8px 0;"><strong>Total Yards Approved:</strong></td>
              <td style="padding: 12px 0 8px 0; text-align: right;"><strong>${stats.totalYardage.toLocaleString()} yards</strong></td>
            </tr>
          </table>
        </div>

        <a href="${dashboardUrl}" style="display: inline-block; background-color: #007bff; color: white; padding: 12px 24px; text-decoration: none; border-radius: 4px; margin: 20px 0;">View Admin Dashboard</a>
        
        <p style="margin-top: 30px; color: #666; font-size: 14px;">This is an automated weekly digest sent every Friday.</p>
      </div>
    `,
  });
}

// Monthly company update email - sent to company contacts
export async function sendMonthlyCompanyUpdateEmail(
  email: string,
  contactName: string,
  companyData: {
    companyName: string;
    currentPoints: number;
    tierLevel: number;
    employeeCount: number;
  }
): Promise<void> {
  const tierNames = ['Bronze', 'Silver', 'Gold', 'Platinum', 'Diamond', 'Champion'];
  const tierName = tierNames[companyData.tierLevel - 1] || 'Bronze';
  const dashboardUrl = getBaseUrl();
  
  await sendEmail({
    to: email,
    subject: `Monthly Update for ${companyData.companyName} - E5 Nano Silica Rewards`,
    html: `
      <div style="font-family: Arial, sans-serif; max-width: 600px; margin: 0 auto; line-height: 1.6;">
        <h2 style="color: #333; border-bottom: 2px solid #007bff; padding-bottom: 10px;">Monthly Company Update</h2>
        <p>Hi ${contactName},</p>
        <p>Here's your monthly update for <strong>${companyData.companyName}</strong>:</p>
        
        <div style="background-color: #f8f9fa; padding: 20px; border-radius: 8px; margin: 20px 0;">
          <table style="width: 100%; border-collapse: collapse;">
            <tr>
              <td style="padding: 8px 0;">Current Tier:</td>
              <td style="padding: 8px 0; text-align: right;"><strong style="color: #007bff;">${tierName}</strong></td>
            </tr>
            <tr>
              <td style="padding: 8px 0;">Total Points:</td>
              <td style="padding: 8px 0; text-align: right;"><strong>${companyData.currentPoints.toLocaleString()}</strong></td>
            </tr>
            <tr>
              <td style="padding: 8px 0;">Team Members:</td>
              <td style="padding: 8px 0; text-align: right;"><strong>${companyData.employeeCount}</strong></td>
            </tr>
          </table>
        </div>

        <p>Keep submitting delivery tickets to earn more points and unlock higher tiers with exclusive rewards!</p>

        <a href="${dashboardUrl}" style="display: inline-block; background-color: #007bff; color: white; padding: 12px 24px; text-decoration: none; border-radius: 4px; margin: 20px 0;">View Dashboard</a>
        
        <p style="margin-top: 30px; color: #666; font-size: 14px;">This is an automated monthly update sent on the 1st of each month.</p>
      </div>
    `,
  });
}

export async function sendBackupRequestEmail(
  adminEmails: string[],
  request: {
    requesterName: string;
    requesterEmail: string;
    customerName: string;
    companyName: string;
  }
): Promise<void> {
  const dashboardUrl = `${getBaseUrl()}/admin`;
  
  for (const adminEmail of adminEmails) {
    await sendEmail({
      to: adminEmail,
      subject: 'Backup Request - E5 Nano Silica Rewards',
      html: `
        <div style="font-family: Arial, sans-serif; max-width: 600px; margin: 0 auto; line-height: 1.6;">
          <h2 style="color: #333; border-bottom: 2px solid #007bff; padding-bottom: 10px;">Backup Request Received</h2>
          <p>A backup request has been submitted:</p>
          
          <div style="background-color: #f8f9fa; padding: 20px; border-radius: 8px; margin: 20px 0; border-left: 4px solid #007bff;">
            <table style="width: 100%; border-collapse: collapse;">
              <tr>
                <td style="padding: 8px 0; font-weight: bold;">Requester Name:</td>
                <td style="padding: 8px 0;">${request.requesterName}</td>
              </tr>
              <tr>
                <td style="padding: 8px 0; font-weight: bold;">Requester Email:</td>
                <td style="padding: 8px 0;"><a href="mailto:${request.requesterEmail}">${request.requesterEmail}</a></td>
              </tr>
              <tr>
                <td style="padding: 8px 0; font-weight: bold;">Customer Name:</td>
                <td style="padding: 8px 0;">${request.customerName}</td>
              </tr>
              <tr>
                <td style="padding: 8px 0; font-weight: bold;">Company:</td>
                <td style="padding: 8px 0;">${request.companyName}</td>
              </tr>
            </table>
          </div>

          <p>Please review this request and retrieve the appropriate backup from SharePoint.</p>

          <a href="${dashboardUrl}" style="display: inline-block; background-color: #007bff; color: white; padding: 12px 24px; text-decoration: none; border-radius: 4px; margin: 20px 0;">Go to Admin Dashboard</a>
          
          <p style="margin-top: 30px; color: #666; font-size: 14px;">This is an automated notification from the E5 Nano Silica Rewards system.</p>
        </div>
      `,
    });
  }
}
