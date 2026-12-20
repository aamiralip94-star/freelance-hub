import React, { useState, useEffect } from "react";
import { base44 } from "@/api/base44Client";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Search, MessageSquare, Loader2, Eye } from "lucide-react";
import { Dialog, DialogContent, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import moment from "moment";

export default function AdminMessages() {
  const [conversations, setConversations] = useState([]);
  const [messages, setMessages] = useState([]);
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState("");
  const [selectedConv, setSelectedConv] = useState(null);
  const [showMessages, setShowMessages] = useState(false);
  const [analysis,setAnalysis]=useState(null);
  const [analysisBusy,setAnalysisBusy]=useState(false);

  useEffect(() => { loadConversations(); }, []);

  const loadConversations = async () => {
    try {
      const c = await base44.entities.Conversation.list('-last_message_at', 50);
      setConversations(c);
    } catch {} finally { setLoading(false); }
  };

  const viewMessages = async (conv) => {
    setSelectedConv(conv);
    setAnalysis(null);
    base44.api.analyzeConversation(conv.id).then(setAnalysis).catch(()=>{});
    setShowMessages(true);
    try {
      const m = await base44.entities.Message.filter({ conversation_id: conv.id }, 'created_date', 100);
      setMessages(m);
    } catch {}
  };

  const filtered = conversations.filter(c => !search.trim() || c.last_message?.toLowerCase().includes(search.toLowerCase()));

  if (loading) return <div className="flex items-center justify-center py-20"><Loader2 className="w-8 h-8 animate-spin text-primary" /></div>;

  return (
    <div className="space-y-6">
      <h1 className="text-2xl font-bold text-gray-900">All Messages</h1>
      <p className="text-gray-500 text-sm">View all conversations between users on the platform</p>

      <div className="bg-white rounded-xl border">
        <div className="p-4 border-b">
          <div className="relative max-w-md">
            <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-gray-400" />
            <Input placeholder="Search conversations..." value={search} onChange={(e) => setSearch(e.target.value)} className="pl-9" />
          </div>
        </div>
        {filtered.length === 0 ? (
          <div className="p-12 text-center"><MessageSquare className="w-12 h-12 text-gray-300 mx-auto mb-3" /><p className="text-gray-500">No conversations</p></div>
        ) : (
          <div className="divide-y">
            {filtered.map(c => (
              <div key={c.id} className="p-4 flex items-center justify-between hover:bg-gray-50">
                <div className="flex items-center gap-3">
                  <div className="w-10 h-10 bg-blue-50 text-blue-600 rounded-full flex items-center justify-center"><MessageSquare className="w-5 h-5" /></div>
                  <div>
                    <p className="text-sm font-medium text-gray-900 truncate max-w-md">{c.last_message || "No messages"}</p>
                    <p className="text-xs text-gray-400">User 1: {c.participant_1_id?.slice(0, 8)}... • User 2: {c.participant_2_id?.slice(0, 8)}...</p>
                  </div>
                </div>
                <div className="flex items-center gap-3">
                  <span className="text-xs text-gray-400">{c.last_message_at ? moment(c.last_message_at).fromNow() : ""}</span>
                  <Button size="sm" variant="ghost" onClick={() => viewMessages(c)}><Eye className="w-4 h-4" /></Button>
                </div>
              </div>
            ))}
          </div>
        )}
      </div>

      <Dialog open={showMessages} onOpenChange={setShowMessages}>
        <DialogContent className="max-w-lg max-h-[70vh] overflow-y-auto">
          <DialogHeader><DialogTitle>Conversation Messages</DialogTitle></DialogHeader>
          <div className="space-y-3">
            {analysis&&<section className="rounded-lg border p-3 space-y-2"><strong>Agreed amounts & payment evidence</strong>{analysis.agreed.map(i=><p key={i.invoiceId} className="text-sm">USD {i.amount.toFixed(2)} + fee · {i.status} · total ${i.total.toFixed(2)}</p>)}{analysis.agreed.length===0&&<p className="text-sm">No invoice has been accepted yet.</p>}<p className="text-xs text-gray-500">{analysis.notice}</p><Button size="sm" disabled={analysisBusy} onClick={async()=>{setAnalysisBusy(true);try{const result=await base44.api.analyzeConversation(selectedConv.id,true);setAnalysis(result);if(result.ai.status==='not_configured')alert('Enable conversation AI and set OPENAI_API_KEY on the server.');}catch(e){alert(e.message);}finally{setAnalysisBusy(false);}}}>Analyze negotiation with AI</Button>{analysis.ai.summary&&<p className="text-sm whitespace-pre-wrap">{analysis.ai.summary}</p>}</section>}
            {messages.map(m => (
              <div key={m.id} className={`p-3 rounded-lg ${m.sender_id === selectedConv?.participant_1_id ? 'bg-blue-50' : 'bg-gray-50'}`}>
                <p className="text-sm text-gray-700">{m.content}</p>
                <p className="text-xs text-gray-400 mt-1">{moment(m.created_date).format("MMM D, h:mm A")}</p>
              </div>
            ))}
            {messages.length === 0 && <p className="text-center text-gray-500 py-4">No messages found</p>}
          </div>
        </DialogContent>
      </Dialog>
    </div>
  );
}