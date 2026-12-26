import test from 'node:test';
import assert from 'node:assert/strict';
import {SERVICE_RULES,ruleOf,researchPrompt} from '../serviceRules.mjs';
import {deskPage} from '../deskpage.mjs';
import {RULES} from '../strategy.mjs';
import {role,MODEL,GROK_MODEL} from '../roles.mjs';

test('every service on the desk has a rule or prompt, and the page shows it',()=>{
  for(const id of ['feed','scan','ai','risk','exec','ledger','you'])assert.ok(ruleOf(id).length>20,id+' has a rule');
  assert.match(deskPage,/if\(RULE\[k\]\)c\.append\(el\('p','rule','Rule: '\+RULE\[k\]\)\)/);
  for(const s of SERVICE_RULES)assert.ok(deskPage.includes(JSON.stringify(s.rule).slice(1,-1)),s.name+' rule is on the page');
  assert.match(deskPage,/\['you','YOU'/);
});

test('the rules shown are the rules the code runs: numbers come from RULES and the real prompts',()=>{
  assert.ok(ruleOf('scan').includes('$'+RULES.capMin/1000+'k–'+RULES.capMax/1000+'k'));
  assert.ok(ruleOf('scan').includes('15+ buys'));
  assert.ok(ruleOf('risk').includes('-'+RULES.stopLossPct+'% stop'));
  assert.ok(ruleOf('risk').includes('AI risk check'));
  assert.ok(ruleOf('ai').includes('the Trader, alone decides each buy'));
  assert.ok(!deskPage.includes(MODEL)&&!deskPage.includes(GROK_MODEL),'model ids stay out of the page');
  assert.ok(ruleOf('exec').includes(role('execution').word));
  assert.equal(researchPrompt(),role('research').job,'the analyst card is the real research prompt');
  assert.ok(ruleOf('risk').includes('0.005 SOL'));
});
