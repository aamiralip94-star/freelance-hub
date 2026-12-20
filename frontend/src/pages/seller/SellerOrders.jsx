import React, { useState, useEffect } from "react";
import { Link, useParams, useNavigate } from "react-router-dom";
import { base44 } from "@/api/base44Client";
import { Button } from "@/components/ui/button";
import { Textarea } from "@/components/ui/textarea";
import { Tabs, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogFooter } from "@/components/ui/dialog";
import { Package, Clock, Loader2, Upload, Send } from "lucide-react";
import { useToast } from "@/components/ui/use-toast";
import moment from "moment";

export default function SellerOrders() {
  const { id } = useParams();
  if (id) return <SellerOrderDetail id={id} />;
  return <SellerOrdersList />;
}

function SellerOrdersList() {
  const [orders, setOrders] = useState([]);
  const [loading, setLoading] = useState(true);
  const [tab, setTab] = useState("active");

  useEffect(() => { loadOrders(); }, []);

  const loadOrders = async () => {
    try {
      const u = await base44.auth.me();
      const o = await base44.entities.Order.filter({ seller_id: u.id }, '-created_date', 50);
      setOrders(o);
    } catch {} finally { setLoading(false); }
  };

  const active = orders.filter(o => !["completed","cancelled","refunded"].includes(o.status));
  const completed = orders.filter(o => o.status === "completed");
  const cancelled = orders.filter(o => ["cancelled","refunded"].includes(o.status));
  const filtered = tab === "active" ? active : tab === "completed" ? completed : cancelled;

  if (loading) return <div className="flex items-center justify-center py-20"><Loader2 className="w-8 h-8 animate-spin text-primary" /></div>;

  return (
    <div className="space-y-6">
      <h1 className="text-2xl font-bold text-gray-900">Manage Orders</h1>
      <Tabs value={tab} onValueChange={setTab}>
        <TabsList>
          <TabsTrigger value="active">Active ({active.length})</TabsTrigger>
          <TabsTrigger value="completed">Completed ({completed.length})</TabsTrigger>
          <TabsTrigger value="cancelled">Cancelled ({cancelled.length})</TabsTrigger>
        </TabsList>
      </Tabs>

      {filtered.length === 0 ? (
        <div className="text-center py-16 bg-white rounded-xl border">
          <Package className="w-12 h-12 text-gray-300 mx-auto mb-3" />
          <h3 className="font-medium text-gray-900">No {tab} orders</h3>
        </div>
      ) : (
        <div className="space-y-3">
          {filtered.map(order => (
            <Link key={order.id} to={`/seller/orders/${order.id}`}>
              <div className="bg-white rounded-xl border p-5 hover:shadow-md transition-shadow">
                <div className="flex items-start justify-between">
                  <div>
                    <div className="flex items-center gap-2 mb-1">
                      <span className="text-xs text-gray-400 font-mono">{order.order_number}</span>
                      <StatusBadge status={order.status} />
                    </div>
                    <h3 className="font-medium text-gray-900">{order.gig_title}</h3>
                    <div className="flex items-center gap-3 mt-2 text-xs text-gray-500">
                      <span className="flex items-center gap-1"><Clock className="w-3 h-3" /> {moment(order.created_date).fromNow()}</span>
                      {order.due_date && <span>Due: {moment(order.due_date).format("MMM D")}</span>}
                    </div>
                  </div>
                  <div className="text-right">
                    <div className="text-lg font-bold text-green-600">${order.seller_earnings?.toFixed(2)}</div>
                    <div className="text-xs text-gray-400 capitalize">{order.package_type}</div>
                  </div>
                </div>
              </div>
            </Link>
          ))}
        </div>
      )}
    </div>
  );
}

function SellerOrderDetail({ id }) {
  const navigate = useNavigate();
  const { toast } = useToast();
  const [order, setOrder] = useState(null);
  const [user, setUser] = useState(null);
  const [loading, setLoading] = useState(true);
  const [showDeliver, setShowDeliver] = useState(false);
  const [deliveryMessage, setDeliveryMessage] = useState("");
  const [submitting, setSubmitting] = useState(false);

  useEffect(() => { loadOrder(); }, [id]);

  const loadOrder = async () => {
    try {
      const u = await base44.auth.me(); setUser(u);
      const o = await base44.entities.Order.get(id); setOrder(o);
    } catch {} finally { setLoading(false); }
  };

  const handleDeliver = async () => {
    if (!deliveryMessage.trim()) return;
    setSubmitting(true);
    try {
      const deliverables = [...(order.deliverables || []), { message: deliveryMessage, files: [], delivered_at: new Date().toISOString() }];
      const timeline = [...(order.timeline || []), { event: "delivered", description: "Work delivered by seller", timestamp: new Date().toISOString(), actor: user.id }];
      await base44.entities.Order.update(id, { status: "delivered", delivered_at: new Date().toISOString(), deliverables, timeline });
      toast({ title: "Delivery submitted!" });
      setShowDeliver(false);
      loadOrder();
    } catch (err) { toast({ title: "Error", description: err.message, variant: "destructive" }); } finally { setSubmitting(false); }
  };

  if (loading) return <div className="flex items-center justify-center py-20"><Loader2 className="w-8 h-8 animate-spin text-primary" /></div>;
  if (!order) return null;

  return (
    <div className="space-y-6">
      <Button variant="ghost" onClick={() => navigate("/seller/orders")} className="mb-2">← Back to Orders</Button>
      <div className="flex items-start justify-between">
        <div>
          <div className="flex items-center gap-2 mb-1">
            <span className="text-sm text-gray-400 font-mono">{order.order_number}</span>
            <StatusBadge status={order.status} />
          </div>
          <h1 className="text-xl font-bold text-gray-900">{order.gig_title}</h1>
        </div>
        <div className="text-right">
          <div className="text-2xl font-bold text-green-600">${order.seller_earnings?.toFixed(2)}</div>
          <div className="text-xs text-gray-500">Your earnings</div>
        </div>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        <div className="lg:col-span-2 space-y-6">
          <div className="bg-white rounded-xl border p-6">
            <h2 className="font-semibold text-gray-900 mb-4">Order Details</h2>
            <div className="grid grid-cols-2 gap-4 text-sm">
              <div><span className="text-gray-500">Package</span><p className="font-medium capitalize">{order.package_type}</p></div>
              <div><span className="text-gray-500">Delivery</span><p className="font-medium">{order.delivery_days} days</p></div>
              <div><span className="text-gray-500">Due Date</span><p className="font-medium">{order.due_date ? moment(order.due_date).format("MMM D, YYYY") : "N/A"}</p></div>
              <div><span className="text-gray-500">Revisions</span><p className="font-medium">{order.revisions_used || 0} / {order.revisions_allowed || 1}</p></div>
            </div>
          </div>

          {order.requirements?.length > 0 && (
            <div className="bg-white rounded-xl border p-6">
              <h2 className="font-semibold text-gray-900 mb-4">Buyer Requirements</h2>
              {order.requirements.map((r, i) => (
                <div key={i} className="mb-3"><p className="text-sm font-medium">{r.question}</p><p className="text-sm text-gray-600 mt-1">{r.answer}</p></div>
              ))}
            </div>
          )}

          {order.timeline?.length > 0 && (
            <div className="bg-white rounded-xl border p-6">
              <h2 className="font-semibold text-gray-900 mb-4">Timeline</h2>
              <div className="space-y-3">
                {order.timeline.map((e, i) => (
                  <div key={i} className="flex gap-3">
                    <div className="w-2 h-2 bg-primary rounded-full mt-2 flex-shrink-0" />
                    <div><p className="text-sm font-medium">{e.description}</p><p className="text-xs text-gray-400">{moment(e.timestamp).format("MMM D h:mm A")}</p></div>
                  </div>
                ))}
              </div>
            </div>
          )}
        </div>

        <div className="space-y-4">
          <div className="bg-white rounded-xl border p-5">
            <h3 className="font-semibold text-gray-900 mb-4">Actions</h3>
            <div className="space-y-2">
              {["in_progress", "revision"].includes(order.status) && (
                <Button className="w-full" onClick={() => setShowDeliver(true)}>
                  <Send className="w-4 h-4 mr-2" /> Deliver Work
                </Button>
              )}
            </div>
          </div>
        </div>
      </div>

      <Dialog open={showDeliver} onOpenChange={setShowDeliver}>
        <DialogContent>
          <DialogHeader><DialogTitle>Deliver Your Work</DialogTitle></DialogHeader>
          <Textarea value={deliveryMessage} onChange={(e) => setDeliveryMessage(e.target.value)} placeholder="Describe what you're delivering..." rows={4} />
          <DialogFooter>
            <Button variant="outline" onClick={() => setShowDeliver(false)}>Cancel</Button>
            <Button onClick={handleDeliver} disabled={submitting || !deliveryMessage.trim()}>
              {submitting ? <Loader2 className="w-4 h-4 mr-2 animate-spin" /> : null}Submit Delivery
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}

function StatusBadge({ status }) {
  const styles = { pending: "bg-yellow-50 text-yellow-700", requirements_pending: "bg-orange-50 text-orange-700", in_progress: "bg-blue-50 text-blue-700", delivered: "bg-purple-50 text-purple-700", revision: "bg-amber-50 text-amber-700", completed: "bg-green-50 text-green-700", cancelled: "bg-gray-100 text-gray-600", refunded: "bg-red-50 text-red-700", disputed: "bg-red-50 text-red-700" };
  return <span className={`inline-block px-2 py-0.5 rounded-full text-xs font-medium ${styles[status] || 'bg-gray-100 text-gray-600'}`}>{status?.replace(/_/g, ' ')}</span>;
}