import React from 'react';
import { Play, RotateCcw, Trophy, X } from 'lucide-react';
import { getTeamById, TEAMS } from '../data/teamsAndPlayers';
import type { TournamentMatch, TournamentState } from '../types/game';

interface TournamentModalProps {
  tournament: TournamentState;
  onStartNewTournament: (userTeamId: string) => void;
  onPlayMatch: (match: TournamentMatch) => void;
  onResetTournament: () => void;
  onClose: () => void;
}

export const TournamentModal: React.FC<TournamentModalProps> = ({
  tournament,
  onStartNewTournament,
  onPlayMatch,
  onResetTournament,
  onClose,
}) => {
  const [pickedTeam, setPickedTeam] = React.useState(tournament.userTeamId || 'usha-united');

  const qfMatches = tournament.matches.filter((m) => m.round === 'QF');
  const sfMatches = tournament.matches.filter((m) => m.round === 'SF');
  const finalMatch = tournament.matches.find((m) => m.round === 'FINAL');

  const nextUserMatch = tournament.matches.find(
    (m) =>
      m.winnerId === null &&
      (m.homeTeamId === tournament.userTeamId || m.awayTeamId === tournament.userTeamId),
  );

  const renderMatchCard = (m: TournamentMatch) => {
    const home = m.homeTeamId ? getTeamById(m.homeTeamId) : null;
    const away = m.awayTeamId ? getTeamById(m.awayTeamId) : null;
    const isUserMatch =
      m.homeTeamId === tournament.userTeamId || m.awayTeamId === tournament.userTeamId;
    const canPlay = m.winnerId === null && home && away && isUserMatch;

    return (
      <div
        key={m.id}
        className={`rounded-lg p-3 border ${
          canPlay
            ? 'bg-[#19132b] border-purple-500/60'
            : 'bg-[#13101e] border-white/10'
        }`}
      >
        <div className="flex items-center justify-between text-xs text-slate-400 mb-2">
          <span className="font-semibold">{m.id}</span>
          {canPlay && <span className="text-purple-300 font-semibold">Your Fixture</span>}
        </div>

        <div className="space-y-1.5">
          {[
            { team: home, score: m.homeScore, id: m.homeTeamId },
            { team: away, score: m.awayScore, id: m.awayTeamId },
          ].map((side, i) => {
            const isWinner = m.winnerId && m.winnerId === side.id;
            return (
              <div
                key={i}
                className={`flex items-center justify-between px-2.5 py-1.5 rounded ${
                  isWinner ? 'bg-purple-600/25 text-white' : 'bg-black/30 text-slate-300'
                }`}
              >
                <div className="flex items-center gap-2 min-w-0">
                  <span
                    className="w-2.5 h-2.5 rounded-xs shrink-0"
                    style={{ backgroundColor: side.team?.primaryColor ?? '#334155' }}
                  />
                  <span className="text-xs sm:text-sm font-semibold truncate">
                    {side.team ? side.team.name : 'TBD'}
                  </span>
                </div>
                <span className="font-mono-num font-bold text-sm">
                  {side.score !== null ? side.score : '-'}
                </span>
              </div>
            );
          })}
        </div>

        {canPlay && (
          <button
            type="button"
            onClick={() => onPlayMatch(m)}
            className="mt-2.5 w-full py-2 bg-purple-600 hover:bg-purple-500 text-white text-xs font-semibold rounded-md flex items-center justify-center gap-1.5 cursor-pointer"
          >
            <Play className="w-3.5 h-3.5" />
            Play Match
          </button>
        )}
      </div>
    );
  };

  return (
    <div className="fixed inset-0 z-40 bg-black/85 flex items-center justify-center p-3 sm:p-6">
      <div className="w-full max-w-5xl max-h-[90vh] bg-[#0c0a14] border border-purple-500/35 rounded-xl flex flex-col overflow-hidden shadow-2xl">
        <div className="flex items-center justify-between px-5 py-4 border-b border-white/10 bg-[#110e1d]">
          <div className="flex items-center gap-3">
            <Trophy className="w-6 h-6 text-purple-400" />
            <div>
              <h2 className="font-display font-bold text-2xl text-white">
                USHA CHAMPIONS CUP
              </h2>
              <p className="text-xs text-slate-400">
                8-Club Knockout Tournament · Quarter-Finals to the Final
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2">
            {tournament.active && (
              <button
                type="button"
                onClick={onResetTournament}
                className="px-3 py-1.5 bg-[#181428] hover:bg-[#221c38] border border-white/10 rounded-lg text-xs text-slate-300 flex items-center gap-1.5 cursor-pointer"
              >
                <RotateCcw className="w-3.5 h-3.5" />
                New Cup
              </button>
            )}
            <button
              type="button"
              onClick={onClose}
              className="p-2 text-slate-400 hover:text-white cursor-pointer"
            >
              <X className="w-5 h-5" />
            </button>
          </div>
        </div>

        <div className="flex-1 overflow-y-auto usha-scroll p-5">
          {!tournament.active ? (
            <div className="max-w-2xl mx-auto py-6">
              <h3 className="font-display font-bold text-2xl text-white mb-2">
                Select Your Club for the USHA Champions Cup
              </h3>
              <p className="text-sm text-slate-400 mb-5">
                Battle through three knockout rounds against Europe&apos;s giants and USHA Originals to lift the trophy.
              </p>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 mb-6">
                {TEAMS.map((t) => (
                  <button
                    key={t.id}
                    type="button"
                    onClick={() => setPickedTeam(t.id)}
                    className={`p-3.5 rounded-xl border text-left transition-colors cursor-pointer flex items-center justify-between ${
                      pickedTeam === t.id
                        ? 'bg-purple-900/35 border-purple-400 text-white'
                        : 'bg-[#141122] border-white/10 text-slate-300 hover:border-purple-500/40'
                    }`}
                  >
                    <div className="flex items-center gap-3">
                      <span
                        className="w-4 h-8 rounded-sm border border-white/20"
                        style={{ backgroundColor: t.primaryColor }}
                      />
                      <div>
                        <div className="font-semibold text-sm text-white">{t.name}</div>
                        <div className="text-xs text-slate-400">{t.formation}</div>
                      </div>
                    </div>
                    <span className="font-mono-num font-bold text-base text-purple-300">
                      {t.rating}
                    </span>
                  </button>
                ))}
              </div>

              <button
                type="button"
                onClick={() => onStartNewTournament(pickedTeam)}
                className="w-full py-3.5 bg-purple-600 hover:bg-purple-500 text-white font-semibold rounded-xl transition-colors cursor-pointer"
              >
                Enter USHA Champions Cup
              </button>
            </div>
          ) : (
            <div className="space-y-6">
              {tournament.championId && (
                <div className="p-5 rounded-xl bg-gradient-to-r from-purple-900/50 via-[#1b1233] to-purple-900/50 border border-purple-400/60 text-center">
                  <Trophy className="w-10 h-10 text-amber-400 mx-auto mb-2" />
                  <div className="text-xs uppercase tracking-[0.2em] text-purple-300 font-semibold">
                    Tournament Champions
                  </div>
                  <div className="font-display font-extrabold text-3xl text-white mt-1">
                    {getTeamById(tournament.championId).name}
                  </div>
                </div>
              )}

              {!tournament.championId && !nextUserMatch && (
                <div className="p-4 rounded-xl bg-rose-950/30 border border-rose-500/30 text-center text-sm text-rose-200">
                  Eliminated from the USHA Champions Cup. Start a New Cup to try again!
                </div>
              )}

              <div className="grid grid-cols-1 md:grid-cols-3 gap-5 items-center">
                <div className="space-y-3">
                  <div className="text-xs font-semibold uppercase tracking-wider text-purple-300">
                    Quarter-Finals
                  </div>
                  {qfMatches.map(renderMatchCard)}
                </div>

                <div className="space-y-3">
                  <div className="text-xs font-semibold uppercase tracking-wider text-purple-300">
                    Semi-Finals
                  </div>
                  {sfMatches.map(renderMatchCard)}
                </div>

                <div className="space-y-3">
                  <div className="text-xs font-semibold uppercase tracking-wider text-purple-300">
                    Grand Final
                  </div>
                  {finalMatch && renderMatchCard(finalMatch)}
                </div>
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
