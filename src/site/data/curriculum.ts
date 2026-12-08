export interface QuizDef {
  id: string;
  question: string;
  codePreview?: string;
  options: string[];
  correctIndex: number;
  xp: number;
  explanation: string;
}

export interface ProofQuestDef {
  id: string;
  chapterId: string;
  title: string;
  subtitle: string;
  xp: number;
  /** クリアに必要な定理名（チェック対象） */
  requiredTheorems: string[];
  /** エディタの初期コード（`?` ホール入りなので即 InfoView にゴールが出る！） */
  starterCode: string;
  /** 1クリック入力用スニペットチップ */
  chips: Array<{ label: string; insert: string }>;
  hints: [string, string];
  solution: string;
  badgeOnClear?: string;
  isBossPhase?: number; // 1 | 2 | 3
}

export interface CodeAnnotation {
  title: string;
  lines: string;
  body: string;
}

export interface ChapterMeta {
  id: string;
  numLabel: string;
  emoji: string;
  title: string;
  shortTitle: string;
  isBoss?: boolean;
  isPlayground?: boolean;
}

export const CHAPTERS: ChapterMeta[] = [
  {
    id: 'ch0',
    numLabel: 'CH 0',
    emoji: '⚡',
    title: 'ようこそ！型チェック ＝ 定理証明だった件',
    shortTitle: '型 = 定理 (超入門)',
  },
  {
    id: 'ch1',
    numLabel: 'STEP 1',
    emoji: '🧩',
    title: '単純型システム (STLC) を60行で作る',
    shortTitle: 'STLC (命題論理)',
  },
  {
    id: 'ch2',
    numLabel: 'STEP 2',
    emoji: '🧬',
    title: 'ジェネリクス <T> の正体は「すべての○○について」',
    shortTitle: 'System F (ジェネリクス)',
  },
  {
    id: 'ch3',
    numLabel: 'STEP 3',
    emoji: '🌀',
    title: '型と値の壁をぶち壊せ！依存型 (CoC)',
    shortTitle: 'CoC (依存型)',
  },
  {
    id: 'ch4',
    numLabel: 'STEP 4',
    emoji: '🔁',
    title: '帰納型とドミノ倒し証明 (CIC = Lean の心臓部)',
    shortTitle: 'CIC (帰納型と等式)',
  },
  {
    id: 'ch5',
    numLabel: 'BOSS',
    emoji: '👹',
    title: 'BOSS戦: 「a + b = b + a」をゼロから完全証明せよ！',
    shortTitle: 'BOSS: a + b = b + a',
    isBoss: true,
  },
  {
    id: 'ch6',
    numLabel: 'DOJO',
    emoji: '🛠️',
    title: '自由研究道場 (Playground) & TS 実装の歩き方',
    shortTitle: 'Playground & 設計図',
    isPlayground: true,
  },
];

export const QUIZZES: Record<string, QuizDef[]> = {
  ch0: [
    {
      id: 'quiz_ch0_1',
      question: 'TypeScript で `const f = (x: A): B => ...` がコンパイルを通った！これって論理の世界では何をしたことになる？',
      options: [
        '「A ならば B (A → B)」という定理を証明した！',
        'A と B が同じ値であることを実行時にテストした',
        'A が存在しないことを祈った',
      ],
      correctIndex: 0,
      xp: 50,
      explanation:
        '大正解！！「A の証拠をもらったら、必ず B の証拠を返せる関数」を作れたら、それは「A ならば B」の完璧な証明そのもの！これがカリー＝ハワード同型対応です。',
    },
    {
      id: 'quiz_ch0_2',
      question: 'TypeScript の `never` 型（どんな値も絶対に作れない型）は、論理学では何に対応する？',
      options: [
        '「真 (True)」— いつでも成り立つ',
        '「矛盾 / 偽 (False)」— 絶対に証明できない命題',
        '「たぶん成り立つ (Maybe)」',
      ],
      correctIndex: 1,
      xp: 50,
      explanation:
        'ビンゴ！値が1つも存在しない型 = 証拠を1つも作れない命題 = 「False（矛盾）」です！だから `any` や `as never` は定理証明の世界では「数学を破壊する禁術」になります。',
    },
  ],
  ch1: [
    {
      id: 'quiz_ch1_1',
      question: 'Step 1 の型チェッカー (`step1-types.ts`) で「関数呼び出し `f(arg)`」をチェックするコードは、論理学の何のルールと同じ？',
      options: [
        '三段論法（モーダスポネンス: A→B と A から B を導く）',
        '背理法（仮定を否定して矛盾を出す）',
        '数学的帰納法（0 と k+1 を証明する）',
      ],
      correctIndex: 0,
      xp: 60,
      explanation:
        'その通り！`f: A -> B` に `arg: A` を渡して `B` を得るのは、論理学で一番有名な推論規則「モーダスポネンス」そのもの。普段コードで関数を呼ぶたびに実は論理推論してたんです！',
    },
  ],
  ch2: [
    {
      id: 'quiz_ch2_1',
      question: 'TypeScript のジェネリクス `<T>(x: T) => x` を Zero / CoC の言葉で書くとどれ？',
      options: [
        '(T: Type) -> T -> T  （すべての型 T について、T ならば T）',
        'T -> Type -> T  （値から型を作る）',
        'any -> any  （型チェックを諦める）',
      ],
      correctIndex: 0,
      xp: 60,
      explanation:
        '完璧！ジェネリクス `<T>` の正体は「型を引数として受け取る関数」であり、論理では「すべての T について (∀T)」そのものです！',
    },
  ],
  ch3: [
    {
      id: 'quiz_ch3_1',
      question: 'なぜ CoC では `Type : Type`（Type 自身の型が Type）を禁止して `Type 0 : Type 1 : Type 2` と階層を作るの？',
      options: [
        'ブラウザのメモリを節約するため',
        'ラッセルのパラドックス（ジラールのパラドックス）で矛盾 `False` が証明できてしまうから！',
        '数字がついていたほうがカッコいいから',
      ],
      correctIndex: 1,
      xp: 80,
      explanation:
        '大正解！「すべての集合を含む集合」が矛盾を生むのと同じで、`Type : Type` を許すと無限ループから `False` を証明できてしまいます。Zero のカーネルも宇宙階層でこれをガッチリ防いでいます！',
    },
  ],
  ch4: [
    {
      id: 'quiz_ch4_1',
      question: '`add(0, n) = n` は `refl` 一発で証明できるのに、`add(n, 0) = n` が `refl` だけだとエラーになる理由は？',
      options: [
        'Zero の計算エンジンにバグがあるから',
        '`add` が左の引数で場合分けする定義だから。左が `0` なら即計算できるけど、左が未知の変数 `n` だと止まってしまう！',
        '0 は右側には置けないルールだから',
      ],
      correctIndex: 1,
      xp: 90,
      explanation:
        '神理解！！`add(0, n)` は定義に従って一瞬で `n` に簡約されます。でも `add(n, 0)` は `n` が `zero` か `succ(k)` かわからないので計算が止まります。そこで「ドミノ倒し（帰納法 `induct n`）」の出番なのです！',
    },
  ],
};

export const PROOF_QUESTS: ProofQuestDef[] = [
  // ---------- CH 1: STLC ----------
  {
    id: 'q1_id',
    chapterId: 'ch1',
    title: 'Quest 1-1: 人生初の定理証明「A ならば A」',
    subtitle: '前提として `x: A` を受け取っています。`?` を消して `A` の証拠を返せば Q.E.D.！',
    xp: 80,
    requiredTheorems: ['id_proof'],
    starterCode: `axiom A : Type

// 目標: A を受け取ったら A を返す（＝「A ならば A」の証明！）
theorem id_proof(x: A) : A =
  ?goal`,
    chips: [{ label: 'x', insert: 'x' }],
    hints: [
      '右側の InfoView を見てみよう！手元に `x : A` があり、求められているゴールも `A` です。',
      '`?goal` をそのまま `x` に書き換えるだけで証明完了！',
    ],
    solution: `axiom A : Type

theorem id_proof(x: A) : A =
  x`,
    badgeOnClear: 'first_qed',
  },
  {
    id: 'q1_const',
    chapterId: 'ch1',
    title: 'Quest 1-2: 余計な前提は無視して OK「A -> B -> A」',
    subtitle: '2つの前提 `x: A` と `y: B` をもらったら、`A` を証明しよう。',
    xp: 80,
    requiredTheorems: ['const_proof'],
    starterCode: `axiom A : Type
axiom B : Type

// 目標: A と B があれば、A が成り立つ！
theorem const_proof(x: A, y: B) : A =
  ?`,
    chips: [
      { label: 'x', insert: 'x' },
      { label: 'y', insert: 'y' },
    ],
    hints: [
      '欲しいのは `A` の証拠。`y` の型は `B` なので渡すと怒られます！',
      '`?` を `x` に置き換えよう！（あえて `y` を入れて型エラーも体験してみてね）',
    ],
    solution: `axiom A : Type
axiom B : Type

theorem const_proof(x: A, y: B) : A =
  x`,
  },
  {
    id: 'q1_chain',
    chapterId: 'ch1',
    title: 'Quest 1-3: 三段論法＝関数合成！',
    subtitle: '「A なら B (`f`)」と「B なら C (`g`)」と「A (`x`)」から、C を導き出せ！',
    xp: 110,
    requiredTheorems: ['syllogism'],
    starterCode: `axiom A : Type
axiom B : Type
axiom C : Type

// 「人間(A)なら死ぬ(B)」「死ぬ(B)なら有限(C)」「ソクラテス(x: A)」=> C！
theorem syllogism(f: A -> B, g: B -> C, x: A) : C =
  ?`,
    chips: [
      { label: 'f(x)', insert: 'f(x)' },
      { label: 'g(?mid)', insert: 'g(?mid)' },
      { label: 'g(f(x))', insert: 'g(f(x))' },
    ],
    hints: [
      'まず `f(x)` で `B` の証拠を作れます。それをさらに `g(...)` に渡すと…？',
      '`g(f(x))` と書けば、A → B → C の連鎖が完成！',
    ],
    solution: `axiom A : Type
axiom B : Type
axiom C : Type

theorem syllogism(f: A -> B, g: B -> C, x: A) : C =
  g(f(x))`,
  },

  // ---------- CH 2: System F ----------
  {
    id: 'q2_poly_id',
    chapterId: 'ch2',
    title: 'Quest 2-1: すべての型 A について「A -> A」',
    subtitle: '今度は `axiom A` を使わない！どんな型 `A` が来ても通用するジェネリック証明だ！',
    xp: 100,
    requiredTheorems: ['poly_id'],
    starterCode: `// TypeScript の <A>(x: A) => x と完全に同じ！
theorem poly_id(A: Type, x: A) : A =
  ?`,
    chips: [{ label: 'x', insert: 'x' }],
    hints: [
      '型 `A` も普通の引数と同じように受け取っているだけです！',
      '答えは超シンプルに `x`！',
    ],
    solution: `theorem poly_id(A: Type, x: A) : A =
  x`,
  },
  {
    id: 'q2_flip',
    chapterId: 'ch2',
    title: 'Quest 2-2: 引数入れ替え定理 (flip)',
    subtitle: '`f : A -> B -> C` と `b : B` と `a : A` を組み合わせて `C` を作れ！',
    xp: 120,
    requiredTheorems: ['flip'],
    starterCode: `// (A -> B -> C) があれば、B と A を逆順で渡しても C を証明できる！
theorem flip(A: Type, B: Type, C: Type, f: A -> B -> C, b: B, a: A) : C =
  ?`,
    chips: [
      { label: 'f(a, b)', insert: 'f(a, b)' },
      { label: 'f(?, ?)', insert: 'f(?, ?)' },
    ],
    hints: [
      '`f` は最初に `A`、次に `B` を受け取ると `C` を返します。',
      '手元に `a : A` と `b : B` があるので、`f(a, b)` を呼び出すだけ！',
    ],
    solution: `theorem flip(A: Type, B: Type, C: Type, f: A -> B -> C, b: B, a: A) : C =
  f(a, b)`,
  },

  // ---------- CH 3: CoC (Dependent Types) ----------
  {
    id: 'q3_type_fn',
    chapterId: 'ch3',
    title: 'Quest 3-1: TypeScript には書けない「依存関数」を書け！',
    subtitle: '`b` が `true` なら数値 (`Nat`)、`false` なら真偽値 (`Bool`) を返す関数を完成させよう！',
    xp: 140,
    requiredTheorems: ['magic_val'],
    starterCode: `// 値 b に応じて「別の型」を返す型レベル関数！
def NatOrBool(b: Bool) : Type =
  match b {
    case true => Nat
    case false => Bool
  }

// 戻り値の型が引数 b に依存している！それぞれのケースに合う値を入れよう
theorem magic_val(b: Bool) : NatOrBool(b) =
  induct b {
    case true => ?when_true
    case false => ?when_false
  }`,
    chips: [
      { label: '42', insert: '42' },
      { label: 'false', insert: 'false' },
      { label: 'true', insert: 'true' },
    ],
    hints: [
      'InfoView を見ると、`?when_true` のゴールは `Nat`、`?when_false` のゴールは `Bool` に自動計算されているはず！',
      '`?when_true` に好きな自然数（例: `42`）、`?when_false` に `true` か `false` を入れよう！',
    ],
    solution: `def NatOrBool(b: Bool) : Type =
  match b {
    case true => Nat
    case false => Bool
  }

theorem magic_val(b: Bool) : NatOrBool(b) =
  induct b {
    case true => 42
    case false => false
  }`,
    badgeOnClear: 'dependent_hacker',
  },
  {
    id: 'q3_and_comm',
    chapterId: 'ch3',
    title: 'Quest 3-2: 「A かつ B」ならば「B かつ A」',
    subtitle: '`And(A, B)` はタプル `pair(A, B, a, b)`！中身をバラして逆順に組み直そう！',
    xp: 120,
    requiredTheorems: ['and_comm'],
    starterCode: `// ヒント: pair は pair(左の型, 右の型, 左の値, 右の値) の4引数をとるよ！
theorem and_comm(A: Type, B: Type, p: And(A, B)) : And(B, A) =
  match p {
    case pair(a, b) => ?swap
  }`,
    chips: [{ label: 'pair(B, A, b, a)', insert: 'pair(B, A, b, a)' }],
    hints: [
      'ゴールは `And(B, A)`。コンストラクタは `pair(B, A, 左の値, 右の値)` です。',
      '`?swap` を `pair(B, A, b, a)` に書き換えよう！',
    ],
    solution: `theorem and_comm(A: Type, B: Type, p: And(A, B)) : And(B, A) =
  match p {
    case pair(a, b) => pair(B, A, b, a)
  }`,
  },
  {
    id: 'q3_ex_falso',
    chapterId: 'ch3',
    title: 'Quest 3-3: 爆発律「矛盾 (False) からは何でも証明できる！」',
    subtitle: '`False` はコンストラクタが0個の型。場合分けすると…なんと書くべきケースが0個！？',
    xp: 110,
    requiredTheorems: ['ex_falso'],
    starterCode: `// False (= TypeScript の never) を受け取ったら、どんな命題 A でも証明できる！
theorem ex_falso(A: Type, boom: False) : A =
  ?`,
    chips: [{ label: 'match boom {}', insert: 'match boom {}' }],
    hints: [
      '`boom` を `match boom { ... }` で場合分けしてみよう！でも `False` にはケースが1個もありません。',
      '`match boom {}` で全0ケースを網羅したことになり Q.E.D.！！',
    ],
    solution: `theorem ex_falso(A: Type, boom: False) : A =
  match boom {}`,
  },

  // ---------- CH 4: CIC (Inductive + Equality) ----------
  {
    id: 'q4_calc',
    chapterId: 'ch4',
    title: 'Quest 4-1: 計算こそ証明！「2 + 2 = 4」を1語で証明せよ',
    subtitle: 'Zero の型チェッカーは型の中の `add(2, 2)` を自動で `4` に計算する！',
    xp: 100,
    requiredTheorems: ['two_plus_two'],
    starterCode: `// refl(型, 値) は「x と x は等しい！」という反射律の証明書
theorem two_plus_two : Equal(Nat, add(2, 2), 4) =
  ?`,
    chips: [{ label: 'refl(Nat, 4)', insert: 'refl(Nat, 4)' }],
    hints: [
      '`add(2, 2)` は計算すると `4` になるので、ゴールは `Equal(Nat, 4, 4)` と同じです！',
      '`refl(Nat, 4)` で一撃 Q.E.D.！（試しに `refl(Nat, 5)` にして怒られてみよう）',
    ],
    solution: `theorem two_plus_two : Equal(Nat, add(2, 2), 4) =
  refl(Nat, 4)`,
  },
  {
    id: 'q4_not_not',
    chapterId: 'ch4',
    title: 'Quest 4-2: 二重否定の除去「すべての Bool b で not(not(b)) = b」',
    subtitle: '`b` は未知の変数なので `refl` だけでは通らない！`induct b` で全2通りを撃破せよ！',
    xp: 140,
    requiredTheorems: ['not_not_all'],
    starterCode: `theorem not_not_all(b: Bool) : Equal(Bool, not(not(b)), b) =
  induct b {
    case true => ?case_t
    case false => ?case_f
  }`,
    chips: [
      { label: 'refl(Bool, true)', insert: 'refl(Bool, true)' },
      { label: 'refl(Bool, false)', insert: 'refl(Bool, false)' },
    ],
    hints: [
      '`case true` では `not(not(true))` が自動で `true` に計算されるので `Equal(Bool, true, true)` を証明するだけ！',
      '`?case_t` に `refl(Bool, true)`、`?case_f` に `refl(Bool, false)` を入れよう！',
    ],
    solution: `theorem not_not_all(b: Bool) : Equal(Bool, not(not(b)), b) =
  induct b {
    case true => refl(Bool, true)
    case false => refl(Bool, false)
  }`,
  },

  // ---------- CH 5: BOSS BATTLE (a + b = b + a) ----------
  {
    id: 'boss_p1',
    chapterId: 'ch5',
    isBossPhase: 1,
    title: 'PHASE 1: 右からのゼロ「n + 0 = n」',
    subtitle: 'ドミノ倒し (`induct n`) と `cong`（両辺に `succ` をかぶせる技）で第1関門を突破せよ！',
    xp: 180,
    requiredTheorems: ['add_zero_right'],
    starterCode: `// cong(Nat, Nat, succ, 左, 右, 証拠) は「左 = 右」から「succ(左) = succ(右)」を作る！
theorem add_zero_right(n: Nat) : Equal(Nat, add(n, 0), n) =
  induct n {
    case zero => ?base
    case succ(k, ih) => ?step
  }`,
    chips: [
      { label: 'refl(Nat, 0)', insert: 'refl(Nat, 0)' },
      { label: 'cong(Nat, Nat, succ, add(k, 0), k, ih)', insert: 'cong(Nat, Nat, succ, add(k, 0), k, ih)' },
    ],
    hints: [
      'InfoView を見よう！`?base` のゴールは `Equal(Nat, 0, 0)`、`?step` は `Equal(Nat, succ(add(k, 0)), succ(k))` で手元に `ih : Equal(Nat, add(k, 0), k)` があるよ！',
      '`?base` は `refl(Nat, 0)`、`?step` は `cong(Nat, Nat, succ, add(k, 0), k, ih)` だ！',
    ],
    solution: `theorem add_zero_right(n: Nat) : Equal(Nat, add(n, 0), n) =
  induct n {
    case zero => refl(Nat, 0)
    case succ(k, ih) => cong(Nat, Nat, succ, add(k, 0), k, ih)
  }`,
    badgeOnClear: 'domino_master',
  },
  {
    id: 'boss_p2',
    chapterId: 'ch5',
    isBossPhase: 2,
    title: 'PHASE 2: 右の +1 を外に出す「a + succ(b) = succ(a + b)」',
    subtitle: '`a` について帰納法を回せば、Phase 1 とそっくりな形で撃破できるぞ！',
    xp: 200,
    requiredTheorems: ['add_succ_right'],
    starterCode: `theorem add_succ_right(a: Nat, b: Nat) : Equal(Nat, add(a, succ(b)), succ(add(a, b))) =
  induct a {
    case zero => ?base
    case succ(k, ih) => ?step
  }`,
    chips: [
      { label: 'refl(Nat, succ(b))', insert: 'refl(Nat, succ(b))' },
      {
        label: 'cong(Nat, Nat, succ, add(k, succ(b)), succ(add(k, b)), ih)',
        insert: 'cong(Nat, Nat, succ, add(k, succ(b)), succ(add(k, b)), ih)',
      },
    ],
    hints: [
      '`case zero`: `add(0, succ(b))` も `succ(add(0, b))` も計算すると両方 `succ(b)`！なので `refl(Nat, succ(b))`！',
      '`case succ(k, ih)`: 手元の `ih` の両辺に `succ` をかぶせるだけ！`cong(Nat, Nat, succ, add(k, succ(b)), succ(add(k, b)), ih)`',
    ],
    solution: `theorem add_succ_right(a: Nat, b: Nat) : Equal(Nat, add(a, succ(b)), succ(add(a, b))) =
  induct a {
    case zero => refl(Nat, succ(b))
    case succ(k, ih) =>
      cong(Nat, Nat, succ, add(k, succ(b)), succ(add(k, b)), ih)
  }`,
  },
  {
    id: 'boss_p3',
    chapterId: 'ch5',
    isBossPhase: 3,
    title: 'FINAL PHASE: 交換法則「a + b = b + a」完全撃破！',
    subtitle: 'Phase 1 (`add_zero_right`) と Phase 2 (`add_succ_right`)、そして `sym`（逆転）と `trans`（連結）の総力戦だ！',
    xp: 350,
    requiredTheorems: ['add_comm'],
    starterCode: `// Phase 1 & 2 で証明済みの補題を装備！
theorem add_zero_right(n: Nat) : Equal(Nat, add(n, 0), n) =
  induct n {
    case zero => refl(Nat, 0)
    case succ(k, ih) => cong(Nat, Nat, succ, add(k, 0), k, ih)
  }

theorem add_succ_right(a: Nat, b: Nat) : Equal(Nat, add(a, succ(b)), succ(add(a, b))) =
  induct a {
    case zero => refl(Nat, succ(b))
    case succ(k, ih) => cong(Nat, Nat, succ, add(k, succ(b)), succ(add(k, b)), ih)
  }

// ★ 決戦！ a + b = b + a を証明して BOSS を倒せ！
theorem add_comm(a: Nat, b: Nat) : Equal(Nat, add(a, b), add(b, a)) =
  induct a {
    case zero =>
      // ゴール: b = add(b, 0)  ← add_zero_right(b) を sym でひっくり返そう！
      ?boss_base
    case succ(k, ih) =>
      // ステップ1: succ(add(k, b)) = succ(add(b, k))
      let step1 = cong(Nat, Nat, succ, add(k, b), add(b, k), ih);
      // ステップ2: succ(add(b, k)) = add(b, succ(k))
      let step2 = sym(Nat, add(b, succ(k)), succ(add(b, k)), add_succ_right(b, k));
      // 仕上げ: trans(Nat, 始点, 中継点, 終点, step1, step2) で繋ごう！
      ?boss_step
  }`,
    chips: [
      { label: 'sym(Nat, add(b, 0), b, add_zero_right(b))', insert: 'sym(Nat, add(b, 0), b, add_zero_right(b))' },
      {
        label: 'trans(Nat, succ(add(k, b)), succ(add(b, k)), add(b, succ(k)), step1, step2)',
        insert: 'trans(Nat, succ(add(k, b)), succ(add(b, k)), add(b, succ(k)), step1, step2)',
      },
    ],
    hints: [
      '`?boss_base` は `add_zero_right(b)` が `add(b, 0) = b` を与えるので、`sym(Nat, add(b, 0), b, add_zero_right(b))` で左右をひっくり返せます！',
      '`?boss_step` は `trans(Nat, succ(add(k, b)), succ(add(b, k)), add(b, succ(k)), step1, step2)` で `step1` と `step2` を連結すればトドメだ！！',
    ],
    solution: `theorem add_zero_right(n: Nat) : Equal(Nat, add(n, 0), n) =
  induct n {
    case zero => refl(Nat, 0)
    case succ(k, ih) => cong(Nat, Nat, succ, add(k, 0), k, ih)
  }

theorem add_succ_right(a: Nat, b: Nat) : Equal(Nat, add(a, succ(b)), succ(add(a, b))) =
  induct a {
    case zero => refl(Nat, succ(b))
    case succ(k, ih) => cong(Nat, Nat, succ, add(k, succ(b)), succ(add(k, b)), ih)
  }

theorem add_comm(a: Nat, b: Nat) : Equal(Nat, add(a, b), add(b, a)) =
  induct a {
    case zero =>
      sym(Nat, add(b, 0), b, add_zero_right(b))
    case succ(k, ih) =>
      let step1 = cong(Nat, Nat, succ, add(k, b), add(b, k), ih);
      let step2 = sym(Nat, add(b, succ(k)), succ(add(b, k)), add_succ_right(b, k));
      trans(Nat, succ(add(k, b)), succ(add(b, k)), add(b, succ(k)), step1, step2)
  }`,
    badgeOnClear: 'boss_slayer',
  },
];

// ---------- Step 1..4 の TypeScript 実装スポットライト ----------

export const STEP_CODE_SPOTLIGHTS: Record<
  string,
  { filePath: string; title: string; summary: string; code: string; annotations: CodeAnnotation[] }
> = {
  ch1: {
    filePath: 'src/prover/steps/step1-types.ts',
    title: 'たった30行！STLC の証明チェッカー本体',
    summary: '「変数・関数・呼び出し」の3ケースを switch するだけで、命題論理の定理証明チェッカーが動く！',
    code: `export function inferSimpleType(expr: SimpleExpr, env: SimpleEnv): SimpleType {
  switch (expr.kind) {
    // ルール1 (前提を使う): 変数リスト env から型を取り出す
    case 'Var': {
      const found = env.get(expr.name);
      if (!found) throw new Error(\`未定義の変数 "\${expr.name}"\`);
      return found;
    }

    // ルール2 (仮定して証明): 引数 x: A を env に足して body を検査 → A -> B !
    case 'Fn': {
      const nextEnv = new Map(env);
      nextEnv.set(expr.param, expr.paramType);
      const returnType = inferSimpleType(expr.body, nextEnv);
      return { kind: 'Arrow', from: expr.paramType, to: returnType };
    }

    // ルール3 (三段論法!): f: A -> B に arg: A を渡したら B を得る！
    case 'App': {
      const fnType = inferSimpleType(expr.fn, env);
      if (fnType.kind !== 'Arrow') throw new Error('関数じゃないよ！');
      const argType = inferSimpleType(expr.arg, env);
      if (!isSameSimpleType(fnType.from, argType)) throw new Error('型が合わない！');
      return fnType.to;
    }
  }
}`,
    annotations: [
      {
        title: 'env = いま手元にある「仮定」のメモ帳',
        lines: 'case Var',
        body: '数学の「A を仮定する」は、コードでは `env.set("x", A)` と1行書くだけ！',
      },
      {
        title: '関数 = 「もし〜ならば」の証明マシン',
        lines: 'case Fn',
        body: '引数 `x: A` を仮定して `body` が `B` 型になれば、自動で `A -> B` が証明されたことになる！',
      },
      {
        title: '関数呼び出し = モーダスポネンス',
        lines: 'case App',
        body: '引数の型が一致しなければ即エラー。つまり「ズルい論理の飛躍」をコンパイラが100%防ぐ！',
      },
    ],
  },
  ch2: {
    filePath: 'src/prover/steps/step2-polymorphism.ts',
    title: 'Step 1 にたった2ケース足すだけ！ジェネリクス (System F)',
    summary: '型を受け取る `TypeFn` と、型を渡す `TypeApp` を足すだけで ∀（全称量化）が実装できる！',
    code: `// ★ 新ルール1: <T> => body は「すべての型 T について typeof(body)」(∀T. ...)
case 'TypeFn': {
  const nextTypeVars = new Set(env.typeVars);
  nextTypeVars.add(expr.typeParam);
  const bodyType = inferPolyType(expr.body, { vars: env.vars, typeVars: nextTypeVars });
  return { kind: 'ForAll', param: expr.typeParam, body: bodyType };
}

// ★ 新ルール2: poly_id<Nat> は、∀T. (T -> T) の T に Nat を代入 → Nat -> Nat !
case 'TypeApp': {
  const polyType = inferPolyType(expr.expr, env);
  if (polyType.kind !== 'ForAll') throw new Error('ジェネリクスじゃないよ！');
  return substPolyType(polyType.body, polyType.param, expr.typeArg);
}`,
    annotations: [
      {
        title: 'TypeScript の `<T>` と同じ仕組み！',
        lines: 'case TypeFn / TypeApp',
        body: '型を「代入 (`substPolyType`)」するだけで、1回の証明が無限の型すべてに適用できるようになる！',
      },
      {
        title: 'でもまだ「式 AST」と「型 AST」が別々…',
        lines: 'Next Step!',
        body: 'Fn と TypeFn がそっくりなのに2回書いていますよね？次の Step 3 (CoC) でこの壁をぶち壊します！',
      },
    ],
  },
  ch3: {
    filePath: 'src/prover/steps/step3-dependent.ts',
    title: '衝撃の統合！CoC はたった5ノードの AST で全部表現できる',
    summary: '型も値も全部 `CocExpr` に統一！`App` の最後の1行が「依存型の魔法」の正体です。',
    code: `export type CocExpr =
  | { kind: 'Type'; level: number }                              // Type 0 : Type 1 ...
  | { kind: 'Var';  name: string }                               // 変数
  | { kind: 'Fn';   param: string; paramType: CocExpr; body: CocExpr }       // 関数
  | { kind: 'Pi';   param: string; paramType: CocExpr; returnType: CocExpr } // (x: A) -> B(x)
  | { kind: 'App';  fn: CocExpr;   arg: CocExpr };               // 呼び出し

// ★ 依存型の心臓部：関数呼び出し f(arg) の型推論！
case 'App': {
  const fnType = normalizeCoc(inferCocType(expr.fn, env), env);
  if (fnType.kind !== 'Pi') throw new Error('関数じゃないよ！');
  const argType = inferCocType(expr.arg, env);

  // 型同士を計算しきってから (normalize) 比較する！
  if (!isEqualCoc(fnType.paramType, argType, env)) throw new Error('型が不一致！');

  // ★ ここが宇宙で一番美しい1行：戻り値の型に「実際の引数の値 arg」を代入！
  return substCoc(fnType.returnType, fnType.param, expr.arg);
}`,
    annotations: [
      {
        title: 'Fn と TypeFn が1つに消滅した！',
        lines: 'CocExpr',
        body: '`A: Type` を普通の引数として受け取れるので、ジェネリクス専用の構文すら不要になった！',
      },
      {
        title: '戻り値の型に「値 arg」を代入する1行',
        lines: 'substCoc(fnType.returnType, fnType.param, expr.arg)',
        body: 'たとえば `magic_val : (b: Bool) -> NatOrBool(b)` に `true` を渡すと、戻り値の型が `NatOrBool(true)` → 計算されて `Nat` になる！',
      },
    ],
  },
  ch4: {
    filePath: 'src/prover/steps/step4-inductive.ts',
    title: 'Lean の心臓部 CIC: 帰納法 (Nat.ind) の計算ルール (ι簡約)',
    summary: '無限ループを100%防ぎつつ、足し算も数学的帰納法も同時に動かす「Eliminator」の実装！',
    code: `// ★ Nat.ind の計算ルール (ι-reduction):
//   Nat.ind(Goal, base, step, zero)    ==>  base
//   Nat.ind(Goal, base, step, succ(k)) ==>  step(k, Nat.ind(Goal, base, step, k))
if (head.name === 'Nat.ind' && args.length >= 4) {
  const [goal, base, step, target] = args;

  if (target.name === 'zero') {
    return normalizeCic(base, env); // 0番目のドミノ！
  }
  if (isSucc(target)) {
    const k = target.arg;
    const recCall = CApp(NatInd, goal, base, step, k); // 必ず k < succ(k) で小さくなる！
    return normalizeCic(CApp(step, k, recCall), env);  // 次のドミノへ連鎖！
  }
}`,
    annotations: [
      {
        title: 'なぜ `while(true)` じゃダメなの？',
        lines: 'recCall on k',
        body: 'もし無限ループが書けると `function fake(): False { return fake(); }` で矛盾が証明できてしまいます。`Nat.ind` は必ず小さい `k` しか呼ばないので**絶対に停止する**！',
      },
      {
        title: '同じ `Nat.ind` が「足し算」にも「帰納法証明」にもなる！',
        lines: 'Goal: Nat -> Type',
        body: '`Goal` に `Nat` を渡せば普通の再帰関数 (`add`) に、`Equal(Nat, add(x, 0), x)` を渡せば数学的帰納法の証明になる！鳥肌モノの統一美！',
      },
    ],
  },
};

// ---------- Playground (Ch 6) プリセット ----------

export interface PlaygroundPreset {
  id: string;
  title: string;
  tag: string;
  desc: string;
  code: string;
  isParadoxChallenge?: boolean;
}

export const PLAYGROUND_PRESETS: PlaygroundPreset[] = [
  {
    id: 'add_comm',
    title: '👑 足し算の交換法則 (a + b = b + a)',
    tag: 'CIC 帰納法',
    desc: '自然数の交換法則と結合法則をゼロから完全証明！',
    code: `theorem add_zero_right(n: Nat) : Equal(Nat, add(n, 0), n) =
  induct n {
    case zero => refl(Nat, 0)
    case succ(k, ih) => cong(Nat, Nat, succ, add(k, 0), k, ih)
  }

theorem add_succ_right(a: Nat, b: Nat) : Equal(Nat, add(a, succ(b)), succ(add(a, b))) =
  induct a {
    case zero => refl(Nat, succ(b))
    case succ(k, ih) => cong(Nat, Nat, succ, add(k, succ(b)), succ(add(k, b)), ih)
  }

theorem add_comm(a: Nat, b: Nat) : Equal(Nat, add(a, b), add(b, a)) =
  induct a {
    case zero => sym(Nat, add(b, 0), b, add_zero_right(b))
    case succ(k, ih) =>
      trans(
        Nat,
        succ(add(k, b)),
        succ(add(b, k)),
        add(b, succ(k)),
        cong(Nat, Nat, succ, add(k, b), add(b, k), ih),
        sym(Nat, add(b, succ(k)), succ(add(b, k)), add_succ_right(b, k))
      )
  }

eval add(12, 30)`,
  },
  {
    id: 'custom_data',
    title: '🧱 オリジナル data 型 (MyList & length)',
    tag: '自作帰納型',
    desc: '好きな代数的データ型を宣言すると、`MyList.ind` と `induct` が自動生成されます！',
    code: `data MyList(A: Type) {
  empty : MyList(A),
  push(head: A, tail: MyList(A)) : MyList(A)
}

def length(A: Type, xs: MyList(A)) : Nat =
  induct xs {
    case empty => 0
    case push(h, t, acc) => succ(acc)
  }

def append(A: Type, xs: MyList(A), ys: MyList(A)) : MyList(A) =
  induct xs {
    case empty => ys
    case push(h, t, acc) => push(A, h, acc)
  }

// 任意のリスト xs について、空リストと結合しても長さは同じ！
theorem len_append_nil(A: Type, xs: MyList(A)) : Equal(Nat, length(A, append(A, xs, empty(A))), length(A, xs)) =
  induct xs {
    case empty => refl(Nat, 0)
    case push(h, t, ih) =>
      cong(Nat, Nat, succ, length(A, append(A, t, empty(A))), length(A, t), ih)
  }

eval length(Nat, push(Nat, 10, push(Nat, 20, push(Nat, 30, empty(Nat)))))`,
  },
  {
    id: 'typed_holes',
    title: '🔍 Lean 風 InfoView 体験 (`?` ホール)',
    tag: 'インタラクティブ',
    desc: 'コードの途中に `?name` と書くと、右側の InfoView に「いま証明すべきゴール」と「手元の前提」が出ます！',
    code: `// 結合法則 (a + b) + c = a + (b + c) を ? ホールを見ながら解いてみよう！
theorem add_assoc(a: Nat, b: Nat, c: Nat) : Equal(Nat, add(add(a, b), c), add(a, add(b, c))) =
  induct a {
    case zero => ?base_goal
    case succ(k, ih) => ?step_goal
  }`,
  },
  {
    id: 'paradox_attack',
    title: '🛡️ パラドックス攻撃チャレンジ！',
    tag: '健全性テスト',
    desc: '数学を破壊する「厳密正性違反」や「Type : Type」を試して、カーネルがどうブロックするか見てみよう！',
    isParadoxChallenge: true,
    code: `// 攻撃1: 自分の型 Bad が矢印の左に出現する「負の自己参照」
// もしこれが通ると無限ループから False（矛盾）を偽造できてしまう！
data Bad {
  mk(f: Bad -> False) : Bad
}

// 攻撃2: 宇宙階層違反 (Type : Type)
// 下のコメントを外して実行しても、しっかりブロックされるよ！
// theorem girard : Type = Type`,
  },
  {
    id: 'dependent_fun',
    title: '🌀 依存型で「型を計算する」魔法',
    tag: 'CoC 大消去',
    desc: '実行時の `Bool` の値で戻り値の型が `Nat` にも `Bool` にも変わる関数！',
    code: `def NatOrBool(b: Bool) : Type =
  match b {
    case true => Nat
    case false => Bool
  }

def smart_default(b: Bool) : NatOrBool(b) =
  induct b {
    case true => 77
    case false => true
  }

check smart_default
eval smart_default(true)
eval smart_default(false)`,
  },
];
