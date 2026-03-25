import { useQuery } from "@tanstack/react-query";
import type { Redemption, Reward } from "@shared/schema";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { Package, Clock, CheckCircle2, XCircle, Truck, ExternalLink } from "lucide-react";
import { format } from "date-fns";

type RedemptionWithReward = Redemption & { reward: Reward };

const carrierTrackingUrls: Record<string, (tn: string) => string> = {
  usps: (tn) => `https://tools.usps.com/go/TrackConfirmAction?tLabels=${tn}`,
  ups: (tn) => `https://www.ups.com/track?tracknum=${tn}`,
  fedex: (tn) => `https://www.fedex.com/fedextrack/?trknbr=${tn}`,
  dhl: (tn) => `https://www.dhl.com/en/express/tracking.html?AWB=${tn}`,
};

const carrierDisplayNames: Record<string, string> = {
  usps: "USPS",
  ups: "UPS",
  fedex: "FedEx",
  dhl: "DHL",
  other: "Carrier",
};

export default function RedemptionHistory() {
  const { data: redemptions = [] } = useQuery<RedemptionWithReward[]>({
    queryKey: ["/api/redemptions"],
  });

  const getTrackingUrl = (carrier: string, trackingNumber: string): string | null => {
    const urlFn = carrierTrackingUrls[carrier?.toLowerCase()];
    return urlFn ? urlFn(trackingNumber) : null;
  };

  const getStatusBadge = (status: string) => {
    switch (status) {
      case "pending":
        return (
          <Badge variant="secondary" className="gap-1" data-testid={`badge-status-pending`}>
            <Clock className="h-3 w-3" />
            Pending Review
          </Badge>
        );
      case "approved":
        return (
          <Badge variant="default" className="gap-1" data-testid={`badge-status-approved`}>
            <CheckCircle2 className="h-3 w-3" />
            Approved
          </Badge>
        );
      case "shipped":
        return (
          <Badge className="gap-1 bg-blue-500" data-testid={`badge-status-shipped`}>
            <Truck className="h-3 w-3" />
            Shipped
          </Badge>
        );
      case "fulfilled":
        return (
          <Badge className="gap-1 bg-green-600" data-testid={`badge-status-fulfilled`}>
            <CheckCircle2 className="h-3 w-3" />
            Delivered
          </Badge>
        );
      case "rejected":
        return (
          <Badge variant="destructive" className="gap-1" data-testid={`badge-status-rejected`}>
            <XCircle className="h-3 w-3" />
            Rejected
          </Badge>
        );
      default:
        return <Badge variant="outline">{status}</Badge>;
    }
  };

  return (
    <div className="space-y-6">
      <div>
        <h2 className="text-3xl font-bold">Redemption History</h2>
        <p className="text-muted-foreground mt-1">Track the Status of your Reward Redemptions</p>
      </div>
      {redemptions.length === 0 ? (
        <Card>
          <CardContent className="py-12 text-center">
            <Package className="h-12 w-12 mx-auto mb-4 text-muted-foreground" />
            <p className="text-lg text-muted-foreground">No redemptions yet</p>
            <p className="text-sm text-muted-foreground mt-1">
              Visit the Rewards Catalog to redeem your Yards
            </p>
          </CardContent>
        </Card>
      ) : (
        <Card>
          <CardHeader>
            <CardTitle>Your Redemptions</CardTitle>
            <CardDescription>
              All your reward redemption requests and their status
            </CardDescription>
          </CardHeader>
          <CardContent>
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>Date</TableHead>
                  <TableHead>Reward</TableHead>
                  <TableHead>Yards Spent</TableHead>
                  <TableHead>Status</TableHead>
                  <TableHead>Shipping Address</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {redemptions.map((redemption) => (
                  <TableRow key={redemption.id} data-testid={`row-redemption-${redemption.id}`}>
                    <TableCell data-testid={`cell-date-${redemption.id}`}>
                      {format(new Date(redemption.requestedAt), "MMM d, yyyy")}
                    </TableCell>
                    <TableCell data-testid={`cell-reward-${redemption.id}`}>
                      <div className="font-medium">{redemption.reward.name}</div>
                      <div className="text-sm text-muted-foreground line-clamp-1">
                        {redemption.reward.description}
                      </div>
                    </TableCell>
                    <TableCell data-testid={`cell-points-${redemption.id}`}>
                      <span className="font-semibold text-primary">
                        {redemption.pointsSpent.toLocaleString()}
                      </span>
                    </TableCell>
                    <TableCell>
                      <div className="space-y-2">
                        {getStatusBadge(redemption.status)}
                        {redemption.status === "rejected" && redemption.adminNotes && (
                          <div className="text-sm text-destructive mt-1" data-testid={`text-rejection-reason-${redemption.id}`}>
                            <span className="font-medium">Reason: </span>
                            {redemption.adminNotes}
                          </div>
                        )}
                        {(redemption.status === "shipped" || redemption.status === "fulfilled") && redemption.trackingNumber && redemption.carrier && (
                          <div className="text-sm mt-1 space-y-1" data-testid={`tracking-info-${redemption.id}`}>
                            <div className="text-muted-foreground">
                              {carrierDisplayNames[redemption.carrier.toLowerCase()] || redemption.carrier}: <span className="font-mono">{redemption.trackingNumber}</span>
                            </div>
                            {getTrackingUrl(redemption.carrier, redemption.trackingNumber) && (
                              <a
                                href={getTrackingUrl(redemption.carrier, redemption.trackingNumber)!}
                                target="_blank"
                                rel="noopener noreferrer"
                                className="inline-flex items-center gap-1 text-primary hover:underline"
                                data-testid={`link-track-${redemption.id}`}
                              >
                                Track Package <ExternalLink className="h-3 w-3" />
                              </a>
                            )}
                          </div>
                        )}
                      </div>
                    </TableCell>
                    <TableCell data-testid={`cell-address-${redemption.id}`}>
                      <div className="text-sm max-w-xs line-clamp-2">
                        {redemption.shippingAddress}
                      </div>
                    </TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          </CardContent>
        </Card>
      )}
    </div>
  );
}
