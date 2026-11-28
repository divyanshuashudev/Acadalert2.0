import React from 'react';
import {
  Activity,
  BarChart3,
  BookOpen,
  Brain,
  CloudUpload,
  Download,
  FileText,
  LayoutDashboard,
  LogOut,
  Menu,
  MessageSquareHeart,
  X,
} from 'lucide-react';
import { AcadAlertLogo } from './AcadAlertBrand';
import type { AuthSession } from '../types';

export type NavPageId =
  | 'faculty-overview'
  | 'faculty-subjects'
  | 'faculty-ml'
  | 'faculty-sync'
  | 'faculty-reports'
  | 'student-dashboard'
  | 'student-subjects'
  | 'student-mentor'
  | 'student-report';

interface NavItem {
  id: NavPageId;
  label: string;
  icon: React.ReactNode;
}

interface NavGroup {
  title: string;
  items: NavItem[];
}

export function Sidebar({
  auth,
  activePage,
  onNavigate,
  onLogout,
  mobileOpen,
  setMobileOpen,
}: {
  auth: AuthSession;
  activePage: NavPageId;
  onNavigate: (page: NavPageId) => void;
  onLogout: () => void;
  mobileOpen: boolean;
  setMobileOpen: (open: boolean) => void;
}) {
  const isFaculty = auth.role === 'faculty' || auth.role === 'admin';

  const groups: NavGroup[] = isFaculty
    ? [
        {
          title: 'Analytics',
          items: [
            { id: 'faculty-overview', label: 'Cohort Overview', icon: <Activity size={17} /> },
            { id: 'faculty-subjects', label: 'Subject Analytics', icon: <BarChart3 size={17} /> },
            { id: 'faculty-ml', label: 'At-Risk ML Studio', icon: <Brain size={17} /> },
          ],
        },
        {
          title: 'Operations',
          items: [
            { id: 'faculty-sync', label: 'Upload & Sheets Sync', icon: <CloudUpload size={17} /> },
            { id: 'faculty-reports', label: 'PDF Report Center', icon: <FileText size={17} /> },
          ],
        },
      ]
    : [
        {
          title: 'My Academics',
          items: [
            { id: 'student-dashboard', label: 'My Dashboard', icon: <LayoutDashboard size={17} /> },
            { id: 'student-subjects', label: 'Subjects & Trends', icon: <BookOpen size={17} /> },
            { id: 'student-mentor', label: 'Mentor & Assistance', icon: <MessageSquareHeart size={17} /> },
            { id: 'student-report', label: 'Download PDF Report', icon: <Download size={17} /> },
          ],
        },
      ];

  const content = (
    <div className="flex flex-col h-full p-4 w-72">
      <div className="flex items-center justify-between mb-4">
        <AcadAlertLogo size="sm" />
        <button
          onClick={() => setMobileOpen(false)}
          className="p-1.5 rounded-lg text-slate-400 hover:text-white hover:bg-[#16223B] lg:hidden"
          aria-label="Close menu"
        >
          <X size={18} />
        </button>
      </div>

      {/* Chromatic Workspace Card */}
      <div
        className="mb-5 rounded-xl px-3.5 py-3"
        style={{
          background:
            'linear-gradient(135deg, rgba(34,211,238,0.14) 0%, rgba(139,92,246,0.14) 100%)',
          border: '1px solid rgba(56,189,248,0.32)',
        }}
      >
        <div className="text-[11px] font-mono-code font-semibold uppercase tracking-[0.1em] text-[#22D3EE]">
          {auth.role} workspace
        </div>
        <div className="text-[15px] font-bold text-white mt-0.5">
          {auth.profile.full_name}
        </div>
        <div className="text-[12px] text-slate-300 mt-0.5 font-mono-code">
          {auth.profile.institutional_id} · {auth.profile.department}
        </div>
      </div>

      <nav className="flex-1 space-y-5">
        {groups.map((grp) => (
          <div key={grp.title}>
            <div className="px-2.5 mb-2 text-[11px] font-mono-code font-semibold uppercase tracking-wider text-slate-400">
              {grp.title}
            </div>
            <div className="space-y-1">
              {grp.items.map((item) => {
                const active = activePage === item.id;
                return (
                  <button
                    key={item.id}
                    onClick={() => {
                      onNavigate(item.id);
                      setMobileOpen(false);
                    }}
                    className={`w-full flex items-center gap-3 px-3 py-2.5 rounded-xl text-sm font-medium transition-all duration-150 cursor-pointer ${
                      active
                        ? 'bg-gradient-to-r from-[#22D3EE]/20 to-[#8B5CF6]/20 text-white border border-[#22D3EE]/45 shadow-sm'
                        : 'text-slate-300 hover:bg-[#16223B]/80 hover:text-white border border-transparent hover:translate-x-0.5'
                    }`}
                  >
                    <span className={active ? 'text-[#22D3EE]' : 'text-slate-400'}>
                      {item.icon}
                    </span>
                    <span>{item.label}</span>
                  </button>
                );
              })}
            </div>
          </div>
        ))}
      </nav>

      <div className="pt-4 border-t border-slate-700/40">
        <div className="px-2.5 mb-2 text-[11px] font-mono-code font-semibold uppercase tracking-wider text-slate-400">
          Account
        </div>
        <button
          onClick={onLogout}
          className="w-full flex items-center gap-3 px-3 py-2.5 rounded-xl text-sm font-medium text-rose-300 hover:bg-rose-500/15 hover:text-rose-200 transition-all cursor-pointer"
        >
          <LogOut size={17} />
          <span>Sign Out</span>
        </button>
      </div>
    </div>
  );

  return (
    <>
      {/* Mobile Header */}
      <div className="lg:hidden sticky top-0 z-30 flex items-center justify-between px-4 py-3 bg-[#090E1C]/95 border-b border-slate-700/40">
        <button
          onClick={() => setMobileOpen(true)}
          className="p-2 rounded-lg text-slate-300 hover:bg-[#16223B]"
          aria-label="Open menu"
        >
          <Menu size={20} />
        </button>
        <div className="text-sm font-bold text-slate-100">
          <span className="text-[#22D3EE]">Acad</span>
          <span className="text-[#F59E0B]">Alert</span>
          <span className="text-slate-400 font-normal"> · {auth.profile.full_name}</span>
        </div>
        <div className="w-8" />
      </div>

      {/* Desktop Fixed Sidebar */}
      <aside className="hidden lg:block glass-sidebar w-72 shrink-0 min-h-screen sticky top-0 h-screen overflow-y-auto">
        {content}
      </aside>

      {/* Mobile Drawer */}
      {mobileOpen && (
        <div className="fixed inset-0 z-50 lg:hidden flex">
          <div
            className="fixed inset-0 bg-black/75"
            onClick={() => setMobileOpen(false)}
          />
          <aside className="relative z-10 glass-sidebar h-full overflow-y-auto">
            {content}
          </aside>
        </div>
      )}
    </>
  );
}
