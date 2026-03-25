import { Badge } from "@/components/ui/badge";
import { CheckCircle2, Clock, XCircle } from "lucide-react";

interface StatusBadgeProps {
  status: "pending" | "approved" | "rejected";
  className?: string;
}

export default function StatusBadge({ status, className }: StatusBadgeProps) {
  const variants = {
    pending: { icon: Clock, label: "Pending", variant: "secondary" as const },
    approved: { icon: CheckCircle2, label: "Approved", variant: "default" as const },
    rejected: { icon: XCircle, label: "Rejected", variant: "destructive" as const },
  };
  
  const { icon: Icon, label, variant } = variants[status];
  
  return (
    <Badge variant={variant} className={className} data-testid={`badge-status-${status}`}>
      <Icon className="h-3 w-3 mr-1" />
      {label}
    </Badge>
  );
}
