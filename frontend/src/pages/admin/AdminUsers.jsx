import React, { useState, useEffect } from "react";
import { base44 } from "@/api/base44Client";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogFooter } from "@/components/ui/dialog";
import { Search, MoreVertical, Eye, Ban, CheckCircle, Trash2, Mail, Loader2, Users, Shield, User } from "lucide-react";
import { useNavigate } from "react-router-dom";
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuTrigger } from "@/components/ui/dropdown-menu";
import { useToast } from "@/components/ui/use-toast";
import { consolePath } from "@/config/routes";

import SellerApprovals from '@/components/SellerApprovals';
export default function AdminUsers() {
  const [users, setUsers] = useState([]);
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState("");
  const [selectedUser, setSelectedUser] = useState(null);
  const [showDetail, setShowDetail] = useState(false);
  const { toast } = useToast();
  const navigate = useNavigate();

  useEffect(() => { loadUsers(); }, []);

  const loadUsers = async () => {
    try {
      const u = await base44.entities.User.list('-created_date', 50);
      setUsers(u);
    } catch {} finally { setLoading(false); }
  };

  const handleSuspend = async (user) => {
    try {
      await base44.entities.User.update(user.id, { is_suspended: !user.is_suspended });
      setUsers(users.map(u => u.id === user.id ? { ...u, is_suspended: !u.is_suspended } : u));
      toast({ title: user.is_suspended ? "User unsuspended" : "User suspended" });
    } catch (err) { toast({ title: "Error", description: err.message, variant: "destructive" }); }
  };

  const handleMakeAdmin = (user) => {navigate(consolePath('operations')+'?user='+user.id);toast({title:'Choose the administrator permissions in Operations'});};

  const viewUser = (user) => { setSelectedUser(user); setShowDetail(true); };

  const filtered = users.filter(u => {
    if (!search.trim()) return true;
    const q = search.toLowerCase();
    return u.full_name?.toLowerCase().includes(q) || u.email?.toLowerCase().includes(q);
  });

  if (loading) return <div className="flex items-center justify-center py-20"><Loader2 className="w-8 h-8 animate-spin text-primary" /></div>;

  return (
    <div className="space-y-6">
      <SellerApprovals />
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-2xl font-bold text-gray-900">Users</h1>
          <p className="text-gray-500 mt-1">{users.length} total users</p>
        </div>
      </div>

      <div className="bg-white rounded-xl border">
        <div className="p-4 border-b">
          <div className="relative max-w-md">
            <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-gray-400" />
            <Input placeholder="Search users..." value={search} onChange={(e) => setSearch(e.target.value)} className="pl-9" />
          </div>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full">
            <thead>
              <tr className="border-b bg-gray-50">
                <th className="text-left px-4 py-3 text-xs font-medium text-gray-500 uppercase">User</th>
                <th className="text-left px-4 py-3 text-xs font-medium text-gray-500 uppercase">Role</th>
                <th className="text-left px-4 py-3 text-xs font-medium text-gray-500 uppercase">Status</th>
                <th className="text-left px-4 py-3 text-xs font-medium text-gray-500 uppercase">Joined</th>
                <th className="text-right px-4 py-3 text-xs font-medium text-gray-500 uppercase">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y">
              {filtered.map(u => (
                <tr key={u.id} className="hover:bg-gray-50">
                  <td className="px-4 py-3">
                    <div className="flex items-center gap-3">
                      <div className="w-9 h-9 bg-gray-100 rounded-full flex items-center justify-center text-sm font-medium">{u.full_name?.charAt(0)?.toUpperCase() || "U"}</div>
                      <div>
                        <p className="text-sm font-medium text-gray-900">{u.full_name || "No name"}</p>
                        <p className="text-xs text-gray-500">{u.email}</p>
                      </div>
                    </div>
                  </td>
                  <td className="px-4 py-3">
                    <span className={`px-2 py-0.5 rounded-full text-xs font-medium ${u.role === 'admin' ? 'bg-purple-50 text-purple-700' : u.is_seller ? 'bg-blue-50 text-blue-700' : 'bg-gray-100 text-gray-600'}`}>
                      {u.role === 'admin' ? 'Admin' : u.is_seller ? 'Seller' : 'Buyer'}
                    </span>
                  </td>
                  <td className="px-4 py-3">
                    <span className={`px-2 py-0.5 rounded-full text-xs font-medium ${u.is_suspended ? 'bg-red-50 text-red-700' : 'bg-green-50 text-green-700'}`}>
                      {u.is_suspended ? 'Suspended' : 'Active'}
                    </span>
                  </td>
                  <td className="px-4 py-3 text-sm text-gray-500">{moment(u.created_date).format("MMM D, YYYY")}</td>
                  <td className="px-4 py-3 text-right">
                    <DropdownMenu>
                      <DropdownMenuTrigger asChild><Button variant="ghost" size="icon"><MoreVertical className="w-4 h-4" /></Button></DropdownMenuTrigger>
                      <DropdownMenuContent align="end">
                        <DropdownMenuItem onClick={() => viewUser(u)}><Eye className="w-4 h-4 mr-2" /> Quick View</DropdownMenuItem>
                        <DropdownMenuItem onClick={() => navigate(consolePath(`users/${u.id}`))}><User className="w-4 h-4 mr-2" /> Full Profile</DropdownMenuItem>
                        <DropdownMenuItem onClick={() => handleSuspend(u)}>
                          {u.is_suspended ? <><CheckCircle className="w-4 h-4 mr-2" /> Unsuspend</> : <><Ban className="w-4 h-4 mr-2" /> Suspend</>}
                        </DropdownMenuItem>
                        <DropdownMenuItem onClick={() => handleMakeAdmin(u)}>
                          <Shield className="w-4 h-4 mr-2" /> {u.role === "admin" ? "Remove Admin" : "Make Admin"}
                        </DropdownMenuItem>
                      </DropdownMenuContent>
                    </DropdownMenu>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>

      <Dialog open={showDetail} onOpenChange={setShowDetail}>
        <DialogContent className="max-w-lg">
          <DialogHeader><DialogTitle>User Details</DialogTitle></DialogHeader>
          {selectedUser && (
            <div className="space-y-4">
              <div className="flex items-center gap-4">
                <div className="w-16 h-16 bg-gray-100 rounded-full flex items-center justify-center text-xl font-bold text-gray-500">{selectedUser.full_name?.charAt(0)?.toUpperCase() || "U"}</div>
                <div>
                  <h3 className="font-semibold text-lg">{selectedUser.full_name || "No name"}</h3>
                  <p className="text-gray-500">{selectedUser.email}</p>
                </div>
              </div>
              <div className="grid grid-cols-2 gap-3 text-sm">
                <div className="bg-gray-50 rounded-lg p-3"><span className="text-gray-500 block text-xs">Role</span><span className="font-medium capitalize">{selectedUser.role}</span></div>
                <div className="bg-gray-50 rounded-lg p-3"><span className="text-gray-500 block text-xs">Status</span><span className="font-medium">{selectedUser.is_suspended ? 'Suspended' : 'Active'}</span></div>
                <div className="bg-gray-50 rounded-lg p-3"><span className="text-gray-500 block text-xs">Seller</span><span className="font-medium">{selectedUser.is_seller ? 'Yes' : 'No'}</span></div>
                <div className="bg-gray-50 rounded-lg p-3"><span className="text-gray-500 block text-xs">Joined</span><span className="font-medium">{moment(selectedUser.created_date).format("MMM D, YYYY")}</span></div>
                <div className="bg-gray-50 rounded-lg p-3"><span className="text-gray-500 block text-xs">Country</span><span className="font-medium">{selectedUser.country || 'N/A'}</span></div>
                <div className="bg-gray-50 rounded-lg p-3"><span className="text-gray-500 block text-xs">ID</span><span className="font-medium text-xs font-mono">{selectedUser.id}</span></div>
              </div>
            </div>
          )}
        </DialogContent>
      </Dialog>
    </div>
  );
}