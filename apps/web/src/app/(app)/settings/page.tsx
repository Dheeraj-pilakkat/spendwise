"use client";

import { SUPPORTED_CURRENCIES } from "@spendwise/shared";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { Check, Download, Laptop, Trash2 } from "lucide-react";
import { useRouter } from "next/navigation";
import * as React from "react";
import { InstallPwaButton } from "@/components/install-pwa-button";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { Input, Label } from "@/components/ui/input";
import { Select } from "@/components/ui/select";
import { useCurrentUser, useSubscription } from "@/hooks/use-spendwise";
import {
  changeSubscriptionLocal,
  deleteAccountLocal,
  exportFullBackupLocal,
  listSessionsLocal,
  revokeOtherSessionsLocal,
  revokeSessionLocal,
  updateProfileLocal,
} from "@/lib/local-service";
import { useAppStore } from "@/stores/app-store";

export default function SettingsPage() {
  const qc = useQueryClient();
  const router = useRouter();
  const pushToast = useAppStore((s) => s.pushToast);

  const { data: user } = useCurrentUser();
  const { data: subData } = useSubscription(Boolean(user));
  const { data: sessions = [] } = useQuery({
    queryKey: ["sessions"],
    queryFn: () => listSessionsLocal(),
  });

  const [name, setName] = React.useState("");
  const [baseCurrency, setBaseCurrency] = React.useState("USD");
  const [deletePassword, setDeletePassword] = React.useState("");

  React.useEffect(() => {
    if (user) {
      setName(user.name);
      setBaseCurrency(user.baseCurrency);
    }
  }, [user]);

  const handleSaveProfile = async (e: React.FormEvent) => {
    e.preventDefault();
    await updateProfileLocal({ name, baseCurrency });
    qc.invalidateQueries({ queryKey: ["auth", "me"] });
    pushToast({ title: "Profile updated locally", variant: "success" });
  };

  const handleChangePlan = async (tier: "free" | "pro" | "family_plus") => {
    await changeSubscriptionLocal(tier, "monthly");
    qc.invalidateQueries({ queryKey: ["subscription"] });
    qc.invalidateQueries({ queryKey: ["auth", "me"] });
    pushToast({
      title: `Plan switched to ${tier.toUpperCase()}`,
      variant: "success",
    });
  };

  const handleExportJson = async () => {
    const data = await exportFullBackupLocal();
    const blob = new Blob([data], { type: "application/json" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = "spendwise-offline-backup.json";
    a.click();
    URL.revokeObjectURL(url);
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-xl font-semibold tracking-tight">
            Account & Local Vault Settings
          </h1>
          <p className="text-xs text-muted-foreground">
            Manage your local profile, plan entitlements, device sessions, and JSON backups.
          </p>
        </div>
        <InstallPwaButton variant="default" size="sm" label="Install SpendWise App" />
      </div>

      <Card>
        <CardHeader>
          <CardTitle>Profile Preferences</CardTitle>
          <CardDescription>
            Storage mode:{" "}
            <Badge variant="success">100% Offline IndexedDB</Badge>
          </CardDescription>
        </CardHeader>
        <CardContent>
          <form
            onSubmit={handleSaveProfile}
            className="grid gap-4 sm:grid-cols-3 sm:items-end"
          >
            <div className="space-y-1.5">
              <Label>Display Name</Label>
              <Input value={name} onChange={(e) => setName(e.target.value)} />
            </div>
            <div className="space-y-1.5">
              <Label>Preferred Base Currency</Label>
              <Select
                value={baseCurrency}
                onChange={(e) => setBaseCurrency(e.target.value)}
              >
                {SUPPORTED_CURRENCIES.map((c) => (
                  <option key={c.code} value={c.code}>
                    {c.code} — {c.name}
                  </option>
                ))}
              </Select>
            </div>
            <Button type="submit">Save Profile</Button>
          </form>
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle>Subscription & Plan Limits</CardTitle>
          <CardDescription>
            Current tier:{" "}
            <strong className="uppercase">
              {subData?.subscription.tier.replace("_", "+") ?? "free"}
            </strong>
          </CardDescription>
        </CardHeader>
        <CardContent className="grid gap-4 md:grid-cols-3">
          {(subData?.catalog ?? []).map((plan) => {
            const isCurrent = subData?.subscription.tier === plan.tier;
            return (
              <div
                key={plan.tier}
                className={
                  isCurrent
                    ? "space-y-3 rounded-lg border border-emerald-500/60 bg-emerald-500/5 p-4"
                    : "space-y-3 rounded-lg border border-border p-4"
                }
              >
                <div className="flex items-center justify-between">
                  <span className="font-semibold text-sm">{plan.name}</span>
                  {isCurrent && <Badge>Current</Badge>}
                </div>
                <p className="font-mono text-2xl font-bold tabular-nums">
                  ${plan.monthlyPrice}
                  <span className="text-xs font-normal text-muted-foreground">
                    /mo
                  </span>
                </p>
                <p className="text-xs text-muted-foreground">
                  {plan.description}
                </p>
                <ul className="space-y-1 text-[11px] text-muted-foreground">
                  <li className="flex items-center gap-1.5">
                    <Check className="h-3 w-3 text-emerald-500" /> Up to{" "}
                    {plan.limits.maxWallets} wallets
                  </li>
                  <li className="flex items-center gap-1.5">
                    <Check className="h-3 w-3 text-emerald-500" /> Up to{" "}
                    {plan.limits.maxFamilyMembers} family members
                  </li>
                  <li className="flex items-center gap-1.5">
                    <Check className="h-3 w-3 text-emerald-500" />{" "}
                    {plan.limits.maxAttachmentMb} MB receipt vault
                  </li>
                </ul>
                <Button
                  size="sm"
                  variant={isCurrent ? "outline" : "default"}
                  disabled={isCurrent}
                  className="w-full"
                  onClick={() => handleChangePlan(plan.tier)}
                >
                  {isCurrent ? "Active Plan" : `Switch to ${plan.name}`}
                </Button>
              </div>
            );
          })}
        </CardContent>
      </Card>

      <Card>
        <CardHeader className="flex-row items-center justify-between">
          <div>
            <CardTitle>Active Device Sessions</CardTitle>
            <CardDescription>
              Local browser sessions stored in IndexedDB
            </CardDescription>
          </div>
          <Button
            variant="outline"
            size="sm"
            onClick={async () => {
              await revokeOtherSessionsLocal();
              qc.invalidateQueries({ queryKey: ["sessions"] });
              pushToast({ title: "Other sessions revoked", variant: "success" });
            }}
          >
            Revoke Other Sessions
          </Button>
        </CardHeader>
        <CardContent className="space-y-2.5">
          {sessions.map((s) => (
            <div
              key={s.id}
              className="flex items-center justify-between rounded-lg border p-3 text-xs"
            >
              <div className="flex items-center gap-3">
                <Laptop className="h-4 w-4 text-muted-foreground" />
                <div>
                  <p className="font-medium">
                    {s.deviceLabel}{" "}
                    {s.isCurrent && <Badge variant="success">This browser</Badge>}
                  </p>
                  <p className="text-muted-foreground">
                    {s.ipAddress} · Last active{" "}
                    {new Date(s.lastActiveAt).toLocaleString()}
                  </p>
                </div>
              </div>
              {!s.isCurrent && (
                <Button
                  variant="ghost"
                  size="icon"
                  className="h-8 w-8 text-rose-500"
                  onClick={async () => {
                    await revokeSessionLocal(s.id);
                    qc.invalidateQueries({ queryKey: ["sessions"] });
                  }}
                >
                  <Trash2 className="h-3.5 w-3.5" />
                </Button>
              )}
            </div>
          ))}
        </CardContent>
      </Card>

      <div className="grid gap-4 md:grid-cols-2">
        <Card>
          <CardHeader>
            <CardTitle>Offline Data Portability</CardTitle>
            <CardDescription>
              Download a full JSON backup of your local workspaces, wallets, and transactions.
            </CardDescription>
          </CardHeader>
          <CardContent>
            <Button variant="outline" onClick={handleExportJson} className="gap-2">
              <Download className="h-4 w-4" /> Export Local Backup (JSON)
            </Button>
          </CardContent>
        </Card>

        <Card className="border-rose-500/30">
          <CardHeader>
            <CardTitle className="text-rose-500">Danger Zone</CardTitle>
            <CardDescription>
              Delete your local account from this browser&apos;s IndexedDB.
            </CardDescription>
          </CardHeader>
          <CardContent className="flex gap-2">
            <Input
              type="password"
              placeholder="Confirm current password"
              value={deletePassword}
              onChange={(e) => setDeletePassword(e.target.value)}
            />
            <Button
              variant="destructive"
              onClick={async () => {
                try {
                  await deleteAccountLocal(deletePassword);
                  router.push("/");
                } catch (err) {
                  pushToast({
                    title: "Cannot delete account",
                    description:
                      err instanceof Error ? err.message : "Wrong password",
                    variant: "error",
                  });
                }
              }}
            >
              Delete
            </Button>
          </CardContent>
        </Card>
      </div>
    </div>
  );
}
