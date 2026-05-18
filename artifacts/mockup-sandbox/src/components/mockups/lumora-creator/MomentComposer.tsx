import React from "react";
import "./_group.css";
import { ArrowLeft, Edit2, Camera, Mic, Film, Play, Sparkles } from "lucide-react";

export function MomentComposer() {
  return (
    <div
      className="relative flex flex-col w-[390px] h-[844px] overflow-hidden mx-auto font-sans"
      style={{
        backgroundColor: "#0D0508",
        color: "#FFF",
        fontFamily: "'Inter', sans-serif",
      }}
    >
      {/* Background gradients */}
      <div 
        className="absolute inset-0 pointer-events-none opacity-40"
        style={{
          background: "radial-gradient(circle at 50% 0%, rgba(232, 72, 85, 0.15) 0%, transparent 50%), radial-gradient(circle at 100% 100%, rgba(255, 159, 28, 0.08) 0%, transparent 50%)",
        }}
      />
      
      {/* HEADER ROW */}
      <div className="relative z-10 flex items-center justify-between px-6 pt-14 pb-4">
        <button className="w-10 h-10 rounded-full bg-white/5 border border-white/10 flex items-center justify-center backdrop-blur-md text-white/80">
          <ArrowLeft size={20} strokeWidth={2} />
        </button>
        <span className="text-[11px] font-medium tracking-widest text-white/40 uppercase">
          Stop 1 of 3
        </span>
        <button className="w-10 h-10 rounded-full bg-white/5 border border-white/10 flex items-center justify-center backdrop-blur-md text-[#E84855]/80">
          <Sparkles size={16} strokeWidth={2} />
        </button>
      </div>

      {/* STOP IDENTITY */}
      <div className="relative z-10 px-6 pt-4 pb-8 flex flex-col items-center text-center">
        <h1 
          className="text-[44px] leading-none mb-2"
          style={{ fontFamily: "'Caveat', cursive", color: "#FDFDFD" }}
        >
          The corner bookshop
        </h1>
        <p className="text-[10px] tracking-[0.2em] text-white/40 uppercase font-semibold">
          LONDON, BOROUGH MARKET
        </p>
      </div>

      {/* PLACED STORY ARTIFACTS */}
      <div className="relative z-10 flex-1 px-6 space-y-6 overflow-y-auto pb-32 hide-scrollbar">
        
        {/* Artifact 1 - Text moment */}
        <div 
          className="relative w-[90%] mx-auto p-5 rounded-sm flex flex-col gap-3"
          style={{
            backgroundColor: "#FAF3E0",
            transform: "rotate(-1.5deg)",
            boxShadow: "0 10px 30px -10px rgba(232, 72, 85, 0.1), inset 0 0 20px rgba(0,0,0,0.03)",
          }}
        >
          <div className="flex items-center gap-1.5 opacity-60">
            <Sparkles size={12} color="#E84855" />
            <span className="text-[10px] font-medium tracking-wide text-[#E84855] uppercase">thought</span>
          </div>
          <p 
            className="text-[22px] leading-[1.3] text-[#2A2A2A]"
            style={{ fontFamily: "'Caveat', cursive" }}
          >
            I still remember how you laughed when the crow stole your croissant
          </p>
        </div>

        {/* Artifact 2 - Voice capsule */}
        <div 
          className="relative w-full rounded-2xl p-4 flex items-center gap-4 border border-white/10 backdrop-blur-md"
          style={{
            background: "linear-gradient(145deg, rgba(255, 159, 28, 0.1) 0%, rgba(0,0,0,0.4) 100%)",
            boxShadow: "0 0 20px rgba(255, 159, 28, 0.05)",
          }}
        >
          <button className="w-12 h-12 rounded-full bg-[#FF9F1C] flex items-center justify-center text-black pl-1 shadow-[0_0_15px_rgba(255,159,28,0.4)]">
            <Play size={20} fill="currentColor" />
          </button>
          <div className="flex-1 flex flex-col gap-2">
            <div className="flex items-center gap-1.5">
              <div className="w-1.5 h-1.5 rounded-full bg-[#FF9F1C]" />
              <span className="text-[10px] font-medium tracking-wide text-white/60 uppercase">voice memory</span>
            </div>
            {/* Faux Waveform */}
            <div className="flex items-center gap-1 h-6">
              {[...Array(20)].map((_, i) => (
                <div 
                  key={i} 
                  className="w-1 rounded-full bg-[#FF9F1C]/60"
                  style={{ height: `${Math.max(15, Math.random() * 100)}%` }}
                />
              ))}
            </div>
          </div>
          <span className="text-xs font-medium text-white/50">0:47</span>
        </div>

        {/* Artifact 3 - Photo hint */}
        <div 
          className="relative w-[70%] ml-auto p-2 pb-8 bg-white/5 rounded-sm border border-white/10 backdrop-blur-sm flex flex-col"
          style={{ transform: "rotate(1.2deg)" }}
        >
          <div className="w-full aspect-square bg-[#07030A] rounded-sm flex items-center justify-center border border-white/5 relative overflow-hidden">
            <div className="absolute inset-0 bg-[radial-gradient(circle_at_50%_50%,rgba(255,255,255,0.05)_0%,transparent_100%)]" />
            <Camera size={24} className="text-white/20" strokeWidth={1.5} />
          </div>
          <div className="absolute bottom-2.5 left-0 w-full text-center">
            <span className="text-[10px] tracking-widest text-white/40 uppercase">◆ photo</span>
          </div>
        </div>

      </div>

      {/* ADD ACTIONS TRAY & BOTTOM BAR */}
      <div 
        className="absolute bottom-0 left-0 right-0 pt-8 pb-8 px-6 bg-gradient-to-t from-[#07030A] via-[#07030A]/95 to-transparent flex flex-col gap-6 z-20"
      >
        {/* Actions Grid */}
        <div className="grid grid-cols-2 gap-3">
          {/* Tile 1 */}
          <button className="flex flex-col items-center justify-center gap-2 p-4 rounded-2xl bg-white/5 border border-white/5 backdrop-blur-md relative overflow-hidden group">
            <div className="absolute top-0 left-0 right-0 h-[1px] bg-gradient-to-r from-transparent via-[#E84855]/50 to-transparent opacity-50" />
            <Edit2 size={24} className="text-[#E84855]" strokeWidth={1.5} />
            <span className="text-[11px] font-medium text-white/70">Leave a thought</span>
          </button>
          
          {/* Tile 2 */}
          <button className="flex flex-col items-center justify-center gap-2 p-4 rounded-2xl bg-white/5 border border-white/5 backdrop-blur-md relative overflow-hidden group">
            <div className="absolute top-0 left-0 right-0 h-[1px] bg-gradient-to-r from-transparent via-white/30 to-transparent opacity-50" />
            <Camera size={24} className="text-white/70" strokeWidth={1.5} />
            <span className="text-[11px] font-medium text-white/70">Leave a photo</span>
          </button>
          
          {/* Tile 3 */}
          <button className="flex flex-col items-center justify-center gap-2 p-4 rounded-2xl bg-white/5 border border-white/5 backdrop-blur-md relative overflow-hidden group">
            <div className="absolute top-0 left-0 right-0 h-[1px] bg-gradient-to-r from-transparent via-[#FF9F1C]/50 to-transparent opacity-50" />
            <Mic size={24} className="text-[#FF9F1C]" strokeWidth={1.5} />
            <span className="text-[11px] font-medium text-white/70">Leave your voice</span>
          </button>
          
          {/* Tile 4 */}
          <button className="flex flex-col items-center justify-center gap-2 p-4 rounded-2xl bg-white/5 border border-white/5 backdrop-blur-md relative overflow-hidden group">
            <div className="absolute top-0 left-0 right-0 h-[1px] bg-gradient-to-r from-transparent via-purple-500/50 to-transparent opacity-50" />
            <Film size={24} className="text-purple-400" strokeWidth={1.5} />
            <span className="text-[11px] font-medium text-white/70">Leave a moment</span>
          </button>
        </div>

        {/* Save Button */}
        <button className="w-full h-14 rounded-full bg-[#E84855] text-white font-medium text-[15px] shadow-[0_0_20px_rgba(232,72,85,0.4)] transition-transform active:scale-[0.98]">
          Save moment
        </button>
        
        {/* Home Indicator */}
        <div className="w-[120px] h-[5px] rounded-full bg-white/20 mx-auto mt-2" />
      </div>

    </div>
  );
}
