// Auth hook from javascript_log_in_with_replit blueprint
import { useQuery } from "@tanstack/react-query";
import type { User, Company } from "@shared/schema";

// Extended user type that includes company data from the API
export type UserWithCompany = User & {
  company: Company;
};

export function useAuth() {
  const { data: user, isLoading } = useQuery<UserWithCompany>({
    queryKey: ["/api/auth/user"],
    retry: false,
  });

  return {
    user,
    isLoading,
    isAuthenticated: !!user,
  };
}
