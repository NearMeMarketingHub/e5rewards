// SharePoint Integration Service
// Uses Microsoft Graph API via Replit Connectors for SharePoint backup

import { Client } from '@microsoft/microsoft-graph-client';

let connectionSettings: any;

async function getAccessToken(): Promise<string> {
  if (connectionSettings && connectionSettings.settings.expires_at && new Date(connectionSettings.settings.expires_at).getTime() > Date.now()) {
    return connectionSettings.settings.access_token;
  }
  
  const hostname = process.env.REPLIT_CONNECTORS_HOSTNAME;
  const xReplitToken = process.env.REPL_IDENTITY 
    ? 'repl ' + process.env.REPL_IDENTITY 
    : process.env.WEB_REPL_RENEWAL 
    ? 'depl ' + process.env.WEB_REPL_RENEWAL 
    : null;

  if (!xReplitToken) {
    throw new Error('X_REPLIT_TOKEN not found for repl/depl');
  }

  connectionSettings = await fetch(
    'https://' + hostname + '/api/v2/connection?include_secrets=true&connector_names=sharepoint',
    {
      headers: {
        'Accept': 'application/json',
        'X_REPLIT_TOKEN': xReplitToken
      }
    }
  ).then(res => res.json()).then(data => data.items?.[0]);

  const accessToken = connectionSettings?.settings?.access_token || connectionSettings.settings?.oauth?.credentials?.access_token;

  if (!connectionSettings || !accessToken) {
    throw new Error('SharePoint not connected');
  }
  return accessToken;
}

// WARNING: Never cache this client.
// Access tokens expire, so a new client must be created each time.
async function getSharePointClient(): Promise<Client> {
  const accessToken = await getAccessToken();

  return Client.initWithMiddleware({
    authProvider: {
      getAccessToken: async () => accessToken
    }
  });
}

interface TicketBackupData {
  ticketId: string;
  companyName: string;
  customerFirstName: string;
  customerLastName: string;
  customerEmail: string;
  yardage: number;
  pointsAwarded: number | null;
  status: string;
  submittedAt: Date;
  reviewedAt: Date | null;
  reviewedBy: string | null;
  adminNotes: string | null;
  documentUrl: string | null;
  documentBuffer?: Buffer;
  documentContentType?: string;
}

// Sanitize folder/file names for SharePoint
function sanitizeName(name: string): string {
  // Remove or replace characters not allowed in SharePoint
  return name
    .replace(/[<>:"/\\|?*#%]/g, '_')
    .replace(/\s+/g, '_')
    .trim() || 'Unknown';
}

// Create the metadata text file content
function createMetadataContent(data: TicketBackupData): string {
  const lines = [
    '='.repeat(60),
    'E5 NANO SILICA REWARDS PROGRAM - TICKET BACKUP',
    '='.repeat(60),
    '',
    'TICKET INFORMATION',
    '-'.repeat(40),
    `Ticket ID: ${data.ticketId}`,
    `Status: ${data.status.toUpperCase()}`,
    `Submitted: ${data.submittedAt.toLocaleString()}`,
    data.reviewedAt ? `Reviewed: ${new Date(data.reviewedAt).toLocaleString()}` : 'Reviewed: N/A',
    data.reviewedBy ? `Reviewed By: ${data.reviewedBy}` : '',
    '',
    'CUSTOMER INFORMATION',
    '-'.repeat(40),
    `Company: ${data.companyName}`,
    `Name: ${data.customerFirstName} ${data.customerLastName}`,
    `Email: ${data.customerEmail}`,
    '',
    'DELIVERY DETAILS',
    '-'.repeat(40),
    `Yardage Submitted: ${data.yardage} yards`,
    `Points Awarded: ${data.pointsAwarded ?? 'N/A'}`,
    '',
    'ADMIN NOTES',
    '-'.repeat(40),
    data.adminNotes || '(No notes)',
    '',
    '='.repeat(60),
    `Backup Created: ${new Date().toLocaleString()}`,
    '='.repeat(60),
  ];
  
  return lines.filter(line => line !== undefined).join('\n');
}

export class SharePointService {
  private siteId: string | null = null;
  private driveId: string | null = null;

  async initialize(): Promise<void> {
    const client = await getSharePointClient();
    
    // With Sites.Selected permission, we must use the exact site ID directly
    // Set SHAREPOINT_SITE_ID env var with the full site ID from Graph Explorer
    // Format: hostname,site-guid,web-guid (e.g., nearmemarketing.sharepoint.com,abc123-...,def456-...)
    const directSiteId = process.env.SHAREPOINT_SITE_ID;
    
    try {
      if (directSiteId) {
        // Use the direct site ID - required for Sites.Selected permission
        console.log(`SharePoint: Accessing site directly by ID...`);
        const site = await client.api(`/sites/${directSiteId}`).get();
        this.siteId = site.id;
        console.log(`SharePoint: Connected to site "${site.displayName || site.name}" (${this.siteId})`);
      } else {
        // Fallback: try to access by hostname/path (requires knowing the exact path)
        // Format: hostname:/sites/sitename
        const hostname = 'nearmemarketing.sharepoint.com';
        const sitePath = process.env.SHAREPOINT_SITE_NAME || 'AppStorage';
        console.log(`SharePoint: Trying to access ${hostname}:/sites/${sitePath}...`);
        const site = await client.api(`/sites/${hostname}:/sites/${sitePath}`).get();
        this.siteId = site.id;
        console.log(`SharePoint: Connected to site "${site.displayName || site.name}" (${this.siteId})`);
      }
      
      // Get the default document library drive
      const drives = await client.api(`/sites/${this.siteId}/drives`).get();
      if (drives.value && drives.value.length > 0) {
        // Prefer "Documents" drive or take the first one
        const docDrive = drives.value.find((d: any) => d.name === 'Documents') || drives.value[0];
        this.driveId = docDrive.id;
        console.log(`SharePoint: Using drive "${docDrive.name}" (${this.driveId})`);
      }
    } catch (error) {
      console.error('Failed to initialize SharePoint service:', error);
      throw new Error('Failed to connect to SharePoint. Please check your SharePoint permissions.');
    }
  }

  // Ensure a folder exists, create if it doesn't
  // skipSanitize: set to true for pre-existing folders that should use exact names (e.g., "E5 Nano Silica")
  private async ensureFolder(client: Client, parentPath: string, folderName: string, skipSanitize: boolean = false): Promise<string> {
    const finalName = skipSanitize ? folderName : sanitizeName(folderName);
    const fullPath = parentPath ? `${parentPath}/${finalName}` : finalName;
    
    try {
      // Try to get the folder
      const folder = await client
        .api(`/drives/${this.driveId}/root:/${fullPath}`)
        .get();
      return folder.id;
    } catch (error: any) {
      // Folder doesn't exist, create it
      if (error.statusCode === 404) {
        const parentFolder = parentPath 
          ? await client.api(`/drives/${this.driveId}/root:/${parentPath}`).get()
          : await client.api(`/drives/${this.driveId}/root`).get();
        
        const newFolder = await client
          .api(`/drives/${this.driveId}/items/${parentFolder.id}/children`)
          .post({
            name: finalName,
            folder: {},
            '@microsoft.graph.conflictBehavior': 'replace'
          });
        
        return newFolder.id;
      }
      throw error;
    }
  }

  // Upload a file to SharePoint
  private async uploadFile(
    client: Client, 
    folderPath: string, 
    fileName: string, 
    content: Buffer | string,
    contentType: string = 'application/octet-stream'
  ): Promise<string> {
    const sanitizedFileName = sanitizeName(fileName);
    const fullPath = `${folderPath}/${sanitizedFileName}`;
    
    // For files under 4MB, use simple upload
    const fileContent = typeof content === 'string' ? Buffer.from(content, 'utf-8') : content;
    
    if (fileContent.length < 4 * 1024 * 1024) {
      const result = await client
        .api(`/drives/${this.driveId}/root:/${fullPath}:/content`)
        .put(fileContent);
      return result.webUrl;
    } else {
      // For larger files, use upload session
      const uploadSession = await client
        .api(`/drives/${this.driveId}/root:/${fullPath}:/createUploadSession`)
        .post({
          item: {
            '@microsoft.graph.conflictBehavior': 'replace'
          }
        });
      
      // Upload in 320KB chunks
      const chunkSize = 320 * 1024;
      let offset = 0;
      
      while (offset < fileContent.length) {
        const chunk = fileContent.slice(offset, offset + chunkSize);
        const end = Math.min(offset + chunkSize, fileContent.length);
        
        await fetch(uploadSession.uploadUrl, {
          method: 'PUT',
          headers: {
            'Content-Length': chunk.length.toString(),
            'Content-Range': `bytes ${offset}-${end - 1}/${fileContent.length}`
          },
          body: chunk
        });
        
        offset = end;
      }
      
      // Get the final item to return the web URL
      const item = await client.api(`/drives/${this.driveId}/root:/${fullPath}`).get();
      return item.webUrl;
    }
  }

  // Main backup function - backs up a ticket to SharePoint
  async backupTicket(data: TicketBackupData): Promise<{ success: boolean; sharepointUrl: string | null; documentUploaded: boolean; error?: string }> {
    try {
      const client = await getSharePointClient();
      
      if (!this.siteId || !this.driveId) {
        await this.initialize();
      }
      
      // If ticket has a documentUrl but we don't have the buffer, fail the backup
      // This ensures we don't mark tickets as backed up when the document couldn't be retrieved
      if (data.documentUrl && !data.documentBuffer) {
        return {
          success: false,
          sharepointUrl: null,
          documentUploaded: false,
          error: 'Document exists but could not be retrieved from storage'
        };
      }
      
      // Create folder structure: E5 Nano Silica/Rewards Program/CompanyName/CustomerName/TicketID
      // Base path configured for nearmemarketing SharePoint (using exact names with spaces)
      const basePath = 'E5 Nano Silica/Rewards Program';
      const companyFolder = sanitizeName(data.companyName);
      const customerFolder = sanitizeName(`${data.customerFirstName}_${data.customerLastName}`);
      const ticketFolder = sanitizeName(data.ticketId);
      
      // Ensure base folders exist (skipSanitize=true for pre-existing folders with spaces)
      await this.ensureFolder(client, '', 'E5 Nano Silica', true);
      await this.ensureFolder(client, 'E5 Nano Silica', 'Rewards Program', true);
      await this.ensureFolder(client, basePath, companyFolder);
      await this.ensureFolder(client, `${basePath}/${companyFolder}`, customerFolder);
      await this.ensureFolder(client, `${basePath}/${companyFolder}/${customerFolder}`, ticketFolder);
      
      const folderPath = `${basePath}/${companyFolder}/${customerFolder}/${ticketFolder}`;
      
      // Upload metadata text file
      const metadataContent = createMetadataContent(data);
      const metadataFileName = `ticket_info_${data.ticketId.slice(0, 8)}.txt`;
      await this.uploadFile(client, folderPath, metadataFileName, metadataContent, 'text/plain');
      
      // Upload document if available
      let documentUrl: string | null = null;
      let documentUploaded = false;
      if (data.documentBuffer && data.documentContentType) {
        const extension = data.documentContentType.includes('pdf') ? '.pdf' 
          : data.documentContentType.includes('png') ? '.png'
          : data.documentContentType.includes('jpeg') || data.documentContentType.includes('jpg') ? '.jpg'
          : '.bin';
        const docFileName = `delivery_ticket${extension}`;
        documentUrl = await this.uploadFile(client, folderPath, docFileName, data.documentBuffer, data.documentContentType);
        documentUploaded = true;
      }
      
      // Get the folder URL for reference
      const folder = await client.api(`/drives/${this.driveId}/root:/${folderPath}`).get();
      
      return {
        success: true,
        sharepointUrl: folder.webUrl || documentUrl,
        documentUploaded
      };
    } catch (error: any) {
      console.error('SharePoint backup failed:', error);
      return {
        success: false,
        sharepointUrl: null,
        documentUploaded: false,
        error: error.message || 'Unknown error during SharePoint backup'
      };
    }
  }

  // Check if SharePoint is configured and accessible
  async checkConnection(): Promise<{ connected: boolean; error?: string }> {
    try {
      const client = await getSharePointClient();
      await client.api('/me').get();
      return { connected: true };
    } catch (error: any) {
      return { 
        connected: false, 
        error: error.message || 'SharePoint connection failed' 
      };
    }
  }
}

export const sharepointService = new SharePointService();
