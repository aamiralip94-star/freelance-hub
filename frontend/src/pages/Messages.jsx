import React, { useState, useEffect, useRef } from "react";
import { Link, useSearchParams } from "react-router-dom";
import { base44 } from "@/api/base44Client";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Send, Search, MessageSquare, Loader2, ArrowLeft } from "lucide-react";
import moment from "moment";
import {ReportButton} from "@/pages/PlatformTools";
import ChatInvoices from "@/components/ChatInvoices";
import { toast } from "sonner";

export default function Messages() {
  const [searchParams, setSearchParams] = useSearchParams();
  const convParam = searchParams.get("c");
  const [user, setUser] = useState(null);
  const [conversations, setConversations] = useState([]);
  const [activeConv, setActiveConv] = useState(null);
  const [messages, setMessages] = useState([]);
  const [userNames, setUserNames] = useState({});
  const [newMessage, setNewMessage] = useState("");
  const [loading, setLoading] = useState(true);
  const [sending, setSending] = useState(false);
  const [searchQuery, setSearchQuery] = useState("");
  const messagesEnd = useRef(null);
  const messagesRequest = useRef(0);

  useEffect(() => { loadConversations();const t=setInterval(loadConversations,15000);return()=>clearInterval(t); }, []);

  useEffect(() => {
    if (!convParam || activeConv?.id === convParam) return;
    const match = conversations.find(c => c.id === convParam);
    if (match) {
      setActiveConv(match);
      return;
    }
    base44.entities.Conversation.get(convParam).then(setActiveConv).catch(() => {});
  }, [convParam, conversations, activeConv?.id]);
  useEffect(() => { if (!activeConv) return; loadMessages(activeConv.id);const timer=setInterval(()=>loadMessages(activeConv.id),2500);return ()=>{clearInterval(timer);messagesRequest.current++;}; }, [activeConv?.id,user?.id]);
  useEffect(() => { messagesEnd.current?.scrollIntoView({ behavior: "smooth" }); }, [messages]);

  const fetchUserName = async (userId) => {
    if (!userId || userNames[userId]) return;
    try {
      const u = await base44.api.getUserPublic(userId);
      setUserNames(prev => ({ ...prev, [userId]: u.full_name || u.email || "User" }));
    } catch {
      setUserNames(prev => ({ ...prev, [userId]: "User" }));
    }
  };

  const loadConversations = async () => {
    try {
      const u = await base44.auth.me();
      setUser(u);
      const c1 = await base44.entities.Conversation.filter({ participant_1_id: u.id }, '-last_message_at', 50);
      const c2 = await base44.entities.Conversation.filter({ participant_2_id: u.id }, '-last_message_at', 50);
      const all = [...c1, ...c2].sort((a, b) => new Date(b.last_message_at || b.created_date) - new Date(a.last_message_at || a.created_date));
      const unique = all.filter((c, i, arr) => arr.findIndex(x => x.id === c.id) === i);
      setConversations(unique);
      if (convParam) {
        const match = unique.find(c => c.id === convParam);
        if (match) setActiveConv(match);
      }
      unique.forEach(c => {
        const otherId = c.participant_1_id === u.id ? c.participant_2_id : c.participant_1_id;
        fetchUserName(otherId);
      });
    } catch {} finally { setLoading(false); }
  };

  const loadMessages = async (convId) => {
    const requestId=++messagesRequest.current;
    try {
      const msgs = await base44.entities.Message.filter({ conversation_id: convId, is_deleted: false }, 'created_date', 100);
      if(requestId!==messagesRequest.current)return;
      setMessages(prev=>JSON.stringify(prev)===JSON.stringify(msgs)?prev:msgs);
      const unread = msgs.filter(m => m.receiver_id === user?.id && !m.is_read);
      for (const m of unread) { await base44.entities.Message.update(m.id, { is_read: true }); }
    } catch {}
  };

  const sendMessage = async () => {
    if (!newMessage.trim() || !activeConv || !user) return;
    setSending(true);
    try {
      const otherUserId = activeConv.participant_1_id === user.id ? activeConv.participant_2_id : activeConv.participant_1_id;
      await base44.entities.Message.create({
        conversation_id: activeConv.id, sender_id: user.id, receiver_id: otherUserId,
        content: newMessage.trim(), type: "text",
      });
      await base44.entities.Conversation.update(activeConv.id, { last_message: newMessage.trim(), last_message_at: new Date().toISOString() });
      setNewMessage("");
      loadMessages(activeConv.id);
      loadConversations();
    } catch (err) { toast.error(err.message || "Message could not be sent"); } finally { setSending(false); }
  };

  const getOtherParticipantId = (conv) =>
    conv.participant_1_id === user?.id ? conv.participant_2_id : conv.participant_1_id;

  const getOtherParticipantName = (conv) =>
    userNames[getOtherParticipantId(conv)] || "User";

  const filtered = conversations.filter(c =>
    !searchQuery || getOtherParticipantName(c).toLowerCase().includes(searchQuery.toLowerCase())
  );

  if (loading) return <div className="flex items-center justify-center py-20"><Loader2 className="w-8 h-8 animate-spin text-primary" /></div>;

  return (
    <div className="h-[calc(100vh-8rem)] flex bg-white rounded-xl border overflow-hidden">
      <div className={`${activeConv ? 'hidden md:flex' : 'flex'} flex-col w-full md:w-80 border-r`}>
        <div className="p-4 border-b">
          <h2 className="font-semibold text-gray-900 mb-3">Messages</h2>
          <div className="relative">
            <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-gray-400" />
            <Input placeholder="Search conversations..." value={searchQuery} onChange={(e) => setSearchQuery(e.target.value)} className="pl-9 h-9" />
          </div>
        </div>
        <div className="flex-1 overflow-y-auto">
          {filtered.length === 0 ? (
            <div className="p-8 text-center">
              <MessageSquare className="w-10 h-10 text-gray-300 mx-auto mb-3" />
              <p className="text-sm text-gray-500">No conversations yet</p>
              <p className="text-xs text-gray-400 mt-1">Start messaging from an order page</p>
            </div>
          ) : (
            filtered.map(conv => (
              <button key={conv.id} onClick={() => { setActiveConv(conv); setSearchParams({ c: conv.id }); }}
                className={`w-full p-4 flex items-start gap-3 hover:bg-gray-50 border-b text-left transition-colors ${activeConv?.id === conv.id ? 'bg-primary/5' : ''}`}>
                <div className="w-10 h-10 bg-gray-100 rounded-full flex items-center justify-center text-sm font-medium text-gray-600 flex-shrink-0">
                  {getOtherParticipantName(conv).charAt(0)}
                </div>
                <div className="flex-1 min-w-0">
                  <div className="flex items-center justify-between">
                    <span className="text-sm font-medium text-gray-900">{getOtherParticipantName(conv)}</span>
                    <span className="text-xs text-gray-400">{conv.last_message_at ? moment(conv.last_message_at).fromNow() : ""}</span>
                  </div>
                  <p className="text-xs text-gray-500 truncate mt-0.5">{conv.last_message || "No messages"}</p>
                </div>
              </button>
            ))
          )}
        </div>
      </div>

      <div className={`${activeConv ? 'flex' : 'hidden md:flex'} flex-col flex-1`}>
        {activeConv ? (
          <>
            <div className="p-4 border-b flex items-center gap-3">
              <Button variant="ghost" size="icon" className="md:hidden" onClick={() => setActiveConv(null)}>
                <ArrowLeft className="w-5 h-5" />
              </Button>
              <div className="w-8 h-8 bg-gray-100 rounded-full flex items-center justify-center text-sm font-medium">
                {getOtherParticipantName(activeConv).charAt(0)}
              </div>
              <div>
                <Link className="font-medium text-sm hover:underline" to={"/people/"+getOtherParticipantId(activeConv)}>{getOtherParticipantName(activeConv)}</Link>
                <ReportButton type="conversation" id={activeConv.id}/>
              </div>
            </div>
            <div className="flex-1 overflow-y-auto p-4 space-y-3">
              {messages.map(msg => {
                const isMine = msg.sender_id === user?.id;
                return (
                  <div key={msg.id} className={`flex ${isMine ? 'justify-end' : 'justify-start'}`}>
                    <div className={`max-w-[70%] px-4 py-2.5 rounded-2xl text-sm ${isMine ? 'bg-primary text-white rounded-br-md' : 'bg-gray-100 text-gray-900 rounded-bl-md'}`}>
                      <p>{msg.content}</p>
                      <p className={`text-[10px] mt-1 ${isMine ? 'text-white/60' : 'text-gray-400'}`}>{moment(msg.created_date).format("h:mm A")}</p>
                    </div>
                  </div>
                );
              })}
              <div ref={messagesEnd} />
            </div>
            <ChatInvoices conversation={activeConv} user={user} />
            <div className="p-4 border-t">
              <form onSubmit={(e) => { e.preventDefault(); sendMessage(); }} className="flex items-center gap-2">
                <Input value={newMessage} onChange={(e) => setNewMessage(e.target.value)} placeholder="Type a message..." className="flex-1" />
                <Button type="submit" size="icon" disabled={sending || !newMessage.trim()}>
                  <Send className="w-4 h-4" />
                </Button>
              </form>
            </div>
          </>
        ) : (
          <div className="flex-1 flex items-center justify-center">
            <div className="text-center">
              <MessageSquare className="w-16 h-16 text-gray-200 mx-auto mb-4" />
              <p className="text-gray-500">Select a conversation to start messaging</p>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
