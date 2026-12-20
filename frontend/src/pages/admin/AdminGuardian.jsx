import React, { useState } from "react";
import { Button } from "@/components/ui/button";
import { Shield, Loader2, CheckCircle, AlertTriangle, XCircle, Wrench } from "lucide-react";
import { useToast } from "@/components/ui/use-toast";
import { base44 } from "@/api/base44Client";
import moment from "moment";

const severityIcon = {
  ok: CheckCircle,
  info: Shield,
  warning: AlertTriangle,
  critical: XCircle,
  fixed: Wrench,
  error: XCircle,
};

const severityColor = {
  ok: "text-green-600 bg-green-50",
  info: "text-blue-600 bg-blue-50",
  warning: "text-yellow-600 bg-yellow-50",
  critical: "text-red-600 bg-red-50",
  fixed: "text-purple-600 bg-purple-50",
  error: "text-red-600 bg-red-50",
};

export default function AdminGuardian() {
  const [result, setResult] = useState(null);
  const [loading, setLoading] = useState(false);
  const { toast } = useToast();

  const runScan = async (autoFix = false) => {
    setLoading(true);
    try {
      const data = await base44.api.guardianScan({ autoFix });
      setResult(data);
      toast({
        title: data.summary.healthy ? "Platform healthy" : "Issues found",
        description: `${data.summary.critical} critical, ${data.summary.warning} warnings${autoFix ? `, ${data.summary.fixed} fixed` : ""}`,
        variant: data.summary.critical ? "destructive" : "default",
      });
    } catch (err) {
      toast({ title: "Scan failed", description: err.message, variant: "destructive" });
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold text-gray-900 flex items-center gap-2">
            <Shield className="w-7 h-7 text-primary" /> Platform Guardian AI
          </h1>
          <p className="text-sm text-gray-500 mt-1">
            Scans security, payments, wallets, orders and auto-fixes safe issues.
          </p>
        </div>
        <div className="flex gap-2">
          <Button variant="outline" onClick={() => runScan(false)} disabled={loading}>
            {loading ? <Loader2 className="w-4 h-4 mr-2 animate-spin" /> : null}
            Scan Only
          </Button>
          <Button onClick={() => runScan(true)} disabled={loading}>
            {loading ? <Loader2 className="w-4 h-4 mr-2 animate-spin" /> : <Wrench className="w-4 h-4 mr-2" />}
            Scan &amp; Auto-Fix
          </Button>
        </div>
      </div>

      {result && (
        <>
          <div className="grid grid-cols-2 sm:grid-cols-5 gap-3">
            {[
              { label: "Critical", value: result.summary.critical, color: "text-red-600" },
              { label: "Warnings", value: result.summary.warning, color: "text-yellow-600" },
              { label: "OK", value: result.summary.ok, color: "text-green-600" },
              { label: "Fixed", value: result.summary.fixed, color: "text-purple-600" },
              { label: "Status", value: result.summary.healthy ? "Healthy" : "Issues", color: result.summary.healthy ? "text-green-600" : "text-red-600" },
            ].map((s) => (
              <div key={s.label} className="bg-white rounded-xl border p-4 text-center">
                <div className={`text-2xl font-bold ${s.color}`}>{s.value}</div>
                <div className="text-xs text-gray-500">{s.label}</div>
              </div>
            ))}
          </div>

          <div className="bg-white rounded-xl border divide-y max-h-[32rem] overflow-y-auto">
            {result.checks.map((c, i) => {
              const Icon = severityIcon[c.severity] || AlertTriangle;
              const color = severityColor[c.severity] || "text-gray-600 bg-gray-50";
              return (
                <div key={i} className="p-4 flex gap-3">
                  <div className={`w-9 h-9 rounded-lg flex items-center justify-center flex-shrink-0 ${color}`}>
                    <Icon className="w-4 h-4" />
                  </div>
                  <div>
                    <p className="text-sm font-medium capitalize">{c.category} — {c.severity}</p>
                    <p className="text-sm text-gray-600">{c.message}</p>
                  </div>
                </div>
              );
            })}
          </div>
          <p className="text-xs text-gray-400">Last scan: {moment(result.scannedAt).format("MMM D, YYYY h:mm A")}</p>
        </>
      )}

      {!result && !loading && (
        <div className="text-center py-16 bg-white rounded-xl border">
          <Shield className="w-16 h-16 text-gray-300 mx-auto mb-4" />
          <p className="text-gray-500">Run a scan to check platform health and security</p>
        </div>
      )}
    </div>
  );
}
