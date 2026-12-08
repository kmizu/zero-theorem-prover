import { Award, Flame, Volume2, VolumeX, Zap } from 'lucide-react';
import { getComboMultiplier, getRankForXp, type GameProgress } from '../state/gameState.ts';
import { PROOF_QUESTS } from '../data/curriculum.ts';

interface TopHudProps {
  progress: GameProgress;
  onToggleSound: () => void;
  onOpenBadges: () => void;
}

export function TopHud({ progress, onToggleSound, onOpenBadges }: TopHudProps) {
  const rank = getRankForXp(progress.xp);
  const pct =
    rank.nextXp !== null
      ? Math.min(100, Math.round(((progress.xp - rank.minXp) / (rank.nextXp - rank.minXp)) * 100))
      : 100;
  const mult = getComboMultiplier(progress.combo);

  return (
    <header className="top-hud">
      <div className="hud-brand">
        <div className="hud-logo">∀</div>
        <div>
          <div className="hud-title">
            ゼロから学ぶ定理証明支援系の仕組み
            <span className="tag tag-violet">CoC / CIC in TypeScript</span>
          </div>
          <div className="hud-subtitle">Zero Theorem Prover — 雰囲気TypeScript勢のためのドパミン型システム道場</div>
        </div>
      </div>

      <div className="hud-stats">
        {progress.combo >= 2 && (
          <div className={`combo-pill ${progress.combo >= 3 ? 'fever' : ''}`}>
            <Flame size={15} />
            <span>
              {progress.combo} COMBO ({mult}x)
            </span>
          </div>
        )}

        <div className="xp-box" title="経験値とランク">
          <span className="rank-pill">
            Lv.{rank.level} {rank.title}
          </span>
          <div className="xp-bar-wrap">
            <div className="xp-bar-fill" style={{ width: `${pct}%` }} />
          </div>
          <span className="xp-text">
            <Zap size={12} style={{ display: 'inline', verticalAlign: '-2px' }} /> {progress.xp} XP
          </span>
        </div>

        <button className="icon-btn" onClick={onOpenBadges} title="実績・バッジを見る">
          <Award size={15} color="#fbbf24" />
          <span>
            {progress.completedQuests.length}/{PROOF_QUESTS.length} Q.E.D.
          </span>
          <span className="tag tag-amber">{progress.unlockedBadges.length}</span>
        </button>

        <button
          className="icon-btn"
          onClick={onToggleSound}
          title={progress.soundOn ? '効果音 ON' : '効果音 OFF'}
          aria-label="効果音の切り替え"
        >
          {progress.soundOn ? <Volume2 size={16} color="#22d3ee" /> : <VolumeX size={16} color="#64748b" />}
        </button>
      </div>
    </header>
  );
}
