/**
 * Strict 3-zone Top Bar Contract:
 * Left: Grammatikē brand wordmark | Center: 6 workspace tabs | Right: Single Export JSON action.
 */

import { Download } from 'lucide-react';
import { GreekText } from './GreekText.tsx';

export type WorkspaceTab = 'lookup' | 'analyze' | 'api' | 'reports' | 'about';

interface TopBarProps {
  activeTab: WorkspaceTab;
  onSelectTab: (tab: WorkspaceTab) => void;
  onExportJson: () => void;
  canExport: boolean;
}

const TABS: { id: WorkspaceTab; label: string }[] = [
  { id: 'lookup', label: 'Lookup' },
  { id: 'analyze', label: 'Analyze' },
  { id: 'api', label: 'API & Schema' },
  { id: 'reports', label: 'Reports' },
  { id: 'about', label: 'About' },
];

export function TopBar({ activeTab, onSelectTab, onExportJson, canExport }: TopBarProps) {
  return (
    <header className="sticky top-0 z-30 h-14 bg-surface border-b border-border-subtle">
      <div className="max-w-[1440px] mx-auto h-full px-4 sm:px-6 flex items-center justify-between gap-4">
        {/* Zone 1: Wordmark */}
        <div className="flex items-baseline gap-2.5 shrink-0">
          <span className="font-serif text-[21px] font-semibold tracking-tight text-ink">
            Grammatikē
          </span>
          <GreekText
            text="Γραμματική"
            className="hidden sm:inline text-[15px] italic text-ink-subtle"
          />
        </div>

        {/* Zone 2: Primary Mode Navigation */}
        <nav className="flex items-center h-full gap-1 sm:gap-2 overflow-x-auto" aria-label="Workspace modes">
          {TABS.map((tab) => {
            const active = activeTab === tab.id;
            return (
              <button
                key={tab.id}
                type="button"
                onClick={() => onSelectTab(tab.id)}
                className={`relative h-full px-3 text-[13px] font-sans font-medium whitespace-nowrap transition-colors cursor-pointer ${
                  active
                    ? 'text-attic'
                    : 'text-ink-muted hover:text-ink'
                }`}
              >
                {tab.label}
                {active && (
                  <span className="absolute bottom-0 left-2 right-2 h-[2px] bg-attic" />
                )}
              </button>
            );
          })}
        </nav>

        {/* Zone 3: Single Primary Action */}
        <div className="shrink-0">
          <button
            type="button"
            onClick={onExportJson}
            disabled={!canExport}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 text-[12.5px] font-sans font-medium rounded border border-border-strong bg-surface text-ink hover:bg-surface-muted disabled:opacity-40 disabled:cursor-not-allowed transition-colors cursor-pointer"
          >
            <Download className="w-3.5 h-3.5 text-attic" />
            <span className="hidden sm:inline">Export JSON</span>
          </button>
        </div>
      </div>
    </header>
  );
}
