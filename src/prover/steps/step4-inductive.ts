/**
 * ============================================================
 * Step 4: 帰納型と数学的帰納法 (CIC: Calculus of Inductive Constructions)
 * ============================================================
 *
 * Step 3 の CoC に「データの定義（帰納型）」と「ドミノ倒し（帰納法 / Eliminator）」を
 * 足したものが、Lean 4 や Coq の心臓部である **CIC** です！
 *
 * ここでは最小限の帰納型として：
 *   1. Nat  : zero, succ(n)     + Nat.ind (数学的帰納法！)
 *   2. Equal: refl(A, x)        + Equal.ind (等しいものの書き換え！)
 * を追加し、なんと TypeScript だけで
 *
 *   「すべての自然数 n について、n + 0 = n である」
 *
 * を完全に機械検証してみせます！
 */

export type CicExpr =
  | { kind: 'Type'; level: number }
  | { kind: 'Var'; name: string }
  | { kind: 'Fn'; param: string; paramType: CicExpr; body: CicExpr }
  | { kind: 'Pi'; param: string; paramType: CicExpr; returnType: CicExpr }
  | { kind: 'App'; fn: CicExpr; arg: CicExpr }
  | { kind: 'Const'; name: BuiltinConst };

export type BuiltinConst = 'Nat' | 'zero' | 'succ' | 'Nat.ind' | 'Equal' | 'refl' | 'Equal.ind';

export interface CicEnvEntry {
  type: CicExpr;
  value?: CicExpr;
}

export type CicEnv = ReadonlyMap<string, CicEnvEntry>;

// ---------- AST ヘルパー ----------

export const CType = (level = 0): CicExpr => ({ kind: 'Type', level });
export const CVar = (name: string): CicExpr => ({ kind: 'Var', name });
export const CFn = (param: string, paramType: CicExpr, body: CicExpr): CicExpr => ({
  kind: 'Fn',
  param,
  paramType,
  body,
});
export const CPi = (param: string, paramType: CicExpr, returnType: CicExpr): CicExpr => ({
  kind: 'Pi',
  param,
  paramType,
  returnType,
});
export const CArrow = (from: CicExpr, to: CicExpr): CicExpr => CPi('_', from, to);
export const CApp = (fn: CicExpr, ...args: CicExpr[]): CicExpr =>
  args.reduce<CicExpr>((acc, arg) => ({ kind: 'App', fn: acc, arg }), fn);
export const CConst = (name: BuiltinConst): CicExpr => ({ kind: 'Const', name });

/**
 * CIC の組み込み公理（Nat と Equal の型定義）
 *
 * - Nat.ind は「ドミノ倒し（数学的帰納法）」そのもの！
 *   1. 証明したい性質 Goal : Nat -> Type
 *   2. 0番目のドミノ   base : Goal(zero)
 *   3. ドミノの連鎖    step : (k: Nat) -> Goal(k) -> Goal(succ(k))
 *   4. 任意の自然数    n    : Nat
 *   ==> 結論: Goal(n) が成り立つ！
 */
export function typeOfBuiltin(name: BuiltinConst): CicExpr {
  const Nat = CConst('Nat');
  const zero = CConst('zero');
  const succ = CConst('succ');
  const Equal = CConst('Equal');
  const refl = CConst('refl');

  switch (name) {
    case 'Nat':
      return CType(0);
    case 'zero':
      return Nat;
    case 'succ':
      return CArrow(Nat, Nat);
    case 'Nat.ind':
      return CPi(
        'Goal',
        CArrow(Nat, CType(0)),
        CPi(
          'base',
          CApp(CVar('Goal'), zero),
          CPi(
            'step',
            CPi('k', Nat, CArrow(CApp(CVar('Goal'), CVar('k')), CApp(CVar('Goal'), CApp(succ, CVar('k'))))),
            CPi('n', Nat, CApp(CVar('Goal'), CVar('n')))
          )
        )
      );
    case 'Equal':
      return CPi('A', CType(0), CArrow(CVar('A'), CArrow(CVar('A'), CType(0))));
    case 'refl':
      return CPi('A', CType(0), CPi('x', CVar('A'), CApp(Equal, CVar('A'), CVar('x'), CVar('x'))));
    case 'Equal.ind':
      return CPi(
        'A',
        CType(0),
        CPi(
          'x',
          CVar('A'),
          CPi(
            'P',
            CPi('y', CVar('A'), CArrow(CApp(Equal, CVar('A'), CVar('x'), CVar('y')), CType(0))),
            CPi(
              'base',
              CApp(CVar('P'), CVar('x'), CApp(refl, CVar('A'), CVar('x'))),
              CPi(
                'y',
                CVar('A'),
                CPi('eq', CApp(Equal, CVar('A'), CVar('x'), CVar('y')), CApp(CVar('P'), CVar('y'), CVar('eq')))
              )
            )
          )
        )
      );
  }
}

// ---------- 代入・評価（β簡約 + ι簡約：帰納法の計算ルール！） ----------

function freeVarsCic(expr: CicExpr): Set<string> {
  switch (expr.kind) {
    case 'Type':
    case 'Const':
      return new Set();
    case 'Var':
      return new Set([expr.name]);
    case 'App':
      return new Set([...freeVarsCic(expr.fn), ...freeVarsCic(expr.arg)]);
    case 'Fn': {
      const s = freeVarsCic(expr.paramType);
      for (const v of freeVarsCic(expr.body)) if (v !== expr.param) s.add(v);
      return s;
    }
    case 'Pi': {
      const s = freeVarsCic(expr.paramType);
      for (const v of freeVarsCic(expr.returnType)) if (v !== expr.param) s.add(v);
      return s;
    }
  }
}

function freshNameCic(base: string, avoid: Set<string>): string {
  let c = base === '_' ? '_x' : `${base}'`;
  while (avoid.has(c)) c += "'";
  return c;
}

export function substCic(expr: CicExpr, target: string, rep: CicExpr): CicExpr {
  switch (expr.kind) {
    case 'Type':
    case 'Const':
      return expr;
    case 'Var':
      return expr.name === target ? rep : expr;
    case 'App':
      return { kind: 'App', fn: substCic(expr.fn, target, rep), arg: substCic(expr.arg, target, rep) };
    case 'Fn': {
      const pt = substCic(expr.paramType, target, rep);
      if (expr.param === target) return CFn(expr.param, pt, expr.body);
      const repFree = freeVarsCic(rep);
      if (repFree.has(expr.param)) {
        const fresh = freshNameCic(expr.param, new Set([...repFree, ...freeVarsCic(expr.body), target]));
        return CFn(fresh, pt, substCic(substCic(expr.body, expr.param, CVar(fresh)), target, rep));
      }
      return CFn(expr.param, pt, substCic(expr.body, target, rep));
    }
    case 'Pi': {
      const pt = substCic(expr.paramType, target, rep);
      if (expr.param === target) return CPi(expr.param, pt, expr.returnType);
      const repFree = freeVarsCic(rep);
      if (repFree.has(expr.param)) {
        const fresh = freshNameCic(expr.param, new Set([...repFree, ...freeVarsCic(expr.returnType), target]));
        return CPi(fresh, pt, substCic(substCic(expr.returnType, expr.param, CVar(fresh)), target, rep));
      }
      return CPi(expr.param, pt, substCic(expr.returnType, target, rep));
    }
  }
}

/** 関数呼び出しの連鎖 f(a)(b)(c) を { head: f, args: [a, b, c] } に分解する */
function unwrapApp(expr: CicExpr): { head: CicExpr; args: CicExpr[] } {
  const args: CicExpr[] = [];
  let cur = expr;
  while (cur.kind === 'App') {
    args.push(cur.arg);
    cur = cur.fn;
  }
  args.reverse();
  return { head: cur, args };
}

/**
 * CIC の計算エンジン（正規化）:
 *   - β簡約: (fn (x) => body)(arg)  ==>  body[x := arg]
 *   - ι簡約 (Nat.ind):
 *       Nat.ind(Goal, base, step, zero)    ==>  base
 *       Nat.ind(Goal, base, step, succ(k)) ==>  step(k, Nat.ind(Goal, base, step, k))
 *   - ι簡約 (Equal.ind):
 *       Equal.ind(A, x, P, base, y, refl(A', x')) ==> base
 */
export function normalizeCic(expr: CicExpr, env: CicEnv = new Map(), fuel = 400): CicExpr {
  if (fuel <= 0) return expr;

  switch (expr.kind) {
    case 'Type':
    case 'Const':
      return expr;
    case 'Var': {
      const entry = env.get(expr.name);
      return entry?.value ? normalizeCic(entry.value, env, fuel - 1) : expr;
    }
    case 'Fn':
      return CFn(expr.param, normalizeCic(expr.paramType, env, fuel - 1), normalizeCic(expr.body, env, fuel - 1));
    case 'Pi':
      return CPi(
        expr.param,
        normalizeCic(expr.paramType, env, fuel - 1),
        normalizeCic(expr.returnType, env, fuel - 1)
      );
    case 'App': {
      const fnVal = normalizeCic(expr.fn, env, fuel - 1);
      const argVal = normalizeCic(expr.arg, env, fuel - 1);

      if (fnVal.kind === 'Fn') {
        return normalizeCic(substCic(fnVal.body, fnVal.param, argVal), env, fuel - 1);
      }

      const rebuilt: CicExpr = { kind: 'App', fn: fnVal, arg: argVal };
      const { head, args } = unwrapApp(rebuilt);

      // ★ Nat.ind の計算ルール (ι-reduction)
      if (head.kind === 'Const' && head.name === 'Nat.ind' && args.length >= 4) {
        const [goal, base, step, target, ...rest] = args;
        if (target.kind === 'Const' && target.name === 'zero') {
          return normalizeCic(CApp(base, ...rest), env, fuel - 1);
        }
        if (target.kind === 'App' && target.fn.kind === 'Const' && target.fn.name === 'succ') {
          const k = target.arg;
          const recCall = CApp(CConst('Nat.ind'), goal, base, step, k);
          return normalizeCic(CApp(step, k, recCall, ...rest), env, fuel - 1);
        }
      }

      // ★ Equal.ind の計算ルール (ι-reduction)
      if (head.kind === 'Const' && head.name === 'Equal.ind' && args.length >= 6) {
        const [, , , base, , eqProof, ...rest] = args;
        const eqUnwrapped = unwrapApp(eqProof);
        if (eqUnwrapped.head.kind === 'Const' && eqUnwrapped.head.name === 'refl') {
          return normalizeCic(CApp(base, ...rest), env, fuel - 1);
        }
      }

      return rebuilt;
    }
  }
}

export function alphaEqualCic(a: CicExpr, b: CicExpr): boolean {
  if (a.kind !== b.kind) return false;
  switch (a.kind) {
    case 'Type':
      return a.level === (b as typeof a).level;
    case 'Const':
      return a.name === (b as typeof a).name;
    case 'Var':
      return a.name === (b as typeof a).name;
    case 'App':
      return alphaEqualCic(a.fn, (b as typeof a).fn) && alphaEqualCic(a.arg, (b as typeof a).arg);
    case 'Fn': {
      const bb = b as typeof a;
      if (!alphaEqualCic(a.paramType, bb.paramType)) return false;
      const fresh = freshNameCic(a.param, new Set([...freeVarsCic(a.body), ...freeVarsCic(bb.body)]));
      return alphaEqualCic(
        substCic(a.body, a.param, CVar(fresh)),
        substCic(bb.body, bb.param, CVar(fresh))
      );
    }
    case 'Pi': {
      const bb = b as typeof a;
      if (!alphaEqualCic(a.paramType, bb.paramType)) return false;
      const fresh = freshNameCic(a.param, new Set([...freeVarsCic(a.returnType), ...freeVarsCic(bb.returnType)]));
      return alphaEqualCic(
        substCic(a.returnType, a.param, CVar(fresh)),
        substCic(bb.returnType, bb.param, CVar(fresh))
      );
    }
  }
}

export function isEqualCic(a: CicExpr, b: CicExpr, env: CicEnv = new Map()): boolean {
  return alphaEqualCic(normalizeCic(a, env), normalizeCic(b, env));
}

export function inferCicType(expr: CicExpr, env: CicEnv = new Map()): CicExpr {
  switch (expr.kind) {
    case 'Type':
      return CType(expr.level + 1);
    case 'Const':
      return typeOfBuiltin(expr.name);
    case 'Var': {
      const entry = env.get(expr.name);
      if (!entry) throw new Error(`未定義の変数 "${expr.name}"`);
      return entry.type;
    }
    case 'Pi': {
      const tA = normalizeCic(inferCicType(expr.paramType, env), env);
      if (tA.kind !== 'Type') throw new Error('引数の型が Type ではありません');
      const next = new Map(env);
      next.set(expr.param, { type: expr.paramType });
      const tB = normalizeCic(inferCicType(expr.returnType, next), env);
      if (tB.kind !== 'Type') throw new Error('戻り値の型が Type ではありません');
      return CType(Math.max(tA.level, tB.level));
    }
    case 'Fn': {
      const tA = normalizeCic(inferCicType(expr.paramType, env), env);
      if (tA.kind !== 'Type') throw new Error('関数の引数型が Type ではありません');
      const next = new Map(env);
      next.set(expr.param, { type: expr.paramType });
      const ret = inferCicType(expr.body, next);
      return CPi(expr.param, expr.paramType, ret);
    }
    case 'App': {
      const fnType = normalizeCic(inferCicType(expr.fn, env), env);
      if (fnType.kind !== 'Pi') throw new Error('関数ではない式を呼び出しました');
      const argType = inferCicType(expr.arg, env);
      if (!isEqualCic(fnType.paramType, argType, env)) {
        throw new Error('引数の型が一致しません');
      }
      return substCic(fnType.returnType, fnType.param, expr.arg);
    }
  }
}

// ---------- 実演: 足し算の定義と「n + 0 = n」の機械検証済み証明！ ----------

export function runStep4Demo(): { addZeroLeftOk: boolean; addZeroRightOk: boolean } {
  const Nat = CConst('Nat');
  const zero = CConst('zero');
  const succ = CConst('succ');
  const NatInd = CConst('Nat.ind');
  const Equal = CConst('Equal');
  const refl = CConst('refl');
  const EqInd = CConst('Equal.ind');

  // 1. 足し算 add(a, b) を Nat.ind で定義（a について分解）
  const addDef = CFn(
    'a',
    Nat,
    CFn(
      'b',
      Nat,
      CApp(NatInd, CFn('_', Nat, Nat), CVar('b'), CFn('_', Nat, CFn('acc', Nat, CApp(succ, CVar('acc')))), CVar('a'))
    )
  );

  // 2. cong: x = y ならば f(x) = f(y) を Equal.ind から証明
  const congDef = CFn(
    'A',
    CType(0),
    CFn(
      'B',
      CType(0),
      CFn(
        'f',
        CArrow(CVar('A'), CVar('B')),
        CFn(
          'x',
          CVar('A'),
          CFn(
            'y',
            CVar('A'),
            CFn(
              'eq',
              CApp(Equal, CVar('A'), CVar('x'), CVar('y')),
              CApp(
                EqInd,
                CVar('A'),
                CVar('x'),
                CFn('z', CVar('A'), CFn('_', CApp(Equal, CVar('A'), CVar('x'), CVar('z')), CApp(Equal, CVar('B'), CApp(CVar('f'), CVar('x')), CApp(CVar('f'), CVar('z'))))),
                CApp(refl, CVar('B'), CApp(CVar('f'), CVar('x'))),
                CVar('y'),
                CVar('eq')
              )
            )
          )
        )
      )
    )
  );

  const env = new Map<string, CicEnvEntry>();
  env.set('add', { type: inferCicType(addDef, env), value: addDef });
  env.set('cong', { type: inferCicType(congDef, env), value: congDef });

  // 定理A: (n: Nat) -> Equal(Nat, add(0, n), n)  ← 計算だけで一瞬で証明できる！
  const addZeroLeftGoal = CPi('n', Nat, CApp(Equal, Nat, CApp(CVar('add'), zero, CVar('n')), CVar('n')));
  const addZeroLeftProof = CFn('n', Nat, CApp(refl, Nat, CVar('n')));
  const addZeroLeftOk = isEqualCic(inferCicType(addZeroLeftProof, env), addZeroLeftGoal, env);

  // 定理B: (n: Nat) -> Equal(Nat, add(n, 0), n)  ← 数学的帰納法 (Nat.ind) で証明！
  const addZeroRightGoal = CPi('n', Nat, CApp(Equal, Nat, CApp(CVar('add'), CVar('n'), zero), CVar('n')));
  const addZeroRightProof = CFn(
    'n',
    Nat,
    CApp(
      NatInd,
      CFn('x', Nat, CApp(Equal, Nat, CApp(CVar('add'), CVar('x'), zero), CVar('x'))),
      CApp(refl, Nat, zero),
      CFn(
        'k',
        Nat,
        CFn(
          'ih',
          CApp(Equal, Nat, CApp(CVar('add'), CVar('k'), zero), CVar('k')),
          CApp(CVar('cong'), Nat, Nat, succ, CApp(CVar('add'), CVar('k'), zero), CVar('k'), CVar('ih'))
        )
      ),
      CVar('n')
    )
  );
  const addZeroRightOk = isEqualCic(inferCicType(addZeroRightProof, env), addZeroRightGoal, env);

  return { addZeroLeftOk, addZeroRightOk };
}
