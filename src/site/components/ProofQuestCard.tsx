import { useMemo, useRef, useState } from 'react';
import { CheckCircle2, Eye, Lightbulb, Play, RotateCcw, Sparkles, Terminal } from 'lucide-react';
import { runZeroProgram } from '../../prover/core/engine.ts';
import type { ProofQuestDef } from '../data/curriculum.ts';
import { launchConfetti, playBossHit, playClick, playError, playQed } from '../juice.ts';

interface ProofQuestCardProps {
  quest: ProofQuestDef;
  isCleared: boolean;
  combo: number;
  onClear: (quest: ProofQuestDef, usedSolution: boolean) => void;
  onMistake: () => void;
}

export function ProofQuestCard({ quest, isCleared, combo, onClear, onMistake }: ProofQuestCardProps) {
  const [code, setCode] = useState(isCleared ? quest.solution : quest.starterCode);
  const [hintLevel, setHintLevel] = useState(0);
  const [usedSolution, setUsedSolution] = useState(false);
  const [shaking, setShaking] = useState(false);
  const [justProved, setJustProved] = useState(false);
  const textareaRef = useRef<HTMLTextAreaElement | null>(null);

  // リアルタイムで Zero カーネルによる型検査 + Lean 風 InfoView を更新！
  const liveResult = useMemo(() => runZeroProgram(code), [code]);

  const isTargetProved = useMemo(() => {
    if (!liveResult.ok || liveResult.holes.length > 0) return false;
    return quest.requiredTheorems.every((reqName) => {
      const decl = liveResult.declarations.find((d) => d.name === reqName);
      return decl && decl.status === 'proved';
    });
  }, [liveResult, quest.requiredTheorems]);

  const handleVerify = () => {
    if (isTargetProved) {
      setJustProved(true);
      if (quest.isBossPhase) {
        playBossHit();
        launchConfetti(quest.isBossPhase === 3 ? 'epic' : 'normal');
      } else {
        playQed(combo + 1);
        launchConfetti('normal');
      }
      onClear(quest, usedSolution);
    } else {
      playError();
      setShaking(true);
      setTimeout(() => setShaking(false), 380);
      if (liveResult.errors.length > 0) {
        onMistake();
      }
    }
  };

  const handleInsertChip = (snippet: string) => {
    playClick();
    // もしコード内に `?xxx` ホールがあれば、最初のホールを直接置換してくれる親切設計！
    const holeRegex = /\?[A-Za-z0-9_]*/;
    if (holeRegex.test(code)) {
      setCode((prev) => prev.replace(holeRegex, snippet));
      return;
    }
    const el = textareaRef.current;
    if (!el) {
      setCode((prev) => prev + snippet);
      return;
    }
    const start = el.selectionStart;
    const end = el.selectionEnd;
    const next = code.slice(0, start) + snippet + code.slice(end);
    setCode(next);
  };

  const handleRevealSolution = () => {
    playClick();
    setUsedSolution(true);
    setCode(quest.solution);
  };

  const handleReset = () => {
    playClick();
    setCode(quest.starterCode);
    setJustProved(false);
  };

  return (
    <div className={`quest-card ${isCleared || justProved ? 'cleared' : ''} ${shaking ? 'shake' : ''}`}>
      <div className="card-header">
        <div>
          <div className="card-title">
            <span>{quest.title}</span>
          </div>
          <p style={{ margin: '4px 0 0', fontSize: 13.5, color: '#cbd5e1' }}>{quest.subtitle}</p>
        </div>
        <div style={{ display: 'flex', gap: 8, alignItems: 'center' }}>
          {isCleared ? (
            <span className="tag tag-emerald">
              <CheckCircle2 size={13} /> Q.E.D. クリア済み
            </span>
          ) : (
            <span className="tag tag-amber">⚡ +{quest.xp} XP</span>
          )}
        </div>
      </div>

      <div className="quest-split">
        {/* 左側: Zero コードエディタ */}
        <div className="editor-shell">
          <div className="editor-toolbar">
            <span style={{ display: 'inline-flex', alignItems: 'center', gap: 6 }}>
              <Terminal size={13} color="#22d3ee" />
              <code>proof.zero</code>
            </span>
            <div style={{ display: 'flex', gap: 6 }}>
              <button className="btn-secondary" style={{ padding: '4px 9px', fontSize: 11.5 }} onClick={handleReset}>
                <RotateCcw size={12} /> リセット
              </button>
              <button
                className="btn-primary btn-emerald"
                style={{ padding: '5px 12px', fontSize: 12 }}
                onClick={handleVerify}
              >
                <Play size={12} /> 証明を検証 (Q.E.D.!)
              </button>
            </div>
          </div>

          <textarea
            ref={textareaRef}
            className="code-editor"
            value={code}
            onChange={(e) => setCode(e.target.value)}
            onKeyDown={(e) => {
              if ((e.metaKey || e.ctrlKey) && e.key === 'Enter') {
                e.preventDefault();
                handleVerify();
              }
            }}
            spellCheck={false}
            rows={Math.max(7, code.split('\n').length + 1)}
          />

          <div className="chip-bar">
            <span style={{ fontSize: 11, color: '#94a3b8', alignSelf: 'center', marginRight: 2 }}>
              1タップ挿入 (最初の ? に代入):
            </span>
            {quest.chips.map((c, i) => (
              <button key={i} className="snippet-chip" onClick={() => handleInsertChip(c.insert)}>
                {c.label}
              </button>
            ))}
          </div>
        </div>

        {/* 右側: Lean 4 風 リアルタイム InfoView */}
        <div className="infoview">
          <div className="infoview-header">
            <span>🔍 Zero InfoView (リアルタイム検証)</span>
            <span style={{ fontFamily: 'var(--font-mono)', color: '#64748b' }}>{liveResult.elapsedMs}ms</span>
          </div>

          {isTargetProved ? (
            <div className="qed-banner">
              <div style={{ fontWeight: 900, fontSize: 16, display: 'flex', alignItems: 'center', gap: 8 }}>
                <Sparkles size={18} color="#34d399" />
                <span>証明が完全に通った！</span>
              </div>
              <div style={{ fontSize: 12.5, marginTop: 4, color: '#d1fae5' }}>
                エラー 0 件・未解決ホール 0 件！
                {!isCleared && (
                  <>
                    <br />
                    <strong>「証明を検証 (Q.E.D.!)」ボタンを押して XP をゲットしよう！</strong>
                  </>
                )}
              </div>
            </div>
          ) : null}

          {liveResult.errors.length > 0 && (
            <div className="error-card">
              <div style={{ fontWeight: 800, marginBottom: 4 }}>❌ 型チェッカーが矛盾を検出！</div>
              <div>{liveResult.errors[0].message}</div>
              {(liveResult.errors[0].expected || liveResult.errors[0].actual) && (
                <div className="diff-box">
                  {liveResult.errors[0].expected && (
                    <div className="diff-expected">期待 (Goal)  : {liveResult.errors[0].expected}</div>
                  )}
                  {liveResult.errors[0].actual && (
                    <div className="diff-actual">実際 (Actual): {liveResult.errors[0].actual}</div>
                  )}
                </div>
              )}
              {liveResult.errors[0].hint && (
                <div style={{ marginTop: 8, color: '#fde68a', fontSize: 12 }}>
                  💡 {liveResult.errors[0].hint}
                </div>
              )}
            </div>
          )}

          {liveResult.holes.length > 0 && (
            <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
              <div style={{ fontSize: 11.5, fontWeight: 800, color: '#fbbf24' }}>
                🎯 いま証明したいゴール ({liveResult.holes.length}個):
              </div>
              {liveResult.holes.map((h, idx) => (
                <div key={idx} className="hole-card">
                  <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: 12, fontWeight: 800 }}>
                    <span style={{ color: '#fbbf24', fontFamily: 'var(--font-mono)' }}>{h.name}</span>
                    <span style={{ color: '#94a3b8' }}>ゴール型</span>
                  </div>
                  <div className="hole-goal">⊢ {h.normalizedExpectedType}</div>
                  {h.hypotheses.length > 0 && (
                    <div className="hyp-list">
                      <span style={{ color: '#94a3b8', fontSize: 10.5 }}>手元の武器 (前提):</span>
                      {h.hypotheses.map((hyp, hi) => (
                        <div key={hi}>
                          <span style={{ color: '#22d3ee' }}>{hyp.name}</span> : {hyp.type}
                        </div>
                      ))}
                    </div>
                  )}
                </div>
              ))}
            </div>
          )}

          {liveResult.ok && liveResult.holes.length === 0 && !isTargetProved && (
            <div className="error-card">
              定理名 <code>{quest.requiredTheorems.join(', ')}</code> が見つかりません（名前を消してしまった場合はリセットを押してね）。
            </div>
          )}
        </div>
      </div>

      {/* ヒント & 模範解答バー */}
      <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap', marginTop: 14, alignItems: 'center' }}>
        <button
          className="btn-secondary"
          onClick={() => {
            playClick();
            setHintLevel((prev) => Math.min(2, prev + 1));
          }}
        >
          <Lightbulb size={14} color="#fbbf24" />
          <span>{hintLevel === 0 ? 'ヒントを見る (1/2)' : hintLevel === 1 ? 'もっと強いヒント (2/2)' : 'ヒント全開中'}</span>
        </button>

        <button className="btn-secondary" onClick={handleRevealSolution}>
          <Eye size={14} color="#a855f7" />
          <span>模範解答をエディタに入れる</span>
        </button>

        <span style={{ fontSize: 11.5, color: '#64748b', marginLeft: 'auto' }}>
          ショートカット: <code>Cmd/Ctrl + Enter</code> で即検証！
        </span>
      </div>

      {hintLevel >= 1 && (
        <div className="callout amber" style={{ marginTop: 12, marginBottom: 0 }}>
          <div>
            <strong>💡 ヒント 1: </strong>
            {quest.hints[0]}
          </div>
          {hintLevel >= 2 && (
            <div style={{ marginTop: 6 }}>
              <strong>🔥 ヒント 2: </strong>
              {quest.hints[1]}
            </div>
          )}
        </div>
      )}
    </div>
  );
}
