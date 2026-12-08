# ⚡ ゼロから学ぶ定理証明支援系の仕組み (Zero Theorem Prover)

**公開サイト**: https://kmizu.github.io/zero-theorem-prover/

**雰囲気 TypeScript 勢でもゼロからわかる！**
Lean 4 / Rocq (Coq) を支える型システム (**CoC / CIC: Calculus of Inductive Constructions**) を、**普通のプログラマーに優しい言葉と TypeScript** で Step by Step に実装し、ブラウザ上でそのまま定理証明クエスト＆BOSS戦 (`a + b = b + a`) が遊べる入門サイト＋定理証明系本体です。

## ✨ 特徴

1. **段階的に読める4ステップの TypeScript 単体実装 (`src/prover/steps/`)**
   - `step1-types.ts` — **STLC (単純型)**: たった30行の `switch` 文で命題論理の証明チェッカー
   - `step2-polymorphism.ts` — **System F (ジェネリクス)**: `<T>` の正体は「すべての型について (`∀T`)」
   - `step3-dependent.ts` — **CoC (依存型)**: 型と値の壁をぶち壊す！5ノード統一 AST
   - `step4-inductive.ts` — **CIC (帰納型と帰納法)**: `Nat.ind` / `Equal.ind` で `n + 0 = n` を機械検証

2. **普通のプログラマーに優しい完全版 CIC 定理証明系 (`src/prover/core/`)**
   - 優しい構文: `theorem`, `def`, `data`, `induct`, `match`, `fn (x: A) => ...`, `refl`
   - **Lean 4 風 Typed Holes (`?goal`)**: 証明途中に `?` と書くだけで「いま証明すべきゴール」と「手元の前提」をリアルタイム表示
   - **健全性チェック完備**: 厳密正性違反 (`data Bad { mk(f: Bad -> False) : Bad }`)・宇宙階層違反 (`Type : Type`)・`match` 網羅性漏れを確実にブロック
   - **Zero 自身の言語で書かれた標準ライブラリ**: `Nat`, `Bool`, `And`, `Or`, `False`, `List`, `add`, `mul`, `subst`, `sym`, `trans`, `cong` をすべて起動時にカーネル自身が検証

3. **ドパミンドパドパなインタラクティブ入門サイト (`src/site/`)**
   - XP・レベル・コンボ倍率・実績バッジ・Web Audio 効果音・紙吹雪エフェクト
   - カリー＝ハワード変換マシン / STLC 脳内トレース / β・δ・ι 簡約アニメーター / ドミノ帰納法ビジュアライザー
   - **全13クエスト + BOSS戦「自然数の交換法則 `a + b = b + a`」** をブラウザ内の本物の CIC カーネルでリアルタイム証明！

## 🚀 クイックスタート (pnpm / Bun)

```bash
# 依存パッケージをインストール
pnpm install

# 入門サイトをローカル起動
pnpm dev

# Step 1〜4 のデモをターミナルで一気見
bun src/prover/steps/run-all-steps.ts

# CLI で .zero 定理ファイルを機械検証！
bun src/prover/cli.ts examples/01_logic.zero
bun src/prover/cli.ts examples/02_booleans.zero
bun src/prover/cli.ts examples/03_nat_induction.zero
bun src/prover/cli.ts examples/04_add_comm.zero

# 全テスト（健全性テスト＋全クエスト解答検証）を実行
bun test tests/prover.test.ts

# GitHub Pages 向け本番ビルド
pnpm build
```

## 🌐 GitHub Pages への公開方法

`.github/workflows/deploy.yml` と `vite.config.ts` (`base: './'`) が設定済みです。

1. このリポジトリを GitHub に push (`main` ブランチ)
2. GitHub リポジトリの **Settings → Pages → Build and deployment → Source** を **GitHub Actions** に変更
3. 自動でテスト＆ビルドが走り、GitHub Pages で公開されます！
