"use client";

import { SUPPORTED_CURRENCIES } from "@spendwise/shared";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { Plus, Trash2, UserPlus, Users } from "lucide-react";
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
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Input, Label } from "@/components/ui/input";
import { Select } from "@/components/ui/select";
import { useWorkspaces } from "@/hooks/use-spendwise";
import {
  createWorkspaceLocal,
  inviteMemberLocal,
  listAuditLogsLocal,
  listWorkspaceInvitationsLocal,
  listWorkspaceMembersLocal,
  removeMemberLocal,
  updateMemberRoleLocal,
} from "@/lib/local-service";
import { useAppStore } from "@/stores/app-store";

export default function FamilyPage() {
  const qc = useQueryClient();
  const activeWorkspaceId = useAppStore((s) => s.activeWorkspaceId);
  const setActiveWorkspaceId = useAppStore((s) => s.setActiveWorkspaceId);
  const pushToast = useAppStore((s) => s.pushToast);

  const { data: workspaces = [] } = useWorkspaces();
  const activeWs = workspaces.find((w) => w.id === activeWorkspaceId);
  const isFamily = activeWs?.type === "family";
  const isAdmin = activeWs?.role === "owner" || activeWs?.role === "admin";

  const { data: members = [] } = useQuery({
    queryKey: ["workspace-members", activeWorkspaceId],
    enabled: Boolean(activeWorkspaceId),
    queryFn: () => listWorkspaceMembersLocal(activeWorkspaceId!),
  });

  const { data: invites = [] } = useQuery({
    queryKey: ["workspace-invitations", activeWorkspaceId],
    enabled: Boolean(activeWorkspaceId && isFamily && isAdmin),
    queryFn: () => listWorkspaceInvitationsLocal(activeWorkspaceId!),
  });

  const { data: auditLogs = [] } = useQuery({
    queryKey: ["workspace-audit", activeWorkspaceId],
    enabled: Boolean(activeWorkspaceId && isAdmin),
    queryFn: () => listAuditLogsLocal(activeWorkspaceId!),
  });

  const [createOpen, setCreateOpen] = React.useState(false);
  const [wsName, setWsName] = React.useState("");
  const [wsCurrency, setWsCurrency] = React.useState("USD");

  const [inviteEmail, setInviteEmail] = React.useState("");
  const [inviteRole, setInviteRole] = React.useState<"admin" | "editor" | "viewer">("editor");

  const handleCreateFamily = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      const ws = await createWorkspaceLocal({
        name: wsName,
        type: "family",
        baseCurrency: wsCurrency,
      });
      qc.invalidateQueries({ queryKey: ["workspaces"] });
      setActiveWorkspaceId(ws.id);
      setCreateOpen(false);
      setWsName("");
      pushToast({ title: "Family workspace created", variant: "success" });
    } catch (err) {
      pushToast({
        title: "Cannot create family workspace",
        description: err instanceof Error ? err.message : "Error",
        variant: "error",
      });
    }
  };

  const handleInvite = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!activeWorkspaceId) return;
    try {
      await inviteMemberLocal(activeWorkspaceId, inviteEmail, inviteRole);
      qc.invalidateQueries({
        queryKey: ["workspace-invitations", activeWorkspaceId],
      });
      setInviteEmail("");
      pushToast({ title: "Local invitation created", variant: "success" });
    } catch (err) {
      pushToast({
        title: "Invite failed",
        description: err instanceof Error ? err.message : "Error",
        variant: "error",
      });
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-xl font-semibold tracking-tight">
            Family Collaboration
          </h1>
          <p className="text-xs text-muted-foreground">
            Create shared household workspaces, assign roles, and review activity locally.
          </p>
        </div>
        <Button size="sm" onClick={() => setCreateOpen(true)}>
          <Plus className="h-3.5 w-3.5" /> Create Family Workspace
        </Button>
      </div>

      {!isFamily && (
        <Card className="border-primary/30 bg-primary/5">
          <CardContent className="flex flex-wrap items-center justify-between gap-3 p-4">
            <div className="flex items-center gap-3 text-xs">
              <Users className="h-4 w-4 text-primary" />
              <span>
                You are currently viewing a <strong>Personal</strong> workspace.
                Switch to a Family workspace in the sidebar or create one.
              </span>
            </div>
            {workspaces.some((w) => w.type === "family") && (
              <Button
                size="sm"
                variant="outline"
                onClick={() => {
                  const fam = workspaces.find((w) => w.type === "family");
                  if (fam) setActiveWorkspaceId(fam.id);
                }}
              >
                Switch to Family Workspace
              </Button>
            )}
          </CardContent>
        </Card>
      )}

      <div className="grid gap-4 lg:grid-cols-2">
        <Card>
          <CardHeader>
            <CardTitle>Members ({members.length})</CardTitle>
            <CardDescription>
              Role-based access across shared wallets, budgets, and goals
            </CardDescription>
          </CardHeader>
          <CardContent className="space-y-3">
            {members.map((m) => (
              <div
                key={m.id}
                className="flex items-center justify-between rounded-lg border p-3"
              >
                <div>
                  <p className="text-sm font-medium">{m.userName}</p>
                  <p className="text-xs text-muted-foreground">{m.userEmail}</p>
                </div>
                <div className="flex items-center gap-2">
                  {isAdmin && m.role !== "owner" ? (
                    <Select
                      value={m.role}
                      className="h-8 w-28 text-xs"
                      onChange={async (e) => {
                        await updateMemberRoleLocal(
                          activeWorkspaceId!,
                          m.userId,
                          e.target.value as "admin" | "editor" | "viewer"
                        );
                        qc.invalidateQueries({
                          queryKey: ["workspace-members", activeWorkspaceId],
                        });
                        pushToast({ title: "Role updated", variant: "success" });
                      }}
                    >
                      <option value="admin">admin</option>
                      <option value="editor">editor</option>
                      <option value="viewer">viewer</option>
                    </Select>
                  ) : (
                    <Badge>{m.role}</Badge>
                  )}

                  {isAdmin && m.role !== "owner" && (
                    <Button
                      variant="ghost"
                      size="icon"
                      className="h-8 w-8 text-rose-500"
                      onClick={async () => {
                        await removeMemberLocal(activeWorkspaceId!, m.userId);
                        qc.invalidateQueries({
                          queryKey: ["workspace-members", activeWorkspaceId],
                        });
                      }}
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                    </Button>
                  )}
                </div>
              </div>
            ))}
          </CardContent>
        </Card>

        {isFamily && isAdmin && (
          <Card>
            <CardHeader>
              <CardTitle>Invite Family Member</CardTitle>
              <CardDescription>
                Invited local profiles can accept from their dashboard
              </CardDescription>
            </CardHeader>
            <CardContent className="space-y-4">
              <form onSubmit={handleInvite} className="flex gap-2">
                <Input
                  type="email"
                  required
                  placeholder="partner@example.com"
                  value={inviteEmail}
                  onChange={(e) => setInviteEmail(e.target.value)}
                />
                <Select
                  value={inviteRole}
                  onChange={(e) =>
                    setInviteRole(e.target.value as "admin" | "editor" | "viewer")
                  }
                  className="w-32"
                >
                  <option value="admin">Admin</option>
                  <option value="editor">Editor</option>
                  <option value="viewer">Viewer</option>
                </Select>
                <Button type="submit" className="gap-1.5 shrink-0">
                  <UserPlus className="h-3.5 w-3.5" /> Invite
                </Button>
              </form>

              <div className="space-y-2">
                <p className="text-xs font-medium text-muted-foreground">
                  Sent Invitations
                </p>
                {invites.length === 0 ? (
                  <p className="text-xs text-muted-foreground">No invitations sent.</p>
                ) : (
                  invites.map((inv) => (
                    <div
                      key={inv.id}
                      className="flex items-center justify-between rounded-lg border px-3 py-2 text-xs"
                    >
                      <div>
                        <span className="font-medium">{inv.email}</span> ·{" "}
                        <span className="text-muted-foreground">{inv.role}</span>
                      </div>
                      <Badge variant="outline">{inv.status}</Badge>
                    </div>
                  ))
                )}
              </div>
            </CardContent>
          </Card>
        )}
      </div>

      {isAdmin && (
        <Card>
          <CardHeader>
            <CardTitle>Workspace Audit Trail</CardTitle>
          </CardHeader>
          <CardContent className="space-y-2">
            {auditLogs.slice(0, 10).map((log) => (
              <div
                key={log.id}
                className="flex items-center justify-between text-xs border-b border-border/60 pb-2 last:border-0"
              >
                <span>
                  <strong>{log.userName ?? "System"}</strong> · {log.action}
                </span>
                <span className="text-muted-foreground">
                  {new Date(log.createdAt).toLocaleString()}
                </span>
              </div>
            ))}
          </CardContent>
        </Card>
      )}

      <Dialog open={createOpen} onOpenChange={setCreateOpen}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Create Family Workspace</DialogTitle>
          </DialogHeader>
          <form onSubmit={handleCreateFamily} className="space-y-3.5">
            <div className="space-y-1.5">
              <Label>Family / Household Name</Label>
              <Input
                required
                value={wsName}
                onChange={(e) => setWsName(e.target.value)}
                placeholder="e.g., Morgan Household"
              />
            </div>
            <div className="space-y-1.5">
              <Label>Base Currency</Label>
              <Select
                value={wsCurrency}
                onChange={(e) => setWsCurrency(e.target.value)}
              >
                {SUPPORTED_CURRENCIES.map((c) => (
                  <option key={c.code} value={c.code}>
                    {c.code} ({c.name})
                  </option>
                ))}
              </Select>
            </div>
            <div className="flex justify-end gap-2 pt-2">
              <Button
                type="button"
                variant="outline"
                onClick={() => setCreateOpen(false)}
              >
                Cancel
              </Button>
              <Button type="submit">Create Workspace</Button>
            </div>
          </form>
        </DialogContent>
      </Dialog>
    </div>
  );
}
