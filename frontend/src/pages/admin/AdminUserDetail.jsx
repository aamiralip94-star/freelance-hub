import React, { useState, useEffect } from "react";
import { useParams, useNavigate } from "react-router-dom";
import { base44 } from "@/api/base44Client";
import { Button } from "@/components/ui/button";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { ArrowLeft, Star, ShoppingBag, Wallet, Briefcase, MessageSquare, Loader2, Ban, CheckCircle, Shield } from "lucide-react";
import { useToast } from "@/components/ui/use-toast";
import { consolePath } from "@/config/routes";

export default function AdminUserDetail() {
  const { id } = useParams();
  const navigate = useNavigate();
  const { toast } = useToast();
  const [user, setUser] = useState(null);
  const [orders, setOrders] = useState([]);
  const [gigs, setGigs] = useState([]);
  const [wallet, setWallet] = useState(null);
  const [transactions, setTransactions] = useState([]);
  const [messages, setMessages] = useState([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => { loadUserData(); }, [id]);

  const loadUserData = async () => {
    try {
      const u = await base44.entities.User.get(id);
      setUser(u);
      const [o, g, w, tx, m] = await Promise.all([
        base44.entities.Order.filter({ $or: [{ buyer_id: id }, { seller_id: id }] }, '-created_date', 20),
        base44.entities.Gig.filter({ seller_id: id }, '-created_date', 20),
        base44.entities.Wallet.filter({ user_id: id }),
        base44.entities.Transaction.filter({ user_id: id }, '-created_date', 20),
        base44.entities.Message.filter({ $or: [{ sender_id: id }, { receiver_id: id }] }, '-created_date', 20),
      ]);
      setOrders(o); setGigs(g); setWallet(w[0]); setTransactions(tx); setMessages(m);
    } catch {} finally { setLoading(false); }
  };

  const toggleSuspend = async () => {
    try {
      await base44.entities.User.update(id, { is_suspended: !user.is_suspended });
      setUser({ ...user, is_suspended: !user.is_suspended });
      toast({ title: user.is_suspended ? "User unsuspended" : "User suspended" });
    } catch (err) { toast({ title: "Error", description: err.message, variant: "destructive" }); }
  };

  if (loading) return <div className="flex items-center justify-center py-20"><Loader2 className="w-8 h-8 animate-spin text-primary" /></div>;
  if (!user) return <div className="text-center py-20"><p>User not found</p></div>;

  return (
    <div className="space-y-6">
      <Button variant="ghost" onClick={() => navigate(consolePath("users"))}><ArrowLeft className="w-4 h-4 mr-2" /> Back to Users</Button>

      <div className="bg-white rounded-xl border p-6">
        <div className="flex items-start justify-between">
          <div className="flex items-center gap-4">
            <div className="w-16 h-16 bg-primary/10 text-primary rounded-full flex items-center justify-center text-xl font-bold">
              {user.full_name?.charAt(0)?.toUpperCase() || "U"}
            </div>
            <div>
              <h1 className="text-xl font-bold">{user.full_name || "No name"}</h1>
              <p className="text-gray-500">{user.email}</p>
              <div className="flex items-center gap-2 mt-2">
                <span className={`px-2 py-0.5 rounded-full text-xs font-medium ${user.role === 'admin' ? 'bg-purple-50 text-purple-700' : 'bg-gray-100 text-gray-600'}`}>{user.role}</span>
                <span className={`px-2 py-0.5 rounded-full text-xs font-medium ${user.is_suspended ? 'bg-red-50 text-red-700' : 'bg-green-50 text-green-700'}`}>{user.is_suspended ? 'Suspended' : 'Active'}</span>
                {user.is_seller && <span className="px-2 py-0.5 rounded-full text-xs font-medium bg-blue-50 text-blue-700">Seller</span>}
              </div>
            </div>
          </div>
          <div className="flex gap-2">
            <Button variant="outline" size="sm" onClick={toggleSuspend}>
              {user.is_suspended ? <><CheckCircle className="w-4 h-4 mr-1" /> Unsuspend</> : <><Ban className="w-4 h-4 mr-1" /> Suspend</>}
            </Button>
          </div>
        </div>
        <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 mt-6">
          <div className="bg-gray-50 rounded-lg p-3"><ShoppingBag className="w-5 h-5 text-blue-500 mb-1" /><p className="text-lg font-bold">{orders.length}</p><p className="text-xs text-gray-500">Orders</p></div>
          <div className="bg-gray-50 rounded-lg p-3"><Briefcase className="w-5 h-5 text-orange-500 mb-1" /><p className="text-lg font-bold">{gigs.length}</p><p className="text-xs text-gray-500">Gigs</p></div>
          <div className="bg-gray-50 rounded-lg p-3"><Wallet className="w-5 h-5 text-green-500 mb-1" /><p className="text-lg font-bold">${wallet?.available_balance?.toFixed(2) || "0.00"}</p><p className="text-xs text-gray-500">Balance</p></div>
          <div className="bg-gray-50 rounded-lg p-3"><MessageSquare className="w-5 h-5 text-purple-500 mb-1" /><p className="text-lg font-bold">{messages.length}</p><p className="text-xs text-gray-500">Messages</p></div>
        </div>
      </div>

      <Tabs defaultValue="orders">
        <TabsList>
          <TabsTrigger value="orders">Orders ({orders.length})</TabsTrigger>
          <TabsTrigger value="gigs">Gigs ({gigs.length})</TabsTrigger>
          <TabsTrigger value="wallet">Wallet</TabsTrigger>
          <TabsTrigger value="messages">Messages ({messages.length})</TabsTrigger>
        </TabsList>

        <TabsContent value="orders" className="mt-4">
          <div className="bg-white rounded-xl border divide-y">
            {orders.map(o => (
              <div key={o.id} className="p-4 flex items-center justify-between">
                <div><p className="text-sm font-medium">{o.order_number}</p><p className="text-xs text-gray-500">{o.gig_title}</p></div>
                <div className="text-right"><p className="text-sm font-medium">${o.total_amount?.toFixed(2)}</p><p className="text-xs text-gray-400">{o.status}</p></div>
              </div>
            ))}
            {orders.length === 0 && <p className="p-8 text-center text-gray-500">No orders</p>}
          </div>
        </TabsContent>

        <TabsContent value="gigs" className="mt-4">
          <div className="bg-white rounded-xl border divide-y">
            {gigs.map(g => (
              <div key={g.id} className="p-4 flex items-center justify-between">
                <div><p className="text-sm font-medium">{g.title}</p><p className="text-xs text-gray-500">${g.packages?.basic?.price || 0} • {g.total_orders || 0} orders</p></div>
                <span className="text-xs text-gray-400">{g.status}</span>
              </div>
            ))}
            {gigs.length === 0 && <p className="p-8 text-center text-gray-500">No gigs</p>}
          </div>
        </TabsContent>

        <TabsContent value="wallet" className="mt-4">
          <div className="bg-white rounded-xl border p-6 space-y-3">
            <div className="flex justify-between p-3 bg-gray-50 rounded-lg"><span className="text-gray-500">Available Balance</span><span className="font-medium">${wallet?.available_balance?.toFixed(2) || "0.00"}</span></div>
            <div className="flex justify-between p-3 bg-gray-50 rounded-lg"><span className="text-gray-500">Pending Balance</span><span className="font-medium">${wallet?.pending_balance?.toFixed(2) || "0.00"}</span></div>
            <div className="flex justify-between p-3 bg-gray-50 rounded-lg"><span className="text-gray-500">Escrow Balance</span><span className="font-medium">${wallet?.escrow_balance?.toFixed(2) || "0.00"}</span></div>
            <div className="flex justify-between p-3 bg-gray-50 rounded-lg"><span className="text-gray-500">Total Earned</span><span className="font-medium">${wallet?.total_earned?.toFixed(2) || "0.00"}</span></div>
            <div className="flex justify-between p-3 bg-gray-50 rounded-lg"><span className="text-gray-500">Total Spent</span><span className="font-medium">${wallet?.total_spent?.toFixed(2) || "0.00"}</span></div>
            <div className="flex justify-between p-3 bg-gray-50 rounded-lg"><span className="text-gray-500">Total Withdrawn</span><span className="font-medium">${wallet?.total_withdrawn?.toFixed(2) || "0.00"}</span></div>
            <h3 className="font-semibold pt-4">Recent Transactions</h3>
            <div className="divide-y">
              {transactions.map(tx => (
                <div key={tx.id} className="flex justify-between py-2 text-sm">
                  <span className="capitalize">{tx.type?.replace(/_/g, ' ')} - {tx.description}</span>
                  <span className="font-medium">${tx.amount?.toFixed(2)}</span>
                </div>
              ))}
            </div>
          </div>
        </TabsContent>

        <TabsContent value="messages" className="mt-4">
          <div className="bg-white rounded-xl border divide-y max-h-96 overflow-y-auto">
            {messages.map(m => (
              <div key={m.id} className="p-3">
                <p className="text-sm text-gray-700">{m.content}</p>
                <p className="text-xs text-gray-400 mt-1">{moment(m.created_date).format("MMM D, h:mm A")} • {m.sender_id === id ? 'Sent' : 'Received'}</p>
              </div>
            ))}
            {messages.length === 0 && <p className="p-8 text-center text-gray-500">No messages</p>}
          </div>
        </TabsContent>
      </Tabs>
    </div>
  );
}