"use client";

import { zodResolver } from "@hookform/resolvers/zod";
import { loginSchema } from "@spendwise/validation";
import { useQueryClient } from "@tanstack/react-query";
import { ArrowLeft, ArrowRight, Database } from "lucide-react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import * as React from "react";
import { useForm } from "react-hook-form";
import type { z } from "zod";
import { BrandMark } from "@/components/brand-mark";
import { Button } from "@/components/ui/button";
import { Input, Label } from "@/components/ui/input";
import { loginLocal } from "@/lib/local-service";
import { useAppStore } from "@/stores/app-store";

type LoginForm = z.infer<typeof loginSchema>;

export default function LoginPage() {
  const router = useRouter();
  const qc = useQueryClient();
  const pushToast = useAppStore((s) => s.pushToast);
  const [errorMsg, setErrorMsg] = React.useState<string | null>(null);

  const form = useForm<LoginForm>({
    resolver: zodResolver(loginSchema),
    defaultValues: { email: "", password: "" },
  });

  const onSubmit = async (values: LoginForm) => {
    setErrorMsg(null);
    try {
      const user = await loginLocal(values.email, values.password);
      qc.setQueryData(["auth", "me"], user);
      pushToast({ title: "Local vault unlocked", variant: "success" });
      router.push("/dashboard");
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : "Sign in failed");
    }
  };

  const fillDemo = (email: string, password: string) => {
    form.setValue("email", email, {
      shouldValidate: true,
      shouldDirty: true,
      shouldTouch: true,
    });
    form.setValue("password", password, {
      shouldValidate: true,
      shouldDirty: true,
      shouldTouch: true,
    });
  };

  return (
    <div className="grid min-h-[100dvh] bg-background lg:grid-cols-12">
      {/* Left Architectural Panel */}
      <aside className="surface-grid-bg hidden flex-col justify-between border-r border-border bg-card/50 p-10 lg:col-span-5 lg:flex">
        <Link href="/" className="flex items-center gap-2.5">
          <BrandMark className="h-7 w-7" />
          <span className="text-sm font-semibold tracking-tight">SpendWise</span>
        </Link>

        <div className="max-w-sm space-y-4">
          <h2 className="text-2xl font-semibold tracking-tight">
            Your ledger stays on this machine.
          </h2>
          <p className="text-sm leading-relaxed text-muted-foreground">
            Authentication, wallets, multi-currency conversions, and receipt
            attachments operate completely locally in IndexedDB.
          </p>
          <div className="flex items-center gap-2 text-xs text-muted-foreground pt-2">
            <Database className="h-3.5 w-3.5 text-emerald-500" />
            <span>Zero network sync · Exportable JSON &amp; CSV</span>
          </div>
        </div>

        <p className="text-xs text-muted-foreground">
          SpendWise Offline PWA
        </p>
      </aside>

      {/* Right Form Column */}
      <main className="flex flex-col justify-center px-6 py-12 sm:px-12 lg:col-span-7">
        <div className="mx-auto w-full max-w-sm space-y-6">
          <div className="flex items-center justify-between lg:hidden">
            <Link href="/" className="flex items-center gap-2">
              <BrandMark className="h-6 w-6" />
              <span className="text-sm font-semibold">SpendWise</span>
            </Link>
            <Link
              href="/"
              className="inline-flex items-center gap-1 text-xs text-muted-foreground hover:text-foreground"
            >
              <ArrowLeft className="h-3.5 w-3.5" /> Back
            </Link>
          </div>

          <div className="space-y-1.5">
            <h1 className="text-2xl font-semibold tracking-tight">
              Unlock your vault
            </h1>
            <p className="text-xs text-muted-foreground">
              Enter your local credentials or load a seeded demo profile.
            </p>
          </div>

          {errorMsg && (
            <div
              role="alert"
              className="rounded-md border border-rose-500/30 bg-rose-500/10 p-3 text-xs text-rose-500"
            >
              {errorMsg}
            </div>
          )}

          <form onSubmit={form.handleSubmit(onSubmit)} className="space-y-4">
            <div className="space-y-1.5">
              <Label htmlFor="email">Email</Label>
              <Input
                id="email"
                type="email"
                placeholder="alex@spendwise.app"
                {...form.register("email")}
              />
              {form.formState.errors.email && (
                <p className="text-xs text-rose-500">
                  {form.formState.errors.email.message}
                </p>
              )}
            </div>

            <div className="space-y-1.5">
              <div className="flex items-center justify-between">
                <Label htmlFor="password">Password</Label>
                <Link
                  href="/forgot-password"
                  className="text-[11px] text-muted-foreground hover:text-foreground hover:underline"
                >
                  Reset local password
                </Link>
              </div>
              <Input
                id="password"
                type="password"
                placeholder="Enter password"
                {...form.register("password")}
              />
            </div>

            <Button
              type="submit"
              className="w-full gap-2"
              disabled={form.formState.isSubmitting}
            >
              {form.formState.isSubmitting ? "Unlocking..." : "Sign in"}
              <ArrowRight className="h-4 w-4" />
            </Button>
          </form>

          <div className="space-y-2 border-t border-border pt-4">
            <p className="text-[11px] font-medium text-muted-foreground">
              Seeded local profiles
            </p>
            <div className="grid grid-cols-2 gap-2">
              <Button
                type="button"
                variant="outline"
                size="sm"
                onClick={() => fillDemo("alex@spendwise.app", "SpendWise123!")}
              >
                Alex (Pro + Family)
              </Button>
              <Button
                type="button"
                variant="outline"
                size="sm"
                onClick={() => fillDemo("admin@spendwise.app", "AdminPass123!")}
              >
                System Admin
              </Button>
            </div>
          </div>

          <p className="text-xs text-muted-foreground">
            No local profile yet?{" "}
            <Link
              href="/register"
              className="font-medium text-foreground underline underline-offset-4"
            >
              Create local account
            </Link>
          </p>
        </div>
      </main>
    </div>
  );
}
