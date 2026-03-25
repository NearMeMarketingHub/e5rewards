import { cn } from "@/lib/utils";

interface LoadingSpinnerProps {
  size?: "sm" | "md" | "lg";
  className?: string;
  text?: string;
}

const sizeClasses = {
  sm: "h-4 w-4 border-2",
  md: "h-8 w-8 border-4",
  lg: "h-12 w-12 border-4",
};

export function LoadingSpinner({ size = "md", className, text }: LoadingSpinnerProps) {
  return (
    <div className={cn("flex flex-col items-center justify-center gap-2", className)}>
      <div
        className={cn(
          "animate-spin rounded-full border-primary border-t-transparent",
          sizeClasses[size]
        )}
        data-testid="loading-spinner"
      />
      {text && (
        <p className="text-sm text-muted-foreground" data-testid="loading-text">
          {text}
        </p>
      )}
    </div>
  );
}

export function LoadingOverlay({ text = "Loading..." }: { text?: string }) {
  return (
    <div 
      className="absolute inset-0 bg-background/80 backdrop-blur-sm flex items-center justify-center z-50"
      data-testid="loading-overlay"
    >
      <LoadingSpinner size="lg" text={text} />
    </div>
  );
}
