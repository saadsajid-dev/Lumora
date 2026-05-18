import React from 'react';
import { ChevronLeft, Search, Trash2, ChevronRight } from 'lucide-react';
import './_group.css';

export function StopCards() {
  return (
    <div className="relative w-[390px] h-[844px] bg-[#07030A] overflow-hidden flex flex-col font-sans text-white border border-white/10 shadow-2xl">
      {/* Map Area (Top 42%) */}
      <div className="relative h-[42%] w-full bg-[#0D0508] overflow-hidden">
        {/* Map Grid / Lines */}
        <div className="absolute inset-0 opacity-20 pointer-events-none"
             style={{
               backgroundImage: `
                 linear-gradient(to right, rgba(255,255,255,0.05) 1px, transparent 1px),
                 linear-gradient(to bottom, rgba(255,255,255,0.05) 1px, transparent 1px)
               `,
               backgroundSize: '40px 40px'
             }} />

        {/* Dashed Route */}
        <svg className="absolute inset-0 w-full h-full pointer-events-none" viewBox="0 0 390 354" preserveAspectRatio="none">
           <path d="M 120 180 Q 200 220 280 140 T 320 80" fill="none" stroke="#E84855" strokeWidth="2" strokeDasharray="6 6" className="opacity-60" />
        </svg>

        {/* Pins */}
        <div className="absolute top-[165px] left-[105px] w-8 h-8 rounded-full bg-black/80 border border-[#E84855] flex items-center justify-center text-[13px] font-bold shadow-[0_0_15px_rgba(232,72,85,0.5)]">1</div>
        <div className="absolute top-[125px] left-[265px] w-8 h-8 rounded-full bg-black/80 border border-[#E84855] flex items-center justify-center text-[13px] font-bold shadow-[0_0_15px_rgba(232,72,85,0.5)]">2</div>
        <div className="absolute top-[65px] left-[305px] w-8 h-8 rounded-full bg-black/80 border border-[#E84855] flex items-center justify-center text-[13px] font-bold shadow-[0_0_15px_rgba(232,72,85,0.5)]">3</div>

        {/* Header */}
        <div className="absolute top-12 w-full px-5 flex items-center justify-between z-10">
          <button className="w-10 h-10 rounded-full bg-black/40 backdrop-blur-md flex items-center justify-center border border-white/10">
            <ChevronLeft size={20} className="text-white/80" />
          </button>
          <div className="flex flex-col items-center">
            <h1 className="text-sm font-medium text-white/90 shadow-sm">Our last summer together</h1>
            <span className="text-[11px] text-[#E84855]">Draft · 3 moments</span>
          </div>
          <div className="w-10"></div>
        </div>

        {/* Search Bar */}
        <div className="absolute bottom-6 w-full px-5 z-10">
          <div className="h-11 rounded-full bg-black/60 backdrop-blur-md border border-white/10 flex items-center px-4 gap-3">
            <Search size={16} className="text-white/40" />
            <span className="text-[13px] text-white/40">Search location...</span>
          </div>
        </div>

        {/* Gradient fade to panel */}
        <div className="absolute bottom-0 w-full h-16 bg-gradient-to-t from-[#07030A] to-transparent pointer-events-none" />
      </div>

      {/* Journey Panel (Bottom 58%) */}
      <div className="relative flex-1 bg-[#07030A] px-5 pt-4 pb-8 flex flex-col">
        <div className="flex justify-between items-center mb-5">
          <h2 className="text-[11px] font-semibold tracking-[0.15em] text-white/40 uppercase">✦ Moments</h2>
          <button className="text-[13px] font-medium text-[#E84855]">Place another +</button>
        </div>

        <div className="flex flex-col gap-3 flex-1 overflow-y-auto pb-20 no-scrollbar">
          {/* Card 1 */}
          <div className="relative h-[80px] w-full rounded-xl bg-white/[0.04] flex items-center px-4"
               style={{ boxShadow: 'inset 0 0 0 1px rgba(232,72,85,0.08)' }}>
            <div className="flex-shrink-0 w-8 h-8 rounded-full flex items-center justify-center text-[13px] font-bold text-white relative">
              <div className="absolute inset-0 bg-[#E84855]/20 rounded-full blur-md" />
              <div className="absolute inset-0 border border-[#E84855]/40 rounded-full" />
              <span className="relative z-10">1</span>
            </div>
            <div className="ml-4 flex-1 flex flex-col justify-center">
              <h3 className="text-[15px] font-medium text-white/88 leading-tight mb-1">The corner bookshop</h3>
              <p className="text-[11px] text-white/35 font-light mb-[6px]">Borough Market, London</p>
              <div className="flex gap-[6px]">
                <div className="w-[18px] h-1 rounded-full bg-[#E84855] shadow-[0_0_6px_rgba(232,72,85,0.6)]" />
                <div className="w-[18px] h-1 rounded-full bg-[#FF9F1C] shadow-[0_0_6px_rgba(255,159,28,0.6)]" />
              </div>
            </div>
            <ChevronRight size={16} className="text-white/20 ml-2" />
          </div>

          {/* Card 2 - Swiped State */}
          <div className="relative h-[80px] w-full flex items-center">
            {/* Delete button behind */}
            <div className="absolute right-0 top-0 bottom-0 w-16 bg-red-950/40 rounded-r-xl flex items-center justify-center border-y border-r border-[#E84855]/20">
              <Trash2 size={16} className="text-[#E84855]" />
            </div>
            {/* The card itself shifted left */}
            <div className="absolute inset-0 -left-3 right-3 rounded-xl bg-white/[0.04] flex items-center px-4 shadow-xl"
                 style={{ boxShadow: 'inset 0 0 0 1px rgba(232,72,85,0.08), -5px 0 15px rgba(0,0,0,0.5)' }}>
              <div className="flex-shrink-0 w-8 h-8 rounded-full flex items-center justify-center text-[13px] font-bold text-white relative">
                <div className="absolute inset-0 bg-[#E84855]/20 rounded-full blur-md" />
                <div className="absolute inset-0 border border-[#E84855]/40 rounded-full" />
                <span className="relative z-10">2</span>
              </div>
              <div className="ml-4 flex-1 flex flex-col justify-center">
                <h3 className="text-[15px] font-medium text-white/88 leading-tight mb-1">Rain under the bridge</h3>
                <p className="text-[11px] text-white/35 font-light mb-[6px]">South Bank, London</p>
                <div className="flex gap-[6px]">
                  <div className="w-[18px] h-1 rounded-full bg-[#E84855] shadow-[0_0_6px_rgba(232,72,85,0.6)]" />
                </div>
              </div>
              <ChevronRight size={16} className="text-white/20 ml-2" />
            </div>
          </div>

          {/* Card 3 */}
          <div className="relative h-[80px] w-full rounded-xl bg-white/[0.04] flex items-center px-4"
               style={{ boxShadow: 'inset 0 0 0 1px rgba(232,72,85,0.08)' }}>
            <div className="flex-shrink-0 w-8 h-8 rounded-full flex items-center justify-center text-[13px] font-bold text-white relative">
              <div className="absolute inset-0 bg-[#E84855]/20 rounded-full blur-md" />
              <div className="absolute inset-0 border border-[#E84855]/40 rounded-full" />
              <span className="relative z-10">3</span>
            </div>
            <div className="ml-4 flex-1 flex flex-col justify-center">
              <h3 className="text-[15px] font-medium text-white/88 leading-tight mb-1">Where we first met</h3>
              <p className="text-[11px] text-white/35 font-light mb-[6px]">Gordon's Wine Bar</p>
              <div className="flex gap-[6px]">
                <div className="w-[18px] h-1 rounded-full bg-[#FF9F1C] shadow-[0_0_6px_rgba(255,159,28,0.6)]" />
              </div>
            </div>
            <ChevronRight size={16} className="text-white/20 ml-2" />
          </div>

          <p className="text-center text-[11px] text-white/20 italic mt-2">swipe left on a moment to remove</p>
        </div>

        {/* Bottom Button */}
        <div className="absolute bottom-8 left-5 right-5">
          <button className="w-full h-[56px] rounded-full bg-gradient-to-r from-[#E84855] to-[#FF4B60] text-white font-medium text-[15px] shadow-[0_4px_20px_rgba(232,72,85,0.4)] flex items-center justify-center gap-2">
            Preview Journey
          </button>
        </div>
      </div>
    </div>
  );
}
