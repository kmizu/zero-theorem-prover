import {
  EApp,
  EFn,
  EPi,
  EVar,
  formatExpr,
  freeVars,
  unwrapApp,
  type Expr,
} from './ast.ts';
import type { InductiveInfo } from './inductive.ts';

export interface EnvEntry {
  type: Expr;
  value?: Expr;
  isAxiom?: boolean;
  isTheorem?: boolean;
}

export interface ZeroContext {
  bindings: Map<string, EnvEntry>;
  inductives: Map<string, InductiveInfo>;
  /** 短いコンストラクタ名 (zero) -> 帰納型名 (Nat) */
  ctorToInductive: Map<string, { indName: string; ctorIndex: number }>;
}

export interface ReductionStep {
  step: number;
  rule: 'β簡約 (関数適用)' | 'δ簡約 (定義展開)' | 'ι簡約 (帰納法/match)' | 'let展開';
  before: string;
  after: string;
}

function freshName(base: string, avoid: Set<string>): string {
  const clean = base === '_' ? '_x' : base;
  let candidate = `${clean}'`;
  while (avoid.has(candidate)) candidate += "'";
  return candidate;
}

/** 変数捕獲を避けながら expr 内の target を replacement に置換する */
export function subst(expr: Expr, target: string, replacement: Expr): Expr {
  switch (expr.kind) {
    case 'Type':
    case 'Hole':
      return expr;
    case 'Var':
      return expr.name === target ? replacement : expr;
    case 'App':
      return {
        kind: 'App',
        fn: subst(expr.fn, target, replacement),
        arg: subst(expr.arg, target, replacement),
        span: expr.span,
      };
    case 'Fn': {
      const newPt = expr.paramType ? subst(expr.paramType, target, replacement) : null;
      if (expr.param === target) return EFn(expr.param, newPt, expr.body, expr.span);
      const repFree = freeVars(replacement);
      if (repFree.has(expr.param)) {
        const fresh = freshName(expr.param, new Set([...repFree, ...freeVars(expr.body), target]));
        const renamed = subst(expr.body, expr.param, EVar(fresh));
        return EFn(fresh, newPt, subst(renamed, target, replacement), expr.span);
      }
      return EFn(expr.param, newPt, subst(expr.body, target, replacement), expr.span);
    }
    case 'Pi': {
      const newPt = subst(expr.paramType, target, replacement);
      if (expr.param === target) return EPi(expr.param, newPt, expr.returnType, expr.span);
      const repFree = freeVars(replacement);
      if (repFree.has(expr.param)) {
        const fresh = freshName(expr.param, new Set([...repFree, ...freeVars(expr.returnType), target]));
        const renamed = subst(expr.returnType, expr.param, EVar(fresh));
        return EPi(fresh, newPt, subst(renamed, target, replacement), expr.span);
      }
      return EPi(expr.param, newPt, subst(expr.returnType, target, replacement), expr.span);
    }
    case 'Let': {
      const newVal = subst(expr.value, target, replacement);
      const newTy = expr.type ? subst(expr.type, target, replacement) : null;
      if (expr.name === target) {
        return { kind: 'Let', name: expr.name, type: newTy, value: newVal, body: expr.body, span: expr.span };
      }
      const repFree = freeVars(replacement);
      if (repFree.has(expr.name)) {
        const fresh = freshName(expr.name, new Set([...repFree, ...freeVars(expr.body), target]));
        const renamed = subst(expr.body, expr.name, EVar(fresh));
        return {
          kind: 'Let',
          name: fresh,
          type: newTy,
          value: newVal,
          body: subst(renamed, target, replacement),
          span: expr.span,
        };
      }
      return {
        kind: 'Let',
        name: expr.name,
        type: newTy,
        value: newVal,
        body: subst(expr.body, target, replacement),
        span: expr.span,
      };
    }
    case 'Match': {
      const newTarget = subst(expr.target, target, replacement);
      const newMotiveBody =
        expr.motiveBody && expr.motiveParam !== target
          ? subst(expr.motiveBody, target, replacement)
          : expr.motiveBody;
      const newCases = expr.cases.map((c) => {
        if (c.binders.includes(target)) return c;
        return { ...c, body: subst(c.body, target, replacement) };
      });
      return {
        ...expr,
        target: newTarget,
        motiveBody: newMotiveBody,
        cases: newCases,
      };
    }
  }
}

/**
 * 式を評価し切る（正規化 / Full Normalization）
 * - β簡約: (fn (x) => body)(arg)  ==>  body[x := arg]
 * - δ簡約: 定義済みの定数/関数を展開
 * - ι簡約: T.ind(..., ctor(...)) / Equal.ind(..., refl(...)) を計算！
 */
export function normalize(
  expr: Expr,
  ctx: ZeroContext,
  fuel = 2000,
  trace?: ReductionStep[]
): Expr {
  if (fuel <= 0) return expr;

  const record = (rule: ReductionStep['rule'], before: Expr, after: Expr) => {
    if (trace && trace.length < 40) {
      trace.push({
        step: trace.length + 1,
        rule,
        before: formatExpr(before),
        after: formatExpr(after),
      });
    }
  };

  switch (expr.kind) {
    case 'Type':
    case 'Hole':
      return expr;

    case 'Var': {
      const entry = ctx.bindings.get(expr.name);
      if (entry?.value) {
        record('δ簡約 (定義展開)', expr, entry.value);
        return normalize(entry.value, ctx, fuel - 1, trace);
      }
      return expr;
    }

    case 'Let': {
      const val = normalize(expr.value, ctx, fuel - 1, trace);
      const reduced = subst(expr.body, expr.name, val);
      record('let展開', expr, reduced);
      return normalize(reduced, ctx, fuel - 1, trace);
    }

    case 'Fn':
      return EFn(
        expr.param,
        expr.paramType ? normalize(expr.paramType, ctx, fuel - 1) : null,
        normalize(expr.body, ctx, fuel - 1),
        expr.span
      );

    case 'Pi':
      return EPi(
        expr.param,
        normalize(expr.paramType, ctx, fuel - 1),
        normalize(expr.returnType, ctx, fuel - 1),
        expr.span
      );

    case 'App': {
      const fnVal = normalize(expr.fn, ctx, fuel - 1, trace);
      const argVal = normalize(expr.arg, ctx, fuel - 1, trace);

      // β簡約: (fn (x) => body)(arg)
      if (fnVal.kind === 'Fn') {
        const reduced = subst(fnVal.body, fnVal.param, argVal);
        record('β簡約 (関数適用)', { kind: 'App', fn: fnVal, arg: argVal }, reduced);
        return normalize(reduced, ctx, fuel - 1, trace);
      }

      const rebuilt: Expr = { kind: 'App', fn: fnVal, arg: argVal, span: expr.span };
      const { head, args } = unwrapApp(rebuilt);

      if (head.kind === 'Var') {
        // ι簡約 (Equal.ind): Equal.ind(A, x, P, base, y, refl(A', x')) ==> base
        if (head.name === 'Equal.ind' && args.length >= 6) {
          const base = args[3];
          const eqProof = args[5];
          const eqUnwrapped = unwrapApp(eqProof);
          if (eqUnwrapped.head.kind === 'Var' && eqUnwrapped.head.name === 'refl') {
            const rest = args.slice(6);
            const reduced = rest.length > 0 ? EApp(base, ...rest) : base;
            record('ι簡約 (帰納法/match)', rebuilt, reduced);
            return normalize(reduced, ctx, fuel - 1, trace);
          }
        }

        // ι簡約 (一般の帰納型 T.ind):
        // T.ind(params..., Goal, case_1, ..., case_k, ctor(params'..., fields...))
        if (head.name.endsWith('.ind')) {
          const indName = head.name.slice(0, -4);
          const ind = ctx.inductives.get(indName);
          if (ind) {
            const numParams = ind.params.length;
            const numCtors = ind.ctors.length;
            const targetIdx = numParams + 1 + numCtors;
            if (args.length > targetIdx) {
              const target = args[targetIdx];
              const targetUnwrapped = unwrapApp(target);
              if (targetUnwrapped.head.kind === 'Var') {
                const ctorMeta = ctx.ctorToInductive.get(targetUnwrapped.head.name);
                if (ctorMeta && ctorMeta.indName === indName) {
                  const ctor = ind.ctors[ctorMeta.ctorIndex];
                  // コンストラクタに渡された実引数から型パラメータ部分を除いたものがフィールド値
                  const fieldVals = targetUnwrapped.args.slice(numParams);
                  if (fieldVals.length === ctor.fields.length) {
                    const paramArgs = args.slice(0, numParams);
                    const motiveArg = args[numParams];
                    const caseArgs = args.slice(numParams + 1, numParams + 1 + numCtors);
                    const chosenCase = caseArgs[ctorMeta.ctorIndex];
                    const extraArgs = args.slice(targetIdx + 1);

                    // ケース関数に渡す引数リスト: 各フィールド + 再帰フィールドには T.ind(..., fieldVal)
                    const callArgs: Expr[] = [];
                    for (let fi = 0; fi < fieldVals.length; fi++) {
                      const fv = fieldVals[fi];
                      callArgs.push(fv);
                      if (ctor.isRecursiveField[fi]) {
                        const recCall = EApp(
                          EVar(ind.eliminatorName),
                          ...paramArgs,
                          motiveArg,
                          ...caseArgs,
                          fv
                        );
                        callArgs.push(recCall);
                      }
                    }

                    const applied =
                      callArgs.length + extraArgs.length > 0
                        ? EApp(chosenCase, ...callArgs, ...extraArgs)
                        : chosenCase;
                    record('ι簡約 (帰納法/match)', rebuilt, applied);
                    return normalize(applied, ctx, fuel - 1, trace);
                  }
                }
              }
            }
          }
        }
      }

      return rebuilt;
    }

    case 'Match':
      return expr;
  }
}

/**
 * α同値性 + 宇宙累積性 (Cumulativity) チェック
 * subType <= superType であるかを判定（exact = true のときは完全α同値）
 */
export function alphaCompare(a: Expr, b: Expr, allowCumulativity: boolean): boolean {
  if (a.kind !== b.kind) return false;

  switch (a.kind) {
    case 'Type': {
      const bb = b as typeof a;
      return allowCumulativity ? a.level <= bb.level : a.level === bb.level;
    }
    case 'Hole':
      return true;
    case 'Var':
      return a.name === (b as typeof a).name;
    case 'App': {
      const bb = b as typeof a;
      return alphaCompare(a.fn, bb.fn, false) && alphaCompare(a.arg, bb.arg, false);
    }
    case 'Fn': {
      const bb = b as typeof a;
      if (a.paramType && bb.paramType && !alphaCompare(a.paramType, bb.paramType, false)) {
        return false;
      }
      if (a.param === bb.param) return alphaCompare(a.body, bb.body, false);
      const fresh = freshName(a.param, new Set([...freeVars(a.body), ...freeVars(bb.body)]));
      return alphaCompare(subst(a.body, a.param, EVar(fresh)), subst(bb.body, bb.param, EVar(fresh)), false);
    }
    case 'Pi': {
      const bb = b as typeof a;
      if (!alphaCompare(a.paramType, bb.paramType, false)) return false;
      if (a.param === bb.param) return alphaCompare(a.returnType, bb.returnType, allowCumulativity);
      const fresh = freshName(a.param, new Set([...freeVars(a.returnType), ...freeVars(bb.returnType)]));
      return alphaCompare(
        subst(a.returnType, a.param, EVar(fresh)),
        subst(bb.returnType, bb.param, EVar(fresh)),
        allowCumulativity
      );
    }
    case 'Let':
    case 'Match':
      return false;
  }
}

/** 2つの型・式が定義的に等しい（または累積性で部分型関係にある）か判定 */
export function isSubtype(sub: Expr, sup: Expr, ctx: ZeroContext): boolean {
  const nSub = normalize(sub, ctx);
  const nSup = normalize(sup, ctx);
  return alphaCompare(nSub, nSup, true);
}

/**
 * 弱頭部正規形 (WHNF: Weak Head Normal Form)
 * 式の一番外側の形 (Pi / Type / Fn / コンストラクタなど) が見えるところまでだけ計算する。
 * 内側にある `add(k, 0)` などを無駄に展開しないため、Lean 4 のように見やすいゴール表示になり、高速！
 */
export function whnf(expr: Expr, ctx: ZeroContext, fuel = 1000): Expr {
  if (fuel <= 0) return expr;

  switch (expr.kind) {
    case 'Type':
    case 'Hole':
    case 'Fn':
    case 'Pi':
    case 'Match':
      return expr;

    case 'Var': {
      const entry = ctx.bindings.get(expr.name);
      if (entry?.value) return whnf(entry.value, ctx, fuel - 1);
      return expr;
    }

    case 'Let':
      return whnf(subst(expr.body, expr.name, expr.value), ctx, fuel - 1);

    case 'App': {
      const fnVal = whnf(expr.fn, ctx, fuel - 1);
      if (fnVal.kind === 'Fn') {
        return whnf(subst(fnVal.body, fnVal.param, expr.arg), ctx, fuel - 1);
      }

      const rebuilt: Expr = { kind: 'App', fn: fnVal, arg: expr.arg, span: expr.span };
      const { head, args } = unwrapApp(rebuilt);

      if (head.kind === 'Var') {
        if (head.name === 'Equal.ind' && args.length >= 6) {
          const eqProof = whnf(args[5], ctx, fuel - 1);
          const eqUnwrapped = unwrapApp(eqProof);
          if (eqUnwrapped.head.kind === 'Var' && eqUnwrapped.head.name === 'refl') {
            const rest = args.slice(6);
            return whnf(rest.length > 0 ? EApp(args[3], ...rest) : args[3], ctx, fuel - 1);
          }
        }

        if (head.name.endsWith('.ind')) {
          const indName = head.name.slice(0, -4);
          const ind = ctx.inductives.get(indName);
          if (ind) {
            const numParams = ind.params.length;
            const numCtors = ind.ctors.length;
            const targetIdx = numParams + 1 + numCtors;
            if (args.length > targetIdx) {
              const target = whnf(args[targetIdx], ctx, fuel - 1);
              const targetUnwrapped = unwrapApp(target);
              if (targetUnwrapped.head.kind === 'Var') {
                const ctorMeta = ctx.ctorToInductive.get(targetUnwrapped.head.name);
                if (ctorMeta && ctorMeta.indName === indName) {
                  const ctor = ind.ctors[ctorMeta.ctorIndex];
                  const fieldVals = targetUnwrapped.args.slice(numParams);
                  if (fieldVals.length === ctor.fields.length) {
                    const paramArgs = args.slice(0, numParams);
                    const motiveArg = args[numParams];
                    const caseArgs = args.slice(numParams + 1, numParams + 1 + numCtors);
                    const chosenCase = caseArgs[ctorMeta.ctorIndex];
                    const extraArgs = args.slice(targetIdx + 1);

                    const callArgs: Expr[] = [];
                    for (let fi = 0; fi < fieldVals.length; fi++) {
                      const fv = fieldVals[fi];
                      callArgs.push(fv);
                      if (ctor.isRecursiveField[fi]) {
                        callArgs.push(
                          EApp(EVar(ind.eliminatorName), ...paramArgs, motiveArg, ...caseArgs, fv)
                        );
                      }
                    }

                    const applied =
                      callArgs.length + extraArgs.length > 0
                        ? EApp(chosenCase, ...callArgs, ...extraArgs)
                        : chosenCase;
                    return whnf(applied, ctx, fuel - 1);
                  }
                }
              }
            }
          }
        }
      }

      return rebuilt;
    }
  }
}

export function isDefEqual(a: Expr, b: Expr, ctx: ZeroContext): boolean {
  const nA = normalize(a, ctx);
  const nB = normalize(b, ctx);
  return alphaCompare(nA, nB, false);
}

/**
 * 関数定義 `fn (p1) => fn (p2) => ... => body` のパラメータと本体を分解するヘルパー
 */
function unwrapFns(expr: Expr): { params: string[]; body: Expr } {
  const params: string[] = [];
  let cur = expr;
  while (cur.kind === 'Fn') {
    params.push(cur.param);
    cur = cur.body;
  }
  return { params, body: cur };
}

/**
 * 人間向けの美しい簡約 (Lean 4 の InfoView のように、スタックした関数定義は展開せず見やすく保つ！)
 * 例:
 *   add(0, n)        ==>  n
 *   add(succ(k), 0)  ==>  succ(add(k, 0))   (Nat.ind にバラけずに読める！)
 *   add(k, 0)        ==>  add(k, 0)         (変数 k で止まるのでそのまま保持！)
 */
export function simplifyForDisplay(expr: Expr, ctx: ZeroContext, fuel = 200): Expr {
  if (fuel <= 0) return expr;

  switch (expr.kind) {
    case 'Type':
    case 'Hole':
      return expr;

    case 'Var': {
      // コンストラクタエイリアス (zero -> Nat.zero) や引数なしの定数は展開しない
      return expr;
    }

    case 'Let': {
      const val = simplifyForDisplay(expr.value, ctx, fuel - 1);
      return simplifyForDisplay(subst(expr.body, expr.name, val), ctx, fuel - 1);
    }

    case 'Fn':
      return EFn(
        expr.param,
        expr.paramType ? simplifyForDisplay(expr.paramType, ctx, fuel - 1) : null,
        simplifyForDisplay(expr.body, ctx, fuel - 1),
        expr.span
      );

    case 'Pi':
      return EPi(
        expr.param,
        simplifyForDisplay(expr.paramType, ctx, fuel - 1),
        simplifyForDisplay(expr.returnType, ctx, fuel - 1),
        expr.span
      );

    case 'App': {
      const { head, args } = unwrapApp(expr);
      const simpArgs = args.map((a) => simplifyForDisplay(a, ctx, fuel - 1));

      // 無名関数の直接適用 (β簡約)
      if (head.kind === 'Fn') {
        const reduced = subst(head.body, head.param, simpArgs[0]);
        const rest = simpArgs.slice(1);
        return simplifyForDisplay(rest.length > 0 ? EApp(reduced, ...rest) : reduced, ctx, fuel - 1);
      }

      // 定義済み関数 f(a1, ..., am) のスマート展開
      if (head.kind === 'Var') {
        const entry = ctx.bindings.get(head.name);
        // コンストラクタエイリアス (zero -> Nat.zero 等) はそのまま残す
        if (entry?.value && !ctx.ctorToInductive.has(head.name)) {
          const { params, body } = unwrapFns(entry.value);
          if (params.length > 0 && simpArgs.length >= params.length) {
            // 同時置換 (Simultaneous Substitution):
            // 順次 subst すると `add(b, 0)` で a:=b のあとに b:=0 が a 由来のも置換してしまうのを防ぐ！
            let instBody = body;
            const temps = params.map((_, i) => `__zero_tmp_${i}_${fuel}`);
            for (let i = 0; i < params.length; i++) {
              instBody = subst(instBody, params[i], EVar(temps[i]));
            }
            for (let i = 0; i < params.length; i++) {
              instBody = subst(instBody, temps[i], simpArgs[i]);
            }
            const restArgs = simpArgs.slice(params.length);

            // 本体が一発の T.ind(...) なら、ターゲットがコンストラクタのときだけ1ステップ簡約し、
            // 再帰呼び出しは `head(fv, ...)` にキレイに畳み込む！
            const bodyUnwrapped = unwrapApp(instBody);
            if (bodyUnwrapped.head.kind === 'Var' && bodyUnwrapped.head.name.endsWith('.ind')) {
              const indName = bodyUnwrapped.head.name.slice(0, -4);
              const ind = ctx.inductives.get(indName);
              if (ind) {
                const numParams = ind.params.length;
                const numCtors = ind.ctors.length;
                const targetIdx = numParams + 1 + numCtors;
                if (bodyUnwrapped.args.length > targetIdx) {
                  const target = simplifyForDisplay(bodyUnwrapped.args[targetIdx], ctx, fuel - 1);
                  const targetUnwrapped = unwrapApp(target);
                  const ctorMeta =
                    targetUnwrapped.head.kind === 'Var'
                      ? ctx.ctorToInductive.get(targetUnwrapped.head.name)
                      : undefined;

                  if (!ctorMeta || ctorMeta.indName !== indName) {
                    // ターゲットが変数などでスタック → 関数呼び出しのまま美しく残す！
                    return EApp(head, ...simpArgs);
                  }

                  // コンストラクタにマッチ！1ステップ展開
                  const ctor = ind.ctors[ctorMeta.ctorIndex];
                  const fieldVals = targetUnwrapped.args.slice(numParams);
                  if (fieldVals.length === ctor.fields.length) {
                    const caseArgs = bodyUnwrapped.args.slice(numParams + 1, numParams + 1 + numCtors);
                    const chosenCase = caseArgs[ctorMeta.ctorIndex];
                    const extraElimArgs = bodyUnwrapped.args.slice(targetIdx + 1);

                    // どのパラメータ位置が target だったか特定（再帰呼び出しを f(..., fv, ...) に畳むため）
                    const origBodyUnwrapped = unwrapApp(body);
                    const origTarget = origBodyUnwrapped.args[targetIdx];
                    const targetParamIdx =
                      origTarget?.kind === 'Var' ? params.indexOf(origTarget.name) : -1;

                    const callArgs: Expr[] = [];
                    for (let fi = 0; fi < fieldVals.length; fi++) {
                      const fv = fieldVals[fi];
                      callArgs.push(fv);
                      if (ctor.isRecursiveField[fi]) {
                        if (targetParamIdx >= 0) {
                          const recCallArgs = simpArgs.slice(0, params.length);
                          recCallArgs[targetParamIdx] = fv;
                          callArgs.push(EApp(head, ...recCallArgs));
                        } else {
                          callArgs.push(
                            EApp(
                              EVar(ind.eliminatorName),
                              ...bodyUnwrapped.args.slice(0, numParams),
                              bodyUnwrapped.args[numParams],
                              ...caseArgs,
                              fv
                            )
                          );
                        }
                      }
                    }

                    const applied =
                      callArgs.length + extraElimArgs.length + restArgs.length > 0
                        ? EApp(chosenCase, ...callArgs, ...extraElimArgs, ...restArgs)
                        : chosenCase;
                    return simplifyForDisplay(applied, ctx, fuel - 1);
                  }
                }
              }
            }
          }
        }
      }

      const simpHead = simplifyForDisplay(head, ctx, fuel - 1);
      if (simpHead.kind === 'Fn') {
        const reduced = subst(simpHead.body, simpHead.param, simpArgs[0]);
        const rest = simpArgs.slice(1);
        return simplifyForDisplay(rest.length > 0 ? EApp(reduced, ...rest) : reduced, ctx, fuel - 1);
      }
      return EApp(simpHead, ...simpArgs);
    }

    case 'Match':
      return expr;
  }
}
