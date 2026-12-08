import { EFn, EPi, formatExpr, type Expr, type Span, type Stmt } from './ast.ts';
import {
  checkExpr,
  checkIsType,
  cloneContext,
  createEmptyContext,
  inferExpr,
  registerInductive,
  ZeroTypeError,
  type CheckSession,
  type HoleGoal,
} from './checker.ts';
import { InductiveError } from './inductive.ts';
import { ZeroSyntaxError } from './lexer.ts';
import { normalize, type ReductionStep, type ZeroContext } from './normalizer.ts';
import { parseExpr, parseProgram } from './parser.ts';
import { ZERO_PRELUDE } from './prelude.ts';

export interface DeclResult {
  kind: 'theorem' | 'def' | 'data' | 'axiom' | 'check' | 'eval';
  name: string;
  type: string;
  value?: string;
  status: 'proved' | 'incomplete' | 'ok';
  holes: HoleGoal[];
  reductionTrace?: ReductionStep[];
  span?: Span;
}

export interface DiagnosticError {
  message: string;
  expected?: string;
  actual?: string;
  hint?: string;
  span?: Span;
}

export interface ZeroRunResult {
  ok: boolean;
  /** すべての定理にエラーも未解決ホール (`?`) もなければ true (完全 Q.E.D.!) */
  allProved: boolean;
  declarations: DeclResult[];
  holes: HoleGoal[];
  errors: DiagnosticError[];
  elapsedMs: number;
}

let cachedPreludeCtx: ZeroContext | null = null;

function getPreludeContext(): ZeroContext {
  if (cachedPreludeCtx) return cloneContext(cachedPreludeCtx);
  const ctx = createEmptyContext();
  const stmts = parseProgram(ZERO_PRELUDE);
  const res = executeStatements(stmts, ctx);
  if (!res.ok) {
    throw new Error(`Internal Prelude Error: ${res.errors.map((e) => e.message).join('\n')}`);
  }
  cachedPreludeCtx = cloneContext(ctx);
  return ctx;
}

function executeStatements(
  stmts: Stmt[],
  ctx: ZeroContext
): { ok: boolean; declarations: DeclResult[]; holes: HoleGoal[]; errors: DiagnosticError[] } {
  const declarations: DeclResult[] = [];
  const allHoles: HoleGoal[] = [];
  const errors: DiagnosticError[] = [];

  for (const stmt of stmts) {
    try {
      switch (stmt.kind) {
        case 'Data': {
          const info = registerInductive(ctx, stmt.name, stmt.params, stmt.ctors, stmt.span);
          declarations.push({
            kind: 'data',
            name: info.name,
            type: formatExpr(info.typeConstructorType),
            value: `自動生成: ${info.eliminatorName} (コンストラクタ: ${info.ctors.map((c) => c.name).join(', ') || 'なし'})`,
            status: 'ok',
            holes: [],
            span: stmt.span,
          });
          break;
        }

        case 'Axiom': {
          const session: CheckSession = { holes: [], topLevelNames: new Set(ctx.bindings.keys()) };
          checkIsType(stmt.type, ctx, session);
          ctx.bindings.set(stmt.name, { type: stmt.type, isAxiom: true });
          declarations.push({
            kind: 'axiom',
            name: stmt.name,
            type: formatExpr(stmt.type),
            status: 'ok',
            holes: [],
            span: stmt.span,
          });
          break;
        }

        case 'Def': {
          // パラメータ付き定義をカリー化した Pi 型 + Fn 式に変換
          let fullType: Expr = stmt.returnType;
          let fullBody: Expr = stmt.body;
          for (let i = stmt.params.length - 1; i >= 0; i--) {
            const p = stmt.params[i];
            fullType = EPi(p.name, p.type, fullType, p.span);
            fullBody = EFn(p.name, p.type, fullBody, p.span);
          }

          const session: CheckSession = { holes: [], topLevelNames: new Set(ctx.bindings.keys()) };
          checkIsType(fullType, ctx, session);
          const elaborated = checkExpr(fullBody, fullType, ctx, session);

          // 未完成ホールがあっても環境には登録（後続の定義で参照できるようにしつつ、値展開は完了時のみ）
          ctx.bindings.set(stmt.name, {
            type: fullType,
            value: session.holes.length === 0 ? elaborated : undefined,
            isTheorem: stmt.isTheorem,
          });

          allHoles.push(...session.holes);
          declarations.push({
            kind: stmt.isTheorem ? 'theorem' : 'def',
            name: stmt.name,
            type: formatExpr(fullType),
            status: session.holes.length > 0 ? 'incomplete' : stmt.isTheorem ? 'proved' : 'ok',
            holes: session.holes,
            span: stmt.span,
          });
          break;
        }

        case 'Check': {
          const session: CheckSession = { holes: [], topLevelNames: new Set(ctx.bindings.keys()) };
          const res = inferExpr(stmt.expr, ctx, session);
          const normType = normalize(res.type, ctx);
          declarations.push({
            kind: 'check',
            name: formatExpr(stmt.expr),
            type: formatExpr(normType),
            status: 'ok',
            holes: session.holes,
            span: stmt.span,
          });
          break;
        }

        case 'Eval': {
          const session: CheckSession = { holes: [], topLevelNames: new Set(ctx.bindings.keys()) };
          const res = inferExpr(stmt.expr, ctx, session);
          const trace: ReductionStep[] = [];
          const val = normalize(res.elaborated, ctx, 2000, trace);
          declarations.push({
            kind: 'eval',
            name: formatExpr(stmt.expr),
            type: formatExpr(normalize(res.type, ctx)),
            value: formatExpr(val),
            status: 'ok',
            holes: session.holes,
            reductionTrace: trace,
            span: stmt.span,
          });
          break;
        }
      }
    } catch (err) {
      if (err instanceof ZeroTypeError) {
        errors.push({
          message: err.message,
          expected: err.expected,
          actual: err.actual,
          hint: err.hint,
          span: err.span ?? stmt.span,
        });
      } else if (err instanceof InductiveError || err instanceof ZeroSyntaxError) {
        errors.push({
          message: err.message,
          span: err.span ?? stmt.span,
        });
      } else {
        errors.push({
          message: err instanceof Error ? err.message : String(err),
          span: stmt.span,
        });
      }
    }
  }

  return {
    ok: errors.length === 0,
    declarations,
    holes: allHoles,
    errors,
  };
}

export interface RunOptions {
  /** 標準ライブラリ (Nat, Bool, add, subst, sym, trans, cong など) を自動ロードするか (default: true) */
  includePrelude?: boolean;
}

/**
 * Zero プログラムをパース・型チェック・証明検証して結果を返すメインエントリポイント！
 */
export function runZeroProgram(source: string, options: RunOptions = {}): ZeroRunResult {
  const start = performance.now();
  const includePrelude = options.includePrelude ?? true;

  try {
    const ctx = includePrelude ? getPreludeContext() : createEmptyContext();
    const stmts = parseProgram(source);
    const res = executeStatements(stmts, ctx);
    const elapsedMs = Math.max(0.1, Number((performance.now() - start).toFixed(2)));

    return {
      ok: res.ok,
      allProved: res.ok && res.holes.length === 0 && res.declarations.length > 0,
      declarations: res.declarations,
      holes: res.holes,
      errors: res.errors,
      elapsedMs,
    };
  } catch (err) {
    const elapsedMs = Math.max(0.1, Number((performance.now() - start).toFixed(2)));
    const diag: DiagnosticError =
      err instanceof ZeroSyntaxError
        ? { message: err.message, span: err.span }
        : { message: err instanceof Error ? err.message : String(err) };

    return {
      ok: false,
      allProved: false,
      declarations: [],
      holes: [],
      errors: [diag],
      elapsedMs,
    };
  }
}

/**
 * 1つの式をステップごとに簡約してトレースを返す（サイトのインタラクティブ簡約ビジュアライザー用！）
 */
export function traceSingleExpr(exprSource: string): {
  ok: boolean;
  type?: string;
  result?: string;
  steps: ReductionStep[];
  error?: string;
} {
  try {
    const ctx = getPreludeContext();
    const expr = parseExpr(exprSource);
    const session: CheckSession = { holes: [], topLevelNames: new Set(ctx.bindings.keys()) };
    const { type, elaborated } = inferExpr(expr, ctx, session);
    const steps: ReductionStep[] = [];
    const result = normalize(elaborated, ctx, 2000, steps);
    return {
      ok: true,
      type: formatExpr(normalize(type, ctx)),
      result: formatExpr(result),
      steps,
    };
  } catch (err) {
    return {
      ok: false,
      steps: [],
      error: err instanceof Error ? err.message : String(err),
    };
  }
}
