import React, { useState, useEffect } from "react";
import { Outlet, Link, useLocation, useNavigate } from "react-router-dom";
import { base44 } from "@/api/base44Client";
import { LayoutDashboard, Users, Package, ShoppingBag, DollarSign, MessageSquare, Star, AlertTriangle, Settings, Shield, BarChart3, ArrowUpRight, FileText, Menu, Bot } from "lucide-react";
import ThemeToggle from "@/components/ThemeToggle";
import LanguageSwitcher from "@/components/LanguageSwitcher";
import { Button } from "@/components/ui/button";
import { consolePath } from "@/config/routes";

const adminLinks = [
  { to: consolePath(), icon: LayoutDashboard, label: "Operations" },
  { to: consolePath("users"), icon: Users, label: "Users" },
  { to: consolePath("gigs"), icon: Package, label: "Gigs" },
  { to: consolePath("orders"), icon: ShoppingBag, label: "Orders" },
  { to: consolePath("finance"), icon: DollarSign, label: "Finance" },
  { to: consolePath("transactions"), icon: BarChart3, label: "Transactions" },
  { to: consolePath("withdrawals"), icon: ArrowUpRight, label: "Withdrawals" },
  { to: consolePath("disputes"), icon: AlertTriangle, label: "Disputes" },
  { to: consolePath("messages"), icon: MessageSquare, label: "Messages" },
  { to: consolePath("reviews"), icon: Star, label: "Reviews" },
  { to: consolePath("categories"), icon: FileText, label: "Categories" },
  { to: consolePath("ai"), icon: Bot, label: "AI Command Centre" },
  { to: consolePath("guardian"), icon: Shield, label: "Guardian AI" },
  { to: consolePath("settings"), icon: Settings, label: "Settings" },
  { to: consolePath("source-code"), icon: Shield, label: "Source Code" },
];

export default function AdminLayout() {
  const [user, setUser] = useState(null);
  const [mobileOpen, setMobileOpen] = useState(false);
  const location = useLocation();
  const navigate = useNavigate();

  useEffect(() => {
    base44.auth.me().then(u => {
      setUser(u);
      if (u.role !== "admin") navigate("/dashboard");
    }).catch(() => navigate("/login"));
  }, []);

  return (
    <div className="min-h-screen bg-gray-50">
      <header className="sticky top-0 z-50 bg-gray-900 text-white h-14 flex items-center px-4 justify-between">
        <div className="flex items-center gap-3">
          <Button variant="ghost" size="icon" className="lg:hidden text-white hover:bg-white/10" onClick={() => setMobileOpen(!mobileOpen)}>
            <Menu className="w-5 h-5" />
          </Button>
          <Link to={consolePath()} className="flex items-center gap-2">
            <Shield className="w-6 h-6 text-primary" />
            <span className="font-bold text-lg">Admin Panel</span>
          </Link>
        </div>
        <div className="flex items-center gap-2">
          <LanguageSwitcher />
          <ThemeToggle />
          <Link to="/"><Button variant="ghost" size="sm" className="text-white hover:bg-white/10">View Site</Button></Link>
          <Link to="/dashboard"><Button variant="ghost" size="sm" className="text-white hover:bg-white/10">Dashboard</Button></Link>
        </div>
      </header>

      <div className="flex">
        <aside className={`${mobileOpen ? 'translate-x-0' : '-translate-x-full'} lg:translate-x-0 fixed lg:sticky top-14 left-0 z-40 h-[calc(100vh-3.5rem)] w-56 bg-white border-r transition-transform`}>
          <nav className="p-3 space-y-0.5">
            {adminLinks.filter(link=>{
              if(user?.is_owner||user?.admin_scope==null)return true;
              const map={Operations:'overview','AI Command Centre':'overview',Users:'users',Gigs:'listings',Orders:'finance',Finance:'finance',Transactions:'finance',Withdrawals:'finance',Disputes:'cases',Messages:'conversations',Reviews:'listings',Categories:'settings','Guardian AI':'security',Settings:'settings','Source Code':'settings'};
              return user.admin_scope.includes(map[link.label]);
            }).map(link => (
              <Link key={link.to} to={link.to}
                className={`flex items-center gap-3 px-3 py-2.5 rounded-lg text-sm transition-colors ${location.pathname === link.to ? 'bg-primary/10 text-primary font-medium' : 'text-gray-600 hover:bg-gray-50'}`}
                onClick={() => setMobileOpen(false)}>
                <link.icon className="w-4 h-4 flex-shrink-0" />
                <span>{link.label}</span>
              </Link>
            ))}
          </nav>
        </aside>
        {mobileOpen && <div className="fixed inset-0 bg-black/30 z-30 lg:hidden" onClick={() => setMobileOpen(false)} />}
        <div className="flex-1 min-h-[calc(100vh-3.5rem)]">
          <div className="p-4 sm:p-6 max-w-7xl mx-auto">
            <Outlet />
          </div>
        </div>
      </div>
    </div>
  );
}
