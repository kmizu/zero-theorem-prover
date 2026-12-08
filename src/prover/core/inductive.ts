import {
  EApp,
  EArrow,
  EFn,
  EPi,
  EType,
  EVar,
  formatExpr,
  unwrapApp,
  type CtorDecl,
  type Expr,
  type MatchCase,
  type ParamDecl,
  type Span,
} from './ast.ts';

/** コンパイル済みの帰納型メタデータ */
export interface CtorInfo {
  name: string;
  qualifiedName: string;
  fields: ParamDecl[];
  /** 各フィールドが自分自身の型 (T) への再帰フィールドかどうか */
  isRecursiveField: boolean[];
  /** コンストラクタ全体の型 */
  type: Expr;
}

export interface InductiveInfo {
  name: string;
  params: ParamDecl[];
  ctors: CtorInfo[];
  /** 型コンストラクタ T 自体の型 (例: (A: Type) -> Type) */
  typeConstructorType: Expr;
  /** 自動生成された帰納法 / Eliminator `T.ind` の型 */
  eliminatorName: string;
  eliminatorType: Expr;
}

export class InductiveError extends Error {
  span?: Span;
  constructor(message: string, span?: Span) {
    super(message);
    this.name = 'InductiveError';
    this.span = span;
  }
}

/**
 * 厳密正性チェック (Strict Positivity Check)
 *
 * もし `data Bad { mk(f: Bad -> False) : Bad }` のように、
 * 自分の型 `Bad` が関数の「引数側（左側）」に現れると、
 * 停止しない無限ループを使って「矛盾 (False)」を証明できてしまいます！
 * それを防ぐのが CIC の厳密正性チェックです。
 */
function containsName(expr: Expr, name: string): boolean {
  switch (expr.kind) {
    case 'Type':
    case 'Hole':
      return false;
    case 'Var':
      return expr.name === name;
    case 'App':
      return containsName(expr.fn, name) || containsName(expr.arg, name);
    case 'Fn':
      return (expr.paramType ? containsName(expr.paramType, name) : false) || (expr.param !== name && containsName(expr.body, name));
    case 'Pi':
      return containsName(expr.paramType, name) || (expr.param !== name && containsName(expr.returnType, name));
    case 'Let':
      return (
        containsName(expr.value, name) ||
        (expr.type ? containsName(expr.type, name) : false) ||
        (expr.name !== name && containsName(expr.body, name))
      );
    case 'Match':
      return containsName(expr.target, name) || expr.cases.some((c) => containsName(c.body, name));
  }
}

function checkStrictPositivity(fieldType: Expr, typeName: string, ctorName: string, span?: Span): boolean {
  // 直接再帰: T または T(p1, p2, ...)
  const { head, args } = unwrapApp(fieldType);
  if (head.kind === 'Var' && head.name === typeName) {
    for (const a of args) {
      if (containsName(a, typeName)) {
        throw new InductiveError(
          `厳密正性違反 (${typeName}.${ctorName}): 型パラメータの内部に自己参照 "${typeName}" は書けません。`,
          span
        );
      }
    }
    return true; // 直接再帰フィールド！
  }

  // 関数型の場合: 左辺（引数）に typeName が現れたら NG（負の出現 = パラドックスの原因！）
  if (fieldType.kind === 'Pi') {
    if (containsName(fieldType.paramType, typeName)) {
      throw new InductiveError(
        `パラドックス防止！(厳密正性違反: ${typeName}.${ctorName})\n` +
          `フィールドの型 "${formatExpr(fieldType)}" で、"${typeName}" が矢印の左側（引数）に出現しています。\n` +
          `これを許すと無限ループから False（矛盾）を偽造できてしまうため、CIC では禁止されています！`,
        span
      );
    }
    if (containsName(fieldType.returnType, typeName)) {
      throw new InductiveError(
        `現在この教育用カーネルでは、関数を返す高階再帰フィールド "${formatExpr(fieldType)}" は非対応です（直接再帰フィールドを使ってください）。`,
        span
      );
    }
    return false;
  }

  if (containsName(fieldType, typeName)) {
    throw new InductiveError(
      `厳密正性違反 (${typeName}.${ctorName}): フィールド "${formatExpr(fieldType)}" に不正な自己参照があります。`,
      span
    );
  }
  return false;
}

/**
 * `data T(params...) { ctors... }` から以下を自動構築する：
 *   1. 型コンストラクタ T の型
 *   2. 各コンストラクタ c の型
 *   3. 帰納法原理 / Eliminator `T.ind` の型
 */
export function buildInductiveInfo(
  name: string,
  params: ParamDecl[],
  ctors: CtorDecl[],
  span?: Span
): InductiveInfo {
  // T(p1, p2, ...)
  const appliedType: Expr =
    params.length === 0 ? EVar(name, span) : EApp(EVar(name, span), ...params.map((p) => EVar(p.name, p.span)));

  // 型コンストラクタの型: (p1: P1) -> ... -> Type 0
  let typeConstructorType: Expr = EType(0, span);
  for (let i = params.length - 1; i >= 0; i--) {
    typeConstructorType = EPi(params[i].name, params[i].type, typeConstructorType, params[i].span);
  }

  // 各コンストラクタ情報の構築
  const ctorInfos: CtorInfo[] = ctors.map((c) => {
    const isRecursiveField = c.fields.map((f) => checkStrictPositivity(f.type, name, c.name, f.span ?? c.span));

    // 戻り型の検証（明示されている場合は T(...) と一致するか簡単に確認）
    const retType = c.returnType ?? appliedType;
    const { head: retHead } = unwrapApp(retType);
    if (retHead.kind !== 'Var' || retHead.name !== name) {
      throw new InductiveError(
        `コンストラクタ "${c.name}" の戻り型は "${name}" である必要があります（実際: ${formatExpr(retType)}）`,
        c.span
      );
    }

    // コンストラクタの型: (params...) -> (fields...) -> T(params...)
    let fullCtorType: Expr = appliedType;
    for (let i = c.fields.length - 1; i >= 0; i--) {
      fullCtorType = EPi(c.fields[i].name, c.fields[i].type, fullCtorType, c.fields[i].span);
    }
    for (let i = params.length - 1; i >= 0; i--) {
      fullCtorType = EPi(params[i].name, params[i].type, fullCtorType, params[i].span);
    }

    return {
      name: c.name,
      qualifiedName: `${name}.${c.name}`,
      fields: c.fields,
      isRecursiveField,
      type: fullCtorType,
    };
  });

  // Eliminator `T.ind` の型を自動構築！
  // (p1: P1) -> ...
  //   -> (Goal: (x: T(p...)) -> Type 1)
  //   -> (case_c1: ...) -> ... -> (case_ck: ...)
  //   -> (target: T(p...))
  //   -> Goal(target)
  const motiveVar = EVar('Goal');
  const targetVar = EVar('target');

  let elimType: Expr = EPi('target', appliedType, EApp(motiveVar, targetVar));

  // 各コンストラクタのケース関数型を後ろから包む
  for (let ci = ctorInfos.length - 1; ci >= 0; ci--) {
    const c = ctorInfos[ci];
    const ctorAppliedArgs = [
      ...params.map((p) => EVar(p.name)),
      ...c.fields.map((f) => EVar(f.name)),
    ];
    const ctorAppExpr =
      ctorAppliedArgs.length === 0 ? EVar(c.qualifiedName) : EApp(EVar(c.qualifiedName), ...ctorAppliedArgs);

    let caseType: Expr = EApp(motiveVar, ctorAppExpr);

    // フィールドと、再帰フィールドに対する帰納仮定 (ih) を後ろから包む
    for (let fi = c.fields.length - 1; fi >= 0; fi--) {
      const f = c.fields[fi];
      if (c.isRecursiveField[fi]) {
        caseType = EPi(`ih_${f.name}`, EApp(motiveVar, EVar(f.name)), caseType);
      }
      caseType = EPi(f.name, f.type, caseType);
    }

    elimType = EPi(`case_${c.name}`, caseType, elimType);
  }

  // Goal: (x: T(p...)) -> Type 1  (Cumulativity により Type 0 を返す動機もそのまま通る！)
  const motiveType = EPi('_x', appliedType, EType(1));
  elimType = EPi('Goal', motiveType, elimType);

  // 型パラメータ (p1: P1) -> ...
  for (let i = params.length - 1; i >= 0; i--) {
    elimType = EPi(params[i].name, params[i].type, elimType);
  }

  return {
    name,
    params,
    ctors: ctorInfos,
    typeConstructorType,
    eliminatorName: `${name}.ind`,
    eliminatorType: elimType,
  };
}

/**
 * 組み込み等式型 Equal の定義
 *   Equal     : (A: Type) -> A -> A -> Type
 *   refl      : (A: Type) -> (x: A) -> Equal(A, x, x)
 *   Equal.ind : (A: Type) -> (x: A) -> (P: (y: A) -> Equal(A, x, y) -> Type 1)
 *            -> (base: P(x, refl(A, x))) -> (y: A) -> (eq: Equal(A, x, y)) -> P(y, eq)
 */
export function buildEqualBuiltins(): Record<'Equal' | 'refl' | 'Equal.ind', Expr> {
  const A = EVar('A');
  const x = EVar('x');
  const y = EVar('y');
  const P = EVar('P');
  const eq = EVar('eq');
  const Equal = EVar('Equal');
  const refl = EVar('refl');

  return {
    Equal: EPi('A', EType(0), EArrow(A, EArrow(A, EType(0)))),
    refl: EPi('A', EType(0), EPi('x', A, EApp(Equal, A, x, x))),
    'Equal.ind': EPi(
      'A',
      EType(0),
      EPi(
        'x',
        A,
        EPi(
          'P',
          EPi('y', A, EArrow(EApp(Equal, A, x, y), EType(1))),
          EPi(
            'base',
            EApp(P, x, EApp(refl, A, x)),
            EPi('y', A, EPi('eq', EApp(Equal, A, x, y), EApp(P, y, eq)))
          )
        )
      )
    ),
  };
}

/**
 * 優しい構文 `induct target returning (x => ...) { case ... }` を
 * 純粋なカーネル式 `T.ind(params..., Goal, case1, case2, ..., target)` に変換する！
 */
export function desugarMatchToEliminator(
  indInfo: InductiveInfo,
  typeParamArgs: Expr[],
  target: Expr,
  motive: Expr,
  cases: MatchCase[],
  span?: Span
): Expr {
  const caseByName = new Map<string, MatchCase>();
  for (const c of cases) {
    // `Nat.zero` でも `zero` でも受け付ける
    const shortName = c.ctorName.startsWith(`${indInfo.name}.`)
      ? c.ctorName.slice(indInfo.name.length + 1)
      : c.ctorName;
    if (caseByName.has(shortName)) {
      throw new InductiveError(`case "${shortName}" が重複しています`, c.span ?? span);
    }
    caseByName.set(shortName, c);
  }

  // 全コンストラクタが網羅されているかチェック（網羅性チェック / Exhaustiveness Check!）
  const validNames = new Set(indInfo.ctors.map((c) => c.name));
  for (const [given, mc] of caseByName.entries()) {
    if (!validNames.has(given)) {
      throw new InductiveError(
        `型 "${indInfo.name}" にコンストラクタ "${given}" は存在しません（有効: ${indInfo.ctors.map((c) => c.name).join(', ') || 'なし'}）`,
        mc.span ?? span
      );
    }
  }

  const caseExprs: Expr[] = [];
  for (const ctor of indInfo.ctors) {
    const mc = caseByName.get(ctor.name);
    if (!mc) {
      throw new InductiveError(
        `網羅性エラー: 型 "${indInfo.name}" のケース "case ${ctor.name}" が抜けています！すべてのケースを証明してください。`,
        span
      );
    }

    // 必要なバインダ数を計算: フィールド数 + 再帰フィールド数(ih)
    const recCount = ctor.isRecursiveField.filter(Boolean).length;
    const expectedBinders = ctor.fields.length + recCount;

    // もし再帰フィールドの ih を省略している場合は、フィールドだけの数も許容し、自動で `_ih` を補う
    let binders = [...mc.binders];
    if (binders.length === ctor.fields.length && recCount > 0) {
      // フィールド名だけ書いた場合（非再帰的な match）→ 各再帰フィールドの後ろにダミー `_ih` を挿入
      const expanded: string[] = [];
      let idx = 0;
      for (let fi = 0; fi < ctor.fields.length; fi++) {
        expanded.push(binders[idx++]);
        if (ctor.isRecursiveField[fi]) {
          expanded.push(`_ih_${fi}`);
        }
      }
      binders = expanded;
    } else if (binders.length !== expectedBinders) {
      const recHint =
        recCount > 0
          ? `（フィールド ${ctor.fields.length}個 + 帰納仮定 ${recCount}個 = 計 ${expectedBinders}個、または帰納仮定を省略して ${ctor.fields.length}個）`
          : `（フィールド ${ctor.fields.length}個）`;
      throw new InductiveError(
        `case "${ctor.name}" の引数数が合いません！ 実際: ${mc.binders.length}個 / 期待: ${recHint}`,
        mc.span ?? span
      );
    }

    // バインダをネストした無名関数 (双方向型検査が型を自動で埋めてくれる!) に変換
    let fnBody: Expr = mc.body;
    for (let i = binders.length - 1; i >= 0; i--) {
      fnBody = EFn(binders[i], null, fnBody, mc.span);
    }
    caseExprs.push(fnBody);
  }

  return EApp(EVar(indInfo.eliminatorName, span), ...typeParamArgs, motive, ...caseExprs, target);
}
