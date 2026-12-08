import { useCallback, useEffect, useState } from 'react';
import { ArrowLeft, ArrowRight, Award, CheckCircle2, Flame, RotateCcw, Skull, Sparkles, Trophy, X } from 'lucide-react';
import {
  CHAPTERS,
  PROOF_QUESTS,
  QUIZZES,
  STEP_CODE_SPOTLIGHTS,
  type ProofQuestDef,
} from './data/curriculum.ts';
import {
  ACHIEVEMENTS,
  INITIAL_PROGRESS,
  getComboMultiplier,
  getRankForXp,
  loadProgress,
  saveProgress,
  type GameProgress,
} from './state/gameState.ts';
import { launchConfetti, playClick, playLevelUp, setSoundEnabled } from './juice.ts';
import { TopHud } from './components/TopHud.tsx';
import { QuickQuizCard } from './components/QuickQuizCard.tsx';
import { ProofQuestCard } from './components/ProofQuestCard.tsx';
import { CodeSpotlight } from './components/CodeSpotlight.tsx';
import {
  BetaReductionToy,
  CurryHowardToy,
  DominoInductionToy,
  StlcStepperToy,
} from './components/InteractiveToys.tsx';
import { PlaygroundView } from './components/PlaygroundView.tsx';

interface ToastItem {
  id: number;
  kind: 'xp' | 'level' | 'badge';
  text: string;
}

export function App() {
  const [chapterId, setChapterId] = useState<string>('ch0');
  const [progress, setProgress] = useState<GameProgress>(() => loadProgress());
  const [toasts, setToasts] = useState<ToastItem[]>([]);
  const [showBadges, setShowBadges] = useState(false);

  useEffect(() => {
    setSoundEnabled(progress.soundOn);
    saveProgress(progress);
  }, [progress]);

  const pushToast = useCallback((kind: ToastItem['kind'], text: string) => {
    const id = Date.now() + Math.random();
    setToasts((prev) => [...prev.slice(-3), { id, kind, text }]);
    setTimeout(() => {
      setToasts((prev) => prev.filter((t) => t.id !== id));
    }, 3400);
  }, []);

  const awardXpAndBadges = useCallback(
    (baseXp: number, extraBadgeIds: string[], markQuestId?: string, markQuizId?: string) => {
      setProgress((prev) => {
        const nextCombo = prev.combo + 1;
        const mult = getComboMultiplier(nextCombo);
        const gainedXp = Math.round(baseXp * mult);
        const oldRank = getRankForXp(prev.xp);
        const newXp = prev.xp + gainedXp;
        const newRank = getRankForXp(newXp);

        const nextQuests =
          markQuestId && !prev.completedQuests.includes(markQuestId)
            ? [...prev.completedQuests, markQuestId]
            : prev.completedQuests;
        const nextQuizzes =
          markQuizId && !prev.completedQuizzes.includes(markQuizId)
            ? [...prev.completedQuizzes, markQuizId]
            : prev.completedQuizzes;

        const badgeCandidates = [...extraBadgeIds];
        if (nextCombo >= 3) badgeCandidates.push('combo_3');
        if (nextQuests.length >= PROOF_QUESTS.length) badgeCandidates.push('completionist');

        const newlyUnlocked: string[] = [];
        const nextBadges = [...prev.unlockedBadges];
        for (const bid of badgeCandidates) {
          if (!nextBadges.includes(bid)) {
            nextBadges.push(bid);
            newlyUnlocked.push(bid);
          }
        }

        // トースト発火（state更新の外で非同期表示）
        setTimeout(() => {
          pushToast('xp', `⚡ +${gainedXp} XP!${mult > 1 ? ` (${mult}x COMBO!)` : ''}`);
          if (newRank.level > oldRank.level) {
            playLevelUp();
            launchConfetti('epic');
            pushToast('level', `🎉 LEVEL UP! Lv.${newRank.level}「${newRank.title}」になった！`);
          }
          for (const bid of newlyUnlocked) {
            const def = ACHIEVEMENTS.find((a) => a.id === bid);
            if (def) {
              pushToast('badge', `${def.icon} 実績解除: ${def.title}`);
            }
          }
        }, 30);

        return {
          ...prev,
          xp: newXp,
          combo: nextCombo,
          maxCombo: Math.max(prev.maxCombo, nextCombo),
          completedQuests: nextQuests,
          completedQuizzes: nextQuizzes,
          unlockedBadges: nextBadges,
        };
      });
    },
    [pushToast]
  );

  const handleQuizPass = useCallback(
    (quizId: string, xp: number) => {
      const badges = quizId.startsWith('quiz_ch0') ? ['curry_howard'] : [];
      awardXpAndBadges(xp, badges, undefined, quizId);
    },
    [awardXpAndBadges]
  );

  const handleQuestClear = useCallback(
    (quest: ProofQuestDef, usedSolution: boolean) => {
      const alreadyCleared = progress.completedQuests.includes(quest.id);
      if (alreadyCleared) {
        pushToast('xp', '✅ Q.E.D.! もう一度きれいに証明できた！');
        return;
      }
      const xp = usedSolution ? Math.round(quest.xp * 0.6) : quest.xp;
      const badges = quest.badgeOnClear ? [quest.badgeOnClear] : [];
      if (progress.completedQuests.length === 0) badges.push('first_qed');
      awardXpAndBadges(xp, badges, quest.id);
    },
    [awardXpAndBadges, progress.completedQuests, pushToast]
  );

  const handleMistake = useCallback(() => {
    setProgress((prev) => (prev.combo > 0 ? { ...prev, combo: 0 } : prev));
  }, []);

  const handleUnlockParadoxBadge = useCallback(() => {
    setProgress((prev) => {
      if (prev.unlockedBadges.includes('paradox_blocker')) return prev;
      setTimeout(() => {
        pushToast('badge', '🛡️ 実績解除: パラドックス阻止！');
      }, 30);
      return {
        ...prev,
        xp: prev.xp + 60,
        unlockedBadges: [...prev.unlockedBadges, 'paradox_blocker'],
      };
    });
  }, [pushToast]);

  const handleNavigate = (id: string) => {
    playClick();
    setChapterId(id);
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const currentIdx = CHAPTERS.findIndex((c) => c.id === chapterId);
  const prevChapter = currentIdx > 0 ? CHAPTERS[currentIdx - 1] : null;
  const nextChapter = currentIdx < CHAPTERS.length - 1 ? CHAPTERS[currentIdx + 1] : null;

  const questsForChapter = PROOF_QUESTS.filter((q) => q.chapterId === chapterId);
  const quizzesForChapter = QUIZZES[chapterId] ?? [];
  const spotlight = STEP_CODE_SPOTLIGHTS[chapterId];

  // BOSS 戦 HP 計算
  const bossQuests = PROOF_QUESTS.filter((q) => q.chapterId === 'ch5');
  const bossClearedCount = bossQuests.filter((q) => progress.completedQuests.includes(q.id)).length;
  const bossHp = Math.max(0, (3 - bossClearedCount) * 100);
  const bossDefeated = bossHp === 0;

  return (
    <div>
      <TopHud
        progress={progress}
        onToggleSound={() => {
          setProgress((p) => ({ ...p, soundOn: !p.soundOn }));
        }}
        onOpenBadges={() => {
          playClick();
          setShowBadges(true);
        }}
      />

      <div className="app-shell">
        {/* 左サイドバー：ステップロードマップ */}
        <aside className="sidebar">
          <div className="sidebar-section-label">🗺️ ゼロから作る定理証明ロードマップ</div>
          <nav className="nav-list">
            {CHAPTERS.map((ch) => {
              const chQuests = PROOF_QUESTS.filter((q) => q.chapterId === ch.id);
              const chQuizzes = QUIZZES[ch.id] ?? [];
              const totalTasks = chQuests.length + chQuizzes.length;
              const doneTasks =
                chQuests.filter((q) => progress.completedQuests.includes(q.id)).length +
                chQuizzes.filter((q) => progress.completedQuizzes.includes(q.id)).length;
              const isAllDone = totalTasks > 0 && doneTasks === totalTasks;

              return (
                <button
                  key={ch.id}
                  className={`nav-item ${chapterId === ch.id ? 'active' : ''} ${ch.isBoss ? 'boss-item' : ''}`}
                  onClick={() => handleNavigate(ch.id)}
                >
                  <span className="nav-emoji">{ch.emoji}</span>
                  <div className="nav-text">
                    <div className="nav-ch-num">{ch.numLabel}</div>
                    <div className="nav-ch-title">{ch.shortTitle}</div>
                  </div>
                  {totalTasks > 0 ? (
                    isAllDone ? (
                      <span className="nav-badge-done">✓</span>
                    ) : (
                      <span className="nav-badge-prog">
                        {doneTasks}/{totalTasks}
                      </span>
                    )
                  ) : (
                    <span className="tag tag-violet" style={{ fontSize: 10 }}>
                      FREE
                    </span>
                  )}
                </button>
              );
            })}
          </nav>

          {/* サイドバー下部のクイック進捗カード */}
          <div
            style={{
              marginTop: 20,
              padding: 14,
              borderRadius: 14,
              background: 'rgba(18, 26, 48, 0.8)',
              border: '1px solid var(--border-subtle)',
              fontSize: 12,
            }}
          >
            <div style={{ fontWeight: 800, color: '#22d3ee', marginBottom: 6 }}>📊 あなたの進化メーター</div>
            <div style={{ display: 'flex', justifyContent: 'space-between', color: '#cbd5e1', marginBottom: 4 }}>
              <span>クリア済み Q.E.D.</span>
              <strong style={{ fontFamily: 'var(--font-mono)' }}>
                {progress.completedQuests.length} / {PROOF_QUESTS.length}
              </strong>
            </div>
            <div style={{ display: 'flex', justifyContent: 'space-between', color: '#cbd5e1', marginBottom: 8 }}>
              <span>最大コンボ</span>
              <strong style={{ fontFamily: 'var(--font-mono)', color: '#fbbf24' }}>
                <Flame size={12} style={{ display: 'inline', verticalAlign: '-1px' }} /> {progress.maxCombo}
              </strong>
            </div>
            <div style={{ fontSize: 11, color: '#94a3b8' }}>
              全クエストはこのブラウザ内で動く本物の TypeScript CIC カーネルでリアルタイム検証されています！
            </div>
          </div>
        </aside>

        {/* メイン学習エリア */}
        <main className="main-content">
          {/* ================= CH 0 ================= */}
          {chapterId === 'ch0' && (
            <div>
              <div className="hero-banner">
                <div className="hero-eyebrow">⚡ CH 0 — 予備知識ゼロで OK！</div>
                <h1 className="hero-title">えっ、普段書いてる「型」ってそのまま数学の「定理証明」だったの！？</h1>
                <p className="hero-lead">
                  「<code>string</code> と <code>number</code> は雰囲気で使ってるけど、Lean とか CoC / CIC とか難しそう…」
                  <br />
                  大丈夫！このサイトでは<strong>ギリシャ文字の難解な論文ゼロ</strong>で、普段の TypeScript 感覚のまま
                  <strong>Lean 4 と同じ原理の定理証明系 (CIC)</strong> を4ステップでゼロから作り、最後に{' '}
                  <code>a + b = b + a</code> を自分の手で証明します！
                </p>
              </div>

              <div className="card">
                <div className="card-header">
                  <div className="card-title">
                    <span>💡 30秒でわかる一番ヤバい秘密</span>
                  </div>
                  <span className="tag tag-emerald">ここだけで世界が変わる</span>
                </div>
                <p style={{ marginTop: 0 }}>
                  普通のプログラミングでは「型 ＝ バグを防ぐためのラベル」くらいに思いますよね。
                  でも視点をクルッと変えると、まったく同じものが<strong>数学の定理証明</strong>に見えてきます：
                </p>
                <div className="toy-grid" style={{ marginTop: 12 }}>
                  <div className="toy-tile active">
                    <div className="tag tag-cyan">型 (Type)</div>
                    <div style={{ fontWeight: 900, fontSize: 16, marginTop: 8 }}>＝ 証明したい「定理」</div>
                    <div style={{ fontSize: 12.5, color: '#cbd5e1', marginTop: 4 }}>
                      例: <code>A -&gt; B</code>（「A ならば B」というクエスト仕様書！）
                    </div>
                  </div>
                  <div className="toy-tile active">
                    <div className="tag tag-emerald">値 / 関数 (Value)</div>
                    <div style={{ fontWeight: 900, fontSize: 16, marginTop: 8 }}>＝ 動かせば通る「証拠」</div>
                    <div style={{ fontSize: 12.5, color: '#cbd5e1', marginTop: 4 }}>
                      その型にピッタリ合う関数を1個書けたら、それがそのまま数学的証明！
                    </div>
                  </div>
                  <div className="toy-tile active">
                    <div className="tag tag-violet">型チェッカー</div>
                    <div style={{ fontWeight: 900, fontSize: 16, marginTop: 8 }}>＝ 嘘を絶対許さない審判</div>
                    <div style={{ fontSize: 12.5, color: '#cbd5e1', marginTop: 4 }}>
                      コンパイルが通った瞬間、<strong>100% 間違いのない Q.E.D.</strong> が確定！
                    </div>
                  </div>
                </div>
                <div className="callout amber" style={{ marginTop: 16, marginBottom: 0 }}>
                  <strong>⚠️ じゃあなんで TypeScript じゃダメで Lean が要るの？</strong>
                  <br />
                  ① TypeScript には <code>any</code> や <code>while(true)</code> のような「抜け道」があるから（嘘の証明ができちゃう！）
                  <br />② TypeScript では「<code>a + b = b + a</code>」みたいに<strong>具体的な「値」を型の中に書けない</strong>から！（これを解禁するのが Step 3 の「依存型」だ！）
                </div>
              </div>

              <CurryHowardToy />

              {quizzesForChapter.map((q) => (
                <QuickQuizCard
                  key={q.id}
                  quiz={q}
                  isCleared={progress.completedQuizzes.includes(q.id)}
                  combo={progress.combo}
                  onPass={handleQuizPass}
                  onMistake={handleMistake}
                />
              ))}
            </div>
          )}

          {/* ================= CH 1: STLC ================= */}
          {chapterId === 'ch1' && (
            <div>
              <div className="hero-banner">
                <div className="hero-eyebrow">🧩 STEP 1 — STLC (単純型システム)</div>
                <h1 className="hero-title">たった30行の `switch` 文で「命題論理の定理証明系」を作る！</h1>
                <p className="hero-lead">
                  最初のステップは超ミニマル！必要な式は「変数 <code>x</code>」「関数 <code>fn</code>」「呼び出し <code>f(x)</code>」の3つだけ。
                  なのに、これだけで<strong>三段論法</strong>をはじめとする命題論理の証明が全部チェックできます！
                </p>
              </div>

              <StlcStepperToy />

              {spotlight && <CodeSpotlight {...spotlight} />}

              {quizzesForChapter.map((q) => (
                <QuickQuizCard
                  key={q.id}
                  quiz={q}
                  isCleared={progress.completedQuizzes.includes(q.id)}
                  combo={progress.combo}
                  onPass={handleQuizPass}
                  onMistake={handleMistake}
                />
              ))}

              <div className="callout">
                <strong>🎮 実戦クエストの時間！</strong> 下のエディタの <code>?</code> を書き換えて、
                自分の手で最初の証明を <strong>Q.E.D.</strong> にしてみよう！（右側の InfoView がリアルタイムで答えの型を教えてくれるよ）
              </div>

              {questsForChapter.map((q) => (
                <ProofQuestCard
                  key={q.id}
                  quest={q}
                  isCleared={progress.completedQuests.includes(q.id)}
                  combo={progress.combo}
                  onClear={handleQuestClear}
                  onMistake={handleMistake}
                />
              ))}
            </div>
          )}

          {/* ================= CH 2: System F ================= */}
          {chapterId === 'ch2' && (
            <div>
              <div className="hero-banner">
                <div className="hero-eyebrow">🧬 STEP 2 — System F (ジェネリクス / 多相型)</div>
                <h1 className="hero-title">TypeScript の `&lt;T&gt;` の正体は「すべての型 T について (∀T)」だった！</h1>
                <p className="hero-lead">
                  Step 1 では <code>axiom A : Type</code> と毎回宣言していました。でもジェネリクスを導入すると、
                  <strong>「どんな型 A が来ても成り立つ」</strong>という普遍定理をたった1回で証明できます！
                </p>
              </div>

              <div className="card">
                <div className="card-header">
                  <div className="card-title">🔍 TypeScript と Zero を横に並べてみよう</div>
                </div>
                <div className="quest-split" style={{ marginTop: 0 }}>
                  <div>
                    <div style={{ fontSize: 12, color: '#38bdf8', fontWeight: 800, marginBottom: 6 }}>
                      見慣れた TypeScript
                    </div>
                    <pre className="code-block">{`// 型パラメータ <A> を受け取る関数
function poly_id<A>(x: A): A {
  return x;
}
poly_id<number>(42);`}</pre>
                  </div>
                  <div>
                    <div style={{ fontSize: 12, color: '#34d399', fontWeight: 800, marginBottom: 6 }}>
                      Zero (CoC / Lean と同じ！)
                    </div>
                    <pre className="code-block">{`// 「型 A」も普通の引数として受け取る！
theorem poly_id(A: Type, x: A) : A =
  x

eval poly_id(Nat, 42) // ==> 42`}</pre>
                  </div>
                </div>
              </div>

              {spotlight && <CodeSpotlight {...spotlight} />}

              {quizzesForChapter.map((q) => (
                <QuickQuizCard
                  key={q.id}
                  quiz={q}
                  isCleared={progress.completedQuizzes.includes(q.id)}
                  combo={progress.combo}
                  onPass={handleQuizPass}
                  onMistake={handleMistake}
                />
              ))}

              {questsForChapter.map((q) => (
                <ProofQuestCard
                  key={q.id}
                  quest={q}
                  isCleared={progress.completedQuests.includes(q.id)}
                  combo={progress.combo}
                  onClear={handleQuestClear}
                  onMistake={handleMistake}
                />
              ))}
            </div>
          )}

          {/* ================= CH 3: CoC ================= */}
          {chapterId === 'ch3' && (
            <div>
              <div className="hero-banner">
                <div className="hero-eyebrow">🌀 STEP 3 — CoC (Calculus of Constructions)</div>
                <h1 className="hero-title">最大のブレークスルー：型と値の壁をぶち壊せ！</h1>
                <p className="hero-lead">
                  ここが TypeScript を超えて <strong>Lean の世界へ突入する瞬間</strong> です！
                  「型」も「値」もまったく同じ1つの式 (<code>Expr</code>) に統一すると、なんと
                  <strong>「値に応じて戻り値の型が変わる関数 (依存型 / Π型)」</strong> と{' '}
                  <strong>「型の中でプログラムが計算される世界」</strong> がたった100行で手に入ります！
                </p>
              </div>

              <div className="card">
                <div className="card-header">
                  <div className="card-title">🚀 型システムの進化マップ (ラムダキューブ超訳)</div>
                </div>
                <div className="toy-grid">
                  <div className="toy-tile">
                    <span className="tag tag-cyan">Step 1: STLC</span>
                    <div style={{ fontWeight: 800, marginTop: 6 }}>値 → 値</div>
                    <div style={{ fontSize: 12, color: '#94a3b8' }}>普通の関数。命題論理だけ証明できる。</div>
                  </div>
                  <div className="toy-tile">
                    <span className="tag tag-violet">Step 2: System F</span>
                    <div style={{ fontWeight: 800, marginTop: 6 }}>型 → 値</div>
                    <div style={{ fontSize: 12, color: '#94a3b8' }}>ジェネリクス。TypeScript はほぼここまで！</div>
                  </div>
                  <div className="toy-tile active">
                    <span className="tag tag-amber">Step 3: CoC ★今ここ!</span>
                    <div style={{ fontWeight: 800, marginTop: 6 }}>値 → 型 (依存型!)</div>
                    <div style={{ fontSize: 12, color: '#e2e8f0' }}>
                      引数の<strong>値</strong>が戻り値の<strong>型</strong>を決める！型の中で計算が走る！
                    </div>
                  </div>
                  <div className="toy-tile">
                    <span className="tag tag-emerald">Step 4: CIC (= Lean)</span>
                    <div style={{ fontWeight: 800, marginTop: 6 }}>CoC + 帰納型</div>
                    <div style={{ fontSize: 12, color: '#94a3b8' }}><code>data</code> と数学的帰納法で現代数学すべてへ！</div>
                  </div>
                </div>
              </div>

              <BetaReductionToy />

              {spotlight && <CodeSpotlight {...spotlight} />}

              {quizzesForChapter.map((q) => (
                <QuickQuizCard
                  key={q.id}
                  quiz={q}
                  isCleared={progress.completedQuizzes.includes(q.id)}
                  combo={progress.combo}
                  onPass={handleQuizPass}
                  onMistake={handleMistake}
                />
              ))}

              {questsForChapter.map((q) => (
                <ProofQuestCard
                  key={q.id}
                  quest={q}
                  isCleared={progress.completedQuests.includes(q.id)}
                  combo={progress.combo}
                  onClear={handleQuestClear}
                  onMistake={handleMistake}
                />
              ))}
            </div>
          )}

          {/* ================= CH 4: CIC ================= */}
          {chapterId === 'ch4' && (
            <div>
              <div className="hero-banner">
                <div className="hero-eyebrow">🔁 STEP 4 — CIC (Calculus of Inductive Constructions)</div>
                <h1 className="hero-title">Lean 4 の心臓部完成！帰納型・等式・ドミノ倒し証明</h1>
                <p className="hero-lead">
                  Step 3 の CoC に「データの作り方 (<code>data</code>)」と「等しいことの証明書 (<code>Equal</code> &{' '}
                  <code>refl</code>)」と「ドミノ倒し (<code>induct</code>)」を合体させたら、
                  ついに <strong>Lean / Rocq (Coq) と同じ CIC 定理証明系</strong> が完成します！
                </p>
              </div>

              <div className="card">
                <div className="card-header">
                  <div className="card-title">✨ 「等しい (Equal)」って型システムの中でどう表現するの？</div>
                </div>
                <p style={{ marginTop: 0, fontSize: 14.5 }}>
                  「<code>x</code> と <code>y</code> が等しい」という命題を <code>Equal(型, x, y)</code> という<strong>依存型</strong>で表します！
                  そして証拠の作り方はたった1つだけ：
                </p>
                <div className="callout emerald">
                  <code style={{ fontSize: 15, fontWeight: 800 }}>refl(A, x) : Equal(A, x, x)</code>
                  <div style={{ marginTop: 6 }}>
                    「<strong>同じものは同じ！</strong>」というたった1つの公理。
                    でも Zero の型チェッカーは<strong>比較する前に計算 (正規化) を実行する</strong>ので、
                    <code>Equal(Nat, add(2, 2), 4)</code> は自動で <code>Equal(Nat, 4, 4)</code> になって <code>refl(Nat, 4)</code> 一発で通るんです！！
                  </div>
                </div>
              </div>

              <DominoInductionToy />

              {spotlight && <CodeSpotlight {...spotlight} />}

              {quizzesForChapter.map((q) => (
                <QuickQuizCard
                  key={q.id}
                  quiz={q}
                  isCleared={progress.completedQuizzes.includes(q.id)}
                  combo={progress.combo}
                  onPass={handleQuizPass}
                  onMistake={handleMistake}
                />
              ))}

              {questsForChapter.map((q) => (
                <ProofQuestCard
                  key={q.id}
                  quest={q}
                  isCleared={progress.completedQuests.includes(q.id)}
                  combo={progress.combo}
                  onClear={handleQuestClear}
                  onMistake={handleMistake}
                />
              ))}
            </div>
          )}

          {/* ================= CH 5: BOSS BATTLE ================= */}
          {chapterId === 'ch5' && (
            <div>
              <div className={`boss-arena ${bossDefeated ? 'defeated' : ''}`}>
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: 12 }}>
                  <div>
                    <div className="hero-eyebrow" style={{ background: bossDefeated ? 'rgba(16,185,129,0.2)' : 'rgba(251,113,133,0.2)', color: bossDefeated ? '#34d399' : '#fda4af' }}>
                      {bossDefeated ? '👑 VICTORY — BOSS DEFEATED!' : '👹 FINAL BOSS BATTLE'}
                    </div>
                    <h1 className="hero-title" style={{ marginBottom: 4 }}>
                      {bossDefeated ? (
                        <>自然数の交換法則「a + b = b + a」完全撃破！！</>
                      ) : (
                        <>BOSS: 自然数の交換法則 Lv.99 「a + b = b + a」</>
                      )}
                    </h1>
                    <p style={{ margin: 0, fontSize: 14, color: '#cbd5e1' }}>
                      {bossDefeated
                        ? 'おめでとう！！君は自分の TypeScript 製 CIC カーネルで、Lean の Natural Number Game の名物ボスを完全に機械証明した！'
                        : '全3フェーズの証明をクリアして BOSS の HP を 0 にせよ！すべての技 (induct / refl / cong / sym / trans) を総動員だ！'}
                    </p>
                  </div>
                  <div style={{ fontSize: 46 }}>
                    {bossDefeated ? <Trophy size={54} color="#facc15" /> : <Skull size={54} color="#fb7185" />}
                  </div>
                </div>

                <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: 13, fontWeight: 800, marginTop: 14 }}>
                  <span style={{ color: bossDefeated ? '#34d399' : '#fda4af' }}>
                    BOSS HP: {bossHp} / 300
                  </span>
                  <span style={{ color: '#fde047' }}>撃破フェーズ: {bossClearedCount} / 3</span>
                </div>
                <div className="boss-hp-outer">
                  <div className="boss-hp-inner" style={{ width: `${(bossHp / 300) * 100}%` }} />
                </div>
              </div>

              <div className="card">
                <div className="card-header">
                  <div className="card-title">⚔️ BOSS 戦に持ち込める3つの必殺技（すべて Zero 自身で証明済み！）</div>
                </div>
                <div className="toy-grid">
                  <div className="toy-tile">
                    <span className="tag tag-cyan">cong (合同性)</span>
                    <div style={{ fontFamily: 'var(--font-mono)', fontSize: 12, marginTop: 6, color: '#a5f3fc' }}>
                      x = y ⟹ succ(x) = succ(y)
                    </div>
                    <div style={{ fontSize: 12, color: '#94a3b8', marginTop: 4 }}>両辺に同じ関数をかぶせる！</div>
                  </div>
                  <div className="toy-tile">
                    <span className="tag tag-violet">sym (対称律)</span>
                    <div style={{ fontFamily: 'var(--font-mono)', fontSize: 12, marginTop: 6, color: '#e9d5ff' }}>
                      x = y ⟹ y = x
                    </div>
                    <div style={{ fontSize: 12, color: '#94a3b8', marginTop: 4 }}>イコールの左右をひっくり返す！</div>
                  </div>
                  <div className="toy-tile">
                    <span className="tag tag-amber">trans (推移律)</span>
                    <div style={{ fontFamily: 'var(--font-mono)', fontSize: 12, marginTop: 6, color: '#fde68a' }}>
                      x = y かつ y = z ⟹ x = z
                    </div>
                    <div style={{ fontSize: 12, color: '#94a3b8', marginTop: 4 }}>2つの等式をチェーン連結する！</div>
                  </div>
                </div>
              </div>

              {questsForChapter.map((q) => (
                <ProofQuestCard
                  key={q.id}
                  quest={q}
                  isCleared={progress.completedQuests.includes(q.id)}
                  combo={progress.combo}
                  onClear={handleQuestClear}
                  onMistake={handleMistake}
                />
              ))}
            </div>
          )}

          {/* ================= CH 6: PLAYGROUND ================= */}
          {chapterId === 'ch6' && <PlaygroundView onUnlockParadoxBadge={handleUnlockParadoxBadge} />}

          {/* チャプター前後ナビゲーション */}
          <div className="chapter-footer">
            {prevChapter ? (
              <button className="btn-secondary" onClick={() => handleNavigate(prevChapter.id)}>
                <ArrowLeft size={16} />
                <span>
                  戻る: {prevChapter.numLabel} {prevChapter.shortTitle}
                </span>
              </button>
            ) : (
              <div />
            )}

            {nextChapter && (
              <button className="btn-primary" onClick={() => handleNavigate(nextChapter.id)}>
                <span>
                  次へ進む: {nextChapter.numLabel} {nextChapter.shortTitle}
                </span>
                <ArrowRight size={16} />
              </button>
            )}
          </div>
        </main>
      </div>

      {/* 実績・バッジモーダル */}
      {showBadges && (
        <div className="modal-backdrop" onClick={() => setShowBadges(false)}>
          <div className="modal-card" onClick={(e) => e.stopPropagation()}>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
              <div className="card-title">
                <Award size={22} color="#fbbf24" />
                <span>獲得した実績 & バッジ ({progress.unlockedBadges.length}/{ACHIEVEMENTS.length})</span>
              </div>
              <button className="icon-btn" onClick={() => setShowBadges(false)}>
                <X size={16} />
              </button>
            </div>

            <div className="badge-grid">
              {ACHIEVEMENTS.map((a) => {
                const unlocked = progress.unlockedBadges.includes(a.id);
                return (
                  <div key={a.id} className={`badge-item ${unlocked ? 'unlocked' : ''}`}>
                    <div style={{ fontSize: 28 }}>{a.icon}</div>
                    <div>
                      <div style={{ fontWeight: 800, fontSize: 13.5, display: 'flex', alignItems: 'center', gap: 5 }}>
                        <span>{a.title}</span>
                        {unlocked && <CheckCircle2 size={14} color="#10b981" />}
                      </div>
                      <div style={{ fontSize: 12, color: '#94a3b8', marginTop: 2 }}>{a.desc}</div>
                    </div>
                  </div>
                );
              })}
            </div>

            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginTop: 22, paddingTop: 14, borderTop: '1px solid var(--border-subtle)' }}>
              <span style={{ fontSize: 12, color: '#94a3b8' }}>進捗はブラウザの localStorage に自動保存されます</span>
              <button
                className="btn-secondary"
                onClick={() => {
                  if (window.confirm('XP・クリア履歴をすべてリセットして最初から遊び直しますか？')) {
                    setProgress(INITIAL_PROGRESS);
                    setShowBadges(false);
                  }
                }}
              >
                <RotateCcw size={13} /> 進捗をリセット
              </button>
            </div>
          </div>
        </div>
      )}

      {/* フローティング XP / Level Up / バッジ通知 */}
      <div className="toast-stack">
        {toasts.map((t) => (
          <div key={t.id} className={`toast-item ${t.kind}`}>
            <Sparkles size={16} />
            <span>{t.text}</span>
          </div>
        ))}
      </div>
    </div>
  );
}
