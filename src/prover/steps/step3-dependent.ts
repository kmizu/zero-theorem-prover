/**
 * ============================================================
 * Step 3: 依存型と型の計算 (CoC: Calculus of Constructions)
 * ============================================================
 *
 * ここが定理証明系 (Lean / Coq) の最大のブレークスルー！
 *
 * Step 2 までは「式のAST (Expr)」と「型のAST (Type)」が別々でした。
 * CoC ではその壁をぶち壊して **たった1つの AST (CocExpr)** に統一します！
 *
 * なんと、たった5種類のノードだけで：
 *   - 普通の関数       `fn (x: Nat) => ...`
 *   - ジェネリクス     `fn (A: Type) => fn (x: A) => x`
 *   - 依存関数型 (Π型) `(x: A) -> B(x)`  ← 戻り値の型が「引数の値 x」に依存できる！
 *   - 型レベルの関数   `fn (A: Type) => A -> A`
 * が **全部ひとつに統合** されてしまいます！
 *
 * さらに、型の中に計算（関数呼び出し）が書けるようになるため、
 * 型を比較する前に「評価 (normalize)」して同じ形になるかチェックします。
 */

export type CocExpr =
  | { kind: 'Type'; level: number } // 型の型 (Universe): Type 0 : Type 1 : Type 2 ...
  | { kind: 'Var'; name: string } // 変数: x
  | { kind: 'Fn'; param: string; paramType: CocExpr; body: CocExpr } // 関数: fn (x: A) => body
  | { kind: 'Pi'; param: string; paramType: CocExpr; returnType: CocExpr } // 依存関数型: (x: A) -> B
  | { kind: 'App'; fn: CocExpr; arg: CocExpr }; // 呼び出し: f(x)

export interface CocEnvEntry {
  type: CocExpr;
  /** let 定義のように中身（値）も知っている場合はここに入る */
  value?: CocExpr;
}

export type CocEnv = ReadonlyMap<string, CocEnvEntry>;

// ---------- AST ヘルパー ----------

export const Type = (level = 0): CocExpr => ({ kind: 'Type', level });
export const Var = (name: string): CocExpr => ({ kind: 'Var', name });
export const Fn = (param: string, paramType: CocExpr, body: CocExpr): CocExpr => ({
  kind: 'Fn',
  param,
  paramType,
  body,
});
export const Pi = (param: string, paramType: CocExpr, returnType: CocExpr): CocExpr => ({
  kind: 'Pi',
  param,
  paramType,
  returnType,
});
/** 依存しない普通の関数型 A -> B は Pi("_", A, B) の省略形にすぎない！ */
export const Arrow = (from: CocExpr, to: CocExpr): CocExpr => Pi('_', from, to);
export const App = (fn: CocExpr, arg: CocExpr): CocExpr => ({ kind: 'App', fn, arg });

// ---------- 自由変数と安全な代入 (Capture-Avoiding Substitution) ----------

export function freeVars(expr: CocExpr): Set<string> {
  switch (expr.kind) {
    case 'Type':
      return new Set();
    case 'Var':
      return new Set([expr.name]);
    case 'App': {
      const s = freeVars(expr.fn);
      for (const v of freeVars(expr.arg)) s.add(v);
      return s;
    }
    case 'Fn': {
      const s = freeVars(expr.paramType);
      for (const v of freeVars(expr.body)) {
        if (v !== expr.param) s.add(v);
      }
      return s;
    }
    case 'Pi': {
      const s = freeVars(expr.paramType);
      for (const v of freeVars(expr.returnType)) {
        if (v !== expr.param) s.add(v);
      }
      return s;
    }
  }
}

function freshName(base: string, avoid: Set<string>): string {
  let candidate = base === '_' ? '_x' : `${base}'`;
  while (avoid.has(candidate)) {
    candidate += "'";
  }
  return candidate;
}

/**
 * expr の中の変数 `target` を `replacement` に安全に置き換える。
 * 変数名が衝突して意味が変わってしまう（変数捕獲 / Variable Capture）のを防ぐため、
 * 必要なら束縛変数を自動でリネームします。
 */
export function substCoc(expr: CocExpr, target: string, replacement: CocExpr): CocExpr {
  switch (expr.kind) {
    case 'Type':
      return expr;
    case 'Var':
      return expr.name === target ? replacement : expr;
    case 'App':
      return App(substCoc(expr.fn, target, replacement), substCoc(expr.arg, target, replacement));
    case 'Fn': {
      const newParamType = substCoc(expr.paramType, target, replacement);
      if (expr.param === target) {
        return Fn(expr.param, newParamType, expr.body);
      }
      const repFree = freeVars(replacement);
      if (repFree.has(expr.param)) {
        const avoid = new Set([...repFree, ...freeVars(expr.body), target]);
        const fresh = freshName(expr.param, avoid);
        const renamedBody = substCoc(expr.body, expr.param, Var(fresh));
        return Fn(fresh, newParamType, substCoc(renamedBody, target, replacement));
      }
      return Fn(expr.param, newParamType, substCoc(expr.body, target, replacement));
    }
    case 'Pi': {
      const newParamType = substCoc(expr.paramType, target, replacement);
      if (expr.param === target) {
        return Pi(expr.param, newParamType, expr.returnType);
      }
      const repFree = freeVars(replacement);
      if (repFree.has(expr.param)) {
        const avoid = new Set([...repFree, ...freeVars(expr.returnType), target]);
        const fresh = freshName(expr.param, avoid);
        const renamedRet = substCoc(expr.returnType, expr.param, Var(fresh));
        return Pi(fresh, newParamType, substCoc(renamedRet, target, replacement));
      }
      return Pi(expr.param, newParamType, substCoc(expr.returnType, target, replacement));
    }
  }
}

// ---------- 評価 / 正規化 (Normalization: β-reduction) ----------

/**
 * 式を計算できるところまで完全に計算する（正規化 / Normalization）。
 * 例: (fn (x: A) => x)(hello)  ==>  hello
 */
export function normalizeCoc(expr: CocExpr, env: CocEnv = new Map(), fuel = 200): CocExpr {
  if (fuel <= 0) return expr;

  switch (expr.kind) {
    case 'Type':
      return expr;
    case 'Var': {
      const entry = env.get(expr.name);
      if (entry?.value) {
        return normalizeCoc(entry.value, env, fuel - 1);
      }
      return expr;
    }
    case 'Fn':
      return Fn(
        expr.param,
        normalizeCoc(expr.paramType, env, fuel - 1),
        normalizeCoc(expr.body, env, fuel - 1)
      );
    case 'Pi':
      return Pi(
        expr.param,
        normalizeCoc(expr.paramType, env, fuel - 1),
        normalizeCoc(expr.returnType, env, fuel - 1)
      );
    case 'App': {
      const fnVal = normalizeCoc(expr.fn, env, fuel - 1);
      const argVal = normalizeCoc(expr.arg, env, fuel - 1);
      // ★ β簡約 (Beta Reduction): 関数に引数を渡したら、中身に代入してさらに計算！
      if (fnVal.kind === 'Fn') {
        return normalizeCoc(substCoc(fnVal.body, fnVal.param, argVal), env, fuel - 1);
      }
      return App(fnVal, argVal);
    }
  }
}

/** 2つの式が「仮引数の名前の違い (α同値)」を無視して同じ構造かチェック */
export function alphaEqualCoc(a: CocExpr, b: CocExpr): boolean {
  if (a.kind !== b.kind) return false;
  switch (a.kind) {
    case 'Type':
      return a.level === (b as typeof a).level;
    case 'Var':
      return a.name === (b as typeof a).name;
    case 'App': {
      const bb = b as typeof a;
      return alphaEqualCoc(a.fn, bb.fn) && alphaEqualCoc(a.arg, bb.arg);
    }
    case 'Fn': {
      const bb = b as typeof a;
      if (!alphaEqualCoc(a.paramType, bb.paramType)) return false;
      if (a.param === bb.param) return alphaEqualCoc(a.body, bb.body);
      const fresh = freshName(a.param, new Set([...freeVars(a.body), ...freeVars(bb.body)]));
      return alphaEqualCoc(
        substCoc(a.body, a.param, Var(fresh)),
        substCoc(bb.body, bb.param, Var(fresh))
      );
    }
    case 'Pi': {
      const bb = b as typeof a;
      if (!alphaEqualCoc(a.paramType, bb.paramType)) return false;
      if (a.param === bb.param) return alphaEqualCoc(a.returnType, bb.returnType);
      const fresh = freshName(
        a.param,
        new Set([...freeVars(a.returnType), ...freeVars(bb.returnType)])
      );
      return alphaEqualCoc(
        substCoc(a.returnType, a.param, Var(fresh)),
        substCoc(bb.returnType, bb.param, Var(fresh))
      );
    }
  }
}

/** 定義的等価性 (Definitional Equality): 計算し切った結果が同じなら「同じ型」とみなす！ */
export function isEqualCoc(a: CocExpr, b: CocExpr, env: CocEnv = new Map()): boolean {
  return alphaEqualCoc(normalizeCoc(a, env), normalizeCoc(b, env));
}

export function formatCoc(expr: CocExpr): string {
  switch (expr.kind) {
    case 'Type':
      return expr.level === 0 ? 'Type' : `Type ${expr.level}`;
    case 'Var':
      return expr.name;
    case 'Fn':
      return `fn (${expr.param}: ${formatCoc(expr.paramType)}) => ${formatCoc(expr.body)}`;
    case 'Pi': {
      const usesParam = expr.param !== '_' && freeVars(expr.returnType).has(expr.param);
      if (!usesParam) {
        const left =
          expr.paramType.kind === 'Pi' || expr.paramType.kind === 'Fn'
            ? `(${formatCoc(expr.paramType)})`
            : formatCoc(expr.paramType);
        return `${left} -> ${formatCoc(expr.returnType)}`;
      }
      return `(${expr.param}: ${formatCoc(expr.paramType)}) -> ${formatCoc(expr.returnType)}`;
    }
    case 'App': {
      const fnStr =
        expr.fn.kind === 'Fn' || expr.fn.kind === 'Pi'
          ? `(${formatCoc(expr.fn)})`
          : formatCoc(expr.fn);
      return `${fnStr}(${formatCoc(expr.arg)})`;
    }
  }
}

// ---------- コア：CoC 型チェッカー（たった5ケース！） ----------

function expectTypeUniverse(expr: CocExpr, env: CocEnv): number {
  const t = normalizeCoc(inferCocType(expr, env), env);
  if (t.kind !== 'Type') {
    throw new Error(`型である必要がありますが、${formatCoc(expr)} の型は ${formatCoc(t)} でした`);
  }
  return t.level;
}

export function inferCocType(expr: CocExpr, env: CocEnv = new Map()): CocExpr {
  switch (expr.kind) {
    // 1. 宇宙の階層: Type 0 : Type 1, Type 1 : Type 2 ... （Type : Type はパラドックスを生むので禁止！）
    case 'Type':
      return Type(expr.level + 1);

    // 2. 変数参照
    case 'Var': {
      const entry = env.get(expr.name);
      if (!entry) throw new Error(`未定義の変数 "${expr.name}" です`);
      return entry.type;
    }

    // 3. 依存関数型 (x: A) -> B 自体が正しい「型」であることを確認
    case 'Pi': {
      const levelA = expectTypeUniverse(expr.paramType, env);
      const nextEnv = new Map(env);
      nextEnv.set(expr.param, { type: expr.paramType });
      const levelB = expectTypeUniverse(expr.returnType, nextEnv);
      return Type(Math.max(levelA, levelB));
    }

    // 4. 関数 fn (x: A) => body の型は (x: A) -> typeof(body)
    case 'Fn': {
      expectTypeUniverse(expr.paramType, env);
      const nextEnv = new Map(env);
      nextEnv.set(expr.param, { type: expr.paramType });
      const returnType = inferCocType(expr.body, nextEnv);
      return Pi(expr.param, expr.paramType, returnType);
    }

    // 5. 関数呼び出し f(arg)
    //    ★ 依存型の魔法！戻り値の型 returnType の中の param に、実際の値 arg を代入する！
    case 'App': {
      const fnType = normalizeCoc(inferCocType(expr.fn, env), env);
      if (fnType.kind !== 'Pi') {
        throw new Error(`関数ではない式 "${formatCoc(expr.fn)}" (型: ${formatCoc(fnType)}) を呼び出しました`);
      }
      const argType = inferCocType(expr.arg, env);
      if (!isEqualCoc(fnType.paramType, argType, env)) {
        throw new Error(
          `型の不一致！ 期待: ${formatCoc(normalizeCoc(fnType.paramType, env))} / 実際: ${formatCoc(normalizeCoc(argType, env))}`
        );
      }
      return substCoc(fnType.returnType, fnType.param, expr.arg);
    }
  }
}

// ---------- サンプル：Step 2 のジェネリクスが CoC ではただの関数になる！ ----------

export const STEP3_POLY_ID = Fn('A', Type(0), Fn('x', Var('A'), Var('x')));
export const STEP3_POLY_ID_TYPE = Pi('A', Type(0), Arrow(Var('A'), Var('A')));
