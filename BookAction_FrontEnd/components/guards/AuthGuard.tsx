"use client";

import { useEffect } from "react";
import { useRouter, usePathname } from "next/navigation";
import { useAuthStore } from "@/lib/state/authStore";
import { Skeleton } from "@/components/ui/skeleton";

interface AuthGuardProps {
  children: React.ReactNode;
}

const PUBLIC_PATHS = ["/login", "/register", "/"];

export default function AuthGuard({ children }: AuthGuardProps) {
  const router = useRouter();
  const pathname = usePathname();
  const auth = useAuthStore();
  const { _hasHydrated } = auth;

  // Ensure we only use the store values after hydration to match server
  const isAuthenticated = _hasHydrated ? auth.isAuthenticated : false;
  const token = _hasHydrated ? auth.token : null;
  const user = _hasHydrated ? auth.user : null;

  useEffect(() => {
    if (!_hasHydrated) return;

    // Check if current path is public
    const isPublicPath = PUBLIC_PATHS.includes(pathname);

    if ((!isAuthenticated || !token) && !isPublicPath) {
      router.push("/login");
    } else if (
      isAuthenticated &&
      token &&
      (pathname === "/login" || pathname === "/register")
    ) {
      // Redirect based on role if already logged in and trying to access auth pages
      const defaultRoute = user?.role === "TEACHER" ? "/teacher" : "/learn";
      router.push(defaultRoute);
    }
  }, [_hasHydrated, isAuthenticated, token, user, pathname, router]);

  if (!_hasHydrated) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-slate-50">
        <div className="space-y-4 w-full max-w-md px-4">
          <Skeleton className="h-12 w-3/4 mx-auto" />
          <Skeleton className="h-64 w-full rounded-xl" />
        </div>
      </div>
    );
  }

  // If not authenticated and on a protected route, don't render children
  // (The useEffect will handle the redirect, but we prevent flash of content)
  if (!isAuthenticated && !PUBLIC_PATHS.includes(pathname)) {
    return null;
  }

  return <>{children}</>;
}
