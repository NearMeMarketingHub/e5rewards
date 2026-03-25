import { Card } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { format } from "date-fns";
import { User, Calendar } from "lucide-react";

interface AdminTicketCardProps {
  id: string;
  customerName: string;
  companyName?: string;
  yardage: number;
  submittedAt: Date;
  currentPoints: number;
  currentTier: number;
  isSelected?: boolean;
  onClick?: () => void;
}

export default function AdminTicketCard({
  id,
  customerName,
  companyName,
  yardage,
  submittedAt,
  currentPoints,
  currentTier,
  isSelected = false,
  onClick,
}: AdminTicketCardProps) {
  return (
    <Card
      className={`p-4 cursor-pointer transition-colors ${
        isSelected ? "border-primary bg-accent" : "hover-elevate"
      }`}
      onClick={onClick}
      data-testid={`card-ticket-${id}`}
    >
      <div className="space-y-3">
        <div className="flex items-start justify-between gap-2">
          <div className="space-y-1 min-w-0">
            <p className="font-medium truncate">{customerName}</p>
            {companyName && (
              <p className="text-sm text-muted-foreground truncate">{companyName}</p>
            )}
          </div>
          <Badge variant="secondary" className="shrink-0">
            {yardage} yards
          </Badge>
        </div>
        
        <div className="flex items-center gap-4 text-xs text-muted-foreground">
          <div className="flex items-center gap-1">
            <Calendar className="h-3 w-3" />
            {format(submittedAt, "MMM d")}
          </div>
          <div className="flex items-center gap-1">
            <User className="h-3 w-3" />
            Tier {currentTier} • {currentPoints.toLocaleString()} pts
          </div>
        </div>
      </div>
    </Card>
  );
}
