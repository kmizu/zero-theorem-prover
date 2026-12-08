import { useMemo, useState } from 'react';
import { BookOpen, FolderTree, Play, ShieldAlert, Sparkles, Terminal } from 'lucide-react';
import { runZeroProgram } from '../../prover/core/engine.ts';
import { PLAYGROUND_PRESETS } from '../data/curriculum.ts';
import { launchConfetti, playClick, playError, playQed } from '../juice.ts';

interface PlaygroundViewProps {
  onUnlockParadoxBadge: () => void;
}

export function PlaygroundView({ onUnlockParadoxBadge }: PlaygroundViewProps) {
  const [activePresetId, setActivePresetId] = useState(PLAYGROUND_PRESETS[0].id);
  const [code, setCode] = useState(PLAYGROUND_PRESETS[0].code);

  const result = useMemo(() => runZeroProgram(code), [code]);

  const handleSelectPreset = (id: string) => {
    const preset = PLAYGROUND_PRESETS.find((p) => p.id === id);
    if (!preset) return;
    playClick();
    setActivePresetId(id);
    setCode(preset.code);
    if (preset.isParadoxChallenge) {
      onUnlockParadoxBadge();
    }
  };

  const handleCelebrateRun = () => {
    if (result.allProved) {
      playQed(2);
      launchConfetti('normal');
    } else if (!result.ok) {
      playError();
      if (result.errors.some((e) => e.message.includes('厳密正性') || e.message.includes('Type'))) {
        onUnlockParadoxBadge();
      }
    } else {
      playClick();
    }
  };

  return (
    <div>
      <div className="hero-banner">
        <div className="hero-eyebrow">🛠️ DOJO & ARCHITECTURE</div>
        <h1 className="hero-title">自由研究道場 (Zero IDE) & TypeScript 実装マップ</h1>
        <p className="hero-lead">
          このエディタの裏側で動いているのは、たった数百行のピュア TypeScript で書かれた本物の CIC 定理証明カーネルです。
          好きな <code>data</code> 型や定理を書いて遊んだり、パラドックスでカーネルを攻撃してみよう！
        </p>
      </div>

      {/* プリセット選択 */}
      <div className="card">
        <div className="card-header">
          <div className="card-title">
            <Sparkles size={19} color="#22d3ee" />
            <span>サンプル道場プリセット（1クリック読み込み）</span>
          </div>
        </div>
        <div className="toy-grid">
          {PLAYGROUND_PRESETS.map((p) => (
            <button
              key={p.id}
              className={`toy-tile ${activePresetId === p.id ? 'active' : ''}`}
              onClick={() => handleSelectPreset(p.id)}
            >
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 4 }}>
                <span className={`tag ${p.isParadoxChallenge ? 'tag-coral' : 'tag-cyan'}`}>{p.tag}</span>
              </div>
              <div style={{ fontWeight: 800, fontSize: 13.5, marginTop: 4 }}>{p.title}</div>
              <div style={{ fontSize: 12, color: '#94a3b8', marginTop: 4 }}>{p.desc}</div>
            </button>
          ))}
        </div>

        {/* フルサイズ IDE */}
        <div className="quest-split" style={{ marginTop: 18 }}>
          <div className="editor-shell">
            <div className="editor-toolbar">
              <span style={{ display: 'inline-flex', alignItems: 'center', gap: 6 }}>
                <Terminal size={13} color="#22d3ee" />
                <code>playground.zero</code>
              </span>
              <button className="btn-primary btn-emerald" style={{ padding: '5px 12px', fontSize: 12 }} onClick={handleCelebrateRun}>
                <Play size={12} /> 検証＆実行
              </button>
            </div>
            <textarea
              className="code-editor"
              value={code}
              onChange={(e) => setCode(e.target.value)}
              spellCheck={false}
              rows={18}
              style={{ minHeight: 340 }}
            />
          </div>

          <div className="infoview" style={{ maxHeight: 420, overflowY: 'auto' }}>
            <div className="infoview-header">
              <span>⚡ カーネル出力 & InfoView</span>
              <span style={{ fontFamily: 'var(--font-mono)' }}>{result.elapsedMs}ms</span>
            </div>

            {result.allProved && (
              <div className="qed-banner">
                <strong>✅ ALL Q.E.D.!</strong> すべての宣言・定理が機械検証をパスしました！
              </div>
            )}

            {result.errors.map((err, i) => (
              <div key={i} className="error-card">
                <div style={{ fontWeight: 800, display: 'flex', alignItems: 'center', gap: 6, marginBottom: 4 }}>
                  <ShieldAlert size={15} /> エラー / 健全性ブロック
                </div>
                <div>{err.message}</div>
                {err.hint && <div style={{ marginTop: 6, color: '#fde68a' }}>💡 {err.hint}</div>}
              </div>
            ))}

            {result.holes.length > 0 && (
              <div>
                <div style={{ fontSize: 12, fontWeight: 800, color: '#fbbf24', marginBottom: 6 }}>
                  🎯 未解決ゴール ({result.holes.length}個):
                </div>
                {result.holes.map((h, i) => (
                  <div key={i} className="hole-card" style={{ marginBottom: 8 }}>
                    <div style={{ fontFamily: 'var(--font-mono)', fontWeight: 800, color: '#fbbf24' }}>{h.name}</div>
                    <div className="hole-goal">⊢ {h.normalizedExpectedType}</div>
                    {h.hypotheses.length > 0 && (
                      <div className="hyp-list">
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

            {result.declarations.length > 0 && (
              <div style={{ display: 'flex', flexDirection: 'column', gap: 6 }}>
                <div style={{ fontSize: 11.5, fontWeight: 800, color: '#94a3b8' }}>検証済み宣言ログ:</div>
                {result.declarations.map((d, i) => (
                  <div
                    key={i}
                    style={{
                      padding: '8px 10px',
                      borderRadius: 8,
                      background: 'rgba(255,255,255,0.03)',
                      border: '1px solid var(--border-subtle)',
                      fontFamily: 'var(--font-mono)',
                      fontSize: 12,
                    }}
                  >
                    <span style={{ marginRight: 6 }}>
                      {d.kind === 'theorem'
                        ? d.status === 'proved'
                          ? '✅'
                          : '🟡'
                        : d.kind === 'eval'
                          ? '⚙️'
                          : d.kind === 'data'
                            ? '🧱'
                            : '📦'}
                    </span>
                    <strong style={{ color: '#22d3ee' }}>{d.name}</strong>
                    {d.value ? (
                      <span style={{ color: '#34d399' }}> ⟹ {d.value}</span>
                    ) : null}
                    <div style={{ color: '#94a3b8', fontSize: 11, marginTop: 2 }}>: {d.type}</div>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      </div>

      {/* TypeScript 実装の全体アーキテクチャ & Bun/pnpm コマンド */}
      <div className="card">
        <div className="card-header">
          <div className="card-title">
            <FolderTree size={19} color="#10b981" />
            <span>TypeScript 実装の全体構成 (ローカルで Bun / pnpm で動かそう！)</span>
          </div>
        </div>

        <pre className="code-block">{`zero-theorem-prover/
├── src/prover/
│   ├── steps/                   # 段階的に学べる超シンプル単体実装！
│   │   ├── step1-types.ts       # Step 1: STLC (命題論理チェッカー)
│   │   ├── step2-polymorphism.ts# Step 2: System F (ジェネリクス = ∀)
│   │   ├── step3-dependent.ts   # Step 3: CoC (型と値の統合・依存型)
│   │   └── step4-inductive.ts   # Step 4: CIC (帰納型と数学的帰納法)
│   ├── core/                    # このサイトで動いている完全版 Zero CIC カーネル！
│   │   ├── ast.ts               # 統一 AST + プリティプリンタ
│   │   ├── lexer.ts & parser.ts # 普通のプログラマー向け優しい構文パーサ
│   │   ├── inductive.ts         # 厳密正性チェック & T.ind 自動生成
│   │   ├── normalizer.ts        # β/δ/ι 簡約 + WHNF + 人間向け簡約
│   │   ├── checker.ts           # 双方向型検査 + Lean風 Typed Holes (?)
│   │   ├── prelude.ts           # Nat, Bool, add, subst, sym, trans, cong
│   │   └── engine.ts            # 実行エントリポイント
│   └── cli.ts                   # .zero ファイルをコマンドラインで検証！
├── examples/                    # 01_logic.zero 〜 04_add_comm.zero
└── tests/prover.test.ts         # 健全性テスト含む自動テスト一式`}</pre>

        <div className="callout emerald" style={{ marginTop: 16 }}>
          <div style={{ fontWeight: 800, marginBottom: 6, display: 'flex', alignItems: 'center', gap: 6 }}>
            <BookOpen size={15} /> ローカル実行チートシート (pnpm / Bun)
          </div>
          <pre className="code-block" style={{ marginTop: 6 }}>{`pnpm install                                  # 依存インストール
bun src/prover/steps/run-all-steps.ts         # Step 1〜4 を一気に実行！
bun src/prover/cli.ts examples/04_add_comm.zero # a + b = b + a をCLIで機械検証！
bun test tests/prover.test.ts                 # 健全性テスト & 全クエスト検証
pnpm dev                                      # この入門サイトをローカル起動`}</pre>
        </div>
      </div>
    </div>
  );
}
