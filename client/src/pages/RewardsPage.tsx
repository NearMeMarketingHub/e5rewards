import { useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { useAuth } from "@/hooks/useAuth";
import type { Reward } from "@shared/schema";
import { getTierName } from "@/lib/tiers";
import { Card, CardContent, CardDescription, CardFooter, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { useToast } from "@/hooks/use-toast";
import { apiRequest, queryClient } from "@/lib/queryClient";
import { Package, Award, Lock, CheckCircle2, ExternalLink, ZoomIn, X } from "lucide-react";

export default function RewardsPage() {
  const { user } = useAuth();
  const { toast } = useToast();
  const [selectedReward, setSelectedReward] = useState<Reward | null>(null);
  const [shippingAddress, setShippingAddress] = useState("");
  const [redemptionDialogOpen, setRedemptionDialogOpen] = useState(false);
  const [imagePreview, setImagePreview] = useState<{ url: string; name: string } | null>(null);

  const { data: rewards = [] } = useQuery<Reward[]>({
    queryKey: ["/api/rewards"],
  });

  const handleRedeemClick = (reward: Reward) => {
    setSelectedReward(reward);
    setShippingAddress("");
    setRedemptionDialogOpen(true);
  };

  const handleRedemption = async () => {
    if (!selectedReward || !shippingAddress.trim()) {
      toast({
        title: "Missing information",
        description: "Please provide a shipping address",
        variant: "destructive",
      });
      return;
    }

    try {
      await apiRequest("POST", "/api/redemptions", {
        rewardId: selectedReward.id,
        shippingAddress: shippingAddress.trim(),
      });

      toast({
        title: "Redemption requested",
        description: "Your redemption request has been submitted for approval",
      });

      setRedemptionDialogOpen(false);
      setSelectedReward(null);
      setShippingAddress("");
      
      queryClient.invalidateQueries({ queryKey: ["/api/redemptions"] });
      queryClient.invalidateQueries({ queryKey: ["/api/auth/user"] });
    } catch (error: any) {
      toast({
        title: "Redemption failed",
        description: error.message || "Failed to submit redemption request",
        variant: "destructive",
      });
    }
  };

  const userPoints = user?.company?.totalPoints || 0;
  const userTier = user?.company?.currentTier || 0;

  const rewardsByTier = rewards.reduce((acc, reward) => {
    const tier = reward.tierRequired;
    if (!acc[tier]) {
      acc[tier] = [];
    }
    acc[tier].push(reward);
    return acc;
  }, {} as Record<number, Reward[]>);

  const renderRewardCard = (reward: Reward) => {
    const canAfford = userPoints >= reward.pointsCost;
    const canRedeem = userTier >= reward.tierRequired && canAfford;
    const tierLocked = userTier < reward.tierRequired;

    return (
      <Card key={reward.id} className={tierLocked ? "opacity-60" : ""} data-testid={`card-reward-${reward.id}`}>
        {reward.imageUrl && (
          <div 
            className="aspect-video w-full overflow-hidden rounded-t-lg relative group cursor-pointer"
            onClick={() => setImagePreview({ url: reward.imageUrl!, name: reward.name })}
            data-testid={`image-preview-${reward.id}`}
          >
            <img 
              src={reward.imageUrl} 
              alt={reward.name} 
              className="w-full h-full object-cover transition-transform group-hover:scale-105"
            />
            <div className="absolute inset-0 bg-black/0 group-hover:bg-black/30 transition-colors flex items-center justify-center">
              <ZoomIn className="h-8 w-8 text-white opacity-0 group-hover:opacity-100 transition-opacity" />
            </div>
          </div>
        )}
        <CardHeader>
          <div className="flex items-start justify-between gap-2">
            <CardTitle className="text-lg">{reward.name}</CardTitle>
            <Badge variant={tierLocked ? "secondary" : "default"} data-testid={`badge-tier-${reward.id}`}>
              {getTierName(reward.tierRequired)}
            </Badge>
          </div>
          <CardDescription>{reward.description}</CardDescription>
        </CardHeader>
        <CardContent>
          <div className="flex items-center gap-2 text-2xl font-bold text-primary">
            <Award className="h-6 w-6" />
            <span data-testid={`text-points-${reward.id}`}>{reward.pointsCost.toLocaleString()} Yards</span>
          </div>
        </CardContent>
        <CardFooter className="flex-col gap-2">
          {tierLocked ? (
            <Button variant="secondary" className="w-full" disabled data-testid={`button-locked-${reward.id}`}>
              <Lock className="h-4 w-4 mr-2" />
              Reach {getTierName(reward.tierRequired)} to unlock
            </Button>
          ) : !canAfford ? (
            <Button variant="outline" className="w-full" disabled data-testid={`button-insufficient-${reward.id}`}>
              Need {(reward.pointsCost - userPoints).toLocaleString()} more Yards
            </Button>
          ) : (
            <Button 
              onClick={() => handleRedeemClick(reward)} 
              className="w-full"
              data-testid={`button-redeem-${reward.id}`}
            >
              <CheckCircle2 className="h-4 w-4 mr-2" />
              Redeem for {reward.pointsCost.toLocaleString()} Yards
            </Button>
          )}
          {reward.productUrl && (
            <Button 
              variant="outline" 
              className="w-full"
              onClick={() => window.open(reward.productUrl!, '_blank')}
              data-testid={`button-product-link-${reward.id}`}
            >
              <ExternalLink className="h-4 w-4 mr-2" />
              View Product Details
            </Button>
          )}
        </CardFooter>
      </Card>
    );
  };

  return (
    <div className="space-y-6">
      <div className="flex items-center justify-between">
        <div>
          <h2 className="text-3xl font-bold">Rewards Catalog</h2>
          <p className="text-muted-foreground mt-1">Redeem your Yards for Exclusive Rewards</p>
        </div>
        <div className="text-right">
          <div className="text-sm text-muted-foreground">Your Balance</div>
          <div className="text-2xl font-bold text-primary" data-testid="text-user-points">
            {userPoints.toLocaleString()} Yards
          </div>
          <div className="text-sm text-muted-foreground">
            {getTierName(userTier)} Tier
          </div>
        </div>
      </div>
      {Object.keys(rewardsByTier).length === 0 ? (
        <Card>
          <CardContent className="py-12 text-center">
            <Package className="h-12 w-12 mx-auto mb-4 text-muted-foreground" />
            <p className="text-lg text-muted-foreground">No rewards available yet</p>
            <p className="text-sm text-muted-foreground mt-1">Check back soon for exciting rewards!</p>
          </CardContent>
        </Card>
      ) : (
        <Tabs defaultValue="all" className="w-full">
          <TabsList>
            <TabsTrigger value="all" data-testid="tab-all-rewards">All Rewards</TabsTrigger>
            {[1, 2, 3, 4, 5, 6].map((tier) => (
              rewardsByTier[tier] && rewardsByTier[tier].length > 0 && (
                <TabsTrigger 
                  key={tier} 
                  value={`tier-${tier}`}
                  data-testid={`tab-tier-${tier}`}
                >
                  {getTierName(tier)}
                </TabsTrigger>
              )
            ))}
          </TabsList>

          <TabsContent value="all" className="mt-6">
            <div className="grid gap-6 md:grid-cols-2 lg:grid-cols-3">
              {rewards.map(renderRewardCard)}
            </div>
          </TabsContent>

          {[1, 2, 3, 4, 5, 6].map((tier) => (
            rewardsByTier[tier] && rewardsByTier[tier].length > 0 && (
              <TabsContent key={tier} value={`tier-${tier}`} className="mt-6">
                <div className="grid gap-6 md:grid-cols-2 lg:grid-cols-3">
                  {rewardsByTier[tier].map(renderRewardCard)}
                </div>
              </TabsContent>
            )
          ))}
        </Tabs>
      )}
      <Dialog open={redemptionDialogOpen} onOpenChange={setRedemptionDialogOpen}>
        <DialogContent data-testid="dialog-redeem-reward">
          <DialogHeader>
            <DialogTitle>Redeem Reward</DialogTitle>
            <DialogDescription>
              {selectedReward && (
                <>
                  Redeeming <strong>{selectedReward.name}</strong> for{" "}
                  <strong>{selectedReward.pointsCost.toLocaleString()} Yards</strong>
                </>
              )}
            </DialogDescription>
          </DialogHeader>
          <div className="space-y-4">
            <div>
              <Label htmlFor="shipping-address">Shipping Address *</Label>
              <Textarea
                id="shipping-address"
                placeholder="Enter your complete shipping address..."
                value={shippingAddress}
                onChange={(e) => setShippingAddress(e.target.value)}
                rows={4}
                data-testid="textarea-shipping-address"
              />
              <p className="text-sm text-muted-foreground mt-1">
                Include street address, city, state, and ZIP code
              </p>
            </div>
          </div>
          <DialogFooter>
            <Button 
              variant="outline" 
              onClick={() => setRedemptionDialogOpen(false)}
              data-testid="button-cancel-redemption"
            >
              Cancel
            </Button>
            <Button 
              onClick={handleRedemption}
              data-testid="button-submit-redemption"
            >
              Submit Request
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      <Dialog open={!!imagePreview} onOpenChange={() => setImagePreview(null)}>
        <DialogContent className="max-w-4xl p-0 overflow-hidden" data-testid="dialog-image-preview">
          <DialogHeader className="p-4 pb-2">
            <DialogTitle>{imagePreview?.name}</DialogTitle>
          </DialogHeader>
          {imagePreview && (
            <div className="relative">
              <img 
                src={imagePreview.url} 
                alt={imagePreview.name} 
                className="w-full h-auto max-h-[80vh] object-contain"
              />
            </div>
          )}
        </DialogContent>
      </Dialog>
    </div>
  );
}
