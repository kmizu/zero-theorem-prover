import { useMemo, useState } from 'react';
import { ArrowRight, Play, RotateCcw, Sparkles, StepForward } from 'lucide-react';
import { STEP1_EXAMPLES, verifySimpleProof } from '../../prover/steps/step1-types.ts';
import { traceSingleExpr } from '../../prover/core/engine.ts';
import { playClick, playCorrect } from '../juice.ts';

/* ============================================================
 * Toy 1 (Ch 0): カリー＝ハワード変換マシン
 * TypeScript の普段の型をクリックすると「論理学の正体」にモーフィング！
 * ============================================================ */
const CH_CARDS = [
  {
    id: 'arrow',
    ts: '(a: A) => B',
    tsLabel: '関数',
    logic: 'A ならば B (A → B)',
    zero: 'A -> B',
    analogy: '「A の領収書を見せたら、必ず B の商品を渡してくれる自動販売機」が作れれば、A → B の証明完了！',
  },
  {
    id: 'tuple',
    ts: '[A, B]',
    tsLabel: 'タプル / オブジェクト',
    logic: 'A かつ B (A ∧ B)',
    zero: 'And(A, B)',
    analogy: 'A と B の証拠を2つセットで箱に詰めたものが「A かつ B」の証明！',
  },
  {
    id: 'union',
    ts: '{ tag: "L", v: A } | { tag: "R", v: B }',
    tsLabel: 'タグ付きユニオン',
    logic: 'A または B (A ∨ B)',
    zero: 'Or(A, B)',
    analogy: '「左の証拠 A」か「右の証拠 B」、どっちか1つ持ってくれば「A または B」が証明できる！',
  },
  {
    id: 'never',
    ts: 'never',
    tsLabel: '値が0個の型',
    logic: '矛盾 / 偽 (⊥ / False)',
    zero: 'False',
    analogy: 'どんなプログラムを書いても絶対に値を作れない型 ＝ 絶対に証明できない「嘘・矛盾」！',
  },
  {
    id: 'generics',
    ts: '<T>(x: T) => T',
    tsLabel: 'ジェネリクス',
    logic: 'すべての T について (∀T. T → T)',
    zero: '(T: Type) -> T -> T',
    analogy: 'どんな型 T が来ても動くジェネリック関数 ＝ すべての T について成り立つ普遍定理！',
  },
];

export function CurryHowardToy() {
  const [selectedId, setSelectedId] = useState('arrow');
  const current = CH_CARDS.find((c) => c.id === selectedId) ?? CH_CARDS[0];

  return (
    <div className="card" style={{ borderColor: 'rgba(34, 211, 238, 0.35)' }}>
      <div className="card-header">
        <div className="card-title">
          <Sparkles size={19} color="#22d3ee" />
          <span>触って体感！カリー＝ハワード変換マシン</span>
        </div>
        <span className="tag tag-cyan">クリックして変換！</span>
      </div>

      <div className="toy-grid">
        {CH_CARDS.map((card) => (
          <button
            key={card.id}
            className={`toy-tile ${selectedId === card.id ? 'active' : ''}`}
            onClick={() => {
              playClick();
              setSelectedId(card.id);
            }}
          >
            <div style={{ fontSize: 11, color: '#94a3b8', fontWeight: 700 }}>{card.tsLabel}</div>
            <div style={{ fontFamily: 'var(--font-mono)', fontSize: 13, color: '#22d3ee', marginTop: 4, fontWeight: 700 }}>
              {card.ts}
            </div>
          </button>
        ))}
      </div>

      <div
        style={{
          marginTop: 16,
          padding: 18,
          borderRadius: 14,
          background: 'rgba(8, 13, 26, 0.9)',
          border: '1px solid rgba(34, 211, 238, 0.35)',
        }}
      >
        <div style={{ display: 'flex', alignItems: 'center', gap: 12, flexWrap: 'wrap' }}>
          <div>
            <div style={{ fontSize: 11, color: '#94a3b8' }}>TypeScript の世界</div>
            <code style={{ fontSize: 16, color: '#38bdf8', fontWeight: 800 }}>{current.ts}</code>
          </div>
          <ArrowRight size={20} color="#a855f7" />
          <div>
            <div style={{ fontSize: 11, color: '#94a3b8' }}>論理学の世界</div>
            <div style={{ fontSize: 17, color: '#34d399', fontWeight: 900 }}>{current.logic}</div>
          </div>
          <ArrowRight size={20} color="#a855f7" />
          <div>
            <div style={{ fontSize: 11, color: '#94a3b8' }}>Zero での書き方</div>
            <code style={{ fontSize: 15, color: '#fde047', fontWeight: 800 }}>{current.zero}</code>
          </div>
        </div>
        <p style={{ margin: '12px 0 0', fontSize: 14, color: '#e2e8f0' }}>👉 {current.analogy}</p>
      </div>
    </div>
  );
}

/* ============================================================
 * Toy 2 (Ch 1): Step 1 (STLC) 型チェッカー・ステップ実行マシン
 * 実際の `step1-types.ts` のトレースを1ステップずつ再生！
 * ============================================================ */
export function StlcStepperToy() {
  const [exKey, setExKey] = useState<'identity' | 'syllogism'>('syllogism');
  const [stepIdx, setStepIdx] = useState(0);

  const trace = useMemo(() => {
    const ex = STEP1_EXAMPLES[exKey];
    const res = verifySimpleProof(ex.proof, ex.theorem);
    return res.ok ? res.trace : [];
  }, [exKey]);

  const current = trace[Math.min(stepIdx, Math.max(0, trace.length - 1))];

  return (
    <div className="card" style={{ borderColor: 'rgba(16, 185, 129, 0.35)' }}>
      <div className="card-header">
        <div className="card-title">
          <StepForward size={19} color="#10b981" />
          <span>生で動く！Step 1 型チェッカーの脳内トレース</span>
        </div>
        <div style={{ display: 'flex', gap: 6 }}>
          <button
            className="btn-secondary"
            style={{ borderColor: exKey === 'identity' ? 'var(--cyan)' : undefined }}
            onClick={() => {
              playClick();
              setExKey('identity');
              setStepIdx(0);
            }}
          >
            A → A
          </button>
          <button
            className="btn-secondary"
            style={{ borderColor: exKey === 'syllogism' ? 'var(--cyan)' : undefined }}
            onClick={() => {
              playClick();
              setExKey('syllogism');
              setStepIdx(0);
            }}
          >
            三段論法 (A→B)→(B→C)→A→C
          </button>
        </div>
      </div>

      {current && (
        <div style={{ background: 'var(--bg-code)', padding: 16, borderRadius: 12, border: '1px solid var(--border-subtle)' }}>
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 10 }}>
            <span className="tag tag-cyan">
              Step {stepIdx + 1} / {trace.length} — {current.rule}
            </span>
            <span className="tag tag-emerald">推論された型: {current.resultType}</span>
          </div>

          <div style={{ fontFamily: 'var(--font-mono)', fontSize: 13.5, color: '#f8fafc', marginBottom: 10 }}>
            検査中の式: <span style={{ color: '#fde047' }}>{current.exprText}</span>
          </div>

          <div style={{ fontSize: 13.5, color: '#a7f3d0', marginBottom: 12 }}>💡 {current.explanation}</div>

          <div style={{ fontSize: 12, color: '#94a3b8' }}>
            いまの前提リスト (<code>env</code>):{' '}
            {current.envSnapshot.length === 0 ? (
              <span>(空)</span>
            ) : (
              current.envSnapshot.map((e, i) => (
                <code
                  key={i}
                  style={{
                    marginLeft: 6,
                    padding: '2px 7px',
                    borderRadius: 6,
                    background: 'rgba(34,211,238,0.12)',
                    color: '#a5f3fc',
                  }}
                >
                  {e.name}: {e.type}
                </code>
              ))
            )}
          </div>
        </div>
      )}

      <div style={{ display: 'flex', gap: 10, marginTop: 12, alignItems: 'center' }}>
        <button
          className="btn-secondary"
          onClick={() => {
            playClick();
            setStepIdx(0);
          }}
        >
          <RotateCcw size={14} /> 最初から
        </button>
        <button
          className="btn-primary"
          onClick={() => {
            const next = (stepIdx + 1) % trace.length;
            if (next === trace.length - 1) playCorrect(2);
            else playClick();
            setStepIdx(next);
          }}
        >
          <Play size={14} /> {stepIdx === trace.length - 1 ? 'もう1周見る' : '次のステップへ！'}
        </button>
        <span style={{ fontSize: 12, color: '#94a3b8' }}>
          裏側で本物の <code>step1-types.ts</code> が動いています！
        </span>
      </div>
    </div>
  );
}

/* ============================================================
 * Toy 3 (Ch 3): 型の内部で動く「計算エンジン (β/δ/ι簡約)」ビジュアライザー
 * ============================================================ */
const REDUCTION_PRESETS = [
  { label: 'add(2, 1)', expr: 'add(2, 1)' },
  { label: 'not(not(true))', expr: 'not(not(true))' },
  { label: '(fn (x: Nat) => add(x, x))(2)', expr: '(fn (x: Nat) => add(x, x))(2)' },
  { label: 'mul(2, 2)', expr: 'mul(2, 2)' },
];

export function BetaReductionToy() {
  const [exprInput, setExprInput] = useState(REDUCTION_PRESETS[0].expr);
  const [visibleSteps, setVisibleSteps] = useState(1);

  const traced = useMemo(() => traceSingleExpr(exprInput), [exprInput]);

  return (
    <div className="card" style={{ borderColor: 'rgba(168, 85, 247, 0.35)' }}>
      <div className="card-header">
        <div className="card-title">
          <Sparkles size={19} color="#a855f7" />
          <span>型チェック中に走る「計算エンジン (正規化)」をのぞき見！</span>
        </div>
        <span className="tag tag-violet">リアルタイム簡約</span>
      </div>

      <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap', marginBottom: 12 }}>
        {REDUCTION_PRESETS.map((p) => (
          <button
            key={p.expr}
            className="snippet-chip"
            style={{
              borderColor: exprInput === p.expr ? 'var(--cyan)' : undefined,
              background: exprInput === p.expr ? 'rgba(34,211,238,0.22)' : undefined,
            }}
            onClick={() => {
              playClick();
              setExprInput(p.expr);
              setVisibleSteps(1);
            }}
          >
            {p.label}
          </button>
        ))}
      </div>

      {traced.ok ? (
        <div style={{ background: 'var(--bg-code)', padding: 14, borderRadius: 12, border: '1px solid var(--border-subtle)' }}>
          <div style={{ display: 'flex', justifyContent: 'space-between', marginBottom: 10, flexWrap: 'wrap', gap: 8 }}>
            <span style={{ fontFamily: 'var(--font-mono)', fontSize: 13 }}>
              入力: <strong style={{ color: '#22d3ee' }}>{exprInput}</strong>
            </span>
            <span className="tag tag-emerald">
              最終結果: {traced.result} : {traced.type}
            </span>
          </div>

          <div style={{ display: 'flex', flexDirection: 'column', gap: 6, maxHeight: 220, overflowY: 'auto' }}>
            {traced.steps.slice(0, visibleSteps).map((s) => (
              <div
                key={s.step}
                style={{
                  padding: '8px 10px',
                  borderRadius: 8,
                  background: 'rgba(255,255,255,0.03)',
                  fontFamily: 'var(--font-mono)',
                  fontSize: 12,
                }}
              >
                <span className="tag tag-violet" style={{ marginRight: 8 }}>
                  #{s.step} {s.rule}
                </span>
                <span style={{ color: '#94a3b8' }}>{s.before}</span>
                <span style={{ color: '#22d3ee', margin: '0 8px' }}>⟹</span>
                <span style={{ color: '#fde047' }}>{s.after}</span>
              </div>
            ))}
          </div>

          <div style={{ display: 'flex', gap: 8, marginTop: 12 }}>
            <button
              className="btn-primary"
              style={{ padding: '7px 14px', fontSize: 12.5 }}
              onClick={() => {
                if (visibleSteps < traced.steps.length) {
                  playClick();
                  setVisibleSteps((v) => v + 1);
                } else {
                  playCorrect(2);
                }
              }}
            >
              <StepForward size={14} />{' '}
              {visibleSteps < traced.steps.length
                ? `1ステップ進める (${visibleSteps}/${traced.steps.length})`
                : '計算完了！(正規形に到達)'}
            </button>
            <button
              className="btn-secondary"
              style={{ padding: '7px 12px', fontSize: 12 }}
              onClick={() => {
                playCorrect(1);
                setVisibleSteps(traced.steps.length);
              }}
            >
              一気に全部見る
            </button>
          </div>
        </div>
      ) : (
        <div className="error-card">{traced.error}</div>
      )}
    </div>
  );
}

/* ============================================================
 * Toy 4 (Ch 4): ドミノ倒し数学的帰納法ビジュアライザー
 * ============================================================ */
export function DominoInductionToy() {
  const [fallenCount, setFallenCount] = useState(0);
  const dominoes = [0, 1, 2, 3, 4, 5];

  const triggerChain = () => {
    setFallenCount(0);
    dominoes.forEach((_, idx) => {
      setTimeout(() => {
        setFallenCount(idx + 1);
        playCorrect(idx + 1);
      }, idx * 220);
    });
  };

  return (
    <div className="card" style={{ borderColor: 'rgba(245, 158, 11, 0.35)' }}>
      <div className="card-header">
        <div className="card-title">
          <span>🔁 ドミノ倒し体感！なぜ2ステップで「無限個すべて」を証明できるのか？</span>
        </div>
        <span className="tag tag-amber">数学的帰納法 (induct)</span>
      </div>

      <p style={{ margin: '0 0 8px', fontSize: 14, color: '#cbd5e1' }}>
        自然数は <code>0, 1, 2, 3, ...</code> と<strong>無限個</strong>あるのに、たった2つの証明だけで全部倒せます：
        <br />① <code>case zero</code>: <strong>0番目のドミノを手で倒す</strong> (<code>0 + 0 = 0</code>)
        <br />② <code>case succ(k, ih)</code>: <strong>k番目が倒れたら (ih)、必ず k+1番目も倒れる</strong>ことを証明する！
      </p>

      <div className="domino-track">
        {dominoes.map((n, idx) => {
          const isFallen = idx < fallenCount;
          return (
            <div key={n} className={`domino-piece ${isFallen ? 'fallen' : ''}`}>
              <div style={{ fontSize: 11, color: '#94a3b8', fontFamily: 'var(--font-mono)' }}>n = {n}</div>
              <div style={{ fontWeight: 900, fontSize: 15, color: isFallen ? '#34d399' : '#22d3ee', margin: '6px 0' }}>
                {n} + 0 = {n}
              </div>
              <div style={{ fontSize: 10.5, color: isFallen ? '#a7f3d0' : '#64748b' }}>
                {isFallen ? '✅ Q.E.D.' : n === 0 ? 'base' : `step(${n - 1})`}
              </div>
            </div>
          );
        })}
        <div style={{ alignSelf: 'center', fontWeight: 900, color: fallenCount >= dominoes.length ? '#34d399' : '#64748b', padding: '0 8px' }}>
          ... ∞ まで全制覇！
        </div>
      </div>

      <div style={{ display: 'flex', gap: 10, marginTop: 14 }}>
        <button className="btn-primary btn-emerald" onClick={triggerChain}>
          <Play size={14} /> 0番目のドミノを倒す！(induct 発火)
        </button>
        <button
          className="btn-secondary"
          onClick={() => {
            playClick();
            setFallenCount(0);
          }}
        >
          <RotateCcw size={14} /> 立て直す
        </button>
      </div>
    </div>
  );
}
