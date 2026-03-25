import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import ThemeToggle from "@/components/ThemeToggle";
import Logo from "@/components/Logo";
import { Award, FileCheck, TrendingUp, Users } from "lucide-react";

export default function Landing() {
  return (
    <div className="min-h-screen bg-background">
      <header className="border-b">
        <div className="container mx-auto px-4 py-4 flex items-center justify-between gap-4">
          <a href="https://www.e5nanosilica.com" className="hover-elevate active-elevate-2 rounded-md transition-all">
            <div className="flex items-center gap-4 min-w-0">
              <Logo size="md" />
              <div className="min-w-0">
                <h1 className="text-xl font-semibold truncate">Rewards Program</h1>
                <p className="text-xs text-muted-foreground truncate">Earn Yards. Unlock Rewards</p>
              </div>
            </div>
          </a>
          <ThemeToggle />
        </div>
      </header>
      <main className="container mx-auto px-4 py-16">
        <div className="max-w-4xl mx-auto space-y-16">
          <div className="text-center space-y-6">
            <h2 className="text-4xl font-bold">
              Welcome to E5 Nano Silica Rewards
            </h2>
            <p className="text-xl text-muted-foreground max-w-2xl mx-auto">Track your concrete deliveries, earn Yards Points, and Unlock Exclusive Tier Benefits</p>
            <div className="flex gap-4 justify-center">
              <Button 
                size="lg" 
                className="text-lg px-8"
                onClick={() => window.location.href = "/signup"}
                data-testid="button-signup"
              >
                Sign Up
              </Button>
              <Button 
                size="lg" 
                variant="outline"
                className="text-lg px-8"
                onClick={() => window.location.href = "/login"}
                data-testid="button-login"
              >
                Sign In
              </Button>
            </div>
          </div>

          <div className="grid gap-8 md:grid-cols-2">
            <Card className="p-6 space-y-4">
              <div className="flex items-center gap-3">
                <div className="p-2 rounded-lg bg-primary/10">
                  <FileCheck className="h-6 w-6 text-primary" />
                </div>
                <h3 className="text-lg font-semibold">Submit Tickets</h3>
              </div>
              <p className="text-muted-foreground">
                Upload your delivery ticket PDFs or images and submit the cubic yardage for approval
              </p>
            </Card>

            <Card className="p-6 space-y-4">
              <div className="flex items-center gap-3">
                <div className="p-2 rounded-lg bg-primary/10">
                  <Award className="h-6 w-6 text-primary" />
                </div>
                <h3 className="text-lg font-semibold">Earn Yards</h3>
              </div>
              <p className="text-muted-foreground">
                Every cubic yard equals one point. Watch your Yards accumulate with each approved delivery
              </p>
            </Card>

            <Card className="p-6 space-y-4">
              <div className="flex items-center gap-3">
                <div className="p-2 rounded-lg bg-primary/10">
                  <TrendingUp className="h-6 w-6 text-primary" />
                </div>
                <h3 className="text-lg font-semibold">Progress Through Tiers</h3>
              </div>
              <p className="text-muted-foreground">Advance through 6 reward tiers from Bronze to Champion as you reach milestone point levels.</p>
            </Card>

            <Card className="p-6 space-y-4">
              <div className="flex items-center gap-3">
                <div className="p-2 rounded-lg bg-primary/10">
                  <Users className="h-6 w-6 text-primary" />
                </div>
                <h3 className="text-lg font-semibold">Unlock Rewards</h3>
              </div>
              <p className="text-muted-foreground">
                Redeem exclusive rewards when you reach each tier level milestone
              </p>
            </Card>
          </div>

          <div className="bg-muted rounded-lg p-8 space-y-4">
            <h3 className="text-2xl font-semibold text-center">Tier Structure</h3>
            <div className="grid gap-3 md:grid-cols-2 lg:grid-cols-3">
              <div className="text-center space-y-1">
                <p className="font-medium">Level 1 - Bronze</p>
                <p className="text-sm text-muted-foreground">6,000 Yards</p>
              </div>
              <div className="text-center space-y-1">
                <p className="font-medium">Level 2 - Silver</p>
                <p className="text-sm text-muted-foreground">35,000 Yards</p>
              </div>
              <div className="text-center space-y-1">
                <p className="font-medium">Level 3 - Platinum</p>
                <p className="text-sm text-muted-foreground">60,000 Yards</p>
              </div>
              <div className="text-center space-y-1">
                <p className="font-medium">Level 4 - Diamond</p>
                <p className="text-sm text-muted-foreground">95,000 Yards</p>
              </div>
              <div className="text-center space-y-1">
                <p className="font-medium">Level 5 - Elite</p>
                <p className="text-sm text-muted-foreground">115,000 Yards</p>
              </div>
              <div className="text-center space-y-1">
                <p className="font-medium">Level 6 - Champion</p>
                <p className="text-sm text-muted-foreground">130,000 Yards</p>
              </div>
            </div>
          </div>
        </div>
      </main>
    </div>
  );
}
