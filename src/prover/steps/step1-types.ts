/**
 * ============================================================
 * Step 1: 単純型システム (STLC: Simply Typed Lambda Calculus)
 * ============================================================
 *
 * 「型チェックが通った ＝ 証明が正しい！」の最小実装。
 *
 * カリー＝ハワード同型対応の超入門：
 *   - 命題（証明したいこと） = 型 (Type)
 *   - 証明（証拠のコード）   = 式 (Expr)
 *   - A ならば B (A -> B)    = A を受け取って B を返す関数
 *
 * たった3種類の式（変数・関数・関数呼び出し）だけで、
 * 命題論理の「ならば（含意）」の定理証明チェッカーが完成します！
 */

/** 型（＝証明したい命題） */
export type SimpleType =
  | { kind: 'Atom'; name: string } // 基本の型（例: "A", "B", "Number"）
  | { kind: 'Arrow'; from: SimpleType; to: SimpleType }; // 関数型: from -> to

/** 式（＝証明の中身） */
export type SimpleExpr =
  | { kind: 'Var'; name: string } // 変数参照: x
  | { kind: 'Fn'; param: string; paramType: SimpleType; body: SimpleExpr } // 関数: (x: A) => body
  | { kind: 'App'; fn: SimpleExpr; arg: SimpleExpr }; // 呼び出し: fn(arg)

/** 変数リスト（環境 / スコープ）：いま手元にある「前提（仮定）」の一覧 */
export type SimpleEnv = ReadonlyMap<string, SimpleType>;

/** ステップ実行ビジュアライザー用のトレース記録 */
export interface Step1TraceEntry {
  step: number;
  depth: number;
  exprText: string;
  rule: '変数ルール (Var)' | '関数ルール (Fn)' | '呼び出しルール (App)';
  envSnapshot: Array<{ name: string; type: string }>;
  resultType: string;
  explanation: string;
}

// ---------- ヘルパー（ASTを書きやすくするビルダー） ----------

export const atom = (name: string): SimpleType => ({ kind: 'Atom', name });
export const arrow = (from: SimpleType, to: SimpleType): SimpleType => ({
  kind: 'Arrow',
  from,
  to,
});

export const v = (name: string): SimpleExpr => ({ kind: 'Var', name });
export const fn = (param: string, paramType: SimpleType, body: SimpleExpr): SimpleExpr => ({
  kind: 'Fn',
  param,
  paramType,
  body,
});
export const app = (callee: SimpleExpr, arg: SimpleExpr): SimpleExpr => ({
  kind: 'App',
  fn: callee,
  arg,
});

// ---------- 表示用 & 比較用ユーティリティ ----------

export function formatSimpleType(t: SimpleType): string {
  if (t.kind === 'Atom') return t.name;
  const left = t.from.kind === 'Arrow' ? `(${formatSimpleType(t.from)})` : formatSimpleType(t.from);
  return `${left} -> ${formatSimpleType(t.to)}`;
}

export function formatSimpleExpr(e: SimpleExpr): string {
  switch (e.kind) {
    case 'Var':
      return e.name;
    case 'Fn':
      return `(${e.param}: ${formatSimpleType(e.paramType)}) => ${formatSimpleExpr(e.body)}`;
    case 'App': {
      const f = e.fn.kind === 'Fn' ? `(${formatSimpleExpr(e.fn)})` : formatSimpleExpr(e.fn);
      return `${f}(${formatSimpleExpr(e.arg)})`;
    }
  }
}

export function isSameSimpleType(a: SimpleType, b: SimpleType): boolean {
  if (a.kind !== b.kind) return false;
  if (a.kind === 'Atom' && b.kind === 'Atom') return a.name === b.name;
  if (a.kind === 'Arrow' && b.kind === 'Arrow') {
    return isSameSimpleType(a.from, b.from) && isSameSimpleType(a.to, b.to);
  }
  return false;
}

// ---------- コア：型チェッカー（＝証明チェッカー！） ----------

/**
 * 式の型を推論する。これがそのまま「この証明コードは何の定理を証明しているか？」を判定する。
 */
export function inferSimpleType(
  expr: SimpleExpr,
  env: SimpleEnv = new Map(),
  trace?: Step1TraceEntry[],
  depth = 0
): SimpleType {
  const snapshot = () =>
    Array.from(env.entries()).map(([name, t]) => ({ name, type: formatSimpleType(t) }));

  switch (expr.kind) {
    // ルール1: 変数 → いま手元にある前提リスト (env) から型を引く
    case 'Var': {
      const found = env.get(expr.name);
      if (!found) {
        throw new Error(`未定義の変数 "${expr.name}" です。前提として仮定されていません！`);
      }
      trace?.push({
        step: trace.length + 1,
        depth,
        exprText: formatSimpleExpr(expr),
        rule: '変数ルール (Var)',
        envSnapshot: snapshot(),
        resultType: formatSimpleType(found),
        explanation: `前提リストから ${expr.name} : ${formatSimpleType(found)} を取り出した！`,
      });
      return found;
    }

    // ルール2: 関数 → 引数 x : A を「仮定」として追加し、body から B を作れたら A -> B の証明！
    case 'Fn': {
      const nextEnv = new Map(env);
      nextEnv.set(expr.param, expr.paramType);
      const returnType = inferSimpleType(expr.body, nextEnv, trace, depth + 1);
      const result = arrow(expr.paramType, returnType);
      trace?.push({
        step: trace.length + 1,
        depth,
        exprText: formatSimpleExpr(expr),
        rule: '関数ルール (Fn)',
        envSnapshot: snapshot(),
        resultType: formatSimpleType(result),
        explanation: `「もし ${expr.param} : ${formatSimpleType(expr.paramType)} があれば ${formatSimpleType(returnType)} を作れる」ので ${formatSimpleType(result)} を証明！`,
      });
      return result;
    }

    // ルール3: 関数呼び出し（モーダスポネンス！） → f : A -> B と arg : A があれば B を得られる！
    case 'App': {
      const fnType = inferSimpleType(expr.fn, env, trace, depth + 1);
      if (fnType.kind !== 'Arrow') {
        throw new Error(
          `関数ではない値 "${formatSimpleExpr(expr.fn)}" (型: ${formatSimpleType(fnType)}) を呼び出そうとしました！`
        );
      }
      const argType = inferSimpleType(expr.arg, env, trace, depth + 1);
      if (!isSameSimpleType(fnType.from, argType)) {
        throw new Error(
          `引数の型が合いません！ 期待: ${formatSimpleType(fnType.from)} / 実際: ${formatSimpleType(argType)}`
        );
      }
      trace?.push({
        step: trace.length + 1,
        depth,
        exprText: formatSimpleExpr(expr),
        rule: '呼び出しルール (App)',
        envSnapshot: snapshot(),
        resultType: formatSimpleType(fnType.to),
        explanation: `${formatSimpleType(fnType)} に ${formatSimpleType(argType)} を渡して ${formatSimpleType(fnType.to)} を導出！（三段論法）`,
      });
      return fnType.to;
    }
  }
}

/** 証明が狙い通りの定理 (expectedTheorem) を証明しているか検証する */
export function verifySimpleProof(
  proof: SimpleExpr,
  expectedTheorem: SimpleType
): { ok: true; trace: Step1TraceEntry[]; proved: string } | { ok: false; error: string } {
  const trace: Step1TraceEntry[] = [];
  try {
    const actual = inferSimpleType(proof, new Map(), trace);
    if (!isSameSimpleType(actual, expectedTheorem)) {
      return {
        ok: false,
        error: `証明した定理が違います！ 目標: ${formatSimpleType(expectedTheorem)} / 実際: ${formatSimpleType(actual)}`,
      };
    }
    return { ok: true, trace, proved: formatSimpleType(actual) };
  } catch (e) {
    return { ok: false, error: e instanceof Error ? e.message : String(e) };
  }
}

// ---------- サンプル定理 ----------

export const STEP1_EXAMPLES = {
  /** 定理1: A -> A （A があれば A が成り立つ） */
  identity: {
    name: 'A -> A (恒等関数 = 自明な証明)',
    theorem: arrow(atom('A'), atom('A')),
    proof: fn('x', atom('A'), v('x')),
  },
  /** 定理2: (A -> B) -> (B -> C) -> A -> C （三段論法 / 関数合成） */
  syllogism: {
    name: '(A -> B) -> (B -> C) -> A -> C (三段論法)',
    theorem: arrow(
      arrow(atom('A'), atom('B')),
      arrow(arrow(atom('B'), atom('C')), arrow(atom('A'), atom('C')))
    ),
    proof: fn(
      'f',
      arrow(atom('A'), atom('B')),
      fn('g', arrow(atom('B'), atom('C')), fn('x', atom('A'), app(v('g'), app(v('f'), v('x')))))
    ),
  },
};
