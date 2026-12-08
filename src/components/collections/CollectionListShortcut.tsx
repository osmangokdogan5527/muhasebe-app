import React from 'react';
import { CalendarClock, ChevronRight } from 'lucide-react';

export function CollectionListShortcut({ onClick }: { onClick: () => void }) {
  return <button type="button" onClick={onClick}
    className="mb-3 w-full flex items-center gap-3 rounded-xl border border-teal-500/20 bg-teal-500/10 p-3 text-left text-white">
    <span className="flex size-9 shrink-0 items-center justify-center rounded-lg bg-teal-500/15 text-teal-300"><CalendarClock size={19} aria-hidden="true" /></span>
    <span className="flex-1"><strong className="block text-sm">Tahsilat Listesi</strong>
      <span className="block text-xs text-white/60">Geciken ve yaklaşan ödeme sözleri</span></span>
    <ChevronRight size={17} className="text-white/55" aria-hidden="true" />
  </button>;
}

