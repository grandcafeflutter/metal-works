"use client";

import { useState } from "react";
import { usePathname, useRouter } from "next/navigation";
import {
  Activity,
  Bell,
  CircleGauge,
  ChevronDown,
  LayoutGrid,
  Search,
  Settings,
  User,
  Zap,
} from "lucide-react";

export default function MainHeader() {
  const router = useRouter();
  const pathname = usePathname();
  const [menuOpen, setMenuOpen] = useState(false);

  const navItems = [
    { label: "Modules", href: "/modules", icon: LayoutGrid },
    { label: "Overview", href: "/modules/overview", icon: CircleGauge },
    { label: "Activity", href: "/modules/activity", icon: Activity },
    { label: "Settings", href: "/modules/settings", icon: Settings },
  ];

  return (
    <header className="launcher-header">
      <div className="launcher-header-inner">
        <button onClick={() => router.push("/modules")} className="launcher-brand">
          <div className="launcher-brand-icon"><Zap size={25} fill="currentColor" /></div>
          <div><h1>Factory<span>OS</span></h1><p>MANAGEMENT PLATFORM</p></div>
        </button>

        <nav className="launcher-nav">
          {navItems.map((item) => {
            const Icon = item.icon;
            const active = pathname === item.href;
            return <button key={item.label} onClick={() => item.label === "Modules" && router.push("/modules")} className={`launcher-nav-item ${active ? "active" : ""}`}><Icon size={17} />{item.label}</button>;
          })}
        </nav>

        <div className="launcher-search"><Search size={19} /><input placeholder="Search workspace..." /></div>

        <button className="launcher-notification" aria-label="Notifications"><Bell size={20} /><span /></button>

        <div className="launcher-profile-wrap">
          <button onClick={() => setMenuOpen(!menuOpen)} className="launcher-profile">
            <div className="launcher-avatar">AM</div>
            <div className="launcher-profile-info"><strong>Administrator</strong><span>Super Admin</span></div>
            <ChevronDown size={15} />
          </button>

          {menuOpen && <div className="launcher-dropdown">
            <button onClick={() => setMenuOpen(false)}><User size={16} /> My Profile</button>
            <button onClick={() => setMenuOpen(false)}><Settings size={16} /> Account Settings</button>
          </div>}
        </div>
      </div>
    </header>
  );
}
