import { generateId } from "@spendwise/shared";
import request from "supertest";
import { describe, expect, it } from "vitest";
import { createApp } from "./app.js";

const app = createApp();

describe("SpendWise API Integration", () => {
  it("handles full auth, wallets, multi-currency transactions, sync, family collaboration, and subscriptions", async () => {
    const email = `alice.${Date.now()}@spendwise.test`;
    const password = "StrongPassword123!";
    const agent = request.agent(app);

    // 1. Register
    const regRes = await agent.post("/api/v1/auth/register").send({
      email,
      password,
      name: "Alice Tester",
      baseCurrency: "USD",
    });
    expect(regRes.status).toBe(201);
    expect(regRes.body.user.email).toBe(email);
    expect(regRes.body.verificationPreviewToken).toBeTruthy();

    // 2. Verify email
    const verifyRes = await agent.post("/api/v1/auth/verify-email").send({
      token: regRes.body.verificationPreviewToken,
    });
    expect(verifyRes.status).toBe(200);
    expect(verifyRes.body.verified).toBe(true);

    // 3. List workspaces (should have personal workspace)
    const wsRes = await agent.get("/api/v1/workspaces");
    expect(wsRes.status).toBe(200);
    expect(wsRes.body.workspaces.length).toBeGreaterThanOrEqual(1);
    const personalWs = wsRes.body.workspaces[0];

    // 4. List wallets & create second wallet (EUR)
    const walletsRes = await agent.get(
      `/api/v1/workspaces/${personalWs.id}/wallets`
    );
    expect(walletsRes.status).toBe(200);
    const mainWallet = walletsRes.body.wallets[0];

    const eurWalletRes = await agent
      .post(`/api/v1/workspaces/${personalWs.id}/wallets`)
      .send({
        name: "EUR Travel Card",
        type: "checking",
        currency: "EUR",
        initialBalance: "1000",
      });
    expect(eurWalletRes.status).toBe(201);
    const eurWallet = eurWalletRes.body.wallet;

    // 5. Enforce Free plan wallet limit (max 2)
    const thirdWalletRes = await agent
      .post(`/api/v1/workspaces/${personalWs.id}/wallets`)
      .send({
        name: "Blocked Wallet",
        type: "savings",
        currency: "USD",
        initialBalance: "0",
      });
    expect(thirdWalletRes.status).toBe(403);
    expect(thirdWalletRes.body.error.code).toBe("PLAN_LIMIT_REACHED");

    // 6. Create income & transfer transactions and verify atomic balances
    const incomeRes = await agent
      .post(`/api/v1/workspaces/${personalWs.id}/transactions`)
      .send({
        walletId: mainWallet.id,
        type: "income",
        amount: "2000",
        merchant: "Client Retainer",
      });
    expect(incomeRes.status).toBe(201);

    const transferRes = await agent
      .post(`/api/v1/workspaces/${personalWs.id}/transactions`)
      .send({
        walletId: mainWallet.id,
        toWalletId: eurWallet.id,
        type: "transfer",
        amount: "500",
        currency: "USD",
        merchant: "FX Transfer",
      });
    expect(transferRes.status).toBe(201);

    const updatedWallets = await agent.get(
      `/api/v1/workspaces/${personalWs.id}/wallets`
    );
    const updatedMain = updatedWallets.body.wallets.find(
      (w: { id: string }) => w.id === mainWallet.id
    );
    expect(Number(updatedMain.balance)).toBeCloseTo(1500, 2);

    // 7. Upgrade subscription to Pro and verify CSV export works
    const subRes = await agent
      .post("/api/v1/subscriptions/change")
      .send({ tier: "pro", billingCycle: "monthly" });
    expect(subRes.status).toBe(200);
    expect(subRes.body.subscription.tier).toBe("pro");

    const csvRes = await agent.get(
      `/api/v1/workspaces/${personalWs.id}/transactions/export/csv`
    );
    expect(csvRes.status).toBe(200);
    expect(csvRes.text).toContain("Client Retainer");

    // 8. Offline Sync Push (idempotent) & Pull
    const offlineTxId = generateId();
    const idempotencyKey = `sync-${offlineTxId}`;
    const pushRes = await agent.post("/api/v1/sync/push").send({
      workspaceId: personalWs.id,
      mutations: [
        {
          idempotencyKey,
          entityType: "transaction",
          entityId: offlineTxId,
          operation: "create",
          clientTimestamp: new Date().toISOString(),
          payload: {
            walletId: mainWallet.id,
            type: "expense",
            amount: "25.50",
            merchant: "Offline Coffee Shop",
          },
        },
      ],
    });
    expect(pushRes.status).toBe(200);
    expect(pushRes.body.applied).toHaveLength(1);
    expect(pushRes.body.conflicts).toHaveLength(0);

    // Replay same idempotencyKey should not double-deduct
    const replayRes = await agent.post("/api/v1/sync/push").send({
      workspaceId: personalWs.id,
      mutations: [
        {
          idempotencyKey,
          entityType: "transaction",
          entityId: offlineTxId,
          operation: "create",
          clientTimestamp: new Date().toISOString(),
          payload: {
            walletId: mainWallet.id,
            type: "expense",
            amount: "25.50",
            merchant: "Offline Coffee Shop",
          },
        },
      ],
    });
    expect(replayRes.status).toBe(200);
    expect(replayRes.body.applied).toHaveLength(1);

    const pullRes = await agent.get(
      `/api/v1/sync/pull?workspaceId=${personalWs.id}`
    );
    expect(pullRes.status).toBe(200);
    expect(
      pullRes.body.transactions.some((t: { id: string }) => t.id === offlineTxId)
    ).toBe(true);

    // 9. Analytics overview
    const analyticsRes = await agent.get(
      `/api/v1/workspaces/${personalWs.id}/analytics/overview`
    );
    expect(analyticsRes.status).toBe(200);
    expect(analyticsRes.body.summary.monthlyIncome).toBeCloseTo(2000, 1);
    expect(analyticsRes.body.summary.monthlyExpense).toBeCloseTo(25.5, 1);

    // 10. Family workspace creation + invite + second user accept
    const famRes = await agent.post("/api/v1/workspaces").send({
      name: "Tester Family",
      type: "family",
      baseCurrency: "USD",
    });
    expect(famRes.status).toBe(201);
    const familyWs = famRes.body.workspace;

    const bobEmail = `bob.${Date.now()}@spendwise.test`;
    const bobAgent = request.agent(app);
    await bobAgent.post("/api/v1/auth/register").send({
      email: bobEmail,
      password,
      name: "Bob Tester",
      baseCurrency: "USD",
    });

    const inviteRes = await agent
      .post(`/api/v1/workspaces/${familyWs.id}/invitations`)
      .send({ email: bobEmail, role: "editor" });
    expect(inviteRes.status).toBe(201);

    const myInvites = await bobAgent.get("/api/v1/workspaces/invitations/me");
    expect(myInvites.status).toBe(200);
    expect(myInvites.body.invitations).toHaveLength(1);

    const acceptRes = await bobAgent.post(
      `/api/v1/workspaces/invitations/${myInvites.body.invitations[0].id}/accept`
    );
    expect(acceptRes.status).toBe(200);
    expect(acceptRes.body.status).toBe("accepted");

    const membersRes = await bobAgent.get(
      `/api/v1/workspaces/${familyWs.id}/members`
    );
    expect(membersRes.status).toBe(200);
    expect(membersRes.body.members).toHaveLength(2);
  });
});
