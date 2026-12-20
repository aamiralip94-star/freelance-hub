import React, { useState, useEffect } from "react";
import { base44 } from "@/api/base44Client";
import { Button } from "@/components/ui/button";
import { Textarea } from "@/components/ui/textarea";
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogFooter } from "@/components/ui/dialog";
import { AlertTriangle, Loader2 } from "lucide-react";
import { useToast } from "@/components/ui/use-toast";
import moment from "moment";

export default function AdminDisputes() {
  const [disputes, setDisputes] = useState([]);
  const [loading, setLoading] = useState(true);
  const [selected, setSelected] = useState(null);
  const [resolution, setResolution] = useState("");
  const { toast } = useToast();

  useEffect(() => { loadDisputes(); }, []);

  const loadDisputes = async () => {
    try { const d = await base44.entities.Dispute.list('-created_date', 50); setDisputes(d); } catch {} finally { setLoading(false); }
  };

  const resolveDispute = async (id, favor) => {
    try {
      const status = favor === "buyer" ? "resolved_buyer" : "resolved_seller";
      await base44.entities.Dispute.update(id, { status, resolution, resolved_at: new Date().toISOString() });

      toast({ title: `Dispute resolved in favor of ${favor}` });
      setSelected(null);
      setResolution("");
      loadDisputes();
    } catch (err) { toast({ title: "Error", description: err.message, variant: "destructive" }); }
  };

  if (loading) return <div className="flex items-center justify-center py-20"><Loader2 className="w-8 h-8 animate-spin text-primary" /></div>;

  return (
    <div className="space-y-6">
      <h1 className="text-2xl font-bold text-gray-900">Disputes</h1>
      {disputes.length === 0 ? (
        <div className="text-center py-16 bg-white rounded-xl border">
          <AlertTriangle className="w-12 h-12 text-gray-300 mx-auto mb-3" />
          <p className="text-gray-500">No disputes</p>
        </div>
      ) : (
        <div className="space-y-3">
          {disputes.map(d => (
            <div key={d.id} className="bg-white rounded-xl border p-5">
              <div className="flex items-start justify-between">
                <div>
                  <div className="flex items-center gap-2 mb-1">
                    <span className="capitalize text-sm font-medium">{d.reason}</span>
                    <DisputeStatus status={d.status} />
                  </div>
                  <p className="text-sm text-gray-600">{d.description}</p>
                  <p className="text-xs text-gray-400 mt-2">{moment(d.created_date).format("MMM D, YYYY h:mm A")}</p>
                </div>
                {d.status === "open" && (
                  <Button size="sm" onClick={() => setSelected(d)}>Resolve</Button>
                )}
              </div>
            </div>
          ))}
        </div>
      )}

      <Dialog open={!!selected} onOpenChange={() => { setSelected(null); setResolution(""); }}>
        <DialogContent>
          <DialogHeader><DialogTitle>Resolve Dispute</DialogTitle></DialogHeader>
          <div className="space-y-4">
            <p className="text-sm text-gray-600">{selected?.description}</p>
            <Textarea value={resolution} onChange={(e) => setResolution(e.target.value)} placeholder="Add resolution notes..." rows={3} />
          </div>
          <DialogFooter className="flex gap-2">
            <Button variant="outline" onClick={() => resolveDispute(selected.id, "buyer")}>Favor Buyer (Refund)</Button>
            <Button onClick={() => resolveDispute(selected.id, "seller")}>Favor Seller (Release)</Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}

function DisputeStatus({ status }) {
  const styles = { open: "bg-red-50 text-red-700", under_review: "bg-yellow-50 text-yellow-700", resolved_buyer: "bg-green-50 text-green-700", resolved_seller: "bg-green-50 text-green-700", closed: "bg-gray-100 text-gray-600" };
  return <span className={`inline-block px-2 py-0.5 rounded-full text-xs font-medium ${styles[status] || 'bg-gray-100 text-gray-600'}`}>{status?.replace(/_/g, ' ')}</span>;
}