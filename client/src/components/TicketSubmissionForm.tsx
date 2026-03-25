import { useState } from "react";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { z } from "zod";
import { Card } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import {
  Form,
  FormControl,
  FormDescription,
  FormField,
  FormItem,
  FormLabel,
  FormMessage,
} from "@/components/ui/form";
import { Upload, FileText, X } from "lucide-react";
import { useToast } from "@/hooks/use-toast";
import { LoadingSpinner } from "@/components/ui/loading-spinner";

const ticketSchema = z.object({
  yardage: z.preprocess(
    (val) => (val === "" || val === undefined ? undefined : Number(val)),
    z.number().min(1, "Yardage must be at least 1")
  ),
  document: z.instanceof(File).optional(),
});

type TicketFormData = z.infer<typeof ticketSchema>;

interface TicketSubmissionFormProps {
  onSubmit?: (data: TicketFormData & { documentPreview?: string }) => void;
}

export default function TicketSubmissionForm({ onSubmit }: TicketSubmissionFormProps) {
  const [documentPreview, setDocumentPreview] = useState<string | null>(null);
  const [fileName, setFileName] = useState<string | null>(null);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const { toast } = useToast();
  
  const form = useForm<TicketFormData>({
    resolver: zodResolver(ticketSchema),
    defaultValues: {
      yardage: undefined as any,
    },
  });

  const handleFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (file) {
      setFileName(file.name);
      form.setValue("document", file);
      
      if (file.type.startsWith("image/")) {
        const reader = new FileReader();
        reader.onloadend = () => {
          setDocumentPreview(reader.result as string);
        };
        reader.readAsDataURL(file);
      } else {
        setDocumentPreview(null);
      }
    }
  };

  const clearDocument = () => {
    setDocumentPreview(null);
    setFileName(null);
    form.setValue("document", undefined);
  };

  const handleSubmit = async (data: TicketFormData) => {
    if (!data.document) {
      toast({
        title: "Error",
        description: "Please upload a delivery ticket document",
        variant: "destructive",
      });
      return;
    }

    setIsSubmitting(true);
    
    try {
      // Upload file first
      const formData = new FormData();
      formData.append('document', data.document);
      
      const uploadResponse = await fetch('/api/upload', {
        method: 'POST',
        body: formData,
      });

      if (!uploadResponse.ok) {
        throw new Error('Failed to upload document');
      }

      const { url: documentUrl } = await uploadResponse.json();

      // Create ticket
      const ticketResponse = await fetch('/api/tickets', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          yardage: data.yardage,
          documentUrl,
        }),
      });

      if (!ticketResponse.ok) {
        throw new Error('Failed to submit ticket');
      }

      toast({
        title: "Ticket Submitted",
        description: `Your ticket for ${data.yardage} yards has been submitted for review.`,
      });
      
      form.reset();
      clearDocument();
      
      if (onSubmit) {
        onSubmit({ ...data, documentPreview: documentPreview || undefined });
      }
    } catch (error) {
      console.error("Error submitting ticket:", error);
      toast({
        title: "Error",
        description: "Failed to submit ticket. Please try again.",
        variant: "destructive",
      });
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <Card className="p-6 relative">
      {isSubmitting && (
        <div className="absolute inset-0 bg-background/80 backdrop-blur-sm flex items-center justify-center z-50 rounded-lg">
          <LoadingSpinner size="lg" text="Uploading ticket..." />
        </div>
      )}
      <h3 className="text-lg font-semibold mb-4">Submit New Ticket</h3>
      <Form {...form}>
        <form onSubmit={form.handleSubmit(handleSubmit)} className="space-y-6">
          <FormField
            control={form.control}
            name="yardage"
            render={({ field }) => (
              <FormItem>
                <FormLabel>Cubic Yardage</FormLabel>
                <FormControl>
                  <Input
                    type="number"
                    placeholder="Enter yards"
                    {...field}
                    data-testid="input-yardage"
                  />
                </FormControl>
                <FormDescription>
                  Enter the cubic yards from your delivery ticket
                </FormDescription>
                <FormMessage />
              </FormItem>
            )}
          />

          <div className="space-y-2">
            <Label htmlFor="document">Delivery Ticket Document</Label>
            <div className="border-2 border-dashed rounded-lg p-8 text-center hover-elevate transition-colors">
              {!fileName ? (
                <label
                  htmlFor="document"
                  className="cursor-pointer flex flex-col items-center gap-2"
                >
                  <Upload className="h-8 w-8 text-muted-foreground" />
                  <p className="text-sm font-medium">Upload PDF or Image</p>
                  <p className="text-xs text-muted-foreground">
                    Click to browse or drag and drop
                  </p>
                </label>
              ) : (
                <div className="space-y-4">
                  {documentPreview && (
                    <img
                      src={documentPreview}
                      alt="Document preview"
                      className="max-h-48 mx-auto rounded"
                    />
                  )}
                  <div className="flex items-center justify-center gap-2">
                    <FileText className="h-4 w-4" />
                    <span className="text-sm font-medium">{fileName}</span>
                    <Button
                      type="button"
                      variant="ghost"
                      size="icon"
                      onClick={clearDocument}
                      data-testid="button-clear-document"
                    >
                      <X className="h-4 w-4" />
                    </Button>
                  </div>
                </div>
              )}
              <input
                id="document"
                type="file"
                accept="image/*,.pdf"
                className="hidden"
                onChange={handleFileChange}
                data-testid="input-document"
              />
            </div>
          </div>

          <Button 
            type="submit" 
            className="w-full" 
            disabled={isSubmitting}
            data-testid="button-submit-ticket"
          >
            {isSubmitting ? (
              <>
                <LoadingSpinner size="sm" className="mr-2" />
                Uploading...
              </>
            ) : (
              "Submit Ticket for Review"
            )}
          </Button>
        </form>
      </Form>
    </Card>
  );
}
