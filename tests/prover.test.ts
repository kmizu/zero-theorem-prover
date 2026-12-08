import { describe, expect, test } from 'bun:test';
import { STEP1_EXAMPLES, atom, arrow, fn, v, verifySimpleProof } from '../src/prover/steps/step1-types.ts';
import { STEP2_POLY_ID, formatPolyType, inferPolyType } from '../src/prover/steps/step2-polymorphism.ts';
import {
  STEP3_POLY_ID,
  STEP3_POLY_ID_TYPE,
  inferCocType,
  isEqualCoc,
  Type as CocType,
} from '../src/prover/steps/step3-dependent.ts';
import { runStep4Demo } from '../src/prover/steps/step4-inductive.ts';
import { runZeroProgram, traceSingleExpr } from '../src/prover/core/engine.ts';
import { PLAYGROUND_PRESETS, PROOF_QUESTS } from '../src/site/data/curriculum.ts';

describe('Progressive Steps (Step 1 -> Step 4)', () => {
  test('Step 1 (STLC): verifies identity and syllogism + rejects invalid proof', () => {
    const r1 = verifySimpleProof(STEP1_EXAMPLES.identity.proof, STEP1_EXAMPLES.identity.theorem);
    expect(r1.ok).toBe(true);
    if (r1.ok) expect(r1.trace.length).toBeGreaterThan(0);

    const r2 = verifySimpleProof(STEP1_EXAMPLES.syllogism.proof, STEP1_EXAMPLES.syllogism.theorem);
    expect(r2.ok).toBe(true);

    // 嘘の証明: A -> B を (x: A) => x で証明しようとすると弾かれる
    const bad = verifySimpleProof(fn('x', atom('A'), v('x')), arrow(atom('A'), atom('B')));
    expect(bad.ok).toBe(false);
  });

  test('Step 2 (System F): infers polymorphic identity ∀T. T -> T', () => {
    const t = inferPolyType(STEP2_POLY_ID);
    expect(formatPolyType(t)).toBe('forall T. T -> T');
  });

  test('Step 3 (CoC): unifies types and terms, enforces Type 0 : Type 1', () => {
    const t = inferCocType(STEP3_POLY_ID);
    expect(isEqualCoc(t, STEP3_POLY_ID_TYPE)).toBe(true);
    expect(isEqualCoc(inferCocType(CocType(0)), CocType(1))).toBe(true);
  });

  test('Step 4 (CIC): proves 0 + n = n and n + 0 = n by induction', () => {
    const res = runStep4Demo();
    expect(res.addZeroLeftOk).toBe(true);
    expect(res.addZeroRightOk).toBe(true);
  });
});

describe('Full Zero CIC Theorem Prover', () => {
  test('proves propositional logic, And, Or, False (ex falso)', () => {
    const res = runZeroProgram(`
      theorem id_p(A: Type, x: A) : A = x
      theorem and_comm(A: Type, B: Type, p: And(A, B)) : And(B, A) =
        match p { case pair(a, b) => pair(B, A, b, a) }
      theorem ex_falso(A: Type, f: False) : A =
        match f {}
    `);
    expect(res.ok).toBe(true);
    expect(res.allProved).toBe(true);
    expect(res.declarations.length).toBe(3);
  });

  test('supports dependent types returning types (large elimination)', () => {
    const res = runZeroProgram(`
      def NatOrBool(b: Bool) : Type =
        match b { case true => Nat, case false => Bool }
      def pick(b: Bool) : NatOrBool(b) =
        induct b { case true => 7, case false => false }
      eval pick(true)
      eval pick(false)
    `);
    expect(res.ok).toBe(true);
    expect(res.declarations[2].value).toBe('7');
    expect(res.declarations[3].value).toBe('false');
  });

  test('proves commutativity of addition (a + b = b + a) and associativity!', () => {
    const res = runZeroProgram(`
      theorem add_zero_right(n: Nat) : Equal(Nat, add(n, 0), n) =
        induct n {
          case zero => refl(Nat, 0)
          case succ(k, ih) => cong(Nat, Nat, succ, add(k, 0), k, ih)
        }

      theorem add_succ_right(a: Nat, b: Nat) : Equal(Nat, add(a, succ(b)), succ(add(a, b))) =
        induct a {
          case zero => refl(Nat, succ(b))
          case succ(k, ih) => cong(Nat, Nat, succ, add(k, succ(b)), succ(add(k, b)), ih)
        }

      theorem add_comm(a: Nat, b: Nat) : Equal(Nat, add(a, b), add(b, a)) =
        induct a {
          case zero => sym(Nat, add(b, 0), b, add_zero_right(b))
          case succ(k, ih) =>
            trans(
              Nat,
              succ(add(k, b)),
              succ(add(b, k)),
              add(b, succ(k)),
              cong(Nat, Nat, succ, add(k, b), add(b, k), ih),
              sym(Nat, add(b, succ(k)), succ(add(b, k)), add_succ_right(b, k))
            )
        }

      theorem add_assoc(a: Nat, b: Nat, c: Nat) : Equal(Nat, add(add(a, b), c), add(a, add(b, c))) =
        induct a {
          case zero => refl(Nat, add(b, c))
          case succ(k, ih) =>
            cong(Nat, Nat, succ, add(add(k, b), c), add(k, add(b, c)), ih)
        }
    `);
    expect(res.ok).toBe(true);
    expect(res.allProved).toBe(true);
    expect(res.declarations.every((d) => d.status === 'proved')).toBe(true);
  });

  test('supports custom user-defined inductive data types and induction on them', () => {
    const res = runZeroProgram(`
      data MyList(A: Type) {
        empty : MyList(A),
        push(head: A, tail: MyList(A)) : MyList(A)
      }

      def len(A: Type, xs: MyList(A)) : Nat =
        induct xs {
          case empty => 0
          case push(h, t, acc) => succ(acc)
        }

      eval len(Nat, push(Nat, 10, push(Nat, 20, empty(Nat))))
    `);
    expect(res.ok).toBe(true);
    expect(res.declarations[2].value).toBe('2');
  });

  test('Typed Holes (?) report Lean-style goals and hypotheses without marking theorem proved', () => {
    const res = runZeroProgram(`
      theorem add_zero_right(n: Nat) : Equal(Nat, add(n, 0), n) =
        induct n {
          case zero => ?base_case
          case succ(k, ih) => ?step_case
        }
    `);
    expect(res.ok).toBe(true);
    expect(res.allProved).toBe(false);
    expect(res.holes.length).toBe(2);
    expect(res.holes[0].name).toBe('?base_case');
    expect(res.holes[0].normalizedExpectedType).toBe('Equal(Nat, 0, 0)');
    expect(res.holes[1].name).toBe('?step_case');
    expect(res.holes[1].normalizedExpectedType).toBe('Equal(Nat, succ(add(k, 0)), succ(k))');
    expect(res.holes[1].hypotheses.some((h) => h.name === 'ih')).toBe(true);

    // 同時置換の回帰テスト: add(b, 0) や add(add(k, b), c) で変数名が衝突しないこと！
    const commHoles = runZeroProgram(`
      theorem add_comm_wip(a: Nat, b: Nat) : Equal(Nat, add(a, b), add(b, a)) =
        induct a {
          case zero => ?base
          case succ(k, ih) => ?step
        }
    `);
    expect(commHoles.holes[0].normalizedExpectedType).toBe('Equal(Nat, b, add(b, 0))');
    expect(commHoles.holes[1].normalizedExpectedType).toBe('Equal(Nat, succ(add(k, b)), add(b, succ(k)))');

    const assocHoles = runZeroProgram(`
      theorem add_assoc_wip(a: Nat, b: Nat, c: Nat) : Equal(Nat, add(add(a, b), c), add(a, add(b, c))) =
        induct a {
          case zero => ?base
          case succ(k, ih) => ?step
        }
    `);
    expect(assocHoles.holes[0].normalizedExpectedType).toBe('Equal(Nat, add(b, c), add(b, c))');
    expect(assocHoles.holes[1].normalizedExpectedType).toBe(
      'Equal(Nat, succ(add(add(k, b), c)), succ(add(k, add(b, c))))'
    );
  });

  test('SOUNDNESS: rejects false equality, missing cases, universe paradox, and negative self-reference', () => {
    // 1. 2 + 2 = 5 は絶対に拒否
    const fakeEq = runZeroProgram(`theorem lie : Equal(Nat, add(2, 2), 5) = refl(Nat, 5)`);
    expect(fakeEq.ok).toBe(false);

    // 2. add(n, 0) = n を帰納法なしの refl でごまかそうとしても拒否
    const fakeRefl = runZeroProgram(`theorem fake(n: Nat) : Equal(Nat, add(n, 0), n) = refl(Nat, n)`);
    expect(fakeRefl.ok).toBe(false);

    // 3. Type : Type は宇宙階層違反で拒否
    const typeInType = runZeroProgram(`theorem paradox : Type = Type`);
    expect(typeInType.ok).toBe(false);

    // 4. 厳密正性違反 (Bad -> False を持つ data) はパラドックス防止で拒否
    const negInductive = runZeroProgram(`
      data Bad {
        mk(f: Bad -> False) : Bad
      }
    `);
    expect(negInductive.ok).toBe(false);
    expect(negInductive.errors[0].message).toContain('厳密正性');

    // 5. match のケース漏れ（網羅性違反）は拒否
    const nonExhaustive = runZeroProgram(`
      def broken(b: Bool) : Bool = match b { case true => false }
    `);
    expect(nonExhaustive.ok).toBe(false);
    expect(nonExhaustive.errors[0].message).toContain('網羅性');
  });

  test('traces step-by-step reduction for interactive visualizer', () => {
    const traced = traceSingleExpr('add(2, 1)');
    expect(traced.ok).toBe(true);
    expect(traced.result).toBe('3');
    expect(traced.steps.length).toBeGreaterThan(2);
  });

  test('ALL curriculum quest solutions pass Q.E.D. and all starter codes report holes cleanly', () => {
    for (const q of PROOF_QUESTS) {
      const startRes = runZeroProgram(q.starterCode);
      expect(startRes.ok).toBe(true);
      expect(startRes.allProved).toBe(false);
      expect(startRes.holes.length).toBeGreaterThan(0);

      const solRes = runZeroProgram(q.solution);
      expect(solRes.ok).toBe(true);
      expect(solRes.allProved).toBe(true);
      for (const req of q.requiredTheorems) {
        const decl = solRes.declarations.find((d) => d.name === req);
        expect(decl?.status).toBe('proved');
      }
    }
  });

  test('ALL playground presets behave as expected (valid proofs pass, paradox attack fails)', () => {
    for (const p of PLAYGROUND_PRESETS) {
      const res = runZeroProgram(p.code);
      if (p.isParadoxChallenge) {
        expect(res.ok).toBe(false);
      } else {
        expect(res.ok).toBe(true);
      }
    }
  });
});
