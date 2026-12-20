import React, { useState, useEffect } from "react";
import { useParams, useNavigate } from "react-router-dom";
import { base44 } from "@/api/base44Client";
import { Button } from "@/components/ui/button";
import { Textarea } from "@/components/ui/textarea";
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogFooter } from "@/components/ui/dialog";
import { Clock, CheckCircle, Package, FileText, Upload, Star, Loader2, AlertTriangle, MessageSquare } from "lucide-react";
import { useToast } from "@/components/ui/use-toast";
import moment from "moment";

export default function OrderDetail() {
  const { id } = useParams();
  const navigate = useNavigate();
  const { toast } = useToast();
  const [order, setOrder] = useState(null);
  const [user, setUser] = useState(null);
  const [loading, setLoading] = useState(true);
  const [showReview, setShowReview] = useState(false);
  const [showDispute, setShowDispute] = useState(false);
  const [showRequirements, setShowRequirements] = useState(false);
  const [reviewData, setReviewData] = useState({ rating: 5, comment: "" });
  const [disputeData, setDisputeData] = useState({ reason: "quality", description: "" });
  const [requirementsText, setRequirementsText] = useState("");
  const [submitting, setSubmitting] = useState(false);

  useEffect(() => { loadOrder(); }, [id]);

  const loadOrder = async () => {
    setLoading(true);
    try {
      const u = await base44.auth.me();
      setUser(u);
      const o = await base44.entities.Order.get(id);
      setOrder(o);
    } catch { navigate("/orders"); } finally { setLoading(false); }
  };

  const handleApproveDelivery = async () => {
    setSubmitting(true);
    try {
      const timeline = [...(order.timeline || []), { event: "completed", description: "Order completed by buyer", timestamp: new Date().toISOString(), actor: user.id }];
      await base44.entities.Order.update(id, { status: "completed", completed_at: new Date().toISOString(), is_escrow_released: true, timeline });

      toast({ title: "Order completed! Funds released to seller." });
      setShowReview(true);
      loadOrder();
    } catch (err) { toast({ title: "Error", description: err.message, variant: "destructive" }); } finally { setSubmitting(false); }
  };

  const handleRequestRevision = async () => {
    setSubmitting(true);
    try {
      const timeline = [...(order.timeline || []), { event: "revision_requested", description: "Revision requested by buyer", timestamp: new Date().toISOString(), actor: user.id }];
      await base44.entities.Order.update(id, { status: "revision", revisions_used: (order.revisions_used || 0) + 1, timeline });
      toast({ title: "Revision requested" });
      loadOrder();
    } catch (err) { toast({ title: "Error", description: err.message, variant: "destructive" }); } finally { setSubmitting(false); }
  };

  const handleSubmitReview = async () => {
    setSubmitting(true);
    try {
      await base44.entities.Review.create({ order_id: id, gig_id: order.gig_id, reviewer_id: user.id, seller_id: order.seller_id, ...reviewData });
      toast({ title: "Review submitted!" });
      setShowReview(false);
    } catch (err) { toast({ title: "Error", description: err.message, variant: "destructive" }); } finally { setSubmitting(false); }
  };

  const handleSubmitDispute = async () => {
    setSubmitting(true);
    try {
      await base44.entities.Dispute.create({ order_id: id, opened_by_id: user.id, against_id: order.seller_id, ...disputeData });
      await base44.entities.Order.update(id, { status: "disputed" });
      toast({ title: "Dispute opened" });
      setShowDispute(false);
      loadOrder();
    } catch (err) { toast({ title: "Error", description: err.message, variant: "destructive" }); } finally { setSubmitting(false); }
  };

  const handleSubmitRequirements = async () => {
    setSubmitting(true);
    try {
      const timeline = [...(order.timeline || []), { event: "requirements_submitted", description: "Requirements submitted by buyer", timestamp: new Date().toISOString(), actor: user.id }];
      await base44.entities.Order.update(id, {
        status: "in_progress",
        requirements: [{ question: "Project Requirements", answer: requirementsText }],
        timeline,
      });
      toast({ title: "Requirements submitted!" });
      setShowRequirements(false);
      loadOrder();
    } catch (err) { toast({ title: "Error", description: err.message, variant: "destructive" }); } finally { setSubmitting(false); }
  };

  if (loading) return <div className="flex items-center justify-center py-20"><Loader2 className="w-8 h-8 animate-spin text-primary" /></div>;
  if (!order) return null;

  const isBuyer = user?.id === order.buyer_id;

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <div className="flex items-center gap-2 mb-1">
            <span className="text-sm text-gray-400 font-mono">{order.order_number}</span>
            <StatusBadge status={order.status} />
          </div>
          <h1 className="text-xl font-bold text-gray-900">{order.gig_title}</h1>
        </div>
        <div className="text-right">
          <div className="text-2xl font-bold text-gray-900">${order.total_amount?.toFixed(2)}</div>
          <div className="text-sm text-gray-500 capitalize">{order.package_type} package</div>
        </div>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        <div className="lg:col-span-2 space-y-6">
          {/* Order Info */}
          <div className="bg-white rounded-xl border p-6">
            <h2 className="font-semibold text-gray-900 mb-4">Order Details</h2>
            <div className="grid grid-cols-2 gap-4 text-sm">
              <div><span className="text-gray-500">Status</span><p className="font-medium capitalize">{order.status?.replace(/_/g, ' ')}</p></div>
              <div><span className="text-gray-500">Placed</span><p className="font-medium">{moment(order.created_date).format("MMM D, YYYY")}</p></div>
              <div><span className="text-gray-500">Delivery</span><p className="font-medium">{order.delivery_days} days</p></div>
              <div><span className="text-gray-500">Due Date</span><p className="font-medium">{order.due_date ? moment(order.due_date).format("MMM D, YYYY") : "N/A"}</p></div>
              <div><span className="text-gray-500">Revisions</span><p className="font-medium">{order.revisions_used || 0} / {order.revisions_allowed || 1}</p></div>
              <div><span className="text-gray-500">Escrow</span><p className="font-medium">{order.is_escrow_released ? "Released" : "Locked"}</p></div>
            </div>
          </div>

          {/* Requirements */}
          {order.requirements?.length > 0 && (
            <div className="bg-white rounded-xl border p-6">
              <h2 className="font-semibold text-gray-900 mb-4">Requirements</h2>
              {order.requirements.map((r, i) => (
                <div key={i} className="mb-3 last:mb-0">
                  <p className="text-sm font-medium text-gray-700">{r.question}</p>
                  <p className="text-sm text-gray-600 mt-1">{r.answer}</p>
                </div>
              ))}
            </div>
          )}

          {/* Deliverables */}
          {order.deliverables?.length > 0 && (
            <div className="bg-white rounded-xl border p-6">
              <h2 className="font-semibold text-gray-900 mb-4">Deliverables</h2>
              {order.deliverables.map((d, i) => (
                <div key={i} className="mb-4 last:mb-0 p-4 bg-green-50 rounded-lg border border-green-100">
                  <p className="text-sm text-gray-700">{d.message}</p>
                  {d.files?.length > 0 && (
                    <div className="mt-2 flex flex-wrap gap-2">
                      {d.files.map((f, fi) => (
                        <a key={fi} href={f} target="_blank" rel="noreferrer" className="flex items-center gap-1 text-xs text-primary hover:underline">
                          <FileText className="w-3 h-3" /> File {fi + 1}
                        </a>
                      ))}
                    </div>
                  )}
                  <p className="text-xs text-gray-400 mt-2">{moment(d.delivered_at).format("MMM D, YYYY h:mm A")}</p>
                </div>
              ))}
            </div>
          )}

          {/* Timeline */}
          <div className="bg-white rounded-xl border p-6">
            <h2 className="font-semibold text-gray-900 mb-4">Timeline</h2>
            <div className="space-y-4">
              {(order.timeline || []).map((event, i) => (
                <div key={i} className="flex gap-3">
                  <div className="w-2 h-2 bg-primary rounded-full mt-2 flex-shrink-0" />
                  <div>
                    <p className="text-sm font-medium text-gray-900">{event.description}</p>
                    <p className="text-xs text-gray-400">{moment(event.timestamp).format("MMM D, YYYY h:mm A")}</p>
                  </div>
                </div>
              ))}
            </div>
          </div>
        </div>

        {/* Actions Sidebar */}
        <div className="space-y-4">
          <div className="bg-white rounded-xl border p-5">
            <h3 className="font-semibold text-gray-900 mb-4">Actions</h3>
            <div className="space-y-2">
              {isBuyer && order.status === "requirements_pending" && (
                <Button className="w-full" onClick={() => setShowRequirements(true)}>Submit Requirements</Button>
              )}
              {isBuyer && order.status === "delivered" && (
                <>
                  <Button className="w-full" onClick={handleApproveDelivery} disabled={submitting}>
                    <CheckCircle className="w-4 h-4 mr-2" /> Approve & Complete
                  </Button>
                  {(order.revisions_used || 0) < (order.revisions_allowed || 1) && (
                    <Button variant="outline" className="w-full" onClick={handleRequestRevision} disabled={submitting}>Request Revision</Button>
                  )}
                </>
              )}
              {isBuyer && order.status === "completed" && (
                <Button variant="outline" className="w-full" onClick={() => setShowReview(true)}>
                  <Star className="w-4 h-4 mr-2" /> Leave Review
                </Button>
              )}
              {isBuyer && !["completed","cancelled","refunded","disputed"].includes(order.status) && (
                <Button variant="outline" className="w-full text-red-600" onClick={() => setShowDispute(true)}>
                  <AlertTriangle className="w-4 h-4 mr-2" /> Open Dispute
                </Button>
              )}
            </div>
          </div>

          <div className="bg-white rounded-xl border p-5">
            <h3 className="font-semibold text-gray-900 mb-3">Price Breakdown</h3>
            <div className="space-y-2 text-sm">
              <div className="flex justify-between"><span className="text-gray-500">Service</span><span>${order.price?.toFixed(2)}</span></div>
              <div className="flex justify-between"><span className="text-gray-500">Service Fee</span><span>${order.service_fee?.toFixed(2)}</span></div>
              <div className="flex justify-between font-semibold border-t pt-2"><span>Total</span><span>${order.total_amount?.toFixed(2)}</span></div>
            </div>
          </div>
        </div>
      </div>

      {/* Requirements Dialog */}
      <Dialog open={showRequirements} onOpenChange={setShowRequirements}>
        <DialogContent>
          <DialogHeader><DialogTitle>Submit Requirements</DialogTitle></DialogHeader>
          <Textarea placeholder="Describe your project requirements in detail..." value={requirementsText} onChange={(e) => setRequirementsText(e.target.value)} rows={6} />
          <DialogFooter>
            <Button variant="outline" onClick={() => setShowRequirements(false)}>Cancel</Button>
            <Button onClick={handleSubmitRequirements} disabled={submitting || !requirementsText.trim()}>Submit</Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* Review Dialog */}
      <Dialog open={showReview} onOpenChange={setShowReview}>
        <DialogContent>
          <DialogHeader><DialogTitle>Leave a Review</DialogTitle></DialogHeader>
          <div className="space-y-4">
            <div>
              <label className="text-sm font-medium mb-2 block">Rating</label>
              <div className="flex gap-1">
                {[1,2,3,4,5].map(s => (
                  <button key={s} onClick={() => setReviewData(p => ({ ...p, rating: s }))}>
                    <Star className={`w-7 h-7 ${s <= reviewData.rating ? 'fill-yellow-400 text-yellow-400' : 'text-gray-200'}`} />
                  </button>
                ))}
              </div>
            </div>
            <Textarea placeholder="Share your experience..." value={reviewData.comment} onChange={(e) => setReviewData(p => ({ ...p, comment: e.target.value }))} rows={4} />
          </div>
          <DialogFooter>
            <Button variant="outline" onClick={() => setShowReview(false)}>Cancel</Button>
            <Button onClick={handleSubmitReview} disabled={submitting}>Submit Review</Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* Dispute Dialog */}
      <Dialog open={showDispute} onOpenChange={setShowDispute}>
        <DialogContent>
          <DialogHeader><DialogTitle>Open a Dispute</DialogTitle></DialogHeader>
          <div className="space-y-4">
            <select className="w-full border rounded-lg p-2 text-sm" value={disputeData.reason} onChange={(e) => setDisputeData(p => ({ ...p, reason: e.target.value }))}>
              <option value="quality">Quality Issue</option>
              <option value="delivery">Late Delivery</option>
              <option value="communication">Poor Communication</option>
              <option value="fraud">Fraud</option>
              <option value="other">Other</option>
            </select>
            <Textarea placeholder="Describe the issue in detail..." value={disputeData.description} onChange={(e) => setDisputeData(p => ({ ...p, description: e.target.value }))} rows={4} />
          </div>
          <DialogFooter>
            <Button variant="outline" onClick={() => setShowDispute(false)}>Cancel</Button>
            <Button variant="destructive" onClick={handleSubmitDispute} disabled={submitting || !disputeData.description.trim()}>Submit Dispute</Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}

function StatusBadge({ status }) {
  const styles = {
    pending: "bg-yellow-50 text-yellow-700", requirements_pending: "bg-orange-50 text-orange-700",
    in_progress: "bg-blue-50 text-blue-700", delivered: "bg-purple-50 text-purple-700",
    revision: "bg-amber-50 text-amber-700", completed: "bg-green-50 text-green-700",
    cancelled: "bg-gray-100 text-gray-600", refunded: "bg-red-50 text-red-700",
    disputed: "bg-red-50 text-red-700",
  };
  return <span className={`inline-block px-2.5 py-1 rounded-full text-xs font-medium ${styles[status] || 'bg-gray-100 text-gray-600'}`}>{status?.replace(/_/g, ' ')}</span>;
}