import { useState } from "react";
import { useAuth } from "@/hooks/useAuth";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { Link } from "wouter";
import type { Ticket } from "@shared/schema";
import PointsDisplay from "@/components/PointsDisplay";
import TierProgress from "@/components/TierProgress";
import TicketSubmissionForm from "@/components/TicketSubmissionForm";
import SubmissionHistoryTable from "@/components/SubmissionHistoryTable";
import RewardsPage from "./RewardsPage";
import RedemptionHistory from "./RedemptionHistory";
import ThemeToggle from "@/components/ThemeToggle";
import Logo from "@/components/Logo";
import { Button } from "@/components/ui/button";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { LogOut, ShieldCheck, Home, Award, History } from "lucide-react";
import { apiRequest } from "@/lib/queryClient";

export default function CustomerDashboard() {
  const { user } = useAuth();
  const queryClient = useQueryClient();
  const [activeTab, setActiveTab] = useState("dashboard");

  async function handleLogout() {
    try {
      await apiRequest("POST", "/api/auth/logout", {});
      window.location.href = "/";
    } catch (error) {
      console.error("Logout error:", error);
      window.location.href = "/";
    }
  }
  
  const { data: tickets = [] } = useQuery<Ticket[]>({
    queryKey: ["/api/tickets"],
    enabled: !!user,
  });

  const submissions = tickets.map((ticket) => ({
    id: ticket.id,
    date: new Date(ticket.submittedAt),
    yardage: ticket.yardage,
    points: ticket.status === 'approved' ? ticket.yardage : 0,
    status: ticket.status as 'pending' | 'approved' | 'rejected',
    documentUrl: ticket.documentUrl,
    adminNotes: ticket.adminNotes,
  }));

  const totalPoints = user?.company?.totalPoints || 0;
  const companyName = user?.company?.name || 'Your Company';

  return (
    <div className="min-h-screen bg-background">
      <header className="border-b">
        <div className="container mx-auto px-4 py-4 flex items-center justify-between gap-4">
          <div className="flex items-center gap-4 min-w-0 flex-1">
            <a href="https://www.e5nanosilica.com" className="hover-elevate active-elevate-2 rounded-md transition-all">
              <Logo size="md" />
            </a>
            <div className="min-w-0">
              <h1 className="text-xl font-semibold truncate">Rewards Program</h1>
              <p className="text-xs text-muted-foreground truncate">{companyName} • Track your Yards and Tier Progress</p>
            </div>
          </div>
          <div className="flex items-center gap-2">
            {(user?.role === "admin" || user?.role === "operations_admin") && (
              <Link href="/admin">
                <Button 
                  variant="default" 
                  size="sm"
                  data-testid="button-admin-panel"
                >
                  <ShieldCheck className="h-4 w-4 mr-2" />
                  Admin Panel
                </Button>
              </Link>
            )}
            <ThemeToggle />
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

      <main className="container mx-auto px-4 py-8">
        <Tabs value={activeTab} onValueChange={setActiveTab}>
          <TabsList className="mb-8">
            <TabsTrigger value="dashboard" className="gap-2" data-testid="tab-dashboard">
              <Home className="h-4 w-4" />
              Dashboard
            </TabsTrigger>
            <TabsTrigger value="rewards" className="gap-2" data-testid="tab-rewards">
              <Award className="h-4 w-4" />
              Rewards
            </TabsTrigger>
            <TabsTrigger value="redemptions" className="gap-2" data-testid="tab-redemptions">
              <History className="h-4 w-4" />
              My Redemptions
            </TabsTrigger>
          </TabsList>

          <TabsContent value="dashboard" className="space-y-8">
            <div className="grid gap-6 md:grid-cols-2 lg:grid-cols-3">
              <PointsDisplay points={totalPoints} />
              <div className="lg:col-span-2">
                <div className="border rounded-lg p-6 h-full flex items-center">
                  <TierProgress points={totalPoints} />
                </div>
              </div>
            </div>

            <div className="grid gap-6 lg:grid-cols-2">
              <TicketSubmissionForm 
                onSubmit={() => {
                  queryClient.invalidateQueries({ queryKey: ["/api/tickets"] });
                  queryClient.invalidateQueries({ queryKey: ["/api/auth/user"] });
                }}
              />
              <div className="space-y-4">
                <div className="border rounded-lg p-6">
                  <h3 className="text-lg font-semibold mb-4">Tier Benefits</h3>
                  <div className="space-y-3 text-sm">
                    <div className="flex justify-between">
                      <span className="text-muted-foreground">Level 1 - Bronze</span>
                      <span className="font-medium">6,000 Yards</span>
                    </div>
                    <div className="flex justify-between">
                      <span className="text-muted-foreground">Level 2 - Silver</span>
                      <span className="font-medium">35,000 Yards</span>
                    </div>
                    <div className="flex justify-between">
                      <span className="text-muted-foreground">Level 3 - Platinum</span>
                      <span className="font-medium">60,000 Yards</span>
                    </div>
                    <div className="flex justify-between">
                      <span className="text-muted-foreground">Level 4 - Diamond</span>
                      <span className="font-medium">95,000 Yards</span>
                    </div>
                    <div className="flex justify-between">
                      <span className="text-muted-foreground">Level 5 - Elite</span>
                      <span className="font-medium">115,000 Yards</span>
                    </div>
                    <div className="flex justify-between">
                      <span className="text-muted-foreground">Level 6 - Champion</span>
                      <span className="font-medium">130,000 Yards</span>
                    </div>
                  </div>
                </div>
              </div>
            </div>

            <div>
              <h3 className="text-lg font-semibold mb-4">Submission History</h3>
              <SubmissionHistoryTable submissions={submissions} />
            </div>
          </TabsContent>

          <TabsContent value="rewards">
            <RewardsPage />
          </TabsContent>

          <TabsContent value="redemptions">
            <RedemptionHistory />
          </TabsContent>
        </Tabs>
      </main>
    </div>
  );
}
