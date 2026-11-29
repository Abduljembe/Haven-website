import { Disc3, Film, Gamepad2, MessageSquareText, PhoneCall } from 'lucide-react';

export function FeatureShowcase() {
  return (
    <section id="features" className="mx-auto max-w-6xl px-6 py-20 border-b border-white/10">
      <div className="max-w-2xl">
        <p className="text-sm text-sky-400 font-medium">Inside Haven</p>
        <h2 className="mt-2 text-2xl md:text-4xl font-bold tracking-tight text-white [text-wrap:balance]">
          Built for hanging out, not scrolling alone
        </h2>
        <p className="mt-3 text-base text-slate-400 leading-relaxed">
          Every room brings conversation, shared media, and live play into one place without
          switching apps.
        </p>
      </div>

      <div className="mt-10 grid grid-cols-1 md:grid-cols-12 gap-6">
        <article className="md:col-span-7 relative rounded-xl overflow-hidden border border-white/10 bg-[#111726] min-h-[320px] flex flex-col justify-end">
          <img
            src="/src/assets/images/haven_watch_party_1795913553223.jpg"
            alt="Evening movie watch party room hosted on Haven"
            referrerPolicy="no-referrer"
            className="absolute inset-0 w-full h-full object-cover"
          />
          <div
            aria-hidden="true"
            className="absolute inset-0 bg-gradient-to-t from-[#07090F] via-[#07090F]/65 to-transparent"
          />
          <div className="relative p-7">
            <div className="flex items-center gap-2 text-xs text-rose-200 font-medium">
              <Film className="w-4 h-4 shrink-0" aria-hidden="true" />
              <span>01. Watch Movies Together</span>
            </div>
            <h3 className="mt-2 text-xl md:text-2xl font-semibold text-white">
              Frame-synced cinema nights from anywhere
            </h3>
            <p className="mt-2 text-sm text-slate-300 max-w-lg leading-relaxed">
              Press play once and everyone watches in lockstep. React in real time with voice chat
              or floating room messages while keeping playback smooth on mobile.
            </p>
          </div>
        </article>

        <article className="md:col-span-5 rounded-xl border border-white/10 bg-[#111726] p-7 flex flex-col justify-between">
          <div>
            <div className="flex items-center gap-2 text-xs text-sky-300 font-medium">
              <MessageSquareText className="w-4 h-4 shrink-0" aria-hidden="true" />
              <span>02. Chat & Instant Calls</span>
            </div>
            <h3 className="mt-2 text-xl font-semibold text-white">
              Direct threads and drop-in voice rooms
            </h3>
            <p className="mt-2 text-sm text-slate-400 leading-relaxed">
              Send voice notes, media, and reactions, or switch straight into low-latency voice and
              video calls with one tap.
            </p>
          </div>

          <div className="mt-8 pt-6 border-t border-white/10 space-y-3">
            <div className="flex items-center justify-between text-sm">
              <span className="text-slate-200 font-medium">Late Night Lounge</span>
              <span className="text-xs text-slate-400 font-mono tabular-nums">4 in call</span>
            </div>
            <div className="flex items-center gap-3 text-xs text-slate-400">
              <PhoneCall className="w-4 h-4 text-sky-400 shrink-0" aria-hidden="true" />
              <span>Spatial voice · Screen share · Picture-in-picture video</span>
            </div>
          </div>
        </article>

        <article className="md:col-span-5 rounded-xl border border-white/10 bg-[#111726] p-7 flex flex-col justify-between">
          <div>
            <div className="flex items-center gap-2 text-xs text-rose-200 font-medium">
              <Disc3 className="w-4 h-4 shrink-0" aria-hidden="true" />
              <span>03. Listen to Music Together</span>
            </div>
            <h3 className="mt-2 text-xl font-semibold text-white">
              Shared playlists with zero drift
            </h3>
            <p className="mt-2 text-sm text-slate-400 leading-relaxed">
              Pass the queue between friends, discover tracks live, and keep listening together even
              when your screen is locked.
            </p>
          </div>

          <div className="mt-8 pt-6 border-t border-white/10 flex items-center justify-between text-xs text-slate-400">
            <span>Collaborative queue</span>
            <span aria-hidden="true" className="text-slate-600">
              ·
            </span>
            <span>Background audio playback</span>
          </div>
        </article>

        <article className="md:col-span-7 relative rounded-xl overflow-hidden border border-white/10 bg-[#111726] min-h-[300px] flex flex-col justify-end">
          <img
            src="/src/assets/images/haven_chess_music_1795913553551.jpg"
            alt="Wooden chessboard and wireless headphones representing live games and music on Haven"
            referrerPolicy="no-referrer"
            className="absolute inset-0 w-full h-full object-cover"
          />
          <div
            aria-hidden="true"
            className="absolute inset-0 bg-gradient-to-t from-[#07090F] via-[#07090F]/65 to-transparent"
          />
          <div className="relative p-7">
            <div className="flex items-center gap-2 text-xs text-sky-300 font-medium">
              <Gamepad2 className="w-4 h-4 shrink-0" aria-hidden="true" />
              <span>04. Play Chess & Games Together</span>
            </div>
            <h3 className="mt-2 text-xl md:text-2xl font-semibold text-white">
              Live chess matches and party games inside any chat
            </h3>
            <p className="mt-2 text-sm text-slate-300 max-w-lg leading-relaxed">
              Challenge friends to blitz chess, casual board games, and quick co-op rounds right
              while you talk and listen to music.
            </p>
          </div>
        </article>
      </div>
    </section>
  );
}
