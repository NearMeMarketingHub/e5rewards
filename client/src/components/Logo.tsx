import logoWhiteUrl from "@assets/E5 White-blue_1763155525886.png";
import logoDarkUrl from "@assets/E5_Logo_1763156084878.png";

interface LogoProps {
  className?: string;
  size?: "sm" | "md" | "lg";
}

export default function Logo({ className = "", size = "md" }: LogoProps) {
  const sizeClasses = {
    sm: "h-10 w-auto max-w-[140px]",
    md: "h-12 w-auto max-w-[160px]",
    lg: "h-16 w-auto max-w-[200px]"
  };

  return (
    <div className={`flex-shrink-0 ${className}`}>
      <img 
        src={logoDarkUrl} 
        alt="E5 Nano Silica" 
        className={`${sizeClasses[size]} object-contain dark:hidden`}
      />
      <img 
        src={logoWhiteUrl} 
        alt="E5 Nano Silica" 
        className={`${sizeClasses[size]} object-contain hidden dark:block`}
      />
    </div>
  );
}
