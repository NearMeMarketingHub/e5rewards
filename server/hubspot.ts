// HubSpot integration for syncing customer rewards data
import { Client } from '@hubspot/api-client';

let connectionSettings: any;

async function getAccessToken() {
  if (connectionSettings && connectionSettings.settings.expires_at && new Date(connectionSettings.settings.expires_at).getTime() > Date.now()) {
    return connectionSettings.settings.access_token;
  }
  
  const hostname = process.env.REPLIT_CONNECTORS_HOSTNAME
  const xReplitToken = process.env.REPL_IDENTITY 
    ? 'repl ' + process.env.REPL_IDENTITY 
    : process.env.WEB_REPL_RENEWAL 
    ? 'depl ' + process.env.WEB_REPL_RENEWAL 
    : null;

  if (!xReplitToken) {
    throw new Error('X_REPLIT_TOKEN not found for repl/depl');
  }

  connectionSettings = await fetch(
    'https://' + hostname + '/api/v2/connection?include_secrets=true&connector_names=hubspot',
    {
      headers: {
        'Accept': 'application/json',
        'X_REPLIT_TOKEN': xReplitToken
      }
    }
  ).then(res => res.json()).then(data => data.items?.[0]);

  const accessToken = connectionSettings?.settings?.access_token || connectionSettings.settings?.oauth?.credentials?.access_token;

  if (!connectionSettings || !accessToken) {
    throw new Error('HubSpot not connected');
  }
  return accessToken;
}

// WARNING: Never cache this client.
// Access tokens expire, so a new client must be created each time.
// Always call this function again to get a fresh client.
export async function getUncachableHubSpotClient() {
  const accessToken = await getAccessToken();
  return new Client({ accessToken });
}

/**
 * Map tier level to tier name
 */
function getTierName(tierLevel: number): string {
  if (tierLevel === 0) return 'Not Enrolled';
  return `Level ${tierLevel}`;
}

/**
 * Sync company rewards data to HubSpot company properties
 * @param companyName Company name (used to find or create company)
 * @param totalPoints Company's total points/yards
 * @param currentTier Company's current tier level (0-6)
 * @param hubspotCompanyId Optional: If you already have the company ID, pass it to skip lookup
 */
export async function syncRewardsToHubSpotCompany(
  companyName: string,
  totalPoints: number,
  currentTier: number,
  hubspotCompanyId?: string | null
): Promise<string | null> {
  try {
    const client = await getUncachableHubSpotClient();
    
    let companyId = hubspotCompanyId;
    
    // If we don't have a company ID, search for company by name
    if (!companyId && companyName) {
      try {
        const searchResponse = await client.crm.companies.searchApi.doSearch({
          filterGroups: [{
            filters: [{
              propertyName: 'name',
              operator: 'EQ' as any,
              value: companyName
            }]
          }],
          sorts: [],
          properties: ['name'],
          limit: 1,
          after: '0'
        });

        if (searchResponse.results && searchResponse.results.length > 0) {
          companyId = searchResponse.results[0].id;
        }
      } catch (searchError) {
        console.error('Error searching for company:', searchError);
      }
    }

    // If still no company ID, create a new company
    if (!companyId) {
      try {
        const createResponse = await client.crm.companies.basicApi.create({
          properties: {
            'name': companyName,
            'rewards_yardage': totalPoints.toString(),
            'rewards_tier_level': getTierName(currentTier),
            'rewards_tier_number': currentTier.toString(),
          }
        });
        companyId = createResponse.id;
        console.log(`Created new HubSpot company ${companyId} for ${companyName}`);
        return companyId;
      } catch (createError) {
        console.error('Error creating company in HubSpot:', createError);
        return null;
      }
    }

    // Update company properties
    // These are custom properties you'll need to create in HubSpot
    await client.crm.companies.basicApi.update(companyId, {
      properties: {
        'rewards_yardage': totalPoints.toString(),
        'rewards_tier_level': getTierName(currentTier),
        'rewards_tier_number': currentTier.toString(),
      }
    });

    console.log(`Successfully synced rewards data to HubSpot company ${companyId}`);
    return companyId;
  } catch (error) {
    console.error('Error syncing to HubSpot:', error);
    // Don't throw - we don't want HubSpot sync failures to break the main app
    return null;
  }
}

/**
 * @deprecated Use syncRewardsToHubSpotCompany instead for company-based rewards
 * Sync customer rewards data to HubSpot contact properties
 * @param email Customer email (used to find contact)
 * @param companyName Customer's company name
 * @param totalPoints Customer's total points/yards
 * @param currentTier Customer's current tier level (0-6)
 * @param hubspotContactId Optional: If you already have the contact ID, pass it to skip lookup
 */
export async function syncRewardsToHubSpot(
  email: string,
  companyName: string,
  totalPoints: number,
  currentTier: number,
  hubspotContactId?: string | null
): Promise<string | null> {
  try {
    const client = await getUncachableHubSpotClient();
    
    let contactId = hubspotContactId;
    
    // If we don't have a contact ID, search for contact by email
    if (!contactId && email) {
      try {
        const searchResponse = await client.crm.contacts.searchApi.doSearch({
          filterGroups: [{
            filters: [{
              propertyName: 'email',
              operator: 'EQ' as any,
              value: email
            }]
          }],
          sorts: [],
          properties: ['email'],
          limit: 1,
          after: '0'
        });

        if (searchResponse.results && searchResponse.results.length > 0) {
          contactId = searchResponse.results[0].id;
        }
      } catch (searchError) {
        console.error('Error searching for contact:', searchError);
      }
    }

    // If still no contact ID, we can't sync
    if (!contactId) {
      console.warn('No HubSpot contact found for email:', email);
      return null;
    }

    // Update contact properties
    // These are custom properties you'll need to create in HubSpot
    await client.crm.contacts.basicApi.update(contactId, {
      properties: {
        'rewards_yardage': totalPoints.toString(),
        'rewards_tier_level': getTierName(currentTier),
        'rewards_tier_number': currentTier.toString(),
        'rewards_company': companyName,
      }
    });

    console.log(`Successfully synced rewards data to HubSpot contact ${contactId}`);
    return contactId;
  } catch (error) {
    console.error('Error syncing to HubSpot:', error);
    // Don't throw - we don't want HubSpot sync failures to break the main app
    return null;
  }
}
