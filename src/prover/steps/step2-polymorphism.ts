/**
 * ============================================================
 * Step 2: ジェネリクス / 多相型 (System F)
 * ============================================================
 *
 * Step 1 では "A -> A" と "B -> B" を別々に証明する必要がありました。
 * でも TypeScript には `<T>(x: T) => x`（ジェネリクス）がありますよね！
 *
 * 論理の世界では、ジェネリクスはそのまま
 *   「すべての型 T について (∀T. T -> T)」
 * を意味します！
 *
 * Step 1 からの追加はたった2つ：
 *   1. 型を受け取る関数 (TypeFn):  <T> => expr
 *   2. 型を引数として渡す呼び出し (TypeApp): expr<Nat>
 */

export type PolyType =
  | { kind: 'TypeVar'; name: string } // 型変数: T
  | { kind: 'Arrow'; from: PolyType; to: PolyType } // 関数型: A -> B
  | { kind: 'ForAll'; param: string; body: PolyType }; // ジェネリクス型: ∀T. body

export type PolyExpr =
  | { kind: 'Var'; name: string }
  | { kind: 'Fn'; param: string; paramType: PolyType; body: PolyExpr }
  | { kind: 'App'; fn: PolyExpr; arg: PolyExpr }
  | { kind: 'TypeFn'; typeParam: string; body: PolyExpr } // <T> => body
  | { kind: 'TypeApp'; expr: PolyExpr; typeArg: PolyType }; // expr<Int>

export interface PolyEnv {
  /** 普通の変数: x -> 型 */
  vars: ReadonlyMap<string, PolyType>;
  /** いまスコープにある型変数: { "T", "U" } */
  typeVars: ReadonlySet<string>;
}

// ---------- 型変数の代入 (Type Substitution) ----------

/**
 * body の中に出てくる型変数 `target` を `replacement` に置き換える。
 * 例: substType(T -> T, "T", Nat)  ==>  Nat -> Nat
 */
export function substPolyType(body: PolyType, target: string, replacement: PolyType): PolyType {
  switch (body.kind) {
    case 'TypeVar':
      return body.name === target ? replacement : body;
    case 'Arrow':
      return {
        kind: 'Arrow',
        from: substPolyType(body.from, target, replacement),
        to: substPolyType(body.to, target, replacement),
      };
    case 'ForAll':
      // 同じ名前の束縛変数で隠されていたら中は置換しない（シャドーイング）
      if (body.param === target) return body;
      return {
        kind: 'ForAll',
        param: body.param,
        body: substPolyType(body.body, target, replacement),
      };
  }
}

/** α同値性を考慮して2つの型が同じか判定する（∀A. A->A と ∀B. B->B は同じ！） */
export function isSamePolyType(
  a: PolyType,
  b: PolyType,
  renaming: ReadonlyMap<string, string> = new Map()
): boolean {
  if (a.kind !== b.kind) return false;
  if (a.kind === 'TypeVar' && b.kind === 'TypeVar') {
    const mapped = renaming.get(a.name) ?? a.name;
    return mapped === b.name;
  }
  if (a.kind === 'Arrow' && b.kind === 'Arrow') {
    return isSamePolyType(a.from, b.from, renaming) && isSamePolyType(a.to, b.to, renaming);
  }
  if (a.kind === 'ForAll' && b.kind === 'ForAll') {
    const next = new Map(renaming);
    next.set(a.param, b.param);
    return isSamePolyType(a.body, b.body, next);
  }
  return false;
}

export function formatPolyType(t: PolyType): string {
  switch (t.kind) {
    case 'TypeVar':
      return t.name;
    case 'Arrow': {
      const left = t.from.kind !== 'TypeVar' ? `(${formatPolyType(t.from)})` : formatPolyType(t.from);
      return `${left} -> ${formatPolyType(t.to)}`;
    }
    case 'ForAll':
      return `forall ${t.param}. ${formatPolyType(t.body)}`;
  }
}

// ---------- 型チェッカー (System F) ----------

export function inferPolyType(
  expr: PolyExpr,
  env: PolyEnv = { vars: new Map(), typeVars: new Set() }
): PolyType {
  switch (expr.kind) {
    case 'Var': {
      const t = env.vars.get(expr.name);
      if (!t) throw new Error(`未定義の変数 "${expr.name}"`);
      return t;
    }

    case 'Fn': {
      const nextVars = new Map(env.vars);
      nextVars.set(expr.param, expr.paramType);
      const bodyType = inferPolyType(expr.body, { vars: nextVars, typeVars: env.typeVars });
      return { kind: 'Arrow', from: expr.paramType, to: bodyType };
    }

    case 'App': {
      const fnType = inferPolyType(expr.fn, env);
      if (fnType.kind !== 'Arrow') {
        throw new Error(`関数ではない型 ${formatPolyType(fnType)} を呼び出そうとしました`);
      }
      const argType = inferPolyType(expr.arg, env);
      if (!isSamePolyType(fnType.from, argType)) {
        throw new Error(
          `引数の型が不一致: 期待 ${formatPolyType(fnType.from)} / 実際 ${formatPolyType(argType)}`
        );
      }
      return fnType.to;
    }

    // ★ 新ルール1: ジェネリック関数 <T> => body は ∀T. typeof(body) 型を持つ！
    case 'TypeFn': {
      const nextTypeVars = new Set(env.typeVars);
      nextTypeVars.add(expr.typeParam);
      const bodyType = inferPolyType(expr.body, { vars: env.vars, typeVars: nextTypeVars });
      return { kind: 'ForAll', param: expr.typeParam, body: bodyType };
    }

    // ★ 新ルール2: ジェネリック呼び出し f<Int> は、∀T. body の T に Int を代入した型になる！
    case 'TypeApp': {
      const polyType = inferPolyType(expr.expr, env);
      if (polyType.kind !== 'ForAll') {
        throw new Error(`ジェネリクスではない型 ${formatPolyType(polyType)} に型引数を渡しました`);
      }
      return substPolyType(polyType.body, polyType.param, expr.typeArg);
    }
  }
}

// ---------- サンプル：∀T. T -> T を証明！ ----------

export const STEP2_POLY_ID: PolyExpr = {
  kind: 'TypeFn',
  typeParam: 'T',
  body: {
    kind: 'Fn',
    param: 'x',
    paramType: { kind: 'TypeVar', name: 'T' },
    body: { kind: 'Var', name: 'x' },
  },
};
