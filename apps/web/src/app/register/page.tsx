"use client";

import { zodResolver } from "@hookform/resolvers/zod";
import { SUPPORTED_CURRENCIES } from "@spendwise/shared";
import { registerSchema } from "@spendwise/validation";
import { useQueryClient } from "@tanstack/react-query";
import { ArrowLeft, ArrowRight, ShieldCheck } from "lucide-react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import * as React from "react";
import { useForm } from "react-hook-form";
import type { z } from "zod";
import { BrandMark } from "@/components/brand-mark";
import { Button } from "@/components/ui/button";
import { Input, Label } from "@/components/ui/input";
import { Select } from "@/components/ui/select";
import { registerLocal } from "@/lib/local-service";
import { useAppStore } from "@/stores/app-store";

type RegisterForm = z.infer<typeof registerSchema>;

export default function RegisterPage() {
  const router = useRouter();
  const qc = useQueryClient();
  const pushToast = useAppStore((s) => s.pushToast);
  const [errorMsg, setErrorMsg] = React.useState<string | null>(null);

  const form = useForm<RegisterForm>({
    resolver: zodResolver(registerSchema),
    defaultValues: {
      name: "",
      email: "",
      password: "",
      baseCurrency: "USD",
    },
  });

  const onSubmit = async (values: RegisterForm) => {
    setErrorMsg(null);
    try {
      const user = await registerLocal({
        email: values.email,
        password: values.password,
        name: values.name,
        baseCurrency: values.baseCurrency ?? "USD",
      });
      qc.setQueryData(["auth", "me"], user);
      pushToast({
        title: "Offline vault created",
        description: "Your personal workspace is stored locally in IndexedDB.",
        variant: "success",
      });
      router.push("/dashboard");
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : "Registration failed");
    }
  };

  return (
    <div className="grid min-h-[100dvh] bg-background lg:grid-cols-12">
      <aside className="surface-grid-bg hidden flex-col justify-between border-r border-border bg-card/50 p-10 lg:col-span-5 lg:flex">
        <Link href="/" className="flex items-center gap-2.5">
          <BrandMark className="h-7 w-7" />
          <span className="text-sm font-semibold tracking-tight">SpendWise</span>
        </Link>

        <div className="max-w-sm space-y-4">
          <h2 className="text-2xl font-semibold tracking-tight">
            Create your local financial workspace.
          </h2>
          <p className="text-sm leading-relaxed text-muted-foreground">
            Includes a default checking wallet, 12 income &amp; expense
            categories, and full offline multi-currency support.
          </p>
          <div className="flex items-center gap-2 text-xs text-muted-foreground pt-2">
            <ShieldCheck className="h-3.5 w-3.5 text-emerald-500" />
            <span>Private to your device · Zero external sync</span>
          </div>
        </div>

        <p className="text-xs text-muted-foreground">SpendWise Offline PWA</p>
      </aside>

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
              Create local account
            </h1>
            <p className="text-xs text-muted-foreground">
              Choose your display name, local password, and reporting currency.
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
              <Label htmlFor="name">Full Name</Label>
              <Input
                id="name"
                placeholder="Hana Sato"
                {...form.register("name")}
              />
              {form.formState.errors.name && (
                <p className="text-xs text-rose-500">
                  {form.formState.errors.name.message}
                </p>
              )}
            </div>

            <div className="space-y-1.5">
              <Label htmlFor="email">Email</Label>
              <Input
                id="email"
                type="email"
                placeholder="hana@example.com"
                {...form.register("email")}
              />
              {form.formState.errors.email && (
                <p className="text-xs text-rose-500">
                  {form.formState.errors.email.message}
                </p>
              )}
            </div>

            <div className="space-y-1.5">
              <Label htmlFor="password">Password (minimum 8 characters)</Label>
              <Input
                id="password"
                type="password"
                placeholder="Create a strong password"
                {...form.register("password")}
              />
              {form.formState.errors.password && (
                <p className="text-xs text-rose-500">
                  {form.formState.errors.password.message}
                </p>
              )}
            </div>

            <div className="space-y-1.5">
              <Label htmlFor="baseCurrency">Base Currency</Label>
              <Select id="baseCurrency" {...form.register("baseCurrency")}>
                {SUPPORTED_CURRENCIES.map((c) => (
                  <option key={c.code} value={c.code}>
                    {c.code} — {c.name} ({c.symbol})
                  </option>
                ))}
              </Select>
            </div>

            <Button
              type="submit"
              className="w-full gap-2"
              disabled={form.formState.isSubmitting}
            >
              {form.formState.isSubmitting
                ? "Creating workspace..."
                : "Create Account"}
              <ArrowRight className="h-4 w-4" />
            </Button>
          </form>

          <p className="text-xs text-muted-foreground">
            Already have a local profile?{" "}
            <Link
              href="/login"
              className="font-medium text-foreground underline underline-offset-4"
            >
              Sign in
            </Link>
          </p>
        </div>
      </main>
    </div>
  );
}
