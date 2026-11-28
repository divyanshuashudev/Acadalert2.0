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
      <div className="flex items-center justify-between mb-4 lg:hidden">
        <span className="text-xs font-mono-code uppercase tracking-widest text-[#00F5D4]">
          SW-12 Workspace
        </span>
        <button
          onClick={() => setMobileOpen(false)}
          className="p-1.5 rounded-lg text-slate-400 hover:text-white hover:bg-slate-800/60"
        >
          <X size={18} />
        </button>
      </div>

      {/* Workspace Badge matching app.py */}
      <div
        className="mb-5 rounded-[14px] px-3.5 py-3"
        style={{
          background: 'rgba(0,245,212,0.08)',
          border: '1px solid rgba(0,245,212,0.22)',
        }}
      >
        <div className="text-[11px] font-bold uppercase tracking-[0.1em] text-[#00F5D4]">
          {auth.role} workspace
        </div>
        <div className="text-[15px] font-bold text-slate-50 mt-0.5">
          {auth.profile.full_name}
        </div>
        <div className="text-[12px] text-slate-400 mt-0.5">
          ID: {auth.profile.institutional_id} • {auth.profile.department}
        </div>
      </div>

      <nav className="flex-1 space-y-5">
        {groups.map((grp) => (
          <div key={grp.title}>
            <div className="px-2.5 mb-2 text-[11px] font-semibold uppercase tracking-wider text-slate-400">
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
                    className={`w-full flex items-center gap-3 px-3 py-2.5 rounded-xl text-sm font-medium transition-all cursor-pointer ${
                      active
                        ? 'bg-[#00F5D4]/15 text-[#00F5D4] border border-[#00F5D4]/30'
                        : 'text-slate-300 hover:bg-slate-800/50 hover:text-white border border-transparent'
                    }`}
                  >
                    {item.icon}
                    <span>{item.label}</span>
                  </button>
                );
              })}
            </div>
          </div>
        ))}
      </nav>

      <div className="pt-4 border-t border-slate-800/80">
        <div className="px-2.5 mb-2 text-[11px] font-semibold uppercase tracking-wider text-slate-400">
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
      <div className="lg:hidden sticky top-0 z-30 flex items-center justify-between px-4 py-3 bg-[#060913]/90 backdrop-blur-md border-b border-slate-800/70">
        <button
          onClick={() => setMobileOpen(true)}
          className="p-2 rounded-lg text-slate-300 hover:bg-slate-800/70"
          aria-label="Open menu"
        >
          <Menu size={20} />
        </button>
        <div className="text-sm font-semibold text-slate-100">
          SW-12 | {auth.profile.full_name}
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
            className="fixed inset-0 bg-black/60 backdrop-blur-sm"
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
