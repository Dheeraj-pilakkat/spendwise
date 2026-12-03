"use client";

import type { SubscriptionTier } from "@spendwise/types";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { ShieldCheck } from "lucide-react";
import * as React from "react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { Select } from "@/components/ui/select";
import {
  adminUpdateUserLocal,
  getAdminOverviewLocal,
  toggleFeatureFlagLocal,
} from "@/lib/local-service";
import { useAppStore } from "@/stores/app-store";

export default function AdminPage() {
  const qc = useQueryClient();
  const pushToast = useAppStore((s) => s.pushToast);

  const { data: overview, error } = useQuery({
    queryKey: ["admin", "overview"],
    queryFn: () => getAdminOverviewLocal(),
    retry: false,
  });

  if (error) {
    return (
      <Card>
        <CardContent className="py-12 text-center text-sm text-rose-500">
          System administrator privileges required to view this console.
        </CardContent>
      </Card>
    );
  }

  return (
    <div className="space-y-6">
      <div className="flex items-center gap-2.5">
        <ShieldCheck className="h-5 w-5 text-primary" />
        <div>
          <h1 className="text-xl font-semibold tracking-tight">
            System Administration
          </h1>
          <p className="text-xs text-muted-foreground">
            Local vault metrics, user accounts, and runtime feature flags.
          </p>
        </div>
      </div>

      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <Card>
          <CardHeader className="pb-2">
            <CardTitle className="text-xs text-muted-foreground">Users</CardTitle>
          </CardHeader>
          <CardContent className="font-mono text-2xl font-bold tabular-nums">
            {overview?.metrics.totalUsers ?? 0}
          </CardContent>
        </Card>
        <Card>
          <CardHeader className="pb-2">
            <CardTitle className="text-xs text-muted-foreground">
              Workspaces
            </CardTitle>
          </CardHeader>
          <CardContent className="font-mono text-2xl font-bold tabular-nums">
            {overview?.metrics.totalWorkspaces ?? 0}
          </CardContent>
        </Card>
        <Card>
          <CardHeader className="pb-2">
            <CardTitle className="text-xs text-muted-foreground">
              Transactions
            </CardTitle>
          </CardHeader>
          <CardContent className="font-mono text-2xl font-bold tabular-nums">
            {overview?.metrics.totalTransactions ?? 0}
          </CardContent>
        </Card>
        <Card>
          <CardHeader className="pb-2">
            <CardTitle className="text-xs text-muted-foreground">
              Local Engine
            </CardTitle>
          </CardHeader>
          <CardContent className="flex flex-wrap gap-1.5">
            <Badge variant="success">{overview?.health.database}</Badge>
            <Badge variant="outline">{overview?.health.storage}</Badge>
          </CardContent>
        </Card>
      </div>

      <Card>
        <CardHeader>
          <CardTitle>Feature Flags</CardTitle>
          <CardDescription>Toggle capabilities locally</CardDescription>
        </CardHeader>
        <CardContent className="space-y-2.5">
          {(overview?.flags ?? []).map((flag) => (
            <div
              key={flag.key}
              className="flex items-center justify-between rounded-lg border p-3 text-xs"
            >
              <div>
                <p className="font-mono font-semibold">{flag.key}</p>
                <p className="text-muted-foreground">{flag.description}</p>
              </div>
              <Button
                size="sm"
                variant={flag.enabled ? "default" : "outline"}
                onClick={async () => {
                  await toggleFeatureFlagLocal(flag.key, !flag.enabled);
                  qc.invalidateQueries({ queryKey: ["admin", "overview"] });
                  pushToast({ title: `Updated ${flag.key}`, variant: "success" });
                }}
              >
                {flag.enabled ? "Enabled" : "Disabled"}
              </Button>
            </div>
          ))}
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle>Local Accounts</CardTitle>
        </CardHeader>
        <CardContent className="space-y-2.5">
          {(overview?.users ?? []).map((u) => (
            <div
              key={u.id}
              className="flex flex-wrap items-center justify-between gap-3 rounded-lg border p-3 text-xs"
            >
              <div>
                <p className="font-medium">
                  {u.name} ({u.email})
                </p>
                <div className="mt-1 flex gap-1.5">
                  {u.isSystemAdmin && <Badge>Admin</Badge>}
                  {u.isSuspended && <Badge variant="destructive">Suspended</Badge>}
                </div>
              </div>
              <div className="flex items-center gap-2">
                <Select
                  value={u.subscriptionTier}
                  className="h-8 w-32 text-xs"
                  onChange={async (e) => {
                    await adminUpdateUserLocal(u.id, {
                      subscriptionTier: e.target.value as SubscriptionTier,
                    });
                    qc.invalidateQueries({ queryKey: ["admin", "overview"] });
                    pushToast({ title: "User plan updated", variant: "success" });
                  }}
                >
                  <option value="free">free</option>
                  <option value="pro">pro</option>
                  <option value="family_plus">family_plus</option>
                </Select>
                <Button
                  size="sm"
                  variant={u.isSuspended ? "outline" : "destructive"}
                  onClick={async () => {
                    await adminUpdateUserLocal(u.id, {
                      isSuspended: !u.isSuspended,
                    });
                    qc.invalidateQueries({ queryKey: ["admin", "overview"] });
                  }}
                >
                  {u.isSuspended ? "Activate" : "Suspend"}
                </Button>
              </div>
            </div>
          ))}
        </CardContent>
      </Card>
    </div>
  );
}
