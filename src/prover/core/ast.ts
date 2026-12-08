/**
 * Zero Theorem Prover — Core AST & Pretty Printer
 *
 * Lean 4 / Coq と同じ Calculus of Inductive Constructions (CIC) を、
 * 普通の TypeScript プログラマーが一目で読めるデータ構造で表現しています。
 */

export interface Span {
  line: number;
  col: number;
}

export interface MatchCase {
  ctorName: string;
  /** コンストラクタの引数 + 再帰フィールドに対する帰納仮定(ih)の束縛名 */
  binders: string[];
  body: Expr;
  span?: Span;
}

/**
 * 式 (Expr): 値も型も定理も証明も、すべてこの1つの型で表す！
 */
export type Expr =
  | { kind: 'Type'; level: number; span?: Span }
  | { kind: 'Var'; name: string; span?: Span }
  | { kind: 'Fn'; param: string; paramType: Expr | null; body: Expr; span?: Span }
  | { kind: 'Pi'; param: string; paramType: Expr; returnType: Expr; span?: Span }
  | { kind: 'App'; fn: Expr; arg: Expr; span?: Span }
  | { kind: 'Let'; name: string; type: Expr | null; value: Expr; body: Expr; span?: Span }
  | { kind: 'Hole'; name: string; span?: Span }
  | {
      kind: 'Match';
      target: Expr;
      /** 依存帰納法で戻り値の型がターゲットに依存する場合の動機: returning (x => Goal(x)) */
      motiveParam?: string;
      motiveBody?: Expr;
      cases: MatchCase[];
      span?: Span;
    };

export interface ParamDecl {
  name: string;
  type: Expr;
  span?: Span;
}

export interface CtorDecl {
  name: string;
  fields: ParamDecl[];
  /** コンストラクタの戻り型（省略時は宣言中の型 + パラメータ） */
  returnType?: Expr;
  span?: Span;
}

export type Stmt =
  | {
      kind: 'Data';
      name: string;
      params: ParamDecl[];
      ctors: CtorDecl[];
      span?: Span;
    }
  | {
      kind: 'Def';
      isTheorem: boolean;
      name: string;
      params: ParamDecl[];
      returnType: Expr;
      body: Expr;
      span?: Span;
    }
  | {
      kind: 'Axiom';
      name: string;
      type: Expr;
      span?: Span;
    }
  | {
      kind: 'Check';
      expr: Expr;
      span?: Span;
    }
  | {
      kind: 'Eval';
      expr: Expr;
      span?: Span;
    };

// ---------- AST ヘルパー ----------

export const EType = (level = 0, span?: Span): Expr => ({ kind: 'Type', level, span });
export const EVar = (name: string, span?: Span): Expr => ({ kind: 'Var', name, span });
export const EFn = (param: string, paramType: Expr | null, body: Expr, span?: Span): Expr => ({
  kind: 'Fn',
  param,
  paramType,
  body,
  span,
});
export const EPi = (param: string, paramType: Expr, returnType: Expr, span?: Span): Expr => ({
  kind: 'Pi',
  param,
  paramType,
  returnType,
  span,
});
export const EArrow = (from: Expr, to: Expr, span?: Span): Expr => EPi('_', from, to, span);
export const EApp = (fn: Expr, ...args: Expr[]): Expr =>
  args.reduce<Expr>((acc, arg) => ({ kind: 'App', fn: acc, arg, span: acc.span }), fn);

export function unwrapApp(expr: Expr): { head: Expr; args: Expr[] } {
  const args: Expr[] = [];
  let cur = expr;
  while (cur.kind === 'App') {
    args.push(cur.arg);
    cur = cur.fn;
  }
  args.reverse();
  return { head: cur, args };
}

/** 自由変数一覧を返す */
export function freeVars(expr: Expr): Set<string> {
  switch (expr.kind) {
    case 'Type':
    case 'Hole':
      return new Set();
    case 'Var':
      return new Set([expr.name]);
    case 'App': {
      const s = freeVars(expr.fn);
      for (const v of freeVars(expr.arg)) s.add(v);
      return s;
    }
    case 'Fn': {
      const s = expr.paramType ? freeVars(expr.paramType) : new Set<string>();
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
    case 'Let': {
      const s = freeVars(expr.value);
      if (expr.type) for (const v of freeVars(expr.type)) s.add(v);
      for (const v of freeVars(expr.body)) {
        if (v !== expr.name) s.add(v);
      }
      return s;
    }
    case 'Match': {
      const s = freeVars(expr.target);
      if (expr.motiveBody) {
        for (const v of freeVars(expr.motiveBody)) {
          if (v !== expr.motiveParam) s.add(v);
        }
      }
      for (const c of expr.cases) {
        const bound = new Set(c.binders);
        for (const v of freeVars(c.body)) {
          if (!bound.has(v)) s.add(v);
        }
      }
      return s;
    }
  }
}

/** succ(succ(zero)) のような閉じた自然数を読みやすい数字 "2" に戻せるか試す */
function tryExtractNatLiteral(expr: Expr): number | null {
  let n = 0;
  let cur = expr;
  while (cur.kind === 'App' && cur.fn.kind === 'Var' && (cur.fn.name === 'succ' || cur.fn.name === 'Nat.succ')) {
    n++;
    cur = cur.arg;
    if (n > 2000) return null;
  }
  if (cur.kind === 'Var' && (cur.name === 'zero' || cur.name === 'Nat.zero')) {
    return n;
  }
  return null;
}

const PRETTY_SHORT_NAMES: Record<string, string> = {
  'Nat.zero': 'zero',
  'Nat.succ': 'succ',
  'Bool.true': 'true',
  'Bool.false': 'false',
  'Unit.unit': 'unit',
  'And.pair': 'pair',
  'Or.inl': 'inl',
  'Or.inr': 'inr',
  'List.nil': 'nil',
  'List.cons': 'cons',
};

/** 式を人間が読みやすい文字列に整形する */
export function formatExpr(expr: Expr): string {
  const natNum = tryExtractNatLiteral(expr);
  if (natNum !== null) return String(natNum);

  switch (expr.kind) {
    case 'Type':
      return expr.level === 0 ? 'Type' : `Type ${expr.level}`;
    case 'Var':
      return PRETTY_SHORT_NAMES[expr.name] ?? expr.name;
    case 'Hole':
      return expr.name ? `?${expr.name}` : '?';
    case 'Fn': {
      const paramStr = expr.paramType ? `(${expr.param}: ${formatExpr(expr.paramType)})` : `(${expr.param})`;
      return `fn ${paramStr} => ${formatExpr(expr.body)}`;
    }
    case 'Pi': {
      const usesParam = expr.param !== '_' && freeVars(expr.returnType).has(expr.param);
      if (!usesParam) {
        const left =
          expr.paramType.kind === 'Pi' || expr.paramType.kind === 'Fn'
            ? `(${formatExpr(expr.paramType)})`
            : formatExpr(expr.paramType);
        return `${left} -> ${formatExpr(expr.returnType)}`;
      }
      return `(${expr.param}: ${formatExpr(expr.paramType)}) -> ${formatExpr(expr.returnType)}`;
    }
    case 'App': {
      const { head, args } = unwrapApp(expr);
      const headStr =
        head.kind === 'Fn' || head.kind === 'Pi' || head.kind === 'Let'
          ? `(${formatExpr(head)})`
          : formatExpr(head);
      return `${headStr}(${args.map(formatExpr).join(', ')})`;
    }
    case 'Let': {
      const ty = expr.type ? `: ${formatExpr(expr.type)}` : '';
      return `let ${expr.name}${ty} = ${formatExpr(expr.value)}; ${formatExpr(expr.body)}`;
    }
    case 'Match': {
      const casesStr = expr.cases
        .map((c) => {
          const b = c.binders.length > 0 ? `(${c.binders.join(', ')})` : '';
          return `case ${c.ctorName}${b} => ${formatExpr(c.body)}`;
        })
        .join(' ');
      return `induct ${formatExpr(expr.target)} { ${casesStr} }`;
    }
  }
}

/** 整数リテラル n を zero / succ(zero) / ... の Expr に変換する */
export function natLiteralToExpr(n: number, span?: Span): Expr {
  let e: Expr = EVar('zero', span);
  for (let i = 0; i < n; i++) {
    e = { kind: 'App', fn: EVar('succ', span), arg: e, span };
  }
  return e;
}
