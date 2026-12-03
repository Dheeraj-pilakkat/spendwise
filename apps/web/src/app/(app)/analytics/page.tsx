"use client";

import { formatMoney, SUPPORTED_CURRENCIES } from "@spendwise/shared";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import * as React from "react";
import {
  Area,
  AreaChart,
  CartesianGrid,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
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
import { useAnalytics } from "@/hooks/use-spendwise";
import {
  convertCurrencyLocal,
  listFxRatesLocal,
  overrideFxRateLocal,
} from "@/lib/local-service";
import { useAppStore } from "@/stores/app-store";

export default function AnalyticsPage() {
  const qc = useQueryClient();
  const activeWorkspaceId = useAppStore((s) => s.activeWorkspaceId);
  const pushToast = useAppStore((s) => s.pushToast);

  const [months, setMonths] = React.useState(6);
  const { data: analytics } = useAnalytics(activeWorkspaceId, months);

  const { data: fxData } = useQuery({
    queryKey: ["fx-rates"],
    queryFn: () => listFxRatesLocal(),
  });

  const [convAmount, setConvAmount] = React.useState("100");
  const [convFrom, setConvFrom] = React.useState("USD");
  const [convTo, setConvTo] = React.useState("EUR");
  const [convResult, setConvResult] = React.useState<{
    convertedAmount: string;
    fxRate: string;
  } | null>(null);

  const [overrideCode, setOverrideCode] = React.useState("EUR");
  const [overrideRate, setOverrideRate] = React.useState("0.92");

  const handleConvert = async () => {
    const res = await convertCurrencyLocal(convAmount, convFrom, convTo);
    setConvResult(res);
  };

  const handleSaveCustomRate = async (e: React.FormEvent) => {
    e.preventDefault();
    await overrideFxRateLocal(overrideCode, Number(overrideRate));
    qc.invalidateQueries({ queryKey: ["fx-rates"] });
    pushToast({
      title: `Updated offline FX rate for ${overrideCode}`,
      variant: "success",
    });
  };

  const baseCurrency = analytics?.baseCurrency ?? "USD";

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-xl font-semibold tracking-tight">
            Analytics & Multi-Currency FX
          </h1>
          <p className="text-xs text-muted-foreground">
            Long-term cashflow trajectories, spend attribution, and offline exchange rates.
          </p>
        </div>
        <Select
          value={String(months)}
          onChange={(e) => setMonths(Number(e.target.value))}
          className="w-36"
        >
          <option value="3">Last 3 Months</option>
          <option value="6">Last 6 Months</option>
          <option value="12">Last 12 Months</option>
        </Select>
      </div>

      <div className="grid gap-4 lg:grid-cols-2">
        <Card>
          <CardHeader>
            <CardTitle>Net Savings Trajectory</CardTitle>
            <CardDescription>Monthly net cashflow ({baseCurrency})</CardDescription>
          </CardHeader>
          <CardContent className="h-72">
            <ResponsiveContainer width="100%" height="100%">
              <AreaChart data={analytics?.cashflowSeries ?? []}>
                <CartesianGrid strokeDasharray="3 3" opacity={0.15} />
                <XAxis dataKey="month" fontSize={11} />
                <YAxis fontSize={11} />
                <Tooltip />
                <Area
                  type="monotone"
                  dataKey="net"
                  name="Net Savings"
                  stroke="#10B981"
                  fill="#10B981"
                  fillOpacity={0.2}
                  isAnimationActive={false}
                />
              </AreaChart>
            </ResponsiveContainer>
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle>Daily Spend Trend (Current Month)</CardTitle>
            <CardDescription>Expense velocity in {baseCurrency}</CardDescription>
          </CardHeader>
          <CardContent className="h-72">
            <ResponsiveContainer width="100%" height="100%">
              <AreaChart data={analytics?.dailySpendTrend ?? []}>
                <CartesianGrid strokeDasharray="3 3" opacity={0.15} />
                <XAxis dataKey="date" fontSize={10} />
                <YAxis fontSize={11} />
                <Tooltip />
                <Area
                  type="monotone"
                  dataKey="amount"
                  name="Spent"
                  stroke="#3B82F6"
                  fill="#3B82F6"
                  fillOpacity={0.2}
                  isAnimationActive={false}
                />
              </AreaChart>
            </ResponsiveContainer>
          </CardContent>
        </Card>
      </div>

      <div className="grid gap-4 lg:grid-cols-2">
        <Card>
          <CardHeader>
            <CardTitle>Spend by Member (This Month)</CardTitle>
            <CardDescription>
              Contribution & expense attribution across workspace members
            </CardDescription>
          </CardHeader>
          <CardContent className="space-y-3">
            {(analytics?.memberBreakdown ?? []).length === 0 ? (
              <p className="py-6 text-center text-xs text-muted-foreground">
                No expenses recorded this month yet.
              </p>
            ) : (
              analytics!.memberBreakdown.map((m) => (
                <div
                  key={m.userId}
                  className="flex items-center justify-between rounded-lg border p-3 text-xs"
                >
                  <span className="font-medium">{m.name}</span>
                  <span className="font-mono font-semibold tabular-nums">
                    {formatMoney(m.amount, baseCurrency)}
                  </span>
                </div>
              ))
            )}
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle>Offline Currency Converter & FX Rates</CardTitle>
            <CardDescription>
              Bundled USD-pivoted rates stored in IndexedDB (editable offline)
            </CardDescription>
          </CardHeader>
          <CardContent className="space-y-4">
            <div className="grid grid-cols-3 gap-2">
              <div>
                <Label>Amount</Label>
                <Input
                  type="number"
                  value={convAmount}
                  onChange={(e) => setConvAmount(e.target.value)}
                />
              </div>
              <div>
                <Label>From</Label>
                <Select
                  value={convFrom}
                  onChange={(e) => setConvFrom(e.target.value)}
                >
                  {SUPPORTED_CURRENCIES.map((c) => (
                    <option key={c.code} value={c.code}>
                      {c.code}
                    </option>
                  ))}
                </Select>
              </div>
              <div>
                <Label>To</Label>
                <Select
                  value={convTo}
                  onChange={(e) => setConvTo(e.target.value)}
                >
                  {SUPPORTED_CURRENCIES.map((c) => (
                    <option key={c.code} value={c.code}>
                      {c.code}
                    </option>
                  ))}
                </Select>
              </div>
            </div>
            <div className="flex items-center justify-between">
              <Button size="sm" onClick={handleConvert}>
                Convert Offline
              </Button>
              {convResult && (
                <p className="font-mono text-sm font-semibold tabular-nums">
                  {formatMoney(convResult.convertedAmount, convTo)}{" "}
                  <span className="text-xs font-normal text-muted-foreground">
                    (1 {convFrom} = {convResult.fxRate} {convTo})
                  </span>
                </p>
              )}
            </div>

            <form
              onSubmit={handleSaveCustomRate}
              className="flex items-end gap-2 border-t border-border pt-3"
            >
              <div className="flex-1">
                <Label>Currency</Label>
                <Select
                  value={overrideCode}
                  onChange={(e) => setOverrideCode(e.target.value)}
                >
                  {SUPPORTED_CURRENCIES.filter((c) => c.code !== "USD").map(
                    (c) => (
                      <option key={c.code} value={c.code}>
                        {c.code}
                      </option>
                    )
                  )}
                </Select>
              </div>
              <div className="flex-1">
                <Label>1 USD = Rate</Label>
                <Input
                  type="number"
                  step="0.0001"
                  value={overrideRate}
                  onChange={(e) => setOverrideRate(e.target.value)}
                />
              </div>
              <Button type="submit" variant="outline" size="sm">
                Update Rate
              </Button>
            </form>

            <div className="grid grid-cols-2 gap-2 pt-2 sm:grid-cols-3">
              {(fxData?.rates ?? []).map((r) => (
                <div
                  key={r.code}
                  className="flex items-center justify-between rounded-md border px-2.5 py-1.5 text-xs"
                >
                  <span className="font-medium">{r.code}</span>
                  <span className="font-mono tabular-nums text-muted-foreground">
                    {Number(r.rateFromUsd).toFixed(4)}
                  </span>
                </div>
              ))}
            </div>
          </CardContent>
        </Card>
      </div>
    </div>
  );
}
