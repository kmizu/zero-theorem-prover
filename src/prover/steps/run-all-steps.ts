import { STEP1_EXAMPLES, verifySimpleProof } from './step1-types.ts';
import { STEP2_POLY_ID, formatPolyType, inferPolyType } from './step2-polymorphism.ts';
import { STEP3_POLY_ID, STEP3_POLY_ID_TYPE, formatCoc, inferCocType, isEqualCoc } from './step3-dependent.ts';
import { runStep4Demo } from './step4-inductive.ts';

console.log('=== Step 1: 単純型システム (STLC) ===');
for (const ex of Object.values(STEP1_EXAMPLES)) {
  const res = verifySimpleProof(ex.proof, ex.theorem);
  console.log(`  [${res.ok ? 'Q.E.D.' : 'FAIL'}] ${ex.name}`);
}

console.log('\n=== Step 2: ジェネリクス (System F) ===');
const polyType = inferPolyType(STEP2_POLY_ID);
console.log(`  [Q.E.D.] poly_id : ${formatPolyType(polyType)}`);

console.log('\n=== Step 3: 依存型 (CoC) ===');
const cocType = inferCocType(STEP3_POLY_ID);
console.log(
  `  [${isEqualCoc(cocType, STEP3_POLY_ID_TYPE) ? 'Q.E.D.' : 'FAIL'}] poly_id : ${formatCoc(cocType)}`
);

console.log('\n=== Step 4: 帰納型と帰納法 (CIC) ===');
const step4 = runStep4Demo();
console.log(`  [${step4.addZeroLeftOk ? 'Q.E.D.' : 'FAIL'}] 0 + n = n (計算だけで証明！)`);
console.log(`  [${step4.addZeroRightOk ? 'Q.E.D.' : 'FAIL'}] n + 0 = n (数学的帰納法で証明！)`);
