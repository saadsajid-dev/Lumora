import React, { useEffect, useState } from 'react';
import { ArrowLeft, Search, ChevronUp, MapPin } from 'lucide-react';
import './_group.css';

export function CinematicMap() {
  const [mounted, setMounted] = useState(false);

  useEffect(() => {
    setMounted(true);
  }, []);

  return (
    <div className="relative w-[390px] h-[844px] overflow-hidden bg-[#0D0508] font-sans text-white">
      {/* Background Map Simulation */}
      <div className="absolute inset-0 z-0">
        {/* Soft water blob */}
        <div className="absolute top-[-10%] right-[-20%] w-[300px] h-[400px] bg-[#091524] rounded-full blur-[80px] opacity-70" />
        {/* Soft park blob */}
        <div className="absolute bottom-[20%] left-[-10%] w-[250px] h-[300px] bg-[#0A1A10] rounded-full blur-[60px] opacity-60" />
        
        {/* Road lines grid simulation */}
        <svg className="absolute inset-0 w-full h-full opacity-15" viewBox="0 0 390 844" fill="none">
          <path d="M-50 150 Q 150 120 250 300 T 450 400" stroke="#ffffff" strokeWidth="1" strokeDasharray="4 4" />
          <path d="M-20 400 Q 180 350 200 600 T 400 700" stroke="#ffffff" strokeWidth="1" />
          <path d="M100 -50 L 150 850" stroke="#ffffff" strokeWidth="0.5" />
          <path d="M250 -50 L 220 850" stroke="#ffffff" strokeWidth="0.5" />
        </svg>

        {/* Coral Route Line */}
        <svg className="absolute inset-0 w-full h-full z-10" viewBox="0 0 390 844" fill="none">
          <path 
            d="M 120 350 Q 200 450 250 550" 
            stroke="#E84855" 
            strokeWidth="3" 
            strokeDasharray="6 6" 
            className="drop-shadow-[0_0_8px_rgba(232,72,85,0.6)]"
          />
        </svg>

        {/* Placed Pins */}
        <div className="absolute top-[335px] left-[105px] z-20 flex flex-col items-center justify-center w-8 h-8 bg-[#E84855] text-white font-bold rounded-lg shadow-[0_4px_12px_rgba(232,72,85,0.4)]">
          1
        </div>
        <div className="absolute top-[535px] left-[235px] z-20 flex flex-col items-center justify-center w-8 h-8 bg-[#E84855] text-white font-bold rounded-lg shadow-[0_4px_12px_rgba(232,72,85,0.4)]">
          2
        </div>

        {/* THE KEY INNOVATION: Floating Ghost Prompt */}
        <div 
          className={`absolute top-[460px] left-[150px] z-30 transition-all duration-1000 ${mounted ? 'translate-y-0 opacity-100' : 'translate-y-4 opacity-0'}`}
          style={{ animation: 'float 3s ease-in-out infinite' }}
        >
          {/* Active Pin */}
          <div className="absolute top-[40px] left-[15px] flex flex-col items-center justify-center w-8 h-8 bg-transparent border-2 border-[#E84855] text-[#E84855] font-bold rounded-lg shadow-[0_0_15px_rgba(232,72,85,0.8)] backdrop-blur-sm">
            <div className="w-2 h-2 rounded-full bg-[#E84855] animate-pulse" />
          </div>
          
          {/* Ghost Note */}
          <div className="relative bottom-0 left-0 bg-[rgba(232,72,85,0.15)] border border-[rgba(232,72,85,0.3)] backdrop-blur-md px-4 py-2 rounded-2xl shadow-[0_8px_32px_rgba(0,0,0,0.5)]">
            <p className="text-[11px] font-medium text-white/80 uppercase tracking-wider mb-0.5">You were here</p>
            <p className="text-sm font-['Caveat'] text-[#FF9F1C] text-lg leading-tight">Leave something behind →</p>
          </div>
          <div className="absolute -bottom-[8px] left-[30px] w-[1px] h-3 bg-gradient-to-b from-[rgba(232,72,85,0.5)] to-transparent" />
        </div>
      </div>

      {/* Floating Glass Header */}
      <div className="absolute top-0 left-0 right-0 z-40 px-5 pt-14 pb-4 bg-gradient-to-b from-[#0D0508] via-[rgba(13,5,8,0.8)] to-transparent">
        <div className="flex items-center gap-4">
          <button className="flex items-center justify-center w-10 h-10 rounded-full bg-white/5 backdrop-blur-md border border-white/10 text-white/80">
            <ArrowLeft size={20} />
          </button>
          <div className="flex flex-col">
            <h1 className="text-base font-semibold text-white tracking-tight">Our last summer together</h1>
            <p className="text-[11px] text-[#FF9F1C]/80 font-medium tracking-wide uppercase">Draft · 2 moments placed</p>
          </div>
        </div>
      </div>

      {/* Search Bar */}
      <div className="absolute top-[120px] left-5 right-5 z-40">
        <div className="flex items-center gap-3 px-4 py-3.5 bg-[rgba(0,0,0,0.6)] backdrop-blur-xl border border-white/10 rounded-2xl shadow-lg">
          <Search size={18} className="text-white/40" />
          <input 
            type="text" 
            placeholder="Search places, landmarks..." 
            className="bg-transparent border-none outline-none text-sm text-white placeholder:text-white/40 w-full"
          />
        </div>
      </div>

      {/* Slim Stop Strip */}
      <div className="absolute bottom-6 left-5 right-5 z-40">
        <div className="flex items-center justify-between px-4 py-3 bg-[rgba(13,5,8,0.7)] backdrop-blur-xl border border-white/5 rounded-2xl shadow-[0_8px_32px_rgba(0,0,0,0.6)]">
          <div className="flex items-center gap-3 overflow-hidden whitespace-nowrap mask-image:linear-gradient(to_right,black_80%,transparent)">
            <div className="flex items-center gap-1.5 text-xs text-white/70">
              <span className="flex items-center justify-center w-4 h-4 rounded-full bg-[#E84855]/20 text-[#E84855] text-[9px] font-bold border border-[#E84855]/30">1</span>
              <span>The corner bookshop</span>
            </div>
            <span className="text-white/20">•</span>
            <div className="flex items-center gap-1.5 text-xs text-white/70">
              <span className="flex items-center justify-center w-4 h-4 rounded-full bg-[#E84855]/20 text-[#E84855] text-[9px] font-bold border border-[#E84855]/30">2</span>
              <span>Old bridge</span>
            </div>
          </div>
          <button className="flex items-center justify-center w-6 h-6 rounded-full bg-white/5 text-white/60 ml-2 shrink-0">
            <ChevronUp size={14} />
          </button>
        </div>
      </div>

      <style dangerouslySetInnerHTML={{__html: `
        @keyframes float {
          0%, 100% { transform: translateY(0px); }
          50% { transform: translateY(-8px); }
        }
      `}} />
    </div>
  );
}
