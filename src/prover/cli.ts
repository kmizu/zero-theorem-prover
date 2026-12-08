#!/usr/bin/env bun
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { runZeroProgram } from './core/engine.ts';

const fileArg = process.argv[2];

if (!fileArg) {
  console.log('使い方: bun run prove <ファイル.zero>');
  console.log('例:     bun run prove examples/04_add_comm.zero');
  process.exit(1);
}

const fullPath = resolve(fileArg);
const source = readFileSync(fullPath, 'utf-8');
const res = runZeroProgram(source);

console.log(`\n⚡ Zero Theorem Prover — ${fileArg} (${res.elapsedMs}ms)\n`);

for (const decl of res.declarations) {
  if (decl.kind === 'theorem') {
    const badge = decl.status === 'proved' ? '✅ Q.E.D.' : '🟡 未完成 (?)';
    console.log(`  ${badge}  theorem ${decl.name} : ${decl.type}`);
  } else if (decl.kind === 'def') {
    console.log(`  📦 def     ${decl.name} : ${decl.type}`);
  } else if (decl.kind === 'data') {
    console.log(`  🧱 data    ${decl.name} : ${decl.type} (${decl.value})`);
  } else if (decl.kind === 'check') {
    console.log(`  🔍 check   ${decl.name}  ==>  ${decl.type}`);
  } else if (decl.kind === 'eval') {
    console.log(`  ⚙️  eval    ${decl.name}  ==>  ${decl.value} : ${decl.type}`);
  } else if (decl.kind === 'axiom') {
    console.log(`  ⚠️  axiom   ${decl.name} : ${decl.type}`);
  }
}

if (res.holes.length > 0) {
  console.log('\n🎯 残っているゴール (Typed Holes):');
  for (const h of res.holes) {
    console.log(`  ${h.name} : ${h.normalizedExpectedType}`);
    if (h.hypotheses.length > 0) {
      console.log(`    手元の前提: ${h.hypotheses.map((x) => `${x.name}: ${x.type}`).join(', ')}`);
    }
  }
}

if (res.errors.length > 0) {
  console.log('\n❌ エラー:');
  for (const e of res.errors) {
    console.log(`  ${e.message}`);
    if (e.hint) console.log(`  💡 ヒント: ${e.hint}`);
  }
  process.exit(1);
}

if (res.allProved) {
  console.log('\n🎉 すべての証明が機械検証をパスしました！ (Q.E.D.)\n');
}
