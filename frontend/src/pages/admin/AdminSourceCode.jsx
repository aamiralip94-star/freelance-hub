import React, { useState } from "react";
import { Code2, Download, FileCode, Folder, AlertCircle, Copy, Check } from "lucide-react";
import { Button } from "@/components/ui/button";

const fileStructure = [
  { type: "folder", name: "src/", children: [
    { type: "folder", name: "pages/", children: [
      { type: "file", name: "Home.jsx" }, { type: "file", name: "Login.jsx" }, { type: "file", name: "Register.jsx" },
      { type: "file", name: "SearchResults.jsx" }, { type: "file", name: "GigDetail.jsx" }, { type: "file", name: "Checkout.jsx" },
      { type: "file", name: "Orders.jsx" }, { type: "file", name: "OrderDetail.jsx" }, { type: "file", name: "Messages.jsx" },
      { type: "file", name: "WalletPage.jsx" }, { type: "file", name: "Favorites.jsx" }, { type: "file", name: "Dashboard.jsx" },
      { type: "file", name: "BecomeSeller.jsx" }, { type: "file", name: "SettingsPage.jsx" }, { type: "file", name: "Notifications.jsx" },
      { type: "file", name: "CategoryPage.jsx" }, { type: "file", name: "SellerPublicProfile.jsx" },
      { type: "folder", name: "seller/", children: [
        { type: "file", name: "SellerDashboard.jsx" }, { type: "file", name: "SellerGigs.jsx" },
        { type: "file", name: "CreateGig.jsx" }, { type: "file", name: "SellerOrders.jsx" }, { type: "file", name: "SellerEarnings.jsx" },
      ]},
      { type: "folder", name: "admin/", children: [
        { type: "file", name: "AdminDashboard.jsx" }, { type: "file", name: "AdminUsers.jsx" }, { type: "file", name: "AdminUserDetail.jsx" },
        { type: "file", name: "AdminGigs.jsx" }, { type: "file", name: "AdminOrders.jsx" }, { type: "file", name: "AdminFinance.jsx" },
        { type: "file", name: "AdminWithdrawals.jsx" }, { type: "file", name: "AdminDisputes.jsx" }, { type: "file", name: "AdminReviews.jsx" },
        { type: "file", name: "AdminSettings.jsx" }, { type: "file", name: "AdminMessages.jsx" }, { type: "file", name: "AdminCategories.jsx" },
        { type: "file", name: "AdminTransactions.jsx" }, { type: "file", name: "AdminSourceCode.jsx" },
      ]},
    ]},
    { type: "folder", name: "components/", children: [
      { type: "folder", name: "layout/", children: [{ type: "file", name: "MainLayout.jsx" }, { type: "file", name: "DashboardLayout.jsx" }, { type: "file", name: "AdminLayout.jsx" }, { type: "file", name: "Navbar.jsx" }, { type: "file", name: "Footer.jsx" }] },
      { type: "folder", name: "ui/", children: [{ type: "file", name: "button.jsx" }, { type: "file", name: "input.jsx" }, { type: "file", name: "dialog.jsx" }, { type: "file", name: "card.jsx" }, { type: "file", name: "...40+ shadcn components" }] },
      { type: "file", name: "ThemeToggle.jsx" }, { type: "file", name: "LanguageSwitcher.jsx" }, { type: "file", name: "ProtectedRoute.jsx" },
    ]},
    { type: "folder", name: "lib/", children: [
      { type: "file", name: "ThemeContext.jsx" }, { type: "file", name: "LanguageContext.jsx" }, { type: "file", name: "translations.js" },
      { type: "file", name: "AuthContext.jsx" }, { type: "file", name: "query-client.js" }, { type: "file", name: "utils.js" },
    ]},
    { type: "folder", name: "entities/", children: [
      { type: "file", name: "Gig.json" }, { type: "file", name: "Order.json" }, { type: "file", name: "User.json" },
      { type: "file", name: "Wallet.json" }, { type: "file", name: "Transaction.json" }, { type: "file", name: "Message.json" },
      { type: "file", name: "Conversation.json" }, { type: "file", name: "Review.json" }, { type: "file", name: "Dispute.json" },
      { type: "file", name: "Withdrawal.json" }, { type: "file", name: "Category.json" }, { type: "file", name: "Notification.json" },
      { type: "file", name: "Favorite.json" }, { type: "file", name: "SellerProfile.json" }, { type: "file", name: "PlatformSettings.json" },
    ]},
    { type: "file", name: "App.jsx" }, { type: "file", name: "main.jsx" }, { type: "file", name: "index.css" },
  ]},
  { type: "file", name: "tailwind.config.js" }, { type: "file", name: "index.html" }, { type: "file", name: "package.json" },
];

export default function AdminSourceCode() {
  const [copied, setCopied] = useState(false);

  const renderTree = (items, depth = 0) => (
    items.map((item, i) => (
      <div key={i} style={{ paddingLeft: `${depth * 20}px` }} className="flex items-center gap-2 py-1 text-sm">
        {item.type === "folder" ? (
          <>
            <Folder className="w-4 h-4 text-blue-500" />
            <span className="font-medium text-gray-700">{item.name}</span>
          </>
        ) : (
          <>
            <FileCode className="w-4 h-4 text-gray-400" />
            <span className="text-gray-600">{item.name}</span>
          </>
        )}
        {item.children && renderTree(item.children, depth + 1)}
      </div>
    ))
  );

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-bold text-gray-900 flex items-center gap-2"><Code2 className="w-6 h-6" /> Source Code</h1>
        <p className="text-gray-500 mt-1">Complete project file structure</p>
      </div>

      <div className="bg-blue-50 border border-blue-200 rounded-xl p-4 flex items-start gap-3">
        <AlertCircle className="w-5 h-5 text-blue-500 flex-shrink-0 mt-0.5" />
        <div className="text-sm text-blue-700">
          <p className="font-medium mb-1">How to download your source code:</p>
          <p>Your full source code (frontend + backend) is managed by the Base44 platform. To download it:</p>
          <ul className="list-disc list-inside mt-2 space-y-1">
            <li>Use the <strong>GitHub 2-way sync</strong> feature in your app settings to push all code to a GitHub repo, then clone/download from there.</li>
            <li>Or use the <strong>Base44 dashboard</strong> to export your project.</li>
            <li>The file structure below shows all the files in your project.</li>
          </ul>
        </div>
      </div>

      <div className="bg-white rounded-xl border p-6">
        <div className="flex items-center justify-between mb-4">
          <h2 className="font-semibold text-gray-900">Project Structure</h2>
          <Button variant="outline" size="sm" onClick={() => { navigator.clipboard.writeText(JSON.stringify(fileStructure, null, 2)); setCopied(true); setTimeout(() => setCopied(false), 2000); }}>
            {copied ? <><Check className="w-4 h-4 mr-2" /> Copied!</> : <><Copy className="w-4 h-4 mr-2" /> Copy Tree</>}
          </Button>
        </div>
        <div className="font-mono text-sm overflow-x-auto">
          {renderTree(fileStructure)}
        </div>
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
        <div className="bg-white rounded-xl border p-5">
          <div className="w-10 h-10 bg-blue-50 text-blue-600 rounded-lg flex items-center justify-center mb-3"><FileCode className="w-5 h-5" /></div>
          <p className="text-2xl font-bold">50+</p>
          <p className="text-sm text-gray-500">React Components & Pages</p>
        </div>
        <div className="bg-white rounded-xl border p-5">
          <div className="w-10 h-10 bg-green-50 text-green-600 rounded-lg flex items-center justify-center mb-3"><Folder className="w-5 h-5" /></div>
          <p className="text-2xl font-bold">15</p>
          <p className="text-sm text-gray-500">Database Entities</p>
        </div>
        <div className="bg-white rounded-xl border p-5">
          <div className="w-10 h-10 bg-purple-50 text-purple-600 rounded-lg flex items-center justify-center mb-3"><Code2 className="w-5 h-5" /></div>
          <p className="text-2xl font-bold">5</p>
          <p className="text-sm text-gray-500">Languages Supported</p>
        </div>
      </div>
    </div>
  );
}