import { Suspense } from "react";
import { LoginForm } from "@/components/forms/login-form";

export const metadata = { title: "Sign in · Brand Discovery Console" };

export default function LoginPage() {
  return (
    <main className="flex min-h-screen items-center justify-center bg-muted/40 p-6">
      <div className="w-full max-w-sm space-y-6 rounded-lg border bg-card p-6 shadow-sm">
        <div className="space-y-1 text-center">
          <h1 className="text-xl font-semibold tracking-tight">Brand Discovery Console</h1>
          <p className="text-sm text-muted-foreground">Sign in with your seeded admin account.</p>
        </div>
        <Suspense>
          <LoginForm />
        </Suspense>
      </div>
    </main>
  );
}
