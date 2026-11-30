"use client"

import { useStore } from '@/lib/store'
import { useLiveLedger } from '@/lib/live'
import { useRouter } from 'next/navigation'
import { useState, useMemo, useEffect } from 'react'

export default function DashboardPage() {
  useLiveLedger()
  const {
    isAuthenticated, logout, customers, activityLog, recentEntries,
    searchQuery, setSearchQuery, sendReminder,
    notification, clearNotification,
    backendConnected, liveStatus, lastTranscript, lastReply, latency, disclosureShown,
  } = useStore()
  const router = useRouter()
  const [reminderMsg, setReminderMsg] = useState('')

  useEffect(() => {
    if (notification) {
      const timer = setTimeout(() => clearNotification(), 4000)
      return () => clearTimeout(timer)
    }
  }, [notification, clearNotification])

  if (!isAuthenticated) { router.push('/'); return null }

  const filteredCustomers = useMemo(() => {
    return customers.filter(c => c.name.toLowerCase().includes(searchQuery.toLowerCase()))
  }, [customers, searchQuery])

  const topDebtors = useMemo(() => {
    return [...customers].sort((a, b) => b.balance - a.balance).slice(0, 3)
  }, [customers])

  const totalUdhaar = customers.reduce((sum, c) => sum + c.balance, 0)
  const overLimitCount = customers.filter(c => c.status === 'over-limit').length

  const handleGenerateReminder = (id: string) => {
    const msg = sendReminder(id)
    setReminderMsg(msg)
    setTimeout(() => setReminderMsg(''), 6000)
  }

  const isGreen = liveStatus === 'listening'
  const isYellow = liveStatus === 'saved'
  const isRed = liveStatus === 'limit'

  return (
    <div className="min-h-screen bg-[#FAF8F5] text-[#161614] relative font-sans selection:bg-[#161614] selection:text-[#FAF8F5]">

      {/* NOTIFICATION TOAST - Styled as a sharp editorial alert */}
      {notification && (
        <div className="fixed top-24 right-8 z-50 animate-in slide-in-from-right fade-in duration-300">
          <div className="bg-[#F3EFEA] border-2 border-[#161614] shadow-[4px_4px_0px_#161614] p-4 flex items-center gap-4 max-w-sm">
            <div className="w-10 h-10 border-2 border-[#161614] bg-[#B9F547] flex items-center justify-center flex-shrink-0 shadow-[2px_2px_0px_#161614]">
              <svg className="w-5 h-5 text-[#161614] fill-current" viewBox="0 0 24 24"><path d="M17.472 14.382c-.297-.149-1.758-.867-2.03-.967-.273-.099-.471-.148-.67.15-.197.297-.767.966-.94 1.164-.173.199-.347.223-.644.075-.297-.15-1.255-.463-2.39-1.475-.883-.788-1.48-1.761-1.653-2.059-.173-.297-.018-.458.13-.606.134-.133.298-.347.446-.52.149-.174.198-.298.298-.497.099-.198.05-.371-.025-.52-.075-.149-.669-1.612-.916-2.207-.242-.579-.487-.5-.669-.51-.173-.008-.371-.01-.57-.01-.198 0-.52.074-.792.372-.272.297-1.04 1.016-1.04 2.479 0 1.462 1.065 2.875 1.213 3.074.149.198 2.096 3.2 5.077 4.487.709.306 1.262.489 1.694.625.712.227 1.36.195 1.871.118.571-.085 1.758-.719 2.006-1.413.248-.694.248-1.289.173-1.413-.074-.124-.272-.198-.57-.347m-5.421 7.403h-.004a9.87 9.87 0 01-5.031-1.378l-.361-.214-3.741.982.998-3.648-.235-.374a9.86 9.86 0 01-1.51-5.26c.001-5.45 4.436-9.884 9.888-9.884 2.64 0 5.122 1.03 6.988 2.898a9.825 9.825 0 012.893 6.994c-.003 5.45-4.437 9.884-9.885 9.884m8.413-18.297A11.815 11.815 0 0012.05 0C5.495 0 .16 5.335.157 11.892c0 2.096.547 4.142 1.588 5.945L.057 24l6.305-1.654a11.882 11.882 0 005.683 1.448h.005c6.554 0 11.89-5.335 11.893-11.893a11.821 11.821 0 00-3.48-8.413Z"/></svg>
            </div>
            <div>
              <p className="text-[10px] font-mono font-bold text-[#161614] uppercase tracking-widest">WhatsApp Sent</p>
              <p className="text-sm font-sans text-[#45453F] mt-1 leading-tight">{notification.message}</p>
            </div>
          </div>
        </div>
      )}

      {/* TOP HEADER - Editorial Bar */}
      <header className="sticky top-0 z-40 bg-[#FAF6F0]/95 backdrop-blur-md border-b-2 border-[#161614] px-4 md:px-8 py-4 flex justify-between items-center shadow-sm">
        <div className="flex items-center gap-4">
          <h1 className="font-serif text-3xl sm:text-4xl font-semibold tracking-tight text-[#161614] flex items-center gap-2">
            ज्ञानी <span className="text-[#D94B2B] font-light italic">/</span> Hisaab
          </h1>
          <span className="hidden sm:inline-block text-[10px] font-mono tracking-widest uppercase text-white bg-[#1E40AF] px-2 py-1 border-2 border-[#161614] shadow-[2px_2px_0px_#161614] font-semibold">
            SMART HUB v1.0
          </span>
        </div>
        
        <div className="flex items-center gap-4 md:gap-6 text-[11px] font-mono uppercase tracking-widest text-[#45453F]">
          <span className={`flex items-center gap-2 px-3 py-1.5 border-2 border-[#161614] shadow-[2px_2px_0px_#161614] font-bold ${backendConnected ? 'bg-[#B9F547] text-[#161614]' : 'bg-[#FFEDD5] text-[#D94B2B]'}`}>
            <span className={`w-2 h-2 rounded-full border border-[#161614] ${backendConnected ? 'bg-[#161614] animate-pulse' : 'bg-[#D94B2B]'}`} />
            <span className="hidden md:inline">{backendConnected ? 'Backend Live' : 'Offline · Mock'}</span>
          </span>
          <button onClick={() => { logout(); router.push('/') }} className="hover:text-[#D94B2B] transition-colors border-b-2 border-transparent hover:border-[#D94B2B] pb-0.5">
            Logout
          </button>
        </div>
      </header>

      <main className="max-w-[1600px] mx-auto grid grid-cols-1 lg:grid-cols-12 gap-0 border-x-2 border-[#161614] mt-0">

        {/* LEFT COLUMN: Customer Ledger */}
        <div className="col-span-12 lg:col-span-8 bg-[#FAF8F5] p-6 md:p-10 lg:p-14 border-b-2 lg:border-b-0 lg:border-r-2 border-[#161614] space-y-12">

          {/* STATS GRID */}
          <div className="grid grid-cols-1 md:grid-cols-2 gap-8 md:gap-12">
            <div className="border-l-2 border-[#161614] pl-6 relative">
              <p className="text-[10px] font-mono uppercase tracking-widest text-[#45453F] mb-2 font-bold bg-[#EBE5DC] inline-block px-2 py-0.5 border border-[#161614]/20">Total Outstanding</p>
              <h2 className="font-serif text-6xl md:text-8xl font-light tracking-tighter text-[#161614] leading-none mt-2">
                ₹{totalUdhaar.toLocaleString()}
              </h2>
              <p className="text-[11px] text-[#D94B2B] mt-4 font-mono font-bold tracking-wider">{customers.length} ACTIVE ACCOUNTS</p>
            </div>
            
            <div className="border-l-2 border-[#D94B2B] pl-6 relative">
              <p className="text-[10px] font-mono uppercase tracking-widest text-[#D94B2B] mb-2 font-bold bg-[#FFEDD5] inline-block px-2 py-0.5 border border-[#D94B2B]/30">Risk Exposure</p>
              <h2 className="font-serif text-5xl md:text-7xl font-light tracking-tighter text-[#D94B2B] leading-none mt-2">
                {overLimitCount}
              </h2>
              <p className="text-[11px] text-[#45453F] mt-4 font-mono font-bold tracking-wider">ACCOUNTS OVER LIMIT</p>
            </div>
          </div>

          {/* SEARCH BAR */}
          <div className="relative group bg-white border-2 border-[#161614] shadow-[4px_4px_0px_#161614] p-2 flex items-center">
            <span className="material-symbols-outlined text-[#161614]/50 ml-2">search</span>
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="SEARCH LEDGER..."
              className="w-full bg-transparent py-3 px-4 text-xl font-mono focus:outline-none placeholder:text-[#161614]/30 text-[#161614]"
            />
            <span className="absolute right-4 top-1/2 -translate-y-1/2 text-[10px] font-mono font-bold bg-[#EBE5DC] border border-[#161614]/20 px-2 py-1 text-[#161614]">
              {filteredCustomers.length} RESULTS
            </span>
          </div>

          {/* CUSTOMER LIST */}
          <div className="space-y-0 border-t-2 border-[#161614]">
            <div className="flex justify-between items-center py-3 border-b-2 border-[#161614] text-[10px] font-mono uppercase tracking-widest text-[#161614] bg-[#EBE5DC] px-4 font-bold">
              <span>Customer Name</span>
              <span>Balance / Status</span>
            </div>

            {filteredCustomers.length === 0 ? (
              <p className="text-[#161614]/50 text-center py-16 font-mono text-sm border-b border-[#161614]/10">NO RECORDS FOUND</p>
            ) : (
              filteredCustomers.map((c) => (
                <div key={c.id} className="flex justify-between items-center py-5 border-b border-[#161614]/15 hover:bg-white transition-colors group px-4">
                  <div className="flex items-center gap-5">
                    <div className={`w-3 h-3 border border-[#161614] shadow-[1px_1px_0px_#161614] ${
                      c.status === 'ok' ? 'bg-[#B9F547]' :
                      c.status === 'over-limit' ? 'bg-[#D94B2B]' : 'bg-[#FACC15]'
                    }`} />
                    <div>
                      <button
                        onClick={() => router.push(`/customer/${c.id}`)}
                        className="font-serif text-2xl font-medium group-hover:text-[#D94B2B] transition-colors text-left hover:underline decoration-[#D94B2B] decoration-2 underline-offset-4 bg-transparent border-none p-0 cursor-pointer text-[#161614]"
                      >
                        {c.name}
                      </button>
                      <p className="text-[10px] font-mono text-[#45453F] mt-1 font-semibold">LIMIT: ₹{c.limit} • {c.lastTransaction}</p>
                    </div>
                  </div>
                  <div className="flex items-center gap-6">
                    <div className="text-right">
                      <p className={`font-mono text-xl font-bold ${c.balance > 0 ? 'text-[#D94B2B]' : 'text-[#3C5237]'}`}>
                        {c.balance > 0 ? '' : '-'}₹{c.balance}
                      </p>
                      {c.status === 'over-limit' && <p className="text-[9px] text-white bg-[#D94B2B] px-1.5 py-0.5 border border-[#161614] font-bold uppercase tracking-wider mt-1 inline-block">Over Limit</p>}
                    </div>
                    <button
                      onClick={() => handleGenerateReminder(c.id)}
                      className="opacity-0 group-hover:opacity-100 text-[10px] font-mono font-bold uppercase bg-white border-2 border-[#161614] px-4 py-2 hover:bg-[#161614] hover:text-white transition-all shadow-[2px_2px_0px_#161614] active:translate-y-0.5 active:shadow-none"
                    >
                      Notify
                    </button>
                  </div>
                </div>
              ))
            )}
          </div>
        </div>

        {/* RIGHT COLUMN: Smart Counter Hub & Live Pipeline */}
        <div className="col-span-12 lg:col-span-4 bg-[#F3EFEA] p-6 md:p-10 space-y-12">

          {/* SMART COUNTER HUB (Terminal Style) */}
          <div className="space-y-4">
            <p className="text-[10px] font-mono uppercase tracking-widest text-[#161614] font-bold bg-[#B9F547] border-2 border-[#161614] px-2 py-1 inline-block shadow-[2px_2px_0px_#161614]">Smart Counter Hub</p>
            
            <div className="border-2 border-[#161614] bg-[#161614] p-6 shadow-[4px_4px_0px_#161614] relative overflow-hidden">
              {/* Decorative inner glow */}
              <div className="absolute inset-0 bg-[#B9F547] opacity-5 blur-xl pointer-events-none"></div>
              
              <div className="flex justify-center gap-5 mb-8 relative z-10">
                <div className={`w-5 h-5 rounded-full border-2 border-white/20 transition-all duration-300 ${isGreen ? 'bg-[#B9F547] shadow-[0_0_20px_rgba(185,245,71,0.8)]' : 'bg-white/10'}`} title="Listening" />
                <div className={`w-5 h-5 rounded-full border-2 border-white/20 transition-all duration-300 ${isYellow ? 'bg-[#FACC15] shadow-[0_0_20px_rgba(250,204,21,0.8)]' : 'bg-white/10'}`} title="Saved" />
                <div className={`w-5 h-5 rounded-full border-2 border-white/20 transition-all duration-300 ${isRed ? 'bg-[#D94B2B] shadow-[0_0_20px_rgba(217,75,43,0.8)]' : 'bg-white/10'}`} title="Over Limit" />
              </div>

              <div className="text-center space-y-3 relative z-10">
                <p className="text-[10px] font-mono uppercase text-white/50 tracking-widest">Last Entry</p>
                <p className="font-mono text-lg font-medium text-[#B9F547] break-words">
                  {lastTranscript ? lastTranscript : "> WAITING FOR VOICE..."}
                </p>
                <p className="text-xs text-white/70 font-mono break-words">
                  {lastReply ? `> REPLY: ${lastReply}` : ""}
                </p>
              </div>

              <div className="border-t border-white/20 pt-4 mt-6 space-y-2 relative z-10">
                {(latency.stt != null || latency.firstAudio != null) && (
                  <p className="text-[10px] font-mono text-[#B9F547] text-center tracking-wider">
                    ⚡ STT {latency.stt ?? '–'}s · FIRST AUDIO {latency.firstAudio ?? '–'}s
                  </p>
                )}
                {disclosureShown && <p className="text-[9px] font-mono text-[#B9F547]/70 text-center tracking-widest border border-[#B9F547]/30 py-1 mt-2">AI DISCLOSURE SPOKEN ✓</p>}
              </div>
            </div>
          </div>

          {/* LIVE ENTRY FEED */}
          {recentEntries.length > 0 && (
            <div className="space-y-4">
              <p className="text-[10px] font-mono uppercase tracking-widest text-[#161614] font-bold border-b-2 border-[#161614] pb-1">Live Entry Feed</p>
              <div className="space-y-3">
                {recentEntries.map((e, i) => (
                  <div key={i} className="flex justify-between items-center p-3 bg-white border border-[#161614] shadow-[2px_2px_0px_#161614] animate-in slide-in-from-top-2 fade-in">
                    <div>
                      <p className="font-serif text-lg font-semibold text-[#161614] leading-tight">{e.name}</p>
                      <p className="text-[9px] font-mono text-[#45453F] font-semibold">{e.time} • BAL: ₹{e.balance}</p>
                    </div>
                    <p className={`font-mono font-bold text-sm px-2 py-1 border border-[#161614] ${e.kind === 'credit' ? 'bg-[#FFEDD5] text-[#D94B2B]' : 'bg-[#DCFCE7] text-[#15803D]'}`}>
                      {e.kind === 'credit' ? '+' : '-'}₹{e.amount}
                    </p>
                  </div>
                ))}
              </div>
            </div>
          )}

          {/* TOP DEBTORS */}
          <div className="space-y-4">
            <p className="text-[10px] font-mono uppercase tracking-widest text-[#161614] font-bold border-b-2 border-[#161614] pb-1">Top Debtors</p>
            <div className="space-y-2">
              {topDebtors.map((c, i) => (
                <div key={c.id} className="flex justify-between items-center py-2 border-b border-[#161614]/20">
                  <span className="text-xs font-mono text-[#161614] font-semibold">
                    <span className="text-[#161614]/40 mr-2">0{i + 1}</span> {c.name}
                  </span>
                  <span className="font-mono text-sm text-[#D94B2B] font-bold bg-[#FFEDD5] px-1.5 border border-[#D94B2B]/30">₹{c.balance}</span>
                </div>
              ))}
            </div>
          </div>

          {/* SYSTEM LOG */}
          <div className="space-y-4">
            <p className="text-[10px] font-mono uppercase tracking-widest text-[#161614] font-bold border-b-2 border-[#161614] pb-1">System Log</p>
            <div className="space-y-2 max-h-[150px] overflow-y-auto font-mono text-[10px] bg-[#EBE5DC] p-3 border border-[#161614] shadow-inner">
              {activityLog.slice(0, 6).map((log) => (
                <div key={log.id} className="flex gap-2 text-[#45453F]">
                  <span className="text-[#161614]/50 shrink-0">[{log.timestamp}]</span>
                  <span className={`${log.type === 'hardware-entry' ? 'text-[#15803D] font-bold' : ''} break-all`}>{log.message}</span>
                </div>
              ))}
            </div>
          </div>

          {/* REMINDER BOX */}
          {reminderMsg && (
            <div className="border-2 border-[#D94B2B] bg-[#FFEDD5] p-5 shadow-[4px_4px_0px_#D94B2B] animate-in fade-in slide-in-from-bottom-2 relative">
              <div className="absolute top-0 right-0 bg-[#D94B2B] text-white text-[9px] font-mono px-2 py-0.5 font-bold border-l-2 border-b-2 border-[#D94B2B]">
                COMPLIANT
              </div>
              <p className="text-[9px] text-[#D94B2B] font-bold mb-2 uppercase tracking-widest flex items-center gap-1">
                <span className="material-symbols-outlined text-sm">campaign</span> Generated Reminder
              </p>
              <p className="text-sm text-[#161614] font-sans leading-relaxed font-medium">{reminderMsg}</p>
            </div>
          )}

        </div>
      </main>
    </div>
  )
}