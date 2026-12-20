import React, { useState, useEffect } from "react";
import { useNavigate } from "react-router-dom";
import { base44 } from "@/api/base44Client";
import { Button } from "@/components/ui/button";
import { Bell, Check, Loader2 } from "lucide-react";
import moment from "moment";

export default function Notifications() {
  const [notifications, setNotifications] = useState([]);
  const [loading, setLoading] = useState(true);
  const navigate = useNavigate();

  useEffect(() => { loadNotifications(); }, []);

  const loadNotifications = async () => {
    try {
      const u = await base44.auth.me();
      const n = await base44.entities.Notification.filter({ user_id: u.id }, '-created_date', 50);
      setNotifications(n);
    } catch {} finally { setLoading(false); }
  };

  const markAsRead = async (id) => {
    try {
      await base44.entities.Notification.update(id, { is_read: true });
      setNotifications(notifications.map(n => n.id === id ? { ...n, is_read: true } : n));
    } catch {}
  };

  const markAllRead = async () => {
    for (const n of notifications.filter(x => !x.is_read)) {
      await base44.entities.Notification.update(n.id, { is_read: true });
    }
    setNotifications(notifications.map(n => ({ ...n, is_read: true })));
  };

  if (loading) return <div className="flex items-center justify-center py-20"><Loader2 className="w-8 h-8 animate-spin text-primary" /></div>;

  const unread = notifications.filter(n => !n.is_read).length;

  return (
    <div className="space-y-6">
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-2xl font-bold text-gray-900">Notifications</h1>
          <p className="text-gray-500 mt-1">{unread} unread</p>
        </div>
        {unread > 0 && <Button variant="outline" size="sm" onClick={markAllRead}><Check className="w-4 h-4 mr-2" /> Mark All Read</Button>}
      </div>

      {notifications.length === 0 ? (
        <div className="text-center py-16 bg-white rounded-xl border">
          <Bell className="w-12 h-12 text-gray-300 mx-auto mb-3" />
          <p className="text-gray-500">No notifications yet</p>
        </div>
      ) : (
        <div className="bg-white rounded-xl border divide-y">
          {notifications.map(n => (
            <button key={n.id} onClick={() => { markAsRead(n.id); if (n.link) navigate(n.link); }}
              className={`w-full text-left p-4 hover:bg-gray-50 transition-colors ${!n.is_read ? 'bg-primary/5' : ''}`}>
              <div className="flex items-start gap-3">
                <div className={`w-2 h-2 rounded-full mt-2 flex-shrink-0 ${!n.is_read ? 'bg-primary' : 'bg-transparent'}`} />
                <div>
                  <p className="text-sm font-medium text-gray-900">{n.title}</p>
                  <p className="text-sm text-gray-500 mt-0.5">{n.message}</p>
                  <p className="text-xs text-gray-400 mt-1">{moment(n.created_date).fromNow()}</p>
                </div>
              </div>
            </button>
          ))}
        </div>
      )}
    </div>
  );
}