import { useState, useEffect } from "react";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { Link } from "wouter";
import { useToast } from "@/hooks/use-toast";
import { useAuth } from "@/hooks/useAuth";
import { apiRequest } from "@/lib/queryClient";
import type { Ticket, User, Reward, Redemption, Company } from "@shared/schema";
import { getTierName } from "@/lib/tiers";
import AdminTicketCard from "@/components/AdminTicketCard";
import AdminReviewPanel from "@/components/AdminReviewPanel";
import DocumentViewer from "@/components/DocumentViewer";
import ThemeToggle from "@/components/ThemeToggle";
import { VisuallyHidden } from "@radix-ui/react-visually-hidden";
import Logo from "@/components/Logo";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { ScrollArea } from "@/components/ui/scroll-area";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { Badge } from "@/components/ui/badge";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle, DialogTrigger } from "@/components/ui/dialog";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { LogOut, Search, Users, ClipboardList, Copy, Check, Link2, UserPlus, ShieldAlert, Mail, Award, Gift, Home, Building2, Edit, Trash2, ChevronDown, ChevronRight, RefreshCw, UserCog, Calendar, TrendingUp, Settings, Cloud, AlertTriangle, CheckCircle2 } from "lucide-react";

type PendingTicket = Ticket & { user: User; company: Company };

export default function AdminDashboard() {
  const { user } = useAuth();
  const [searchQuery, setSearchQuery] = useState("");
  const [assignedSearchQuery, setAssignedSearchQuery] = useState("");
  const [reviewedSearchQuery, setReviewedSearchQuery] = useState("");
  const [pendingSortOrder, setPendingSortOrder] = useState<"newest" | "oldest">("newest");
  const [assignedSortOrder, setAssignedSortOrder] = useState<"newest" | "oldest">("newest");
  const [reviewedSortOrder, setReviewedSortOrder] = useState<"newest" | "oldest">("newest");
  const [reviewedStatusFilter, setReviewedStatusFilter] = useState<"all" | "approved" | "rejected">("all");
  const [reviewedDocumentDialogOpen, setReviewedDocumentDialogOpen] = useState(false);
  const [activeTab, setActiveTab] = useState("tickets");
  const [copiedInvite, setCopiedInvite] = useState(false);
  const [inviteDialogOpen, setInviteDialogOpen] = useState(false);
  const [generatedInvite, setGeneratedInvite] = useState<{ token: string; expiresAt: string } | null>(null);
  const [expiryHours, setExpiryHours] = useState("24");
  
  // Load email history from localStorage on mount
  const [emailHistory, setEmailHistory] = useState<Array<{
    id: string;
    type: string;
    sentAt: Date;
    recipientCount: number;
    status: string;
  }>>(() => {
    try {
      const saved = localStorage.getItem('emailSendHistory');
      if (saved) {
        const parsed = JSON.parse(saved);
        // Convert sentAt strings back to Date objects
        return parsed.map((item: any) => ({
          ...item,
          sentAt: new Date(item.sentAt)
        }));
      }
    } catch (error) {
      console.error('Failed to load email history from localStorage:', error);
    }
    return [];
  });

  const { toast } = useToast();
  const queryClient = useQueryClient();

  // Save email history to localStorage whenever it changes
  useEffect(() => {
    try {
      localStorage.setItem('emailSendHistory', JSON.stringify(emailHistory));
    } catch (error) {
      console.error('Failed to save email history to localStorage:', error);
    }
  }, [emailHistory]);

  async function handleLogout() {
    try {
      await apiRequest("POST", "/api/auth/logout", {});
      window.location.href = "/";
    } catch (error) {
      console.error("Logout error:", error);
      window.location.href = "/";
    }
  }

  // Check if user has admin or operations_admin access
  const hasAdminAccess = user?.role === "admin" || user?.role === "operations_admin";
  const isFullAdmin = user?.role === "admin";
  
  if (!hasAdminAccess) {
    return (
      <div className="min-h-screen bg-background flex flex-col">
        <header className="border-b px-6 py-4 flex items-center justify-between gap-4">
          <a href="https://www.e5nanosilica.com" className="hover-elevate active-elevate-2 rounded-md transition-all">
            <Logo size="sm" />
          </a>
          <div className="flex items-center space-x-3">
            <ThemeToggle />
            <Button
              variant="ghost"
              size="sm"
              onClick={handleLogout}
              data-testid="button-logout"
            >
              <LogOut className="h-4 w-4 mr-2" />
              Logout
            </Button>
          </div>
        </header>

        <div className="flex-1 flex items-center justify-center p-6">
          <Card className="max-w-md w-full" data-testid="card-access-denied">
            <CardHeader className="text-center">
              <div className="mx-auto mb-4 h-12 w-12 rounded-full bg-destructive/10 flex items-center justify-center">
                <ShieldAlert className="h-6 w-6 text-destructive" />
              </div>
              <CardTitle className="text-2xl">Access Denied</CardTitle>
              <CardDescription>
                You don't have permission to access the admin panel
              </CardDescription>
            </CardHeader>
            <CardContent className="space-y-4">
              <p className="text-sm text-muted-foreground text-center">
                This page is restricted to administrators only. If you believe this is a mistake, please contact us.
              </p>
              <Button
                variant="outline"
                className="w-full"
                onClick={() => window.location.href = `mailto:admin@e5nanosilica.com?subject=Admin Access Request&body=User: ${user?.email}`}
                data-testid="button-contact-admin"
              >
                <Mail className="h-4 w-4 mr-2" />
                Contact Administrator
              </Button>
              <Button
                variant="ghost"
                className="w-full"
                onClick={() => window.location.href = "/"}
                data-testid="button-back-home"
              >
                Go Back Home
              </Button>
            </CardContent>
          </Card>
        </div>
      </div>
    );
  }
  
  const { data: pendingTickets = [] } = useQuery<PendingTicket[]>({
    queryKey: ["/api/admin/tickets/pending"],
  });

  const { data: assignedTickets = [] } = useQuery<PendingTicket[]>({
    queryKey: ["/api/admin/tickets/assigned"],
  });

  const { data: reviewedTickets = [] } = useQuery<PendingTicket[]>({
    queryKey: ["/api/admin/tickets/reviewed"],
  });

  const { data: allUsers = [] } = useQuery<User[]>({
    queryKey: ["/api/admin/users"],
  });

  const { data: adminUsers = [] } = useQuery<User[]>({
    queryKey: ["/api/admin/users/admins"],
  });

  const { data: allCompanies = [] } = useQuery<(Company & { userCount: number })[]>({
    queryKey: ["/api/admin/companies"],
  });
  
  // Rewards are admin-only features; redemptions available to OAs
  const { data: rewards = [] } = useQuery<Reward[]>({
    queryKey: ["/api/admin/rewards"],
    enabled: isFullAdmin,
  });

  const { data: redemptions = [] } = useQuery<Redemption[]>({
    queryKey: ["/api/admin/redemptions"],
    enabled: hasAdminAccess, // OAs can view and process redemptions
  });

  const [selectedTicket, setSelectedTicket] = useState(pendingTickets[0]?.id);
  const [selectedAssignedTicket, setSelectedAssignedTicket] = useState(assignedTickets[0]?.id);
  const [selectedReviewedTicket, setSelectedReviewedTicket] = useState<string | undefined>(undefined);
  const [expandedCompany, setExpandedCompany] = useState<string | null>(null);
  const [editingCompany, setEditingCompany] = useState<{ id: string; name: string } | null>(null);
  const [newCompanyName, setNewCompanyName] = useState("");

  const filteredTickets = pendingTickets
    .filter(
      (ticket) =>
        ticket.user.firstName?.toLowerCase()?.includes(searchQuery.toLowerCase()) ||
        ticket.user.lastName?.toLowerCase()?.includes(searchQuery.toLowerCase()) ||
        ticket.company?.name?.toLowerCase()?.includes(searchQuery.toLowerCase())
    )
    .sort((a, b) => {
      const dateA = new Date(a.submittedAt).getTime();
      const dateB = new Date(b.submittedAt).getTime();
      return pendingSortOrder === "newest" ? dateB - dateA : dateA - dateB;
    });

  const filteredAssignedTickets = assignedTickets
    .filter(
      (ticket) =>
        ticket.user.firstName?.toLowerCase()?.includes(assignedSearchQuery.toLowerCase()) ||
        ticket.user.lastName?.toLowerCase()?.includes(assignedSearchQuery.toLowerCase()) ||
        ticket.company?.name?.toLowerCase()?.includes(assignedSearchQuery.toLowerCase())
    )
    .sort((a, b) => {
      const dateA = new Date(a.submittedAt).getTime();
      const dateB = new Date(b.submittedAt).getTime();
      return assignedSortOrder === "newest" ? dateB - dateA : dateA - dateB;
    });

  const filteredReviewedTickets = reviewedTickets
    .filter(
      (ticket) =>
        (reviewedStatusFilter === "all" || ticket.status === reviewedStatusFilter) &&
        (ticket.user.firstName?.toLowerCase()?.includes(reviewedSearchQuery.toLowerCase()) ||
        ticket.user.lastName?.toLowerCase()?.includes(reviewedSearchQuery.toLowerCase()) ||
        ticket.company?.name?.toLowerCase()?.includes(reviewedSearchQuery.toLowerCase()))
    )
    .sort((a, b) => {
      const dateA = new Date(a.reviewedAt || a.submittedAt).getTime();
      const dateB = new Date(b.reviewedAt || b.submittedAt).getTime();
      return reviewedSortOrder === "newest" ? dateB - dateA : dateA - dateB;
    });

  const selectedTicketData = pendingTickets.find((t) => t.id === selectedTicket);
  const selectedReviewedTicketData = reviewedTickets.find((t) => t.id === selectedReviewedTicket);

  const reviewMutation = useMutation({
    mutationFn: async ({ ticketId, status, points, notes }: { 
      ticketId: string; 
      status: "approved" | "rejected"; 
      points?: number; 
      notes?: string;
    }) => {
      await apiRequest('POST', `/api/admin/tickets/${ticketId}/review`, {
        status,
        points,
        notes,
      });
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["/api/admin/tickets/pending"] });
      queryClient.invalidateQueries({ queryKey: ["/api/admin/tickets/assigned"] });
      queryClient.invalidateQueries({ queryKey: ["/api/admin/tickets/reviewed"] });
      toast({
        title: "Review Complete",
        description: "Ticket has been reviewed successfully",
      });
    },
    onError: (error) => {
      console.error("Error reviewing ticket:", error);
      toast({
        title: "Error",
        description: "Failed to review ticket",
        variant: "destructive",
      });
    },
  });

  const roleChangeMutation = useMutation({
    mutationFn: async ({ userId, role }: { userId: string; role: string }) => {
      await apiRequest('PATCH', `/api/admin/users/${userId}/role`, { role });
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["/api/admin/users"] });
      toast({
        title: "Role Updated",
        description: "User role has been changed successfully",
      });
    },
    onError: (error: any) => {
      console.error("Error updating role:", error);
      toast({
        title: "Error",
        description: error.message || "Failed to update user role",
        variant: "destructive",
      });
    },
  });

  const createInviteMutation = useMutation({
    mutationFn: async (expiryHours: number) => {
      const response = await apiRequest('POST', '/api/admin/invites', { expiryHours });
      return await response.json();
    },
    onSuccess: (data: any) => {
      setGeneratedInvite(data);
      toast({
        title: "Invite Created",
        description: "Admin invite link generated successfully",
      });
    },
    onError: (error) => {
      console.error("Error creating invite:", error);
      toast({
        title: "Error",
        description: "Failed to create invite link",
        variant: "destructive",
      });
    },
  });

  const updateCompanyMutation = useMutation({
    mutationFn: async ({ companyId, name }: { companyId: string; name: string }) => {
      await apiRequest('PATCH', `/api/admin/companies/${companyId}`, { name });
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["/api/admin/companies"] });
      setEditingCompany(null);
      setNewCompanyName("");
      toast({
        title: "Company Updated",
        description: "Company name has been updated successfully",
      });
    },
    onError: (error: any) => {
      console.error("Error updating company:", error);
      toast({
        title: "Error",
        description: error.message || "Failed to update company",
        variant: "destructive",
      });
    },
  });

  const deleteCompanyMutation = useMutation({
    mutationFn: async (companyId: string) => {
      await apiRequest('DELETE', `/api/admin/companies/${companyId}`, {});
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["/api/admin/companies"] });
      toast({
        title: "Company Deleted",
        description: "Company has been deleted successfully",
      });
    },
    onError: (error: any) => {
      console.error("Error deleting company:", error);
      toast({
        title: "Error",
        description: error.message || "Failed to delete company",
        variant: "destructive",
      });
    },
  });

  const handleCopyInvite = (token: string) => {
    const inviteUrl = `${window.location.origin}/admin-invite/${token}`;
    navigator.clipboard.writeText(inviteUrl);
    setCopiedInvite(true);
    setTimeout(() => setCopiedInvite(false), 2000);
    toast({
      title: "Copied!",
      description: "Invite link copied to clipboard",
    });
  };

  const handleGenerateInvite = () => {
    const hours = parseInt(expiryHours) || 24;
    createInviteMutation.mutate(hours);
  };

  const handleRoleChange = (userId: string, newRole: string) => {
    if (window.confirm(`Are you sure you want to change this user's role to ${newRole}?`)) {
      roleChangeMutation.mutate({ userId, role: newRole });
    }
  };

  const deleteUserMutation = useMutation({
    mutationFn: async (userId: string) => {
      await apiRequest('DELETE', `/api/admin/users/${userId}`, {});
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["/api/admin/users"] });
      toast({
        title: "User Deleted",
        description: "User has been soft deleted successfully",
      });
    },
    onError: (error: any) => {
      console.error("Error deleting user:", error);
      toast({
        title: "Error",
        description: error.message || "Failed to delete user",
        variant: "destructive",
      });
    },
  });

  const restoreUserMutation = useMutation({
    mutationFn: async (userId: string) => {
      await apiRequest('POST', `/api/admin/users/${userId}/restore`, {});
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["/api/admin/users"] });
      toast({
        title: "User Restored",
        description: "User has been restored successfully",
      });
    },
    onError: (error: any) => {
      console.error("Error restoring user:", error);
      toast({
        title: "Error",
        description: error.message || "Failed to restore user",
        variant: "destructive",
      });
    },
  });

  const assignTicketMutation = useMutation({
    mutationFn: async ({ ticketId, adminId }: { ticketId: string; adminId: string }) => {
      await apiRequest('POST', `/api/admin/tickets/${ticketId}/assign`, { adminId });
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["/api/admin/tickets/pending"] });
      queryClient.invalidateQueries({ queryKey: ["/api/admin/tickets/assigned"] });
      toast({
        title: "Ticket Assigned",
        description: "Ticket has been assigned successfully",
      });
    },
    onError: (error: any) => {
      console.error("Error assigning ticket:", error);
      toast({
        title: "Error",
        description: error.message || "Failed to assign ticket",
        variant: "destructive",
      });
    },
  });

  const sendWeeklyRemindersMutation = useMutation({
    mutationFn: async () => {
      const response = await apiRequest('POST', '/api/admin/send-weekly-reminders', {});
      return await response.json() as { message: string; emailsSent: number; totalAdmins: number };
    },
    onSuccess: (data) => {
      setEmailHistory(prev => [{
        id: Date.now().toString(),
        type: 'Weekly Admin Reminders',
        sentAt: new Date(),
        recipientCount: data.emailsSent,
        status: 'success'
      }, ...prev]);
      toast({
        title: "Weekly Reminders Sent",
        description: `Sent ${data.emailsSent} email${data.emailsSent !== 1 ? 's' : ''} to operations admins with pending tickets`,
      });
    },
    onError: (error: any) => {
      setEmailHistory(prev => [{
        id: Date.now().toString(),
        type: 'Weekly Admin Reminders',
        sentAt: new Date(),
        recipientCount: 0,
        status: 'failed'
      }, ...prev]);
      console.error("Error sending weekly reminders:", error);
      toast({
        title: "Error",
        description: error.message || "Failed to send weekly reminders",
        variant: "destructive",
      });
    },
  });

  const sendWeeklyDigestMutation = useMutation({
    mutationFn: async () => {
      const response = await apiRequest('POST', '/api/admin/send-weekly-digest', {});
      return await response.json() as { message: string; emailsSent: number; totalCustomers: number };
    },
    onSuccess: (data) => {
      setEmailHistory(prev => [{
        id: Date.now().toString(),
        type: 'Weekly Ticket Digest',
        sentAt: new Date(),
        recipientCount: data.emailsSent,
        status: 'success'
      }, ...prev]);
      toast({
        title: "Weekly Digests Sent",
        description: `Sent ${data.emailsSent} email${data.emailsSent !== 1 ? 's' : ''} to customers with tickets reviewed this week`,
      });
    },
    onError: (error: any) => {
      setEmailHistory(prev => [{
        id: Date.now().toString(),
        type: 'Weekly Ticket Digest',
        sentAt: new Date(),
        recipientCount: 0,
        status: 'failed'
      }, ...prev]);
      console.error("Error sending weekly digests:", error);
      toast({
        title: "Error",
        description: error.message || "Failed to send weekly digests",
        variant: "destructive",
      });
    },
  });

  const sendMonthlyUpdatesMutation = useMutation({
    mutationFn: async () => {
      const response = await apiRequest('POST', '/api/admin/send-monthly-updates', {});
      return await response.json() as { message: string; emailsSent: number; totalCompanies: number };
    },
    onSuccess: (data) => {
      setEmailHistory(prev => [{
        id: Date.now().toString(),
        type: 'Monthly Company Updates',
        sentAt: new Date(),
        recipientCount: data.emailsSent,
        status: 'success'
      }, ...prev]);
      toast({
        title: "Monthly Updates Sent",
        description: `Sent ${data.emailsSent} email${data.emailsSent !== 1 ? 's' : ''} across ${data.totalCompanies} companies`,
      });
    },
    onError: (error: any) => {
      setEmailHistory(prev => [{
        id: Date.now().toString(),
        type: 'Monthly Company Updates',
        sentAt: new Date(),
        recipientCount: 0,
        status: 'failed'
      }, ...prev]);
      console.error("Error sending monthly updates:", error);
      toast({
        title: "Error",
        description: error.message || "Failed to send monthly updates",
        variant: "destructive",
      });
    },
  });

  return (
    <div className="h-screen bg-background flex flex-col overflow-hidden">
      <header className="border-b shrink-0">
        <div className="px-6 py-4 flex items-center justify-between gap-4">
          <a href="https://www.e5nanosilica.com" className="hover-elevate active-elevate-2 rounded-md transition-all">
            <div className="flex items-center gap-4 min-w-0">
              <Logo size="md" />
              <div className="min-w-0">
                <h1 className="text-xl font-semibold truncate">Admin Dashboard</h1>
                <p className="text-xs text-muted-foreground truncate">Manage reviews and users</p>
              </div>
            </div>
          </a>
          <div className="flex items-center gap-2">
            <ThemeToggle />
            <Link href="/">
              <Button 
                variant="outline"
                size="sm"
                data-testid="button-customer-view"
              >
                <Home className="h-4 w-4 mr-2" />
                Customer View
              </Button>
            </Link>
            <Button 
              variant="ghost" 
              size="icon" 
              onClick={handleLogout}
              data-testid="button-logout"
            >
              <LogOut className="h-5 w-5" />
            </Button>
          </div>
        </div>
      </header>

      <Tabs value={activeTab} onValueChange={setActiveTab} className="flex-1 min-h-0 flex flex-col">
        <div className="border-b px-6 shrink-0">
          <TabsList className="h-12">
            <TabsTrigger value="tickets" className="gap-2" data-testid="tab-tickets">
              <ClipboardList className="h-4 w-4" />
              Pending Reviews
            </TabsTrigger>
            <TabsTrigger value="assigned" className="gap-2" data-testid="tab-assigned">
              <UserCog className="h-4 w-4" />
              My Assigned ({assignedTickets.length})
            </TabsTrigger>
            <TabsTrigger value="reviewed" className="gap-2" data-testid="tab-reviewed">
              <Check className="h-4 w-4" />
              Reviewed Tickets
            </TabsTrigger>
            <TabsTrigger value="users" className="gap-2" data-testid="tab-users">
              <Users className="h-4 w-4" />
              {isFullAdmin ? "Manage Users" : "View Users"}
            </TabsTrigger>
            {isFullAdmin && (
              <TabsTrigger value="rewards" className="gap-2" data-testid="tab-rewards">
                <Award className="h-4 w-4" />
                Rewards Catalog
              </TabsTrigger>
            )}
            {hasAdminAccess && (
              <TabsTrigger value="redemptions" className="gap-2" data-testid="tab-redemptions">
                <Gift className="h-4 w-4" />
                Redemption Requests
              </TabsTrigger>
            )}
            <TabsTrigger value="companies" className="gap-2" data-testid="tab-companies">
              <Building2 className="h-4 w-4" />
              {isFullAdmin ? "Manage Companies" : "View Companies"}
            </TabsTrigger>
            {isFullAdmin && (
              <TabsTrigger value="emails" className="gap-2" data-testid="tab-emails">
                <Mail className="h-4 w-4" />
                Email Center
              </TabsTrigger>
            )}
            {isFullAdmin && (
              <TabsTrigger value="settings" className="gap-2" data-testid="tab-settings">
                <Settings className="h-4 w-4" />
                Settings
              </TabsTrigger>
            )}
          </TabsList>
        </div>

        <TabsContent value="tickets" className="flex-1 min-h-0 flex items-stretch">
          <aside className="w-96 border-r flex flex-col min-h-0">
            <div className="p-4 border-b shrink-0">
              <div className="relative">
                <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-muted-foreground" />
                <Input
                  placeholder="Search tickets..."
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  className="pl-9"
                  data-testid="input-search-tickets"
                />
              </div>
              <div className="mt-3 flex items-center justify-between gap-2">
                <p className="text-sm font-medium">Pending Reviews</p>
                <div className="flex items-center gap-2">
                  <Select value={pendingSortOrder} onValueChange={(value: "newest" | "oldest") => setPendingSortOrder(value)}>
                    <SelectTrigger className="h-8 w-28" data-testid="select-pending-sort">
                      <SelectValue />
                    </SelectTrigger>
                    <SelectContent>
                      <SelectItem value="newest">Newest</SelectItem>
                      <SelectItem value="oldest">Oldest</SelectItem>
                    </SelectContent>
                  </Select>
                  <span className="text-sm text-muted-foreground whitespace-nowrap">
                    {filteredTickets.length} tickets
                  </span>
                </div>
              </div>
            </div>

            <div className="flex-1 min-h-0 overflow-y-auto" data-testid="panel-ticket-list">
              <div className="p-4 space-y-3">
                {filteredTickets.map((ticket) => (
                  <AdminTicketCard
                    key={ticket.id}
                    id={ticket.id}
                    customerName={`${ticket.user.firstName || ''} ${ticket.user.lastName || ''}`.trim() || 'Unknown'}
                    companyName={ticket.company?.name || undefined}
                    yardage={ticket.yardage}
                    submittedAt={new Date(ticket.submittedAt)}
                    currentPoints={ticket.company?.totalPoints || 0}
                    currentTier={ticket.company?.currentTier || 0}
                    isSelected={selectedTicket === ticket.id}
                    onClick={() => setSelectedTicket(ticket.id)}
                  />
                ))}
              </div>
            </div>
          </aside>

          <main className="flex-1 min-h-0 overflow-y-auto" data-testid="panel-ticket-details">
            <div className="p-8 max-w-3xl">
              {selectedTicketData ? (
                <AdminReviewPanel
                  ticketId={selectedTicketData.id}
                  customerName={`${selectedTicketData.user.firstName || ''} ${selectedTicketData.user.lastName || ''}`.trim() || 'Unknown'}
                  companyName={selectedTicketData.company?.name || undefined}
                  yardage={selectedTicketData.yardage}
                  submittedAt={new Date(selectedTicketData.submittedAt)}
                  documentUrl={selectedTicketData.documentUrl}
                  currentPoints={selectedTicketData.company?.totalPoints || 0}
                  currentTier={selectedTicketData.company?.currentTier || 0}
                  assignedAdminId={selectedTicketData.assignedAdminId}
                  adminUsers={adminUsers}
                  isFullAdmin={isFullAdmin}
                  onApprove={(id, points, notes) => {
                    reviewMutation.mutate({ 
                      ticketId: id, 
                      status: 'approved', 
                      points, 
                      notes 
                    });
                  }}
                  onReject={(id, notes) => {
                    reviewMutation.mutate({ 
                      ticketId: id, 
                      status: 'rejected', 
                      notes 
                    });
                  }}
                  onAssign={(ticketId, adminId) => {
                    assignTicketMutation.mutate({ ticketId, adminId });
                  }}
                />
              ) : (
                <div className="text-muted-foreground">
                  {pendingTickets.length === 0 ? 'No pending tickets' : 'Select a ticket to review'}
                </div>
              )}
            </div>
          </main>
        </TabsContent>

        <TabsContent value="assigned" className="flex-1 min-h-0 flex items-stretch">
          <aside className="w-96 border-r flex flex-col min-h-0">
            <div className="p-4 border-b shrink-0">
              <div className="relative">
                <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-muted-foreground" />
                <Input
                  placeholder="Search assigned..."
                  value={assignedSearchQuery}
                  onChange={(e) => setAssignedSearchQuery(e.target.value)}
                  className="pl-9"
                  data-testid="input-search-assigned"
                />
              </div>
              <div className="mt-3 flex items-center justify-between gap-2">
                <p className="text-sm font-medium">My Assigned Tickets</p>
                <div className="flex items-center gap-2">
                  <Select value={assignedSortOrder} onValueChange={(value: "newest" | "oldest") => setAssignedSortOrder(value)}>
                    <SelectTrigger className="h-8 w-28" data-testid="select-assigned-sort">
                      <SelectValue />
                    </SelectTrigger>
                    <SelectContent>
                      <SelectItem value="newest">Newest</SelectItem>
                      <SelectItem value="oldest">Oldest</SelectItem>
                    </SelectContent>
                  </Select>
                  <span className="text-sm text-muted-foreground whitespace-nowrap">
                    {filteredAssignedTickets.length} tickets
                  </span>
                </div>
              </div>
            </div>

            <div className="flex-1 min-h-0 overflow-y-auto" data-testid="panel-assigned-list">
              <div className="p-4 space-y-3">
                {filteredAssignedTickets.map((ticket) => (
                  <AdminTicketCard
                    key={ticket.id}
                    id={ticket.id}
                    customerName={`${ticket.user.firstName || ''} ${ticket.user.lastName || ''}`.trim() || 'Unknown'}
                    companyName={ticket.company?.name}
                    yardage={ticket.yardage}
                    submittedAt={new Date(ticket.submittedAt)}
                    currentPoints={ticket.company?.totalPoints || 0}
                    currentTier={ticket.company?.currentTier || 0}
                    isSelected={selectedAssignedTicket === ticket.id}
                    onClick={() => setSelectedAssignedTicket(ticket.id)}
                  />
                ))}
              </div>
            </div>
          </aside>

          <main className="flex-1 min-h-0 overflow-y-auto" data-testid="panel-assigned-details">
            <div className="p-8 max-w-3xl">
              {assignedTickets.find(t => t.id === selectedAssignedTicket) ? (
                <AdminReviewPanel
                  ticketId={assignedTickets.find(t => t.id === selectedAssignedTicket)!.id}
                  customerName={`${assignedTickets.find(t => t.id === selectedAssignedTicket)!.user.firstName || ''} ${assignedTickets.find(t => t.id === selectedAssignedTicket)!.user.lastName || ''}`.trim() || 'Unknown'}
                  companyName={assignedTickets.find(t => t.id === selectedAssignedTicket)!.company?.name || undefined}
                  yardage={assignedTickets.find(t => t.id === selectedAssignedTicket)!.yardage}
                  submittedAt={new Date(assignedTickets.find(t => t.id === selectedAssignedTicket)!.submittedAt)}
                  documentUrl={assignedTickets.find(t => t.id === selectedAssignedTicket)!.documentUrl}
                  currentPoints={assignedTickets.find(t => t.id === selectedAssignedTicket)!.company?.totalPoints || 0}
                  currentTier={assignedTickets.find(t => t.id === selectedAssignedTicket)!.company?.currentTier || 0}
                  assignedAdminId={assignedTickets.find(t => t.id === selectedAssignedTicket)!.assignedAdminId}
                  adminUsers={adminUsers}
                  isFullAdmin={isFullAdmin}
                  onApprove={(id, points, notes) => {
                    reviewMutation.mutate({ 
                      ticketId: id, 
                      status: 'approved', 
                      points, 
                      notes 
                    });
                  }}
                  onReject={(id, notes) => {
                    reviewMutation.mutate({ 
                      ticketId: id, 
                      status: 'rejected', 
                      notes 
                    });
                  }}
                  onAssign={(ticketId, adminId) => {
                    assignTicketMutation.mutate({ ticketId, adminId });
                  }}
                />
              ) : (
                <div className="text-muted-foreground">
                  {assignedTickets.length === 0 ? 'No assigned tickets' : 'Select a ticket to review'}
                </div>
              )}
            </div>
          </main>
        </TabsContent>

        <TabsContent value="reviewed" className="flex-1 min-h-0 flex items-stretch">
          <aside className="w-96 border-r flex flex-col min-h-0">
            <div className="p-4 border-b shrink-0">
              <div className="relative">
                <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-muted-foreground" />
                <Input
                  placeholder="Search reviewed..."
                  value={reviewedSearchQuery}
                  onChange={(e) => setReviewedSearchQuery(e.target.value)}
                  className="pl-9"
                  data-testid="input-search-reviewed"
                />
              </div>
              <div className="mt-3 flex flex-wrap items-center justify-between gap-2">
                <div className="flex items-center gap-2">
                  <Select value={reviewedStatusFilter} onValueChange={(value: "all" | "approved" | "rejected") => setReviewedStatusFilter(value)}>
                    <SelectTrigger className="h-8 w-28" data-testid="select-reviewed-status">
                      <SelectValue />
                    </SelectTrigger>
                    <SelectContent>
                      <SelectItem value="all">All</SelectItem>
                      <SelectItem value="approved">Approved</SelectItem>
                      <SelectItem value="rejected">Rejected</SelectItem>
                    </SelectContent>
                  </Select>
                  <Select value={reviewedSortOrder} onValueChange={(value: "newest" | "oldest") => setReviewedSortOrder(value)}>
                    <SelectTrigger className="h-8 w-28" data-testid="select-reviewed-sort">
                      <SelectValue />
                    </SelectTrigger>
                    <SelectContent>
                      <SelectItem value="newest">Newest</SelectItem>
                      <SelectItem value="oldest">Oldest</SelectItem>
                    </SelectContent>
                  </Select>
                </div>
                <span className="text-sm text-muted-foreground whitespace-nowrap">
                  {filteredReviewedTickets.length} tickets
                </span>
              </div>
            </div>

            <div className="flex-1 min-h-0 overflow-y-auto" data-testid="panel-reviewed-list">
              <div className="p-4 space-y-3">
                {filteredReviewedTickets.map((ticket) => (
                  <div
                    key={ticket.id}
                    className={`p-3 rounded-lg border cursor-pointer transition-colors hover-elevate ${
                      selectedReviewedTicket === ticket.id ? 'bg-accent border-accent' : 'bg-card'
                    }`}
                    onClick={() => setSelectedReviewedTicket(ticket.id)}
                    data-testid={`card-reviewed-ticket-${ticket.id}`}
                  >
                    <div className="flex items-start justify-between gap-2">
                      <div className="min-w-0">
                        <p className="font-medium truncate">
                          {`${ticket.user.firstName || ''} ${ticket.user.lastName || ''}`.trim() || 'Unknown'}
                        </p>
                        <p className="text-xs text-muted-foreground truncate">
                          {ticket.company?.name || 'No company'}
                        </p>
                      </div>
                      <Badge variant={ticket.status === 'approved' ? 'default' : 'destructive'} className="shrink-0">
                        {ticket.status === 'approved' ? 'Approved' : 'Rejected'}
                      </Badge>
                    </div>
                    <div className="mt-2 flex items-center justify-between text-xs text-muted-foreground">
                      <span>{ticket.yardage} yards</span>
                      <span>{ticket.reviewedAt ? new Date(ticket.reviewedAt).toLocaleDateString() : 'N/A'}</span>
                    </div>
                  </div>
                ))}
              </div>
            </div>
          </aside>

          <main className="flex-1 min-h-0 overflow-y-auto" data-testid="panel-reviewed-details">
            <div className="p-8 max-w-3xl">
              {selectedReviewedTicketData ? (
                <div className="space-y-6">
                  <div className="flex items-start justify-between">
                    <div>
                      <h2 className="text-2xl font-semibold">
                        {`${selectedReviewedTicketData.user.firstName || ''} ${selectedReviewedTicketData.user.lastName || ''}`.trim() || 'Unknown'}
                      </h2>
                      <p className="text-muted-foreground">{selectedReviewedTicketData.company?.name || 'No company'}</p>
                    </div>
                    <Badge 
                      variant={selectedReviewedTicketData.status === 'approved' ? 'default' : 'destructive'}
                      className="text-sm"
                    >
                      {selectedReviewedTicketData.status === 'approved' ? 'Approved' : 'Rejected'}
                    </Badge>
                  </div>

                  <div className="grid gap-4 md:grid-cols-2">
                    <Card>
                      <CardHeader className="pb-2">
                        <CardTitle className="text-sm font-medium text-muted-foreground">Yardage</CardTitle>
                      </CardHeader>
                      <CardContent>
                        <p className="text-2xl font-bold">{selectedReviewedTicketData.yardage} yards</p>
                      </CardContent>
                    </Card>
                    <Card>
                      <CardHeader className="pb-2">
                        <CardTitle className="text-sm font-medium text-muted-foreground">Points Awarded</CardTitle>
                      </CardHeader>
                      <CardContent>
                        <p className="text-2xl font-bold">{selectedReviewedTicketData.pointsAwarded || 0} pts</p>
                      </CardContent>
                    </Card>
                  </div>

                  <Card>
                    <CardHeader className="pb-2">
                      <CardTitle className="text-sm font-medium text-muted-foreground">Dates</CardTitle>
                    </CardHeader>
                    <CardContent className="space-y-2">
                      <div className="flex justify-between text-sm">
                        <span className="text-muted-foreground">Submitted:</span>
                        <span>{new Date(selectedReviewedTicketData.submittedAt).toLocaleString()}</span>
                      </div>
                      <div className="flex justify-between text-sm">
                        <span className="text-muted-foreground">Reviewed:</span>
                        <span>{selectedReviewedTicketData.reviewedAt ? new Date(selectedReviewedTicketData.reviewedAt).toLocaleString() : 'N/A'}</span>
                      </div>
                    </CardContent>
                  </Card>

                  {selectedReviewedTicketData.adminNotes && (
                    <Card>
                      <CardHeader className="pb-2">
                        <CardTitle className="text-sm font-medium text-muted-foreground">Admin Notes</CardTitle>
                      </CardHeader>
                      <CardContent>
                        <p className="text-sm">{selectedReviewedTicketData.adminNotes}</p>
                      </CardContent>
                    </Card>
                  )}

                  {selectedReviewedTicketData.documentUrl && (
                    <Card>
                      <CardHeader className="pb-2">
                        <CardTitle className="text-sm font-medium text-muted-foreground">Ticket Document</CardTitle>
                      </CardHeader>
                      <CardContent>
                        <Button
                          variant="outline"
                          onClick={() => setReviewedDocumentDialogOpen(true)}
                          data-testid="button-view-document"
                        >
                          View Document
                        </Button>
                      </CardContent>
                    </Card>
                  )}

                  <Dialog open={reviewedDocumentDialogOpen} onOpenChange={setReviewedDocumentDialogOpen}>
                    <DialogContent className="max-w-4xl h-[90vh]">
                      <VisuallyHidden>
                        <DialogTitle>Document Viewer</DialogTitle>
                      </VisuallyHidden>
                      <div className="h-full overflow-auto">
                        {selectedReviewedTicketData?.documentUrl && (
                          <DocumentViewer
                            url={selectedReviewedTicketData.documentUrl}
                            className="w-full h-full object-contain"
                          />
                        )}
                      </div>
                    </DialogContent>
                  </Dialog>
                </div>
              ) : (
                <div className="text-muted-foreground">
                  {reviewedTickets.length === 0 ? 'No reviewed tickets' : 'Select a ticket to view details'}
                </div>
              )}
            </div>
          </main>
        </TabsContent>

        <TabsContent value="users" className="flex-1 h-0 overflow-auto m-0 p-6">
          <div className="max-w-5xl mx-auto space-y-6">
            <div className="flex items-center justify-between">
              <div>
                <h2 className="text-2xl font-semibold">User Management</h2>
                <p className="text-sm text-muted-foreground mt-1">
                  {isFullAdmin ? "Manage user roles and generate admin invites" : "View user accounts and their details"}
                </p>
              </div>
              {isFullAdmin && (
                <Dialog open={inviteDialogOpen} onOpenChange={setInviteDialogOpen}>
                  <DialogTrigger asChild>
                    <Button className="gap-2" data-testid="button-create-invite">
                      <UserPlus className="h-4 w-4" />
                      Create Admin Invite
                    </Button>
                  </DialogTrigger>
                <DialogContent>
                  <DialogHeader>
                    <DialogTitle>Create Admin Invite Link</DialogTitle>
                    <DialogDescription>
                      Generate a secure one-time link to invite someone as an admin
                    </DialogDescription>
                  </DialogHeader>
                  <div className="space-y-4 py-4">
                    <div className="space-y-2">
                      <Label htmlFor="expiry">Expiry (hours)</Label>
                      <Input
                        id="expiry"
                        type="number"
                        min="1"
                        max="168"
                        value={expiryHours}
                        onChange={(e) => setExpiryHours(e.target.value)}
                        data-testid="input-expiry-hours"
                      />
                      <p className="text-xs text-muted-foreground">
                        Link will expire in {expiryHours} hours (max 168 hours / 7 days)
                      </p>
                    </div>
                    {generatedInvite && (
                      <div className="space-y-2">
                        <Label>Invite Link</Label>
                        <div className="flex gap-2">
                          <Input
                            value={`${window.location.origin}/admin-invite/${generatedInvite.token}`}
                            readOnly
                            data-testid="text-invite-link"
                          />
                          <Button
                            variant="outline"
                            size="icon"
                            onClick={() => handleCopyInvite(generatedInvite.token)}
                            data-testid="button-copy-invite"
                          >
                            {copiedInvite ? <Check className="h-4 w-4" /> : <Copy className="h-4 w-4" />}
                          </Button>
                        </div>
                        <p className="text-xs text-muted-foreground">
                          Expires: {new Date(generatedInvite.expiresAt).toLocaleString()}
                        </p>
                      </div>
                    )}
                  </div>
                  <DialogFooter>
                    {!generatedInvite ? (
                      <Button 
                        onClick={handleGenerateInvite}
                        disabled={createInviteMutation.isPending}
                        data-testid="button-generate-invite"
                      >
                        <Link2 className="h-4 w-4 mr-2" />
                        {createInviteMutation.isPending ? "Generating..." : "Generate Link"}
                      </Button>
                    ) : (
                      <Button 
                        variant="outline"
                        onClick={() => {
                          setInviteDialogOpen(false);
                          setGeneratedInvite(null);
                        }}
                        data-testid="button-close-dialog"
                      >
                        Close
                      </Button>
                    )}
                  </DialogFooter>
                </DialogContent>
              </Dialog>
              )}
            </div>

            <div className="border rounded-lg">
              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead>Name</TableHead>
                    <TableHead>Email</TableHead>
                    <TableHead>Role</TableHead>
                    <TableHead>Status</TableHead>
                    <TableHead className="text-right">Actions</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {allUsers.map((user) => (
                    <TableRow key={user.id} data-testid={`row-user-${user.id}`}>
                      <TableCell className="font-medium">
                        {user.firstName && user.lastName 
                          ? `${user.firstName} ${user.lastName}`
                          : user.email}
                      </TableCell>
                      <TableCell className="text-muted-foreground">
                        {user.email}
                      </TableCell>
                      <TableCell>
                        {isFullAdmin ? (
                          <Select
                            value={user.role}
                            onValueChange={(newRole) => handleRoleChange(user.id, newRole)}
                            disabled={roleChangeMutation.isPending}
                          >
                            <SelectTrigger className="w-[180px]" data-testid={`select-role-${user.id}`}>
                              <SelectValue />
                            </SelectTrigger>
                            <SelectContent>
                              <SelectItem value="customer">Customer</SelectItem>
                              <SelectItem value="operations_admin">Operations Admin</SelectItem>
                              <SelectItem value="admin">Admin</SelectItem>
                            </SelectContent>
                          </Select>
                        ) : (
                          <Badge variant="outline" className="capitalize">{user.role.replace('_', ' ')}</Badge>
                        )}
                      </TableCell>
                      <TableCell>
                        <Badge 
                          variant={user.deletedAt ? 'destructive' : 'secondary'} 
                          data-testid={`badge-status-${user.id}`}
                        >
                          {user.deletedAt ? 'Deleted' : 'Active'}
                        </Badge>
                      </TableCell>
                      <TableCell className="text-right">
                        {isFullAdmin ? (
                          <div className="flex items-center justify-end gap-2">
                            {user.deletedAt ? (
                              <Button
                                variant="outline"
                                size="sm"
                                onClick={() => {
                                  if (window.confirm('Are you sure you want to restore this user?')) {
                                    restoreUserMutation.mutate(user.id);
                                  }
                                }}
                                disabled={restoreUserMutation.isPending}
                                data-testid={`button-restore-${user.id}`}
                              >
                                <RefreshCw className="h-4 w-4 mr-2" />
                                Restore
                              </Button>
                            ) : (
                              <Button
                                variant="outline"
                                size="sm"
                                onClick={() => {
                                  if (window.confirm('Are you sure you want to delete this user? They can be restored later.')) {
                                    deleteUserMutation.mutate(user.id);
                                  }
                                }}
                                disabled={deleteUserMutation.isPending}
                                data-testid={`button-delete-${user.id}`}
                              >
                                <Trash2 className="h-4 w-4 mr-2" />
                                Delete
                              </Button>
                            )}
                          </div>
                        ) : (
                          <span className="text-sm text-muted-foreground">-</span>
                        )}
                      </TableCell>
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
            </div>

            {allUsers.length === 0 && (
              <div className="text-center py-12 text-muted-foreground">
                No users found
              </div>
            )}
          </div>
        </TabsContent>

        {isFullAdmin && (
          <TabsContent value="rewards" className="flex-1 h-0 overflow-y-auto m-0 p-6">
            <AdminRewardsManagement />
          </TabsContent>
        )}

        {hasAdminAccess && (
          <TabsContent value="redemptions" className="flex-1 h-0 overflow-auto m-0 p-6">
            <AdminRedemptionsManagement />
          </TabsContent>
        )}

        <TabsContent value="companies" className="flex-1 h-0 overflow-auto p-6">
          <div className="max-w-5xl mx-auto space-y-6">
            <div>
              <h2 className="text-2xl font-semibold">Company Management</h2>
              <p className="text-sm text-muted-foreground mt-1">
                View and manage companies, fix name typos, and see which users belong to each company
              </p>
            </div>

            <Card>
              <CardHeader>
                <CardTitle>All Companies ({allCompanies.length})</CardTitle>
                <CardDescription>
                  Companies with 0 users can be deleted. Click on a company to view its users.
                </CardDescription>
              </CardHeader>
              <CardContent>
                <div className="space-y-2">
                  {allCompanies.length === 0 ? (
                    <div className="text-center py-8 text-muted-foreground">
                      No companies found
                    </div>
                  ) : (
                    allCompanies.map((company) => (
                      <CompanyRow
                        key={company.id}
                        company={company}
                        isExpanded={expandedCompany === company.id}
                        isEditing={editingCompany?.id === company.id}
                        newCompanyName={newCompanyName}
                        onToggleExpand={() => setExpandedCompany(expandedCompany === company.id ? null : company.id)}
                        onStartEdit={() => {
                          setEditingCompany({ id: company.id, name: company.name });
                          setNewCompanyName(company.name);
                        }}
                        onCancelEdit={() => {
                          setEditingCompany(null);
                          setNewCompanyName("");
                        }}
                        onSaveEdit={() => {
                          if (newCompanyName.trim()) {
                            updateCompanyMutation.mutate({ companyId: company.id, name: newCompanyName.trim() });
                          }
                        }}
                        onDelete={() => {
                          if (confirm(`Are you sure you want to delete ${company.name}? This will also delete all associated tickets and redemptions.`)) {
                            deleteCompanyMutation.mutate(company.id);
                          }
                        }}
                        onNameChange={setNewCompanyName}
                        allCompanies={allCompanies}
                        isFullAdmin={isFullAdmin}
                      />
                    ))
                  )}
                </div>
              </CardContent>
            </Card>
          </div>
        </TabsContent>

        {isFullAdmin && (
          <TabsContent value="emails" className="flex-1 h-0 overflow-y-auto m-0 p-6">
            <div className="max-w-5xl mx-auto space-y-6">
              <div>
                <h2 className="text-2xl font-semibold">Email Center</h2>
                <p className="text-sm text-muted-foreground mt-1">
                  Send bulk emails to customers and admins, and track email delivery status
                </p>
              </div>

              <div className="grid gap-6 md:grid-cols-2 lg:grid-cols-3">
                <Card>
                  <CardHeader>
                    <CardTitle className="flex items-center gap-2">
                      <Calendar className="h-5 w-5" />
                      Weekly Ticket Digest
                    </CardTitle>
                    <CardDescription>
                      Send a summary of tickets reviewed in the past week to all customers with reviewed tickets
                    </CardDescription>
                  </CardHeader>
                  <CardContent>
                    <Button 
                      className="w-full"
                      onClick={() => sendWeeklyDigestMutation.mutate()}
                      disabled={sendWeeklyDigestMutation.isPending}
                      data-testid="button-send-weekly-digest"
                    >
                      {sendWeeklyDigestMutation.isPending ? "Sending..." : "Send Weekly Digest"}
                    </Button>
                  </CardContent>
                </Card>

                <Card>
                  <CardHeader>
                    <CardTitle className="flex items-center gap-2">
                      <Mail className="h-5 w-5" />
                      Weekly Admin Reminders
                    </CardTitle>
                    <CardDescription>
                      Remind operations admins about pending tickets awaiting review
                    </CardDescription>
                  </CardHeader>
                  <CardContent>
                    <Button 
                      className="w-full"
                      onClick={() => sendWeeklyRemindersMutation.mutate()}
                      disabled={sendWeeklyRemindersMutation.isPending}
                      data-testid="button-send-weekly-reminders"
                    >
                      {sendWeeklyRemindersMutation.isPending ? "Sending..." : "Send Weekly Reminders"}
                    </Button>
                  </CardContent>
                </Card>

                <Card>
                  <CardHeader>
                    <CardTitle className="flex items-center gap-2">
                      <TrendingUp className="h-5 w-5" />
                      Monthly Company Updates
                    </CardTitle>
                    <CardDescription>
                      Send monthly progress updates to all customers showing their company's stats
                    </CardDescription>
                  </CardHeader>
                  <CardContent>
                    <Button 
                      className="w-full"
                      onClick={() => sendMonthlyUpdatesMutation.mutate()}
                      disabled={sendMonthlyUpdatesMutation.isPending}
                      data-testid="button-send-monthly-updates"
                    >
                      {sendMonthlyUpdatesMutation.isPending ? "Sending..." : "Send Monthly Updates"}
                    </Button>
                  </CardContent>
                </Card>
              </div>

              <Card>
                <CardHeader>
                  <CardTitle>Email Send History</CardTitle>
                  <CardDescription>
                    Track when bulk emails were sent and their delivery status
                  </CardDescription>
                </CardHeader>
                <CardContent>
                  {emailHistory.length === 0 ? (
                    <div className="text-center py-8 text-muted-foreground">
                      No emails sent yet. Use the buttons above to send your first bulk email.
                    </div>
                  ) : (
                    <div className="space-y-3">
                      {emailHistory.map((record) => (
                        <div 
                          key={record.id}
                          className="flex items-center justify-between p-4 border rounded-lg"
                        >
                          <div className="flex-1">
                            <div className="flex items-center gap-3">
                              <Badge variant={record.status === 'success' ? 'default' : 'destructive'}>
                                {record.status === 'success' ? 'Sent' : 'Failed'}
                              </Badge>
                              <span className="font-medium">{record.type}</span>
                            </div>
                            <div className="text-sm text-muted-foreground mt-1">
                              {record.recipientCount} recipient{record.recipientCount !== 1 ? 's' : ''} • {new Date(record.sentAt).toLocaleString()}
                            </div>
                          </div>
                        </div>
                      ))}
                    </div>
                  )}
                </CardContent>
              </Card>
            </div>
          </TabsContent>
        )}

        {/* Settings Tab - Full Admins only */}
        {isFullAdmin && (
          <TabsContent value="settings" className="flex-1 h-0 overflow-y-auto m-0 p-6">
            <div className="max-w-4xl mx-auto space-y-6">
              <div className="flex items-center justify-between">
                <h2 className="text-2xl font-bold">System Settings</h2>
              </div>

              {/* SharePoint & Retention Section */}
              <Card>
                <CardHeader>
                  <CardTitle className="flex items-center gap-2">
                    <Cloud className="h-5 w-5" />
                    SharePoint Backup & Retention
                  </CardTitle>
                  <CardDescription>
                    Manage ticket backups to SharePoint and data retention policies. 
                    Tickets are automatically backed up to SharePoint when reviewed.
                  </CardDescription>
                </CardHeader>
                <CardContent className="space-y-4">
                  <RetentionManager />
                </CardContent>
              </Card>

              {/* Backup Issues Section */}
              <Card>
                <CardHeader>
                  <CardTitle className="flex items-center gap-2">
                    <AlertTriangle className="h-5 w-5" />
                    Backup Issues
                  </CardTitle>
                  <CardDescription>
                    Tickets that failed to backup to SharePoint. Retry backups for individual tickets or all at once.
                  </CardDescription>
                </CardHeader>
                <CardContent className="space-y-4">
                  <BackupIssuesManager />
                </CardContent>
              </Card>

              {/* Request Backup Section */}
              <Card>
                <CardHeader>
                  <CardTitle className="flex items-center gap-2">
                    <Mail className="h-5 w-5" />
                    Request Backup
                  </CardTitle>
                  <CardDescription>
                    Submit a request to retrieve a customer's backup from SharePoint.
                    An email notification will be sent to all admins with the request details.
                  </CardDescription>
                </CardHeader>
                <CardContent>
                  <BackupRequestForm />
                </CardContent>
              </Card>
            </div>
          </TabsContent>
        )}
      </Tabs>
    </div>
  );
}

// Retention Manager Component
function RetentionManager() {
  const { toast } = useToast();
  const [isRunning, setIsRunning] = useState(false);
  const [daysOld, setDaysOld] = useState(60);

  const { data: retentionStatus, isLoading, refetch } = useQuery<{
    daysOld: number;
    eligibleCount: number;
    tickets: Array<{
      id: string;
      companyName: string;
      customerName: string;
      submittedAt: string;
      backedUpAt: string;
      status: string;
      sharepointUrl: string | null;
    }>;
  }>({
    queryKey: ["/api/admin/retention/status", daysOld],
    queryFn: async () => {
      const response = await fetch(`/api/admin/retention/status?daysOld=${daysOld}`, {
        credentials: "include",
      });
      if (!response.ok) throw new Error("Failed to fetch retention status");
      return response.json();
    },
  });

  const runCleanupMutation = useMutation({
    mutationFn: async ({ dryRun }: { dryRun: boolean }) => {
      const response = await fetch("/api/admin/retention/cleanup", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        credentials: "include",
        body: JSON.stringify({ daysOld, dryRun }),
      });
      if (!response.ok) throw new Error("Failed to run cleanup");
      return response.json();
    },
    onSuccess: (data) => {
      if (data.dryRun) {
        toast({
          title: "Dry Run Complete",
          description: `Found ${data.ticketsFound} ticket(s) eligible for cleanup.`,
        });
      } else {
        toast({
          title: "Cleanup Complete",
          description: data.message,
        });
        refetch();
      }
      setIsRunning(false);
    },
    onError: (error: any) => {
      toast({
        title: "Cleanup Failed",
        description: error.message || "Something went wrong",
        variant: "destructive",
      });
      setIsRunning(false);
    },
  });

  const handleDryRun = () => {
    setIsRunning(true);
    runCleanupMutation.mutate({ dryRun: true });
  };

  const handleCleanup = () => {
    if (!window.confirm(
      `Are you sure you want to permanently delete ${retentionStatus?.eligibleCount || 0} ticket(s)?\n\n` +
      `These tickets have already been backed up to SharePoint and are older than ${daysOld} days.\n\n` +
      `This action cannot be undone.`
    )) {
      return;
    }
    setIsRunning(true);
    runCleanupMutation.mutate({ dryRun: false });
  };

  return (
    <div className="space-y-4">
      <div className="flex items-center gap-4">
        <div className="flex items-center gap-2">
          <Label htmlFor="retention-days">Retention Period (days):</Label>
          <Input
            id="retention-days"
            type="number"
            value={daysOld}
            onChange={(e) => setDaysOld(parseInt(e.target.value) || 60)}
            className="w-20"
            min={1}
            max={365}
            data-testid="input-retention-days"
          />
        </div>
        <Button
          variant="outline"
          size="sm"
          onClick={() => refetch()}
          disabled={isLoading}
          data-testid="button-refresh-retention"
        >
          <RefreshCw className={`h-4 w-4 mr-2 ${isLoading ? 'animate-spin' : ''}`} />
          Refresh
        </Button>
      </div>

      {isLoading ? (
        <div className="text-center py-8 text-muted-foreground">Loading retention status...</div>
      ) : (
        <>
          <div className="p-4 bg-muted rounded-lg">
            <div className="flex items-center justify-between">
              <div>
                <p className="font-medium">
                  {retentionStatus?.eligibleCount || 0} ticket(s) eligible for cleanup
                </p>
                <p className="text-sm text-muted-foreground">
                  Backed up tickets older than {daysOld} days will be removed from the system
                </p>
              </div>
              <div className="flex gap-2">
                <Button
                  variant="outline"
                  onClick={handleDryRun}
                  disabled={isRunning || !retentionStatus?.eligibleCount}
                  data-testid="button-dry-run"
                >
                  Preview Cleanup
                </Button>
                <Button
                  variant="destructive"
                  onClick={handleCleanup}
                  disabled={isRunning || !retentionStatus?.eligibleCount}
                  data-testid="button-run-cleanup"
                >
                  {isRunning ? (
                    <>
                      <RefreshCw className="h-4 w-4 mr-2 animate-spin" />
                      Running...
                    </>
                  ) : (
                    <>
                      <Trash2 className="h-4 w-4 mr-2" />
                      Run Cleanup
                    </>
                  )}
                </Button>
              </div>
            </div>
          </div>

          {retentionStatus && retentionStatus.tickets.length > 0 && (
            <div className="border rounded-lg overflow-hidden">
              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead>Ticket ID</TableHead>
                    <TableHead>Company</TableHead>
                    <TableHead>Customer</TableHead>
                    <TableHead>Submitted</TableHead>
                    <TableHead>Backed Up</TableHead>
                    <TableHead>Status</TableHead>
                    <TableHead>SharePoint</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {retentionStatus.tickets.map((ticket) => (
                    <TableRow key={ticket.id}>
                      <TableCell className="font-mono text-xs">
                        {ticket.id.slice(0, 8)}...
                      </TableCell>
                      <TableCell>{ticket.companyName}</TableCell>
                      <TableCell>{ticket.customerName}</TableCell>
                      <TableCell className="text-sm">
                        {new Date(ticket.submittedAt).toLocaleDateString()}
                      </TableCell>
                      <TableCell className="text-sm">
                        {ticket.backedUpAt ? new Date(ticket.backedUpAt).toLocaleDateString() : '-'}
                      </TableCell>
                      <TableCell>
                        <Badge variant={ticket.status === 'approved' ? 'default' : 'secondary'}>
                          {ticket.status}
                        </Badge>
                      </TableCell>
                      <TableCell>
                        {ticket.sharepointUrl ? (
                          <a
                            href={ticket.sharepointUrl}
                            target="_blank"
                            rel="noopener noreferrer"
                            className="text-primary hover:underline text-sm"
                            data-testid={`link-sharepoint-${ticket.id}`}
                          >
                            View
                          </a>
                        ) : (
                          <span className="text-muted-foreground text-sm">-</span>
                        )}
                      </TableCell>
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
            </div>
          )}

          <div className="flex items-start gap-2 p-4 bg-amber-50 dark:bg-amber-950/30 border border-amber-200 dark:border-amber-800 rounded-lg">
            <AlertTriangle className="h-5 w-5 text-amber-600 dark:text-amber-500 shrink-0 mt-0.5" />
            <div className="text-sm">
              <p className="font-medium text-amber-800 dark:text-amber-200">Important Notes:</p>
              <ul className="mt-1 text-amber-700 dark:text-amber-300 list-disc list-inside space-y-1">
                <li>Only tickets that have been successfully backed up to SharePoint are eligible for cleanup</li>
                <li>Documents are permanently deleted from this system (backups remain in SharePoint)</li>
                <li>You can set up a scheduled cron job to run cleanup automatically</li>
              </ul>
            </div>
          </div>
        </>
      )}
    </div>
  );
}

// Backup Issues Manager Component
function BackupIssuesManager() {
  const { toast } = useToast();
  const [retryingId, setRetryingId] = useState<string | null>(null);
  const [retryingAll, setRetryingAll] = useState(false);

  const { data: backupStatus, isLoading, refetch } = useQuery<{
    count: number;
    tickets: Array<{
      id: string;
      companyName: string;
      customerName: string;
      customerEmail: string;
      status: string;
      yardage: number;
      submittedAt: string;
      reviewedAt: string;
      documentUrl: string;
      backupError: string | null;
      backupAttempts: number;
      lastBackupAttempt: string | null;
    }>;
  }>({
    queryKey: ["/api/admin/backup/status"],
    queryFn: async () => {
      const response = await fetch("/api/admin/backup/status", {
        credentials: "include",
      });
      if (!response.ok) throw new Error("Failed to fetch backup status");
      return response.json();
    },
  });

  const retryMutation = useMutation({
    mutationFn: async (ticketId: string) => {
      const response = await fetch(`/api/admin/backup/retry/${ticketId}`, {
        method: "POST",
        credentials: "include",
      });
      if (!response.ok) {
        const error = await response.json();
        throw new Error(error.message || "Failed to retry backup");
      }
      return response.json();
    },
    onSuccess: (data) => {
      if (data.success) {
        toast({
          title: "Backup Successful",
          description: "Ticket has been backed up to SharePoint",
        });
      } else {
        toast({
          title: "Backup Failed",
          description: data.error || "Backup could not be completed",
          variant: "destructive",
        });
      }
      setRetryingId(null);
      refetch();
    },
    onError: (error: any) => {
      toast({
        title: "Backup Failed",
        description: error.message || "Something went wrong",
        variant: "destructive",
      });
      setRetryingId(null);
    },
  });

  const retryAllMutation = useMutation({
    mutationFn: async () => {
      const response = await fetch("/api/admin/backup/retry-all", {
        method: "POST",
        credentials: "include",
      });
      if (!response.ok) throw new Error("Failed to retry backups");
      return response.json();
    },
    onSuccess: (data) => {
      toast({
        title: "Retry Complete",
        description: data.message,
      });
      setRetryingAll(false);
      refetch();
    },
    onError: (error: any) => {
      toast({
        title: "Retry Failed",
        description: error.message || "Something went wrong",
        variant: "destructive",
      });
      setRetryingAll(false);
    },
  });

  const handleRetry = (ticketId: string) => {
    setRetryingId(ticketId);
    retryMutation.mutate(ticketId);
  };

  const handleRetryAll = () => {
    if (!window.confirm(
      `Are you sure you want to retry backups for ${backupStatus?.count || 0} ticket(s)?\n\n` +
      `This may take some time depending on the number of tickets.`
    )) {
      return;
    }
    setRetryingAll(true);
    retryAllMutation.mutate();
  };

  return (
    <div className="space-y-4">
      <div className="flex items-center gap-4">
        <Button
          variant="outline"
          size="sm"
          onClick={() => refetch()}
          disabled={isLoading}
          data-testid="button-refresh-backup-status"
        >
          <RefreshCw className={`h-4 w-4 mr-2 ${isLoading ? 'animate-spin' : ''}`} />
          Refresh
        </Button>
        {(backupStatus?.count || 0) > 0 && (
          <Button
            variant="default"
            size="sm"
            onClick={handleRetryAll}
            disabled={retryingAll}
            data-testid="button-retry-all-backups"
          >
            {retryingAll ? (
              <>
                <RefreshCw className="h-4 w-4 mr-2 animate-spin" />
                Retrying...
              </>
            ) : (
              <>
                <Cloud className="h-4 w-4 mr-2" />
                Retry All ({backupStatus?.count || 0})
              </>
            )}
          </Button>
        )}
      </div>

      {isLoading ? (
        <div className="text-center py-8 text-muted-foreground">Loading backup status...</div>
      ) : !backupStatus?.count ? (
        <div className="p-4 bg-green-50 dark:bg-green-950/30 border border-green-200 dark:border-green-800 rounded-lg">
          <div className="flex items-center gap-2 text-green-700 dark:text-green-300">
            <CheckCircle2 className="h-5 w-5" />
            <span>All reviewed tickets have been successfully backed up to SharePoint.</span>
          </div>
        </div>
      ) : (
        <>
          <div className="p-4 bg-amber-50 dark:bg-amber-950/30 border border-amber-200 dark:border-amber-800 rounded-lg">
            <div className="flex items-center gap-2 text-amber-700 dark:text-amber-300">
              <AlertTriangle className="h-5 w-5" />
              <span className="font-medium">{backupStatus.count} ticket(s) failed to backup</span>
            </div>
          </div>

          <div className="border rounded-lg overflow-hidden">
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>Ticket ID</TableHead>
                  <TableHead>Company</TableHead>
                  <TableHead>Customer</TableHead>
                  <TableHead>Status</TableHead>
                  <TableHead>Error</TableHead>
                  <TableHead>Attempts</TableHead>
                  <TableHead>Action</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {backupStatus.tickets.map((ticket) => (
                  <TableRow key={ticket.id}>
                    <TableCell className="font-mono text-xs">
                      {ticket.id.slice(0, 8)}...
                    </TableCell>
                    <TableCell>{ticket.companyName}</TableCell>
                    <TableCell>{ticket.customerName}</TableCell>
                    <TableCell>
                      <Badge variant={ticket.status === 'approved' ? 'default' : 'secondary'}>
                        {ticket.status}
                      </Badge>
                    </TableCell>
                    <TableCell className="text-xs text-muted-foreground max-w-[200px] truncate" title={ticket.backupError || 'No error recorded'}>
                      {ticket.backupError || 'Unknown error'}
                    </TableCell>
                    <TableCell className="text-center">
                      {ticket.backupAttempts}
                    </TableCell>
                    <TableCell>
                      <Button
                        size="sm"
                        variant="outline"
                        onClick={() => handleRetry(ticket.id)}
                        disabled={retryingId === ticket.id}
                        data-testid={`button-retry-backup-${ticket.id}`}
                      >
                        {retryingId === ticket.id ? (
                          <RefreshCw className="h-4 w-4 animate-spin" />
                        ) : (
                          'Retry'
                        )}
                      </Button>
                    </TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          </div>
        </>
      )}
    </div>
  );
}

function BackupRequestForm() {
  const { toast } = useToast();
  const [isOpen, setIsOpen] = useState(false);
  const [requesterName, setRequesterName] = useState("");
  const [requesterEmail, setRequesterEmail] = useState("");
  const [customerName, setCustomerName] = useState("");
  const [companyName, setCompanyName] = useState("");

  const submitMutation = useMutation({
    mutationFn: async (data: {
      requesterName: string;
      requesterEmail: string;
      customerName: string;
      companyName: string;
    }) => {
      const response = await fetch("/api/admin/backup-request", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        credentials: "include",
        body: JSON.stringify(data),
      });
      if (!response.ok) {
        const error = await response.json();
        throw new Error(error.message || "Failed to submit request");
      }
      return response.json();
    },
    onSuccess: (data) => {
      toast({
        title: "Request Submitted",
        description: `Backup request sent to ${data.emailsSent} admin(s)`,
      });
      setIsOpen(false);
      setRequesterName("");
      setRequesterEmail("");
      setCustomerName("");
      setCompanyName("");
    },
    onError: (error: any) => {
      toast({
        title: "Request Failed",
        description: error.message || "Something went wrong",
        variant: "destructive",
      });
    },
  });

  const handleSubmit = () => {
    if (!requesterName || !requesterEmail || !customerName || !companyName) {
      toast({
        title: "Missing Information",
        description: "Please fill in all fields",
        variant: "destructive",
      });
      return;
    }
    submitMutation.mutate({
      requesterName,
      requesterEmail,
      customerName,
      companyName,
    });
  };

  return (
    <div>
      <Dialog open={isOpen} onOpenChange={setIsOpen}>
        <DialogTrigger asChild>
          <Button data-testid="button-request-backup">
            <Mail className="h-4 w-4 mr-2" />
            Request Backup
          </Button>
        </DialogTrigger>
        <DialogContent data-testid="dialog-backup-request">
          <DialogHeader>
            <DialogTitle>Request Customer Backup</DialogTitle>
            <DialogDescription>
              Submit a request to retrieve a customer's backup from SharePoint. 
              An email will be sent to all administrators with the request details.
            </DialogDescription>
          </DialogHeader>
          <div className="space-y-4 py-4">
            <div className="space-y-2">
              <Label htmlFor="requester-name">Requester Name</Label>
              <Input
                id="requester-name"
                placeholder="Your name"
                value={requesterName}
                onChange={(e) => setRequesterName(e.target.value)}
                data-testid="input-requester-name"
              />
            </div>
            <div className="space-y-2">
              <Label htmlFor="requester-email">Requester Email</Label>
              <Input
                id="requester-email"
                type="email"
                placeholder="your@email.com"
                value={requesterEmail}
                onChange={(e) => setRequesterEmail(e.target.value)}
                data-testid="input-requester-email"
              />
            </div>
            <div className="space-y-2">
              <Label htmlFor="customer-name">Customer Name</Label>
              <Input
                id="customer-name"
                placeholder="Name of customer to retrieve backup for"
                value={customerName}
                onChange={(e) => setCustomerName(e.target.value)}
                data-testid="input-customer-name"
              />
            </div>
            <div className="space-y-2">
              <Label htmlFor="company-name">Customer Company</Label>
              <Input
                id="company-name"
                placeholder="Company name"
                value={companyName}
                onChange={(e) => setCompanyName(e.target.value)}
                data-testid="input-company-name"
              />
            </div>
          </div>
          <DialogFooter>
            <Button 
              variant="outline" 
              onClick={() => setIsOpen(false)}
              data-testid="button-cancel-backup-request"
            >
              Cancel
            </Button>
            <Button 
              onClick={handleSubmit}
              disabled={submitMutation.isPending}
              data-testid="button-submit-backup-request"
            >
              {submitMutation.isPending ? "Submitting..." : "Submit Request"}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}

function CompanyRow({
  company,
  isExpanded,
  isEditing,
  newCompanyName,
  onToggleExpand,
  onStartEdit,
  onCancelEdit,
  onSaveEdit,
  onDelete,
  onNameChange,
  allCompanies,
  isFullAdmin,
}: {
  company: Company & { userCount: number };
  isExpanded: boolean;
  isEditing: boolean;
  newCompanyName: string;
  onToggleExpand: () => void;
  onStartEdit: () => void;
  onCancelEdit: () => void;
  onSaveEdit: () => void;
  onDelete: () => void;
  onNameChange: (name: string) => void;
  allCompanies: (Company & { userCount: number })[];
  isFullAdmin: boolean;
}) {
  const { toast } = useToast();
  const queryClient = useQueryClient();

  const { data: companyUsers = [] } = useQuery<User[]>({
    queryKey: ["/api/admin/companies", company.id, "users"],
    enabled: isExpanded,
  });

  const reassignUserMutation = useMutation({
    mutationFn: async ({ userId, oldCompanyId, newCompanyId }: { userId: string; oldCompanyId: string; newCompanyId: string }) => {
      await apiRequest("PATCH", `/api/admin/users/${userId}/company`, { companyId: newCompanyId });
      return { oldCompanyId, newCompanyId };
    },
    onSuccess: ({ oldCompanyId, newCompanyId }) => {
      // Invalidate all company-related queries
      queryClient.invalidateQueries({ queryKey: ["/api/admin/companies"] });
      queryClient.invalidateQueries({ queryKey: ["/api/admin/users"] });
      // Invalidate specific company user lists (both old and new companies)
      queryClient.invalidateQueries({ queryKey: ["/api/admin/companies", oldCompanyId, "users"] });
      queryClient.invalidateQueries({ queryKey: ["/api/admin/companies", newCompanyId, "users"] });
      toast({
        title: "User Reassigned",
        description: "User has been moved to the new company",
      });
    },
    onError: (error: any) => {
      toast({
        title: "Failed to reassign user",
        description: error.message || "Something went wrong",
        variant: "destructive",
      });
    },
  });

  return (
    <div className="border rounded-lg overflow-hidden" data-testid={`company-${company.id}`}>
      <div className="p-4 bg-card hover-elevate flex items-center justify-between gap-4">
        <div className="flex items-center gap-3 flex-1 min-w-0">
          <Button
            variant="ghost"
            size="icon"
            onClick={onToggleExpand}
            data-testid={`button-toggle-${company.id}`}
          >
            {isExpanded ? (
              <ChevronDown className="h-4 w-4" />
            ) : (
              <ChevronRight className="h-4 w-4" />
            )}
          </Button>
          
          {isEditing ? (
            <div className="flex items-center gap-2 flex-1">
              <Input
                value={newCompanyName}
                onChange={(e) => onNameChange(e.target.value)}
                className="flex-1"
                placeholder="Company name"
                data-testid={`input-company-name-${company.id}`}
              />
              <Button
                size="sm"
                onClick={onSaveEdit}
                disabled={!newCompanyName.trim()}
                data-testid={`button-save-${company.id}`}
              >
                Save
              </Button>
              <Button
                size="sm"
                variant="ghost"
                onClick={onCancelEdit}
                data-testid={`button-cancel-${company.id}`}
              >
                Cancel
              </Button>
            </div>
          ) : (
            <div className="flex-1 min-w-0">
              <div className="flex items-center gap-2">
                <h3 className="font-medium truncate" data-testid={`text-company-name-${company.id}`}>
                  {company.name}
                </h3>
                <Badge variant="secondary" data-testid={`badge-user-count-${company.id}`}>
                  {company.userCount ?? 0} {(company.userCount ?? 0) === 1 ? 'user' : 'users'}
                </Badge>
              </div>
              <div className="text-sm text-muted-foreground mt-1">
                {company.totalPoints.toLocaleString()} Yards • {getTierName(company.currentTier)}
              </div>
            </div>
          )}
        </div>

        {!isEditing && isFullAdmin && (
          <div className="flex items-center gap-2">
            <Button
              variant="ghost"
              size="icon"
              onClick={onStartEdit}
              data-testid={`button-edit-${company.id}`}
            >
              <Edit className="h-4 w-4" />
            </Button>
            <Button
              variant="ghost"
              size="icon"
              onClick={onDelete}
              disabled={(company.userCount ?? 0) > 0}
              data-testid={`button-delete-${company.id}`}
              title={company.userCount > 0 ? "Cannot delete company with users" : "Delete company"}
            >
              <Trash2 className="h-4 w-4" />
            </Button>
          </div>
        )}
      </div>

      {isExpanded && (
        <div className="border-t bg-muted/30">
          <div className="p-4">
            <h4 className="text-sm font-medium mb-3">Users in this company ({companyUsers.length})</h4>
            {companyUsers.length === 0 ? (
              <p className="text-sm text-muted-foreground">No users in this company</p>
            ) : (
              <div className="space-y-2">
                {companyUsers.map((user) => (
                  <div
                    key={user.id}
                    className="flex items-center justify-between gap-3 p-3 bg-card rounded border"
                    data-testid={`user-${user.id}`}
                  >
                    <div className="flex-1 min-w-0">
                      <div className="font-medium">
                        {user.firstName} {user.lastName}
                      </div>
                      <div className="text-sm text-muted-foreground truncate">{user.email}</div>
                    </div>
                    <div className="flex items-center gap-2">
                      <Badge variant={user.role === 'admin' ? 'default' : 'secondary'}>
                        {user.role}
                      </Badge>
                      <Select
                        value={user.companyId}
                        onValueChange={(newCompanyId: string) => {
                          if (newCompanyId !== user.companyId) {
                            reassignUserMutation.mutate({ 
                              userId: user.id, 
                              oldCompanyId: user.companyId,
                              newCompanyId 
                            });
                          }
                        }}
                        disabled={reassignUserMutation.isPending}
                      >
                        <SelectTrigger className="w-[200px]" data-testid={`select-company-${user.id}`}>
                          <SelectValue />
                        </SelectTrigger>
                        <SelectContent>
                          {allCompanies.map((c) => (
                            <SelectItem key={c.id} value={c.id}>
                              {c.name}
                            </SelectItem>
                          ))}
                        </SelectContent>
                      </Select>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  );
}

function AdminRewardsManagement() {
  const [isCreating, setIsCreating] = useState(false);
  const [editingReward, setEditingReward] = useState<Reward | null>(null);
  const { toast } = useToast();
  const queryClient = useQueryClient();

  const { data: rewards = [] } = useQuery<Reward[]>({
    queryKey: ["/api/admin/rewards"],
  });

  const createRewardMutation = useMutation({
    mutationFn: async (data: any) => {
      await apiRequest("POST", "/api/admin/rewards", data);
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["/api/admin/rewards"] });
      setIsCreating(false);
      toast({
        title: "Reward created",
        description: "The reward has been added to the catalog",
      });
    },
    onError: (error: any) => {
      toast({
        title: "Failed to create reward",
        description: error.message || "Something went wrong",
        variant: "destructive",
      });
    },
  });

  const updateRewardMutation = useMutation({
    mutationFn: async ({ id, data }: { id: string; data: any }) => {
      await apiRequest("PATCH", `/api/admin/rewards/${id}`, data);
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["/api/admin/rewards"] });
      setEditingReward(null);
      toast({
        title: "Reward updated",
        description: "The reward has been updated successfully",
      });
    },
    onError: (error: any) => {
      toast({
        title: "Failed to update reward",
        description: error.message || "Something went wrong",
        variant: "destructive",
      });
    },
  });

  const deleteRewardMutation = useMutation({
    mutationFn: async (id: string) => {
      await apiRequest("DELETE", `/api/admin/rewards/${id}`, {});
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["/api/admin/rewards"] });
      toast({
        title: "Reward deleted",
        description: "The reward has been removed from the catalog",
      });
    },
    onError: (error: any) => {
      toast({
        title: "Failed to delete reward",
        description: error.message || "Something went wrong",
        variant: "destructive",
      });
    },
  });

  return (
    <div className="space-y-6">
      <div className="flex items-center justify-between">
        <div>
          <h2 className="text-2xl font-bold">Rewards Catalog</h2>
          <p className="text-muted-foreground">Manage the rewards available to customers</p>
        </div>
        <Button onClick={() => setIsCreating(true)} data-testid="button-create-reward">
          <Award className="h-4 w-4 mr-2" />
          Add Reward
        </Button>
      </div>

      {rewards.length === 0 && !isCreating ? (
        <Card>
          <CardContent className="py-12 text-center">
            <Award className="h-12 w-12 mx-auto mb-4 text-muted-foreground" />
            <p className="text-lg text-muted-foreground">No rewards in catalog</p>
            <p className="text-sm text-muted-foreground mt-1">Add rewards for customers to redeem</p>
          </CardContent>
        </Card>
      ) : (
        <div className="grid gap-4 md:grid-cols-2 lg:grid-cols-3">
          {isCreating && (
            <RewardForm
              onSubmit={(data) => createRewardMutation.mutate(data)}
              onCancel={() => setIsCreating(false)}
              isLoading={createRewardMutation.isPending}
            />
          )}
          {rewards.map((reward) =>
            editingReward?.id === reward.id ? (
              <RewardForm
                key={reward.id}
                reward={reward}
                onSubmit={(data) => updateRewardMutation.mutate({ id: reward.id, data })}
                onCancel={() => setEditingReward(null)}
                isLoading={updateRewardMutation.isPending}
              />
            ) : (
              <RewardCard
                key={reward.id}
                reward={reward}
                onEdit={() => setEditingReward(reward)}
                onDelete={() => {
                  if (confirm("Are you sure you want to delete this reward?")) {
                    deleteRewardMutation.mutate(reward.id);
                  }
                }}
              />
            )
          )}
        </div>
      )}
    </div>
  );
}

function RewardCard({ reward, onEdit, onDelete }: { reward: Reward; onEdit: () => void; onDelete: () => void }) {
  return (
    <Card data-testid={`card-reward-${reward.id}`}>
      <CardHeader>
        <div className="flex items-start justify-between gap-2">
          <div>
            <CardTitle className="text-lg">{reward.name}</CardTitle>
            <CardDescription className="mt-1">{reward.description}</CardDescription>
          </div>
          <Badge variant={reward.isActive ? "default" : "secondary"} data-testid={`badge-active-${reward.id}`}>
            {reward.isActive ? "Active" : "Inactive"}
          </Badge>
        </div>
      </CardHeader>
      <CardContent className="space-y-3">
        <div className="flex items-center justify-between text-sm">
          <span className="text-muted-foreground">Tier Required</span>
          <span className="font-medium">{getTierName(reward.tierRequired)}</span>
        </div>
        <div className="flex items-center justify-between text-sm">
          <span className="text-muted-foreground">Points Cost</span>
          <span className="font-semibold text-primary">{reward.pointsCost.toLocaleString()} Yards</span>
        </div>
        <div className="flex gap-2 pt-2">
          <Button variant="outline" size="sm" onClick={onEdit} className="flex-1" data-testid={`button-edit-${reward.id}`}>
            Edit
          </Button>
          <Button variant="destructive" size="sm" onClick={onDelete} className="flex-1" data-testid={`button-delete-${reward.id}`}>
            Delete
          </Button>
        </div>
      </CardContent>
    </Card>
  );
}

function RewardForm({ 
  reward, 
  onSubmit, 
  onCancel, 
  isLoading 
}: { 
  reward?: Reward; 
  onSubmit: (data: any) => void; 
  onCancel: () => void; 
  isLoading: boolean;
}) {
  const [formData, setFormData] = useState({
    name: reward?.name || "",
    description: reward?.description || "",
    pointsCost: reward?.pointsCost?.toString() || "",
    tierRequired: reward?.tierRequired || 1,
    isActive: reward?.isActive ?? true,
    imageUrl: reward?.imageUrl || null,
    productUrl: reward?.productUrl || "",
  });
  const [imageFile, setImageFile] = useState<File | null>(null);
  const [imagePreview, setImagePreview] = useState<string | null>(
    (reward?.imageUrl && reward.imageUrl.trim() !== '') ? reward.imageUrl : null
  );
  const [isUploading, setIsUploading] = useState(false);
  const [isDeletingImage, setIsDeletingImage] = useState(false);
  const { toast } = useToast();
  const queryClient = useQueryClient();

  const handleImageChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (file) {
      if (file.size > 10 * 1024 * 1024) {
        toast({
          title: "File too large",
          description: "Please upload an image smaller than 10MB",
          variant: "destructive",
        });
        return;
      }

      setImageFile(file);
      const reader = new FileReader();
      reader.onloadend = () => {
        setImagePreview(reader.result as string);
      };
      reader.readAsDataURL(file);
    }
  };

  const handleDeleteImage = async () => {
    if (!reward?.id) {
      setImagePreview(null);
      setImageFile(null);
      setFormData({ ...formData, imageUrl: null });
      return;
    }

    if (!confirm("Are you sure you want to delete this image? This action cannot be undone.")) {
      return;
    }

    setIsDeletingImage(true);
    try {
      const response = await apiRequest("DELETE", `/api/admin/rewards/${reward.id}/image`, {});
      const updatedReward = await response.json() as Reward;
      
      setImagePreview(null);
      setImageFile(null);
      setFormData({ ...formData, imageUrl: updatedReward.imageUrl });
      
      await queryClient.invalidateQueries({ queryKey: ['/api/admin/rewards'] });
      
      toast({
        title: "Image deleted",
        description: "Reward image has been removed successfully",
      });
    } catch (error: any) {
      toast({
        title: "Error",
        description: error.message || "Failed to delete image",
        variant: "destructive",
      });
    } finally {
      setIsDeletingImage(false);
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    
    let imageUrl = formData.imageUrl;

    if (imageFile) {
      setIsUploading(true);
      try {
        const uploadFormData = new FormData();
        uploadFormData.append('document', imageFile);
        
        const uploadResponse = await fetch('/api/upload', {
          method: 'POST',
          body: uploadFormData,
        });

        if (!uploadResponse.ok) {
          throw new Error('Failed to upload image');
        }

        const { url } = await uploadResponse.json();
        imageUrl = url;
      } catch (error) {
        toast({
          title: "Upload failed",
          description: "Failed to upload reward image",
          variant: "destructive",
        });
        setIsUploading(false);
        return;
      }
      setIsUploading(false);
    }

    onSubmit({
      ...formData,
      imageUrl,
      productUrl: formData.productUrl || null,
      pointsCost: parseInt(String(formData.pointsCost)),
      isActive: formData.isActive ? 1 : 0,
    });
  };

  return (
    <Card data-testid="card-reward-form">
      <form onSubmit={handleSubmit}>
        <CardHeader>
          <CardTitle className="text-lg">{reward ? "Edit Reward" : "New Reward"}</CardTitle>
        </CardHeader>
        <CardContent className="space-y-4">
          <div>
            <Label htmlFor="name">Reward Name *</Label>
            <Input
              id="name"
              value={formData.name}
              onChange={(e) => setFormData({ ...formData, name: e.target.value })}
              required
              data-testid="input-reward-name"
            />
          </div>
          <div>
            <Label htmlFor="description">Description *</Label>
            <Input
              id="description"
              value={formData.description}
              onChange={(e) => setFormData({ ...formData, description: e.target.value })}
              required
              data-testid="input-reward-description"
            />
          </div>
          <div>
            <Label htmlFor="productUrl">Product Page URL</Label>
            <Input
              id="productUrl"
              type="url"
              placeholder="https://example.com/product"
              value={formData.productUrl}
              onChange={(e) => setFormData({ ...formData, productUrl: e.target.value })}
              data-testid="input-product-url"
            />
          </div>
          <div>
            <Label htmlFor="pointsCost">Points Cost *</Label>
            <Input
              id="pointsCost"
              type="number"
              min="1"
              value={formData.pointsCost}
              onChange={(e) => setFormData({ ...formData, pointsCost: e.target.value })}
              required
              data-testid="input-reward-points"
            />
          </div>
          <div>
            <Label htmlFor="tierRequired">Tier Required *</Label>
            <select
              id="tierRequired"
              className="flex h-9 w-full rounded-md border border-input bg-transparent px-3 py-1 text-sm shadow-sm"
              value={formData.tierRequired}
              onChange={(e) => setFormData({ ...formData, tierRequired: parseInt(e.target.value) })}
              data-testid="select-reward-tier"
            >
              {[1, 2, 3, 4, 5, 6].map((tier) => (
                <option key={tier} value={tier}>
                  {getTierName(tier)}
                </option>
              ))}
            </select>
          </div>
          <div>
            <Label htmlFor="rewardImage">Reward Image</Label>
            <Input
              id="rewardImage"
              type="file"
              accept="image/*"
              onChange={handleImageChange}
              data-testid="input-reward-image"
            />
            {imagePreview && (
              <div className="mt-2 space-y-2">
                <img 
                  src={imagePreview} 
                  alt="Reward preview" 
                  className="max-w-xs rounded-md border"
                />
                <div>
                  <Button
                    type="button"
                    variant="ghost"
                    size="sm"
                    onClick={handleDeleteImage}
                    disabled={isDeletingImage}
                    data-testid="button-delete-image"
                  >
                    <Trash2 className="h-4 w-4 mr-2" />
                    {isDeletingImage ? "Deleting..." : "Remove Image"}
                  </Button>
                </div>
              </div>
            )}
          </div>
          <div className="flex items-center gap-2">
            <input
              id="isActive"
              type="checkbox"
              checked={!!formData.isActive}
              onChange={(e) => setFormData({ ...formData, isActive: e.target.checked })}
              className="h-4 w-4"
              data-testid="checkbox-reward-active"
            />
            <Label htmlFor="isActive">Active (visible to customers)</Label>
          </div>
          <div className="flex gap-2 pt-2">
            <Button type="button" variant="outline" onClick={onCancel} className="flex-1" data-testid="button-cancel-form">
              Cancel
            </Button>
            <Button type="submit" disabled={isLoading || isUploading} className="flex-1" data-testid="button-submit-form">
              {isUploading ? "Uploading..." : isLoading ? "Saving..." : reward ? "Update" : "Create"}
            </Button>
          </div>
        </CardContent>
      </form>
    </Card>
  );
}

type RedemptionWithRewardAndUser = Redemption & { reward: Reward; user: User; company: Company };

function AdminRedemptionsManagement() {
  const { toast } = useToast();
  const queryClient = useQueryClient();
  const [reviewingRedemption, setReviewingRedemption] = useState<RedemptionWithRewardAndUser | null>(null);
  const [rejectingRedemption, setRejectingRedemption] = useState<RedemptionWithRewardAndUser | null>(null);
  const [shippingRedemption, setShippingRedemption] = useState<RedemptionWithRewardAndUser | null>(null);
  const [adminNotes, setAdminNotes] = useState("");
  const [rejectionNotes, setRejectionNotes] = useState("");
  const [trackingNumber, setTrackingNumber] = useState("");
  const [carrier, setCarrier] = useState<string>("");
  const [shippingNotes, setShippingNotes] = useState("");

  const { data: allRedemptions = [] } = useQuery<RedemptionWithRewardAndUser[]>({
    queryKey: ["/api/admin/redemptions"],
  });

  const reviewMutation = useMutation({
    mutationFn: async ({ id, status, notes }: { id: string; status: string; notes?: string }) => {
      await apiRequest("POST", `/api/admin/redemptions/${id}/review`, { status, adminNotes: notes });
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["/api/admin/redemptions"] });
      setReviewingRedemption(null);
      setAdminNotes("");
      toast({
        title: "Redemption reviewed",
        description: "The redemption has been processed",
      });
    },
    onError: (error: any) => {
      toast({
        title: "Review failed",
        description: error.message || "Failed to process redemption",
        variant: "destructive",
      });
    },
  });

  const shipMutation = useMutation({
    mutationFn: async ({ id, trackingNumber, carrier, shippingNotes }: { id: string; trackingNumber: string; carrier: string; shippingNotes?: string }) => {
      await apiRequest("POST", `/api/admin/redemptions/${id}/ship`, { trackingNumber, carrier, shippingNotes });
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["/api/admin/redemptions"] });
      setShippingRedemption(null);
      setTrackingNumber("");
      setCarrier("");
      setShippingNotes("");
      toast({
        title: "Marked as shipped",
        description: "The customer has been notified with tracking information",
      });
    },
    onError: (error: any) => {
      toast({
        title: "Shipping update failed",
        description: error.message || "Failed to update shipping status",
        variant: "destructive",
      });
    },
  });

  const getStatusBadge = (status: string) => {
    switch (status) {
      case "pending":
        return <Badge variant="secondary" data-testid={`badge-status-pending`}>Pending Review</Badge>;
      case "approved":
        return <Badge variant="default" data-testid={`badge-status-approved`}>Approved</Badge>;
      case "shipped":
        return <Badge className="bg-blue-500 hover:bg-blue-600" data-testid={`badge-status-shipped`}>Shipped</Badge>;
      case "rejected":
        return <Badge variant="destructive" data-testid={`badge-status-rejected`}>Rejected</Badge>;
      case "fulfilled":
        return <Badge variant="outline" data-testid={`badge-status-fulfilled`}>Fulfilled</Badge>;
      default:
        return <Badge>{status}</Badge>;
    }
  };

  return (
    <div className="space-y-6">
      <div>
        <h2 className="text-2xl font-bold">Redemption Requests</h2>
        <p className="text-muted-foreground">Review and manage customer redemptions</p>
      </div>

      {allRedemptions.length === 0 ? (
        <Card>
          <CardContent className="py-12 text-center">
            <Gift className="h-12 w-12 mx-auto mb-4 text-muted-foreground" />
            <p className="text-lg text-muted-foreground">No redemptions</p>
            <p className="text-sm text-muted-foreground mt-1">No redemption requests yet</p>
          </CardContent>
        </Card>
      ) : (
        <div className="space-y-4">
          {allRedemptions.map((redemption) => (
            <Card key={redemption.id} data-testid={`card-redemption-${redemption.id}`}>
              <CardHeader>
                <div className="flex items-start justify-between">
                  <div>
                    <CardTitle>{redemption.reward.name}</CardTitle>
                    <CardDescription className="mt-1">
                      Requested by {redemption.user.email} on {new Date(redemption.requestedAt).toLocaleDateString()}
                    </CardDescription>
                  </div>
                  {getStatusBadge(redemption.status)}
                </div>
              </CardHeader>
              <CardContent className="space-y-4">
                <div className="grid gap-4 md:grid-cols-2">
                  <div>
                    <p className="text-sm text-muted-foreground">Company</p>
                    <p className="font-medium">{redemption.company?.name || redemption.user.email}</p>
                  </div>
                  <div>
                    <p className="text-sm text-muted-foreground">{redemption.status === "pending" ? "Points to Deduct" : "Points Spent"}</p>
                    <p className="font-semibold text-primary">{redemption.pointsSpent.toLocaleString()} Yards</p>
                  </div>
                  <div className="md:col-span-2">
                    <p className="text-sm text-muted-foreground">Shipping Address</p>
                    <p className="font-medium whitespace-pre-wrap">{redemption.shippingAddress}</p>
                  </div>
                  {redemption.adminNotes && (
                    <div className="md:col-span-2">
                      <p className="text-sm text-muted-foreground">Admin Notes</p>
                      <p className="font-medium text-sm">{redemption.adminNotes}</p>
                    </div>
                  )}
                </div>
                {redemption.status === "pending" && (
                  <div className="flex gap-2">
                    <Button
                      variant="default"
                      onClick={() => {
                        setReviewingRedemption(redemption);
                        setAdminNotes("");
                      }}
                      data-testid={`button-approve-${redemption.id}`}
                    >
                      Approve & Fulfill
                    </Button>
                    <Button
                      variant="destructive"
                      onClick={() => {
                        setRejectingRedemption(redemption);
                        setRejectionNotes("");
                      }}
                      data-testid={`button-reject-${redemption.id}`}
                    >
                      Reject
                    </Button>
                  </div>
                )}
                {redemption.status === "approved" && (
                  <div className="flex gap-2">
                    <Button
                      variant="default"
                      onClick={() => {
                        setShippingRedemption(redemption);
                        setTrackingNumber("");
                        setCarrier("");
                        setShippingNotes("");
                      }}
                      data-testid={`button-ship-${redemption.id}`}
                    >
                      Mark as Shipped
                    </Button>
                  </div>
                )}
                {redemption.status === "shipped" && (
                  <div className="space-y-3">
                    <div className="bg-blue-50 dark:bg-blue-950 p-3 rounded-lg border border-blue-200 dark:border-blue-800">
                      <p className="text-sm font-medium text-blue-800 dark:text-blue-200 mb-2">Shipping Information</p>
                      <div className="grid gap-2 text-sm">
                        <div>
                          <span className="text-muted-foreground">Carrier:</span>{" "}
                          <span className="font-medium uppercase">{redemption.carrier}</span>
                        </div>
                        <div>
                          <span className="text-muted-foreground">Tracking:</span>{" "}
                          <span className="font-mono font-medium">{redemption.trackingNumber}</span>
                        </div>
                        {redemption.shippingNotes && (
                          <div>
                            <span className="text-muted-foreground">Notes:</span>{" "}
                            <span>{redemption.shippingNotes}</span>
                          </div>
                        )}
                        {redemption.shippedAt && (
                          <div>
                            <span className="text-muted-foreground">Shipped:</span>{" "}
                            <span>{new Date(redemption.shippedAt).toLocaleDateString()}</span>
                          </div>
                        )}
                      </div>
                    </div>
                    <div className="flex gap-2">
                      <Button
                        variant="default"
                        onClick={() => {
                          if (confirm("Mark this redemption as fulfilled (delivered)?")) {
                            reviewMutation.mutate({ id: redemption.id, status: "fulfilled" });
                          }
                        }}
                        data-testid={`button-fulfill-${redemption.id}`}
                      >
                        Mark as Fulfilled
                      </Button>
                    </div>
                  </div>
                )}
              </CardContent>
            </Card>
          ))}
        </div>
      )}

      <Dialog open={!!reviewingRedemption} onOpenChange={(open) => !open && setReviewingRedemption(null)}>
        <DialogContent data-testid="dialog-review-redemption">
          <DialogHeader>
            <DialogTitle>Approve Redemption</DialogTitle>
            <DialogDescription>
              Approving will deduct {reviewingRedemption?.pointsSpent.toLocaleString()} Yards from the customer's account
            </DialogDescription>
          </DialogHeader>
          <div className="space-y-4">
            <div>
              <Label htmlFor="admin-notes">Notes (optional)</Label>
              <Textarea
                id="admin-notes"
                placeholder="Add any notes about this redemption..."
                value={adminNotes}
                onChange={(e: React.ChangeEvent<HTMLTextAreaElement>) => setAdminNotes(e.target.value)}
                rows={3}
                data-testid="textarea-admin-notes"
              />
            </div>
          </div>
          <DialogFooter>
            <Button variant="outline" onClick={() => setReviewingRedemption(null)} data-testid="button-cancel-review">
              Cancel
            </Button>
            <Button
              onClick={() => {
                if (reviewingRedemption) {
                  reviewMutation.mutate({
                    id: reviewingRedemption.id,
                    status: "approved",
                    notes: adminNotes || undefined,
                  });
                }
              }}
              disabled={reviewMutation.isPending}
              data-testid="button-confirm-approval"
            >
              {reviewMutation.isPending ? "Processing..." : "Confirm Approval"}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      <Dialog open={!!rejectingRedemption} onOpenChange={(open) => !open && setRejectingRedemption(null)}>
        <DialogContent data-testid="dialog-reject-redemption">
          <DialogHeader>
            <DialogTitle>Reject Redemption</DialogTitle>
            <DialogDescription>
              Please provide a reason for rejecting this redemption request. The customer will see this note.
            </DialogDescription>
          </DialogHeader>
          <div className="space-y-4">
            <div>
              <Label htmlFor="rejection-notes">Rejection Reason</Label>
              <Textarea
                id="rejection-notes"
                placeholder="Please explain why this redemption is being rejected..."
                value={rejectionNotes}
                onChange={(e: React.ChangeEvent<HTMLTextAreaElement>) => setRejectionNotes(e.target.value)}
                rows={3}
                data-testid="textarea-rejection-notes"
              />
            </div>
          </div>
          <DialogFooter>
            <Button variant="outline" onClick={() => setRejectingRedemption(null)} data-testid="button-cancel-rejection">
              Cancel
            </Button>
            <Button
              variant="destructive"
              onClick={() => {
                if (rejectingRedemption) {
                  reviewMutation.mutate({
                    id: rejectingRedemption.id,
                    status: "rejected",
                    notes: rejectionNotes || undefined,
                  });
                  setRejectingRedemption(null);
                }
              }}
              disabled={reviewMutation.isPending}
              data-testid="button-confirm-rejection"
            >
              {reviewMutation.isPending ? "Processing..." : "Confirm Rejection"}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      <Dialog open={!!shippingRedemption} onOpenChange={(open) => !open && setShippingRedemption(null)}>
        <DialogContent data-testid="dialog-ship-redemption">
          <DialogHeader>
            <DialogTitle>Mark as Shipped</DialogTitle>
            <DialogDescription>
              Enter the shipping details. The customer will receive an email with tracking information.
            </DialogDescription>
          </DialogHeader>
          <div className="space-y-4">
            <div>
              <Label htmlFor="carrier">Shipping Carrier</Label>
              <Select value={carrier} onValueChange={setCarrier}>
                <SelectTrigger data-testid="select-carrier">
                  <SelectValue placeholder="Select carrier" />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="usps">USPS</SelectItem>
                  <SelectItem value="ups">UPS</SelectItem>
                  <SelectItem value="fedex">FedEx</SelectItem>
                  <SelectItem value="dhl">DHL</SelectItem>
                  <SelectItem value="other">Other</SelectItem>
                </SelectContent>
              </Select>
            </div>
            <div>
              <Label htmlFor="tracking-number">Tracking Number</Label>
              <Input
                id="tracking-number"
                placeholder="Enter tracking number..."
                value={trackingNumber}
                onChange={(e) => setTrackingNumber(e.target.value)}
                data-testid="input-tracking-number"
              />
            </div>
            <div>
              <Label htmlFor="shipping-notes">Shipping Notes (optional)</Label>
              <Textarea
                id="shipping-notes"
                placeholder="Add any shipping notes..."
                value={shippingNotes}
                onChange={(e: React.ChangeEvent<HTMLTextAreaElement>) => setShippingNotes(e.target.value)}
                rows={2}
                data-testid="textarea-shipping-notes"
              />
            </div>
          </div>
          <DialogFooter>
            <Button variant="outline" onClick={() => setShippingRedemption(null)} data-testid="button-cancel-shipping">
              Cancel
            </Button>
            <Button
              onClick={() => {
                if (shippingRedemption && trackingNumber && carrier) {
                  shipMutation.mutate({
                    id: shippingRedemption.id,
                    trackingNumber,
                    carrier,
                    shippingNotes: shippingNotes || undefined,
                  });
                }
              }}
              disabled={shipMutation.isPending || !trackingNumber || !carrier}
              data-testid="button-confirm-shipping"
            >
              {shipMutation.isPending ? "Processing..." : "Confirm Shipment"}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}
