import React from 'react';
import {
  Activity,
  BarChart3,
  BookOpen,
  GitBranch,
  History,
  SlidersHorizontal,
  Sparkles,
} from 'lucide-react';

export type NavTab = 'router' | 'benchmark' | 'knowledge' | 'traces' | 'policy';

interface SidebarProps {
  activeTab: NavTab;
  onSelectTab: (tab: NavTab) => void;
  traceCount: number;
  docCount: number;
  apiHealthy: boolean | null;
}

interface NavItem {
  id: NavTab;
  label: string;
  icon: React.ComponentType<{ className?: string }>;
  badge?: number;
}

export const Sidebar: React.FC<SidebarProps> = ({
  activeTab,
  onSelectTab,
  traceCount,
  docCount,
  apiHealthy,
}) => {
  const mainItems: NavItem[] = [
    { id: 'router', label: 'Live Router', icon: GitBranch },
    { id: 'benchmark', label: 'Benchmark vs Fixed', icon: BarChart3 },
    { id: 'knowledge', label: 'Knowledge RAG', icon: BookOpen, badge: docCount },
    { id: 'traces', label: 'Trace History', icon: History, badge: traceCount || undefined },
  ];

  const systemItems: NavItem[] = [
    { id: 'policy', label: 'Routing Policy', icon: SlidersHorizontal },
  ];

  const renderItem = (item: NavItem) => {
    const Icon = item.icon;
    const isActive = activeTab === item.id;
    return (
      <button
        key={item.id}
        onClick={() => onSelectTab(item.id)}
        className={`group relative flex w-full items-center justify-between rounded-full px-3.5 py-2.5 text-left text-[13.5px] font-medium transition-all duration-200 ${
          isActive
            ? 'border border-[#E5C07B]/40 bg-gradient-to-r from-[#E5C07B]/18 via-[#E5C07B]/8 to-transparent text-[#F5F2EB] shadow-[0_0_24px_rgba(229,192,123,0.14)]'
            : 'border border-transparent text-[#A8A095] hover:bg-white/[0.03] hover:text-[#F5F2EB]'
        }`}
      >
        {isActive && (
          <span
            aria-hidden
            className="absolute -left-[13px] top-1/2 h-5 w-[3px] -translate-y-1/2 rounded-full bg-[#E5C07B] shadow-[0_0_12px_#E5C07B]"
          />
        )}
        <span className="flex items-center gap-3">
          <Icon
            className={`h-[17px] w-[17px] transition-colors ${
              isActive ? 'text-[#E5C07B]' : 'text-[#6B645C] group-hover:text-[#A8A095]'
            }`}
          />
          <span>{item.label}</span>
        </span>
        {typeof item.badge === 'number' && item.badge > 0 && (
          <span
            className={`rounded-full px-2 py-0.5 font-mono text-[10.5px] tabular-nums ${
              isActive
                ? 'border border-[#E5C07B]/35 bg-[#E5C07B]/20 text-[#E5C07B]'
                : 'border border-[rgba(255,245,230,0.08)] bg-white/[0.05] text-[#A8A095]'
            }`}
          >
            {item.badge}
          </span>
        )}
      </button>
    );
  };

  return (
    <aside className="relative flex h-screen w-[240px] shrink-0 flex-col justify-between border-r border-[rgba(255,245,230,0.08)] bg-[#0E0C0A] px-4 py-5 select-none">
      {/* Subtle top ambient champagne glow */}
      <div
        aria-hidden
        className="pointer-events-none absolute -top-12 -left-10 h-44 w-44 rounded-full bg-[#E5C07B]/10 blur-3xl"
      />

      <div className="relative space-y-6">
        {/* Brand Header */}
        <div className="flex items-center gap-2.5 px-2">
          <div className="flex h-8 w-8 items-center justify-center rounded-xl border border-[#E5C07B]/40 bg-[#1E1B18] shadow-[0_0_20px_rgba(229,192,123,0.22)]">
            <Sparkles className="h-4 w-4 text-[#E5C07B]" />
          </div>
          <div>
            <div className="flex items-center gap-1.5">
              <span className="text-[15px] font-semibold tracking-tight text-[#F5F2EB]">
                NeuroRoute
              </span>
              <span className="rounded border border-[#E5C07B]/30 bg-[#E5C07B]/12 px-1.5 py-0.5 font-mono text-[9.5px] font-medium text-[#E5C07B]">
                SNH&apos;26
              </span>
            </div>
            <p className="text-[11px] text-[#6B645C]">Adaptive AI Inference</p>
          </div>
        </div>

        {/* Main Navigation */}
        <div className="space-y-1.5">{mainItems.map(renderItem)}</div>

        <div className="h-px bg-[rgba(255,245,230,0.07)]" />

        {/* Configuration */}
        <div className="space-y-1.5">{systemItems.map(renderItem)}</div>
      </div>

      {/* Bottom Live Engine Status */}
      <div className="rounded-2xl border border-[rgba(255,245,230,0.08)] bg-[#141210] p-3.5">
        <div className="flex items-center justify-between">
          <span className="flex items-center gap-2 text-[11.5px] font-medium text-[#F5F2EB]">
            <Activity className="h-3.5 w-3.5 text-[#E5C07B]" />
            Router Engine
          </span>
          <span
            className={`inline-flex items-center gap-1.5 rounded-full px-2 py-0.5 text-[10px] font-medium ${
              apiHealthy
                ? 'border border-[#7EC699]/30 bg-[#7EC699]/15 text-[#7EC699]'
                : apiHealthy === false
                  ? 'border border-[#E06C75]/30 bg-[#E06C75]/15 text-[#E06C75]'
                  : 'bg-[#1E1B18] text-[#A8A095]'
            }`}
          >
            <span
              className={`h-1.5 w-1.5 rounded-full ${
                apiHealthy
                  ? 'animate-pulse bg-[#7EC699]'
                  : apiHealthy === false
                    ? 'bg-[#E06C75]'
                    : 'bg-[#6B645C]'
              }`}
            />
            {apiHealthy ? 'LIVE' : apiHealthy === false ? 'OFFLINE' : 'CHECK'}
          </span>
        </div>
        <div className="mt-2.5 space-y-1 font-mono text-[10.5px] text-[#6B645C]">
          <div className="flex justify-between">
            <span>Fast Tier</span>
            <span className="text-[#A8A095]">3.5-flash-lite</span>
          </div>
          <div className="flex justify-between">
            <span>Balanced/Deep</span>
            <span className="text-[#A8A095]">3.5-flash (4K)</span>
          </div>
          <div className="flex justify-between">
            <span>Embeddings</span>
            <span className="text-[#A8A095]">embedding-001</span>
          </div>
        </div>
      </div>
    </aside>
  );
};
