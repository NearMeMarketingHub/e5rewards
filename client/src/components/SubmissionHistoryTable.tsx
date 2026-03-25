import { useState, Fragment } from "react";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent } from "@/components/ui/dialog";
import { FileText, X, AlertCircle } from "lucide-react";
import StatusBadge from "./StatusBadge";
import DocumentViewer from "./DocumentViewer";
import { format } from "date-fns";

interface Submission {
  id: string;
  date: Date;
  yardage: number;
  points: number;
  status: "pending" | "approved" | "rejected";
  documentUrl?: string;
  adminNotes?: string | null;
}

interface SubmissionHistoryTableProps {
  submissions: Submission[];
}

export default function SubmissionHistoryTable({ submissions }: SubmissionHistoryTableProps) {
  const [viewingDocument, setViewingDocument] = useState<string | null>(null);

  return (
    <>
      <Dialog open={!!viewingDocument} onOpenChange={(open) => !open && setViewingDocument(null)}>
        <DialogContent className="max-w-[95vw] max-h-[95vh] p-0 [&>button]:hidden">
          <div className="relative w-full h-[95vh] bg-background">
            <Button
              variant="ghost"
              size="icon"
              className="absolute top-4 right-4 z-10 bg-black/50 hover:bg-black/70 text-white"
              onClick={() => setViewingDocument(null)}
              data-testid="button-close-document"
            >
              <X className="h-6 w-6" />
            </Button>
            {viewingDocument && (
              <DocumentViewer
                url={viewingDocument}
                className="w-full h-full object-contain"
              />
            )}
          </div>
        </DialogContent>
      </Dialog>
      <div className="rounded-lg border">
        <Table>
          <TableHeader>
            <TableRow>
              <TableHead>Date</TableHead>
              <TableHead className="text-right">Yardage</TableHead>
              <TableHead className="text-right">Points</TableHead>
              <TableHead>Status</TableHead>
              <TableHead className="text-center">Document</TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {submissions.length === 0 ? (
              <TableRow>
                <TableCell colSpan={5} className="text-center text-muted-foreground py-8">
                  No submissions yet. Submit your first ticket above!
                </TableCell>
              </TableRow>
            ) : (
              submissions.map((submission) => (
                <Fragment key={submission.id}>
                  <TableRow>
                    <TableCell className="font-medium">
                      {format(submission.date, "MMM d, yyyy")}
                    </TableCell>
                    <TableCell className="text-right tabular-nums">
                      {submission.yardage.toLocaleString()}
                    </TableCell>
                    <TableCell className="text-right tabular-nums">
                      {submission.points.toLocaleString()}
                    </TableCell>
                    <TableCell>
                      <StatusBadge status={submission.status} />
                    </TableCell>
                    <TableCell className="text-center">
                      {submission.documentUrl ? (
                        <Button 
                          variant="ghost" 
                          size="icon" 
                          onClick={() => setViewingDocument(submission.documentUrl!)}
                          data-testid={`button-view-document-${submission.id}`}
                        >
                          <FileText className="h-4 w-4" />
                        </Button>
                      ) : (
                        <span className="text-muted-foreground text-sm">-</span>
                      )}
                    </TableCell>
                  </TableRow>
                  {submission.status === 'rejected' && submission.adminNotes && (
                    <TableRow>
                      <TableCell colSpan={5} className="bg-destructive/5 border-l-4 border-l-destructive">
                        <div className="flex items-start gap-3 py-2">
                          <AlertCircle className="h-5 w-5 text-destructive flex-shrink-0 mt-0.5" />
                          <div className="flex-1">
                            <p className="font-medium text-sm text-destructive mb-1">Rejection Reason:</p>
                            <p className="text-sm text-muted-foreground" data-testid={`text-rejection-notes-${submission.id}`}>
                              {submission.adminNotes}
                            </p>
                          </div>
                        </div>
                      </TableCell>
                    </TableRow>
                  )}
                </Fragment>
              ))
            )}
          </TableBody>
        </Table>
      </div>
    </>
  );
}
