import { useEffect, useState } from "react";
import { useRoute, useLocation } from "wouter";
import { useQuery, useMutation } from "@tanstack/react-query";
import { apiRequest } from "@/lib/queryClient";
import type { User } from "@shared/schema";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import Logo from "@/components/Logo";
import { Loader2, CheckCircle, XCircle } from "lucide-react";

export default function AdminInviteClaim() {
  const [, params] = useRoute("/admin-invite/:token");
  const [, setLocation] = useLocation();
  const [claimStatus, setClaimStatus] = useState<'pending' | 'success' | 'error'>('pending');
  const [errorMessage, setErrorMessage] = useState('');
  
  const token = params?.token;

  const { data: currentUser, isLoading: isLoadingUser, error: authError } = useQuery<User>({
    queryKey: ["/api/auth/user"],
  });

  const claimMutation = useMutation({
    mutationFn: async (token: string) => {
      return await apiRequest('POST', `/api/admin/invites/${token}/claim`, {});
    },
    onSuccess: () => {
      setClaimStatus('success');
      setTimeout(() => {
        setLocation('/');
      }, 2000);
    },
    onError: (error: any) => {
      setClaimStatus('error');
      setErrorMessage(error.message || 'Failed to claim admin invite');
    },
  });

  useEffect(() => {
    if (!token) {
      setClaimStatus('error');
      setErrorMessage('Invalid invite link');
      return;
    }

    if (isLoadingUser) {
      return;
    }

    if (authError || !currentUser) {
      // Redirect to login page with return URL to come back after login
      window.location.href = `/login?redirect=/admin-invite/${token}`;
      return;
    }

    if (!claimMutation.isPending && claimStatus === 'pending') {
      claimMutation.mutate(token);
    }
  }, [token, currentUser, isLoadingUser, authError, claimStatus]);

  return (
    <div className="min-h-screen bg-background flex flex-col items-center justify-center p-4">
      <a href="https://www.e5nanosilica.com" className="mb-8 hover-elevate active-elevate-2 rounded-md transition-all">
        <Logo size="lg" />
      </a>

      <Card className="w-full max-w-md">
        <CardHeader>
          <CardTitle className="flex items-center gap-2">
            {claimStatus === 'pending' && (
              <>
                <Loader2 className="h-5 w-5 animate-spin" />
                Claiming Admin Access
              </>
            )}
            {claimStatus === 'success' && (
              <>
                <CheckCircle className="h-5 w-5 text-green-600" />
                Success!
              </>
            )}
            {claimStatus === 'error' && (
              <>
                <XCircle className="h-5 w-5 text-destructive" />
                Invalid Invite
              </>
            )}
          </CardTitle>
          <CardDescription>
            {claimStatus === 'pending' && 'Processing your admin invite...'}
            {claimStatus === 'success' && 'You are now an admin. Redirecting to dashboard...'}
            {claimStatus === 'error' && errorMessage}
          </CardDescription>
        </CardHeader>
        
        {claimStatus === 'error' && (
          <CardContent>
            <Button
              onClick={() => setLocation('/')}
              className="w-full"
              data-testid="button-go-home"
            >
              Go to Dashboard
            </Button>
          </CardContent>
        )}
      </Card>
    </div>
  );
}
