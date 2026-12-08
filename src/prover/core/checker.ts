import {
  EFn,
  EPi,
  EType,
  EVar,
  formatExpr,
  unwrapApp,
  type Expr,
  type Span,
} from './ast.ts';
import {
  buildEqualBuiltins,
  buildInductiveInfo,
  desugarMatchToEliminator,
  type InductiveInfo,
} from './inductive.ts';
import { isSubtype, normalize, simplifyForDisplay, subst, whnf, type EnvEntry, type ZeroContext } from './normalizer.ts';

/** Lean 4 の InfoView のように `?` ホールのゴールと手元の前提を表示するための情報 */
export interface HoleGoal {
  name: string;
  expectedType: string;
  normalizedExpectedType: string;
  hypotheses: Array<{ name: string; type: string }>;
  span?: Span;
}

export class ZeroTypeError extends Error {
  span?: Span;
  expected?: string;
  actual?: string;
  hint?: string;

  constructor(
    message: string,
    opts?: { span?: Span; expected?: string; actual?: string; hint?: string }
  ) {
    super(message);
    this.name = 'ZeroTypeError';
    this.span = opts?.span;
    this.expected = opts?.expected;
    this.actual = opts?.actual;
    this.hint = opts?.hint;
  }
}

export function createEmptyContext(): ZeroContext {
  const bindings = new Map<string, EnvEntry>();
  const eqBuiltins = buildEqualBuiltins();
  bindings.set('Equal', { type: eqBuiltins.Equal });
  bindings.set('refl', { type: eqBuiltins.refl });
  bindings.set('Equal.ind', { type: eqBuiltins['Equal.ind'] });

  return {
    bindings,
    inductives: new Map(),
    ctorToInductive: new Map(),
  };
}

export function cloneContext(ctx: ZeroContext): ZeroContext {
  return {
    bindings: new Map(ctx.bindings),
    inductives: new Map(ctx.inductives),
    ctorToInductive: new Map(ctx.ctorToInductive),
  };
}

function extendLocal(ctx: ZeroContext, name: string, type: Expr, value?: Expr): ZeroContext {
  const next = cloneContext(ctx);
  next.bindings.set(name, { type, value });
  return next;
}

/** 現在のローカル仮定（トップレベルの組み込みや定理以外の、手元の引数・帰納仮定など）を抽出 */
function collectLocalHypotheses(
  ctx: ZeroContext,
  topLevelNames: ReadonlySet<string>
): Array<{ name: string; type: string }> {
  const hyps: Array<{ name: string; type: string }> = [];
  for (const [name, entry] of ctx.bindings.entries()) {
    if (!topLevelNames.has(name) && name !== '_') {
      hyps.push({ name, type: formatExpr(simplifyForDisplay(entry.type, ctx)) });
    }
  }
  return hyps;
}

export interface CheckSession {
  holes: HoleGoal[];
  topLevelNames: ReadonlySet<string>;
}

/** 式が「型 (Type u)」であることを検証し、その宇宙レベル u を返す */
export function checkIsType(expr: Expr, ctx: ZeroContext, session: CheckSession): number {
  const inferred = whnf(inferExpr(expr, ctx, session).type, ctx);
  if (inferred.kind !== 'Type') {
    throw new ZeroTypeError(
      `型であるべき場所に "${formatExpr(expr)}" がありますが、その型は "${formatExpr(inferred)}" です。`,
      {
        span: expr.span,
        expected: 'Type',
        actual: formatExpr(inferred),
        hint: 'ここには Nat や Bool、Equal(...) のような「型」を書いてください。',
      }
    );
  }
  return inferred.level;
}

/**
 * 双方向型検査 (Bidirectional Type Checking): CHECK モード
 * 「この式 expr は expectedType の証明になっているか？」を検証し、
 * desugar 済みの純粋なカーネル式を返す！
 */
export function checkExpr(
  expr: Expr,
  expectedType: Expr,
  ctx: ZeroContext,
  session: CheckSession
): Expr {
  const normExpected = whnf(expectedType, ctx);

  // 1. ホール (`?` または `?goal`): ゴールと仮定を記録して続行！
  if (expr.kind === 'Hole') {
    const prettyExpected = simplifyForDisplay(expectedType, ctx);
    session.holes.push({
      name: expr.name ? `?${expr.name}` : '?',
      expectedType: formatExpr(expectedType),
      normalizedExpectedType: formatExpr(prettyExpected),
      hypotheses: collectLocalHypotheses(ctx, session.topLevelNames),
      span: expr.span,
    });
    return expr;
  }

  // 2. 関数 `fn (x) => body` (引数型を省略しても expected の Pi 型から自動推論！)
  if (expr.kind === 'Fn') {
    if (normExpected.kind !== 'Pi') {
      throw new ZeroTypeError(
        `関数を返そうとしていますが、求められている型は関数型ではなく "${formatExpr(normExpected)}" です。`,
        {
          span: expr.span,
          expected: formatExpr(normExpected),
          actual: formatExpr(expr),
          hint: '矢印 (->) のゴールでない場合は、直接その型の値や refl(...) を返してください。',
        }
      );
    }

    let paramType = normExpected.paramType;
    if (expr.paramType) {
      checkIsType(expr.paramType, ctx, session);
      if (!isSubtype(normExpected.paramType, expr.paramType, ctx) || !isSubtype(expr.paramType, normExpected.paramType, ctx)) {
        throw new ZeroTypeError(
          `関数の引数 "${expr.param}" の型がゴールと一致しません。`,
          {
            span: expr.paramType.span ?? expr.span,
            expected: formatExpr(normalize(normExpected.paramType, ctx)),
            actual: formatExpr(normalize(expr.paramType, ctx)),
          }
        );
      }
      paramType = expr.paramType;
    }

    const nextCtx = extendLocal(ctx, expr.param, paramType);
    const expectedBodyType = subst(normExpected.returnType, normExpected.param, EVar(expr.param));
    const checkedBody = checkExpr(expr.body, expectedBodyType, nextCtx, session);
    return EFn(expr.param, paramType, checkedBody, expr.span);
  }

  // 3. let 式: 値を確認してから本体を expectedType でチェック
  if (expr.kind === 'Let') {
    let valType: Expr;
    let checkedVal: Expr;
    if (expr.type) {
      checkIsType(expr.type, ctx, session);
      checkedVal = checkExpr(expr.value, expr.type, ctx, session);
      valType = expr.type;
    } else {
      const res = inferExpr(expr.value, ctx, session);
      checkedVal = res.elaborated;
      valType = res.type;
    }
    const nextCtx = extendLocal(ctx, expr.name, valType, checkedVal);
    const checkedBody = checkExpr(expr.body, expectedType, nextCtx, session);
    return { kind: 'Let', name: expr.name, type: valType, value: checkedVal, body: checkedBody, span: expr.span };
  }

  // 4. induct / match 式: ターゲットの帰納型から動機を自動推論して T.ind に変換・検証！
  if (expr.kind === 'Match') {
    const elaborated = elaborateMatch(expr, expectedType, ctx, session);
    return checkExpr(elaborated, expectedType, ctx, session);
  }

  // 5. その他の式: 型を推論 (infer) して、期待される型と一致するか比較！
  const { type: actualType, elaborated } = inferExpr(expr, ctx, session);
  if (!isSubtype(actualType, expectedType, ctx)) {
    const expStr = formatExpr(simplifyForDisplay(expectedType, ctx));
    const actStr = formatExpr(simplifyForDisplay(actualType, ctx));
    let hint: string | undefined;
    if (expStr.startsWith('Equal(') && actStr.startsWith('Equal(')) {
      hint =
        '両辺の式が計算しきっても一致しません。左辺と右辺をひっくり返すなら sym(...)、関数を適用するなら cong(...)、ステップをつなぐなら trans(...)、あるいは induct による帰納法が必要かも！';
    }
    throw new ZeroTypeError(
      `型の不一致 (Type Mismatch)！\n求められている証明: ${expStr}\nあなたが書いたもの: ${actStr}`,
      {
        span: expr.span,
        expected: expStr,
        actual: actStr,
        hint,
      }
    );
  }
  return elaborated;
}

/**
 * 双方向型検査: INFER モード
 * 「この式 expr はどんな型を持つか？」を推論する。
 */
export function inferExpr(
  expr: Expr,
  ctx: ZeroContext,
  session: CheckSession
): { type: Expr; elaborated: Expr } {
  switch (expr.kind) {
    case 'Type':
      return { type: EType(expr.level + 1), elaborated: expr };

    case 'Var': {
      const entry = ctx.bindings.get(expr.name);
      if (!entry) {
        throw new ZeroTypeError(
          `未定義の変数・定理 "${expr.name}" が使われています。`,
          {
            span: expr.span,
            hint: 'スペルミスがないか、また引数や前提として宣言されているか確認してください。',
          }
        );
      }
      return { type: entry.type, elaborated: expr };
    }

    case 'Hole':
      throw new ZeroTypeError(
        `ホール "${expr.name ? `?${expr.name}` : '?'}" の型を推論できませんでした（関数の引数位置などでは型注釈が必要です）。`,
        { span: expr.span }
      );

    case 'Pi': {
      const lvlA = checkIsType(expr.paramType, ctx, session);
      const nextCtx = extendLocal(ctx, expr.param, expr.paramType);
      const lvlB = checkIsType(expr.returnType, nextCtx, session);
      return { type: EType(Math.max(lvlA, lvlB)), elaborated: expr };
    }

    case 'Fn': {
      if (!expr.paramType) {
        throw new ZeroTypeError(
          `無名関数 "${expr.param} => ..." の引数型が推測できません。fn (${expr.param}: 型) => ... のように型を書いてください。`,
          { span: expr.span }
        );
      }
      checkIsType(expr.paramType, ctx, session);
      const nextCtx = extendLocal(ctx, expr.param, expr.paramType);
      const bodyRes = inferExpr(expr.body, nextCtx, session);
      return {
        type: EPi(expr.param, expr.paramType, bodyRes.type),
        elaborated: EFn(expr.param, expr.paramType, bodyRes.elaborated, expr.span),
      };
    }

    case 'App': {
      const fnRes = inferExpr(expr.fn, ctx, session);
      const fnType = whnf(fnRes.type, ctx);
      if (fnType.kind !== 'Pi') {
        throw new ZeroTypeError(
          `関数ではない式 "${formatExpr(expr.fn)}" (型: ${formatExpr(fnType)}) を呼び出そうとしています！`,
          {
            span: expr.span,
            expected: '関数型 (A -> B)',
            actual: formatExpr(fnType),
            hint: '引数を渡しすぎていないか確認してください。',
          }
        );
      }
      const checkedArg = checkExpr(expr.arg, fnType.paramType, ctx, session);
      const resultType = subst(fnType.returnType, fnType.param, checkedArg);
      return {
        type: resultType,
        elaborated: { kind: 'App', fn: fnRes.elaborated, arg: checkedArg, span: expr.span },
      };
    }

    case 'Let': {
      let valType: Expr;
      let checkedVal: Expr;
      if (expr.type) {
        checkIsType(expr.type, ctx, session);
        checkedVal = checkExpr(expr.value, expr.type, ctx, session);
        valType = expr.type;
      } else {
        const res = inferExpr(expr.value, ctx, session);
        checkedVal = res.elaborated;
        valType = res.type;
      }
      const nextCtx = extendLocal(ctx, expr.name, valType, checkedVal);
      const bodyRes = inferExpr(expr.body, nextCtx, session);
      return {
        type: subst(bodyRes.type, expr.name, checkedVal),
        elaborated: {
          kind: 'Let',
          name: expr.name,
          type: valType,
          value: checkedVal,
          body: bodyRes.elaborated,
          span: expr.span,
        },
      };
    }

    case 'Match': {
      if (!expr.motiveBody) {
        throw new ZeroTypeError(
          `induct / match の戻り型が推論できません。returning (x => 戻り型) を指定するか、型注釈付きの def / theorem 内で使ってください。`,
          { span: expr.span }
        );
      }
      const elaborated = elaborateMatch(expr, null, ctx, session);
      return inferExpr(elaborated, ctx, session);
    }
  }
}

/**
 * `induct target ... { case ... }` を `T.ind(...)` へと展開（Elaborate）する。
 * `returning` が省略されていても、expectedType と変数 target から自動で動機 (Motive) を作る！
 */
function elaborateMatch(
  expr: Extract<Expr, { kind: 'Match' }>,
  expectedType: Expr | null,
  ctx: ZeroContext,
  session: CheckSession
): Expr {
  const targetRes = inferExpr(expr.target, ctx, session);
  const targetType = whnf(targetRes.type, ctx);
  const { head, args: typeParamArgs } = unwrapApp(targetType);

  if (head.kind !== 'Var' || !ctx.inductives.has(head.name)) {
    throw new ZeroTypeError(
      `induct / match の対象 "${formatExpr(expr.target)}" の型 "${formatExpr(targetType)}" は帰納型 (data) ではありません。`,
      { span: expr.target.span ?? expr.span }
    );
  }

  const indInfo = ctx.inductives.get(head.name)!;

  let motive: Expr;
  if (expr.motiveParam && expr.motiveBody) {
    motive = EFn(expr.motiveParam, targetType, expr.motiveBody, expr.span);
  } else if (expectedType) {
    // ターゲットが変数なら、期待型の中に現れるその変数を束縛する依存動機を自動構築！
    // 例: target = n, expected = Equal(Nat, add(n, 0), n)
    //  ==> motive = fn (n: Nat) => Equal(Nat, add(n, 0), n)
    const motiveParam = expr.target.kind === 'Var' ? expr.target.name : '_m';
    motive = EFn(motiveParam, targetType, expectedType, expr.span);
  } else {
    throw new ZeroTypeError(
      `induct / match の戻り型 (returning) を決定できませんでした。`,
      { span: expr.span }
    );
  }

  return desugarMatchToEliminator(indInfo, typeParamArgs, targetRes.elaborated, motive, expr.cases, expr.span);
}

/** 帰納型 `data` をコンテキストに登録し、型・コンストラクタ・Eliminator を全部生やす */
export function registerInductive(
  ctx: ZeroContext,
  name: string,
  params: Parameters<typeof buildInductiveInfo>[1],
  ctors: Parameters<typeof buildInductiveInfo>[2],
  span?: Span
): InductiveInfo {
  const info = buildInductiveInfo(name, params, ctors, span);

  // パラメータ型と各フィールド型が妥当な型であることを簡易チェック
  const session: CheckSession = { holes: [], topLevelNames: new Set(ctx.bindings.keys()) };
  const tempCtx = cloneContext(ctx);
  tempCtx.bindings.set(info.name, { type: info.typeConstructorType });
  checkIsType(info.typeConstructorType, tempCtx, session);

  for (const ctor of info.ctors) {
    checkIsType(ctor.type, tempCtx, session);
  }

  ctx.inductives.set(info.name, info);
  ctx.bindings.set(info.name, { type: info.typeConstructorType });
  ctx.bindings.set(info.eliminatorName, { type: info.eliminatorType });

  info.ctors.forEach((ctor, idx) => {
    // 完全修飾名 `Nat.zero` と短縮名 `zero` の両方を登録！
    ctx.bindings.set(ctor.qualifiedName, { type: ctor.type });
    ctx.bindings.set(ctor.name, { type: ctor.type, value: EVar(ctor.qualifiedName) });
    ctx.ctorToInductive.set(ctor.qualifiedName, { indName: info.name, ctorIndex: idx });
    ctx.ctorToInductive.set(ctor.name, { indName: info.name, ctorIndex: idx });
  });

  return info;
}
