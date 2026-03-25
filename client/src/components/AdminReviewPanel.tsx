import { useState, useEffect } from "react";
import { Card } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Textarea } from "@/components/ui/textarea";
import { Label } from "@/components/ui/label";
import { Input } from "@/components/ui/input";
import { Separator } from "@/components/ui/separator";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Dialog, DialogContent, DialogTitle } from "@/components/ui/dialog";
import { VisuallyHidden } from "@radix-ui/react-visually-hidden";
import { CheckCircle2, XCircle, User, Calendar, Award, UserCog } from "lucide-react";
import { format } from "date-fns";
import TierBadge from "./TierBadge";
import DocumentViewer from "./DocumentViewer";
import { useToast } from "@/hooks/use-toast";
import type { User as UserType } from "@shared/schema";

interface AdminReviewPanelProps {
  ticketId: string;
  customerName: string;
  companyName?: string;
  yardage: number;
  submittedAt: Date;
  documentUrl?: string;
  currentPoints: number;
  currentTier: number;
  assignedAdminId?: string | null;
  adminUsers?: UserType[];
  isFullAdmin?: boolean;
  onApprove?: (ticketId: string, points: number, notes?: string) => void;
  onReject?: (ticketId: string, notes?: string) => void;
  onAssign?: (ticketId: string, adminId: string) => void;
}

export default function AdminReviewPanel({
  ticketId,
  customerName,
  companyName,
  yardage,
  submittedAt,
  documentUrl,
  currentPoints,
  currentTier,
  assignedAdminId,
  adminUsers = [],
  isFullAdmin = true,
  onApprove,
  onReject,
  onAssign,
}: AdminReviewPanelProps) {
  const [points, setPoints] = useState(yardage);
  const [notes, setNotes] = useState("");
  const [documentDialogOpen, setDocumentDialogOpen] = useState(false);
  const { toast } = useToast();

  // Reset points and notes when ticket changes
  useEffect(() => {
    setPoints(yardage);
    setNotes("");
  }, [ticketId, yardage]);

  const handleApprove = () => {
    console.log("Approving ticket:", { ticketId, points, notes });
    if (onApprove) {
      onApprove(ticketId, points, notes);
    }
    toast({
      title: "Ticket Approved",
      description: `${points} points awarded to ${customerName}`,
    });
  };

  const handleReject = () => {
    console.log("Rejecting ticket:", { ticketId, notes });
    if (onReject) {
      onReject(ticketId, notes);
    }
    toast({
      title: "Ticket Rejected",
      description: `Ticket from ${customerName} has been rejected`,
      variant: "destructive",
    });
  };

  return (
    <div className="space-y-6">
      <Card className="p-6">
        <button
          type="button"
          className="w-full aspect-video bg-muted rounded-lg overflow-hidden mb-6 cursor-pointer hover-elevate active-elevate-2 transition-all border-0 p-0"
          onClick={() => documentUrl && setDocumentDialogOpen(true)}
          disabled={!documentUrl}
          data-testid="document-preview"
          aria-label="Click to view full document"
        >
          {documentUrl ? (
            <DocumentViewer
              url={documentUrl}
              className="w-full h-full object-contain"
            />
          ) : (
            <div className="flex items-center justify-center h-full">
              <p className="text-muted-foreground">Document preview</p>
            </div>
          )}
        </button>
        
        <div className="space-y-4">
          <div>
            <h3 className="text-lg font-semibold mb-1">{customerName}</h3>
            {companyName && (
              <p className="text-sm text-muted-foreground">{companyName}</p>
            )}
          </div>
          
          <Separator />
          
          <div className="grid grid-cols-2 gap-4">
            <div className="space-y-1">
              <div className="flex items-center gap-2 text-sm text-muted-foreground">
                <Calendar className="h-4 w-4" />
                Submitted
              </div>
              <p className="font-medium">{format(submittedAt, "MMM d, yyyy")}</p>
            </div>
            
            <div className="space-y-1">
              <div className="flex items-center gap-2 text-sm text-muted-foreground">
                <Award className="h-4 w-4" />
                Requested Yards
              </div>
              <p className="font-medium tabular-nums">{yardage.toLocaleString()}</p>
            </div>
          </div>
          
          <Separator />
          
          <div className="space-y-2">
            <p className="text-sm text-muted-foreground">Customer Status</p>
            <div className="flex items-center justify-between">
              <div>
                <p className="font-medium tabular-nums">{currentPoints.toLocaleString()} Yards</p>
                <TierBadge level={currentTier} className="mt-1" />
              </div>
            </div>
          </div>
        </div>
      </Card>

      {/* Only Full Admins can manually assign tickets - OAs cannot */}
      {isFullAdmin && adminUsers.length > 0 && onAssign && (
        <Card className="p-6">
          <div className="space-y-4">
            <div className="flex items-center gap-2">
              <UserCog className="h-5 w-5 text-muted-foreground" />
              <h4 className="font-semibold">Ticket Assignment</h4>
            </div>
            <div>
              <Label htmlFor="assign-admin">Assign to Admin/Operations Admin</Label>
              <Select
                value={assignedAdminId || ""}
                onValueChange={(value) => {
                  if (value) {
                    onAssign(ticketId, value);
                  }
                }}
              >
                <SelectTrigger className="mt-2" data-testid="select-assign-admin">
                  <SelectValue placeholder={assignedAdminId ? undefined : "Not assigned - select to assign"} />
                </SelectTrigger>
                <SelectContent>
                  {adminUsers.map((admin) => (
                    <SelectItem key={admin.id} value={admin.id}>
                      {admin.firstName && admin.lastName
                        ? `${admin.firstName} ${admin.lastName} (${admin.email})`
                        : admin.email}{" "}
                      - {admin.role === "operations_admin" ? "Ops Admin" : "Admin"}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
              <p className="text-xs text-muted-foreground mt-1">
                {assignedAdminId 
                  ? "Reassign this ticket to a different admin or operations admin" 
                  : "Assign this ticket to an admin or operations admin for review"}
              </p>
            </div>
          </div>
        </Card>
      )}

      <Card className="p-6">
        <h4 className="font-semibold mb-4">Review Actions</h4>
        
        <div className="space-y-4">
          <div>
            <Label htmlFor="points">Points to Award</Label>
            <Input
              id="points"
              type="number"
              value={points}
              onChange={(e) => setPoints(Number(e.target.value))}
              className="mt-2"
              data-testid="input-points"
            />
            <p className="text-xs text-muted-foreground mt-1">
              Adjust if needed (default: 1 yard = 1 point)
            </p>
          </div>
          
          <div>
            <Label htmlFor="notes">Admin Notes (Optional)</Label>
            <Textarea
              id="notes"
              value={notes}
              onChange={(e) => setNotes(e.target.value)}
              placeholder="Add any notes about this submission..."
              className="mt-2"
              rows={3}
              data-testid="textarea-notes"
            />
          </div>
          
          <Separator />
          
          <div className="flex gap-3">
            <Button
              className="flex-1"
              onClick={handleApprove}
              data-testid="button-approve"
            >
              <CheckCircle2 className="h-4 w-4 mr-2" />
              Approve
            </Button>
            <Button
              variant="destructive"
              className="flex-1"
              onClick={handleReject}
              data-testid="button-reject"
            >
              <XCircle className="h-4 w-4 mr-2" />
              Reject
            </Button>
          </div>
        </div>
      </Card>

      <Dialog open={documentDialogOpen} onOpenChange={setDocumentDialogOpen}>
        <DialogContent className="max-w-4xl h-[90vh]">
          <VisuallyHidden>
            <DialogTitle>Document Viewer</DialogTitle>
          </VisuallyHidden>
          <div className="h-full overflow-auto">
            {documentUrl && (
              <DocumentViewer
                url={documentUrl}
                className="w-full h-full object-contain"
              />
            )}
          </div>
        </DialogContent>
      </Dialog>
    </div>
  );
}
