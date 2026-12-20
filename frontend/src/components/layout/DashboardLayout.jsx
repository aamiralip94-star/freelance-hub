import React, { useState, useEffect } from "react";
import { Outlet, Link, useLocation } from "react-router-dom";
import { base44 } from "@/api/base44Client";
import {
  LayoutDashboard, ShoppingBag, MessageSquare, Heart, Wallet, Settings, Star, Bell, Briefcase, Package, BarChart3, Users, FileText, Shield, ChevronLeft, ChevronRight, Menu
} from "lucide-react";
import { Button } from "@/components/ui/button";
import ThemeToggle from "@/components/ThemeToggle";
import LanguageSwitcher from "@/components/LanguageSwitcher";
import { ROUTES, consolePath, ADMIN_PATH } from "@/config/routes";

export default function DashboardLayout() {
  const [user, setUser] = useState(null);
  const [collapsed, setCollapsed] = useState(false);
  const [mobileOpen, setMobileOpen] = useState(false);
  const location = useLocation();

  useEffect(() => {
    base44.auth.me().then(setUser).catch(() => {});
  }, []);

  const buyerLinks = [
    {to:"/verification",icon:Shield,label:"Identity & Company"},
    {to:"/assistant",icon:MessageSquare,label:"AI Assistant"},
    { to: "/dashboard", icon: LayoutDashboard, label: "Dashboard" },
    { to: "/orders", icon: ShoppingBag, label: "Orders" },
    { to: "/inbox", icon: MessageSquare, label: "Messages" },
    { to: "/favorites", icon: Heart, label: "Favorites" },
    { to: ROUTES.wallet, icon: Wallet, label: "Wallet" },
    { to: "/notifications", icon: Bell, label: "Notifications" },
    { to: "/settings", icon: Settings, label: "Settings" },
  ];

  const sellerLinks = [
    {to:"/seller/website",icon:Briefcase,label:"My Website"},
    {to:"/seller/marketing",icon:BarChart3,label:"Marketing & Credits"},
    { to: "/seller", icon: LayoutDashboard, label: "Seller Dashboard" },
    { to: "/seller/gigs", icon: Package, label: "My Gigs" },
    { to: "/seller/orders", icon: ShoppingBag, label: "Manage Orders" },
    { to: "/seller/earnings", icon: Wallet, label: "Earnings" },
    { to: "/seller/reviews", icon: Star, label: "Reviews" },
    { to: "/seller/analytics", icon: BarChart3, label: "Analytics" },
    { to: "/seller/profile", icon: Briefcase, label: "Seller Profile" },
  ];

  const links = user?.is_seller
    ? [...buyerLinks, { type: "divider" }, ...sellerLinks]
    : buyerLinks;

  const isActive = (path) => location.pathname === path;

  return (
    <div className="min-h-screen bg-gray-50">
      <header className="sticky top-0 z-50 bg-white border-b h-14 flex items-center px-4 justify-between">
        <div className="flex items-center gap-3">
          <Button variant="ghost" size="icon" className="lg:hidden" onClick={() => setMobileOpen(!mobileOpen)}>
            <Menu className="w-5 h-5" />
          </Button>
          <Link to="/" className="flex items-center gap-2">
            <div className="w-7 h-7 bg-primary rounded-md flex items-center justify-center">
              <span className="text-white font-bold text-sm">F</span>
            </div>
            <span className="font-bold text-lg text-gray-900 hidden sm:block">FreelanceHub</span>
          </Link>
        </div>
        <div className="flex items-center gap-2">
          <LanguageSwitcher />
          <ThemeToggle />
          <Link to="/inbox">
            <Button variant="ghost" size="icon"><MessageSquare className="w-5 h-5 text-gray-600" /></Button>
          </Link>
          <Link to="/notifications">
            <Button variant="ghost" size="icon"><Bell className="w-5 h-5 text-gray-600" /></Button>
          </Link>
          <Link to="/">
            <Button variant="outline" size="sm" className="hidden sm:flex">Browse</Button>
          </Link>
        </div>
      </header>

      <div className="flex">
        <aside className={`${mobileOpen ? 'translate-x-0' : '-translate-x-full'} lg:translate-x-0 fixed lg:sticky top-14 left-0 z-40 h-[calc(100vh-3.5rem)] bg-white border-r transition-transform duration-200 ${collapsed ? 'w-16' : 'w-60'}`}>
          <div className="flex flex-col h-full">
            <nav className="flex-1 p-3 space-y-0.5 overflow-y-auto">
              {links.map((link, i) =>
                link.type === "divider" ? (
                  <div key={i} className="my-3 border-t" />
                ) : (
                  <Link key={link.to} to={link.to}
                    className={`flex items-center gap-3 px-3 py-2.5 rounded-lg text-sm transition-colors ${isActive(link.to) ? 'bg-primary/10 text-primary font-medium' : 'text-gray-600 hover:bg-gray-50'}`}
                    onClick={() => setMobileOpen(false)}>
                    <link.icon className="w-4.5 h-4.5 flex-shrink-0" />
                    {!collapsed && <span>{link.label}</span>}
                  </Link>
                )
              )}
              {user?.role === "admin" && (
                <>
                  <div className="my-3 border-t" />
                  <Link to={consolePath()}
                    className={`flex items-center gap-3 px-3 py-2.5 rounded-lg text-sm transition-colors ${location.pathname.startsWith(ADMIN_PATH) ? 'bg-primary/10 text-primary font-medium' : 'text-gray-600 hover:bg-gray-50'}`}
                    onClick={() => setMobileOpen(false)}>
                    <Shield className="w-4.5 h-4.5 flex-shrink-0" />
                    {!collapsed && <span>Admin Panel</span>}
                  </Link>
                </>
              )}
            </nav>
            <div className="p-3 border-t hidden lg:block">
              <Button variant="ghost" size="sm" className="w-full justify-center" onClick={() => setCollapsed(!collapsed)}>
                {collapsed ? <ChevronRight className="w-4 h-4" /> : <ChevronLeft className="w-4 h-4" />}
              </Button>
            </div>
          </div>
        </aside>
        {mobileOpen && <div className="fixed inset-0 bg-black/30 z-30 lg:hidden" onClick={() => setMobileOpen(false)} />}
        <div className={`flex-1 min-h-[calc(100vh-3.5rem)] transition-all ${collapsed ? 'lg:ml-0' : 'lg:ml-0'}`}>
          <div className="p-4 sm:p-6 max-w-7xl mx-auto">
            <Outlet />
          </div>
        </div>
      </div>
    </div>
  );
}