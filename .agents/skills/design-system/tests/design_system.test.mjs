import assert from 'node:assert/strict';
import { test } from 'node:test';
import * as fs from 'node:fs';
import path from 'node:path';
import os from 'node:os';
import { spawnSync } from 'node:child_process';
import * as ds from '../scripts/design_system.mjs';

const SCRIPT = path.resolve(import.meta.dirname, '../scripts/design_system.mjs');
const FIXTURES = path.join(import.meta.dirname, 'fixtures');
const cli = (...args) => spawnSync(process.execPath, [SCRIPT, ...args], { encoding: 'utf8' });

test('blank bootstrap has no rules and a plain summary', (t) => {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), 'design-system-'));
  t.after(() => fs.rmSync(root, { recursive: true, force: true }));
  const out = path.join(root, 'blank');
  const repo = path.join(FIXTURES, 'blank');
  const result = cli('bootstrap', '--repo', repo, '--scope', 'blank', '--out', out);
  assert.equal(result.status, 0, result.stderr);
  assert.deepEqual(JSON.parse(fs.readFileSync(path.join(out, 'system.json'))).records, []);
  assert.deepEqual(JSON.parse(fs.readFileSync(path.join(out, 'tokens.tokens.json'))), {});
  const summary = cli('summary', '--repo', repo, '--store', out);
  assert.equal(summary.status, 0, summary.stderr);
  assert.match(summary.stdout, /No approved design rules/);
});

function fixture(t) {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), 'design-system-'));
  t.after(() => fs.rmSync(root, { recursive: true, force: true }));
  const repo = path.join(root, 'repo'), store = path.join(root, 'store');
  fs.cpSync(path.join(FIXTURES, 'established'), repo, { recursive: true });
  const [system, tokens] = ds.extract(repo, 'app', ['theme.css']);
  ds.save_new(store, system, tokens);
  const save = () => { ds.write_json(path.join(store, 'system.json'), system); ds.write_json(path.join(store, 'tokens.tokens.json'), tokens); };
  const approve = (record) => {
    // This simulated decision applies only to fictional test data.
    const eid = 'human.' + record.id, did = 'decision.' + record.id;
    const source = { id: eid, sourceKind: 'discussion', sourceRevision: { kind: 'fixture', id: 'r1' },
      locator: { thread: 'fixture-thread', message: 'fixture-message' }, scope: ds.clone(record.scope),
      observation: 'Simulated approval for testing.', authorRole: 'human', author: 'Fixture reviewer', date: '2026-12-14',
      decisionText: 'Approved for this fictional test only.' };
    system.evidence = [...system.evidence.filter(e => e.id !== eid), source];
    const content = ds.record_digest(system, record, store);
    const decision = { id: did, status: 'approved', scope: ds.clone(record.scope), evidenceId: eid, recordDigests: { [record.id]: content } };
    system.decisions = [...system.decisions.filter(d => d.id !== did), decision];
    record.status = 'approved'; record.approval = { decisionId: did, contentDigest: content };
  };
  return { root, repo, store, system, tokens, save, approve, approveAll() { system.records.forEach(approve); save(); } };
}

test('established extraction preserves context, aliases, and Python record identities', (t) => {
  const { system, tokens } = fixture(t);
  assert.equal(Object.keys(tokens).length, 6);
  const alias = system.records.find(r => r.binding.name === '--control-gap');
  assert.equal(alias.dependsOn.length, 1);
  assert.match(ds.pointer(tokens, alias.token.pointer).$value, /^\{/);
  assert.equal(system.records.filter(r => r.binding.name === '--ink').length, 2);
  assert.deepEqual(system.records.find(r => r.binding.name === '--columns').binding.conditions, ['@media (max-width: 40rem)']);
  assert.ok(system.records.every(r => r.status === 'candidate' && r.approval === null));
  const baseline = ds.read_json(path.join(FIXTURES, 'python-compat/system.json'));
  assert.deepEqual(system.records.map(r => r.id), baseline.records.map(r => r.id));
  assert.equal(ds.serialize(tokens), ds.serialize(ds.read_json(path.join(FIXTURES, 'python-compat/tokens.tokens.json'))));
});

test('Python approvals remain valid with unchanged content hashes', (t) => {
  const { repo } = fixture(t);
  const store = path.join(FIXTURES, 'python-compat');
  const system = ds.read_json(path.join(store, 'system.json'));
  const expected = ds.read_json(path.join(store, 'digests.json'));
  assert.deepEqual(Object.fromEntries(system.records.map(r => [r.id, ds.record_digest(system, r, store)])), expected);
  assert.deepEqual(ds.checked(system, store, repo), []);
});

test('context includes dependencies and scoped principles', (t) => {
  const f = fixture(t); f.approveAll();
  const principle = ds.read_json(path.resolve(import.meta.dirname, '../assets/record-templates/record.json'));
  Object.assign(principle, { id: 'principle.example', kind: 'principle', scope: { platform: 'web', packages: ['app'] }, freshness: 'current', evidenceGrade: 'observed', evidenceIds: [f.system.evidence[0].id] });
  principle.contract.rules = ['Preserve fixture data.']; principle.contract.verification = ['Inspect the fixture.'];
  f.system.records.push(principle); f.approve(principle);
  const alias = f.system.records.find(r => r.binding?.name === '--control-gap');
  const context = ds.select_context(f.system, f.store, f.repo, [alias.id], 'app');
  assert.deepEqual(new Set(context.records.map(r => r.id)), new Set([alias.id, alias.dependsOn[0], principle.id]));
  assert.equal(context.tokens.length, 2); assert.equal(context.decisions.length, 3);
  assert.ok(context.evidence.some(e => e.authorRole === 'human'));
  assert.throws(() => ds.select_context(f.system, f.store, f.repo, [alias.id], 'other'), /outside selected package/);
});

test('reconcile reports changed tokens and transitive impact', (t) => {
  const f = fixture(t), baseStore = path.join(f.root, 'base');
  fs.cpSync(f.store, baseStore, { recursive: true });
  const base = ds.clone(f.system), target = f.system.records[0];
  f.tokens[target.token.pointer.slice(1)].$value.value = 4; f.save();
  const report = ds.reconcile(base, f.system, f.store, f.repo, baseStore);
  assert.ok(report.changedRecordIds.includes(target.id));
  assert.ok(report.affectedRecordIds.includes(f.system.records.find(r => r.binding.name === '--control-gap').id));
  assert.ok(report.requiredDecisions.length);
});

test('summary preserves Python output and detects edits', (t) => {
  const f = fixture(t); f.approveAll();
  const args = ['summary', '--repo', f.repo, '--store', f.store];
  const result = cli(...args);
  assert.equal(result.status, 0, result.stderr);
  assert.equal(result.stdout, fs.readFileSync(path.join(FIXTURES, 'python-compat/summary.md'), 'utf8'));
  const summary = path.join(f.root, 'DESIGN.md'); fs.writeFileSync(summary, result.stdout);
  assert.equal(cli(...args, '--check', summary).status, 0);
  fs.appendFileSync(summary, 'unapproved edit\n');
  const changed = cli(...args, '--check', summary);
  assert.equal(changed.status, 1); assert.match(changed.stderr, /summary drift/);
});

test('repeated extraction is semantically identical', t => {
  const f = fixture(t), [again, tokens] = ds.extract(f.repo, 'app', ['theme.css']);
  assert.equal(ds.serialize(f.system), ds.serialize(again)); assert.equal(ds.serialize(f.tokens), ds.serialize(tokens));
});
test('legacy values remain separate and unresolved', t => {
  const f = fixture(t), repo = path.join(FIXTURES, 'legacy'), store = path.join(f.root, 'legacy');
  const [system, tokens] = ds.extract(repo, 'legacy', ['styles.css']); ds.save_new(store, system, tokens);
  assert.deepEqual(ds.checked(system, store, repo), []);
  assert.equal(system.records.length, 12); assert.equal(Object.keys(tokens).length, 7);
  const unresolved = system.records.filter(r => r.kind === 'observation').map(r => r.unresolved);
  for (const value of ['clamp(1rem, 2vw, 3rem)', 'var(--b)', '10%']) assert.ok(unresolved.includes(value));
  const equals = system.records.filter(r => r.binding.name.startsWith('--equal-role'));
  assert.equal(equals.length, 2); assert.notEqual(equals[0].token.pointer, equals[1].token.pointer);
});
test('candidates cannot enter context or summary', t => {
  const f = fixture(t);
  assert.throws(() => ds.select_context(f.system, f.store, f.repo, [f.system.records[0].id], 'app'), /status is candidate/);
  const result = cli('summary', '--repo', f.repo, '--store', f.store);
  assert.equal(result.status, 0, result.stderr); assert.doesNotMatch(result.stdout, /--space-2/);
});
test('approval requires a human source and matching scope', t => {
  const f = fixture(t); f.approve(f.system.records[0]);
  assert.deepEqual(ds.checked(f.system, f.store, f.repo), []);
  const source = f.system.evidence.at(-1); source.authorRole = 'agent';
  assert.ok(ds.checked(f.system, f.store, f.repo).some(e => e.includes('human')));
  source.authorRole = 'human'; source.scope.packages = ['other'];
  assert.ok(ds.checked(f.system, f.store, f.repo).some(e => e.includes('human')));
});
test('changed rule does not inherit approval', t => {
  const f = fixture(t), record = f.system.records[0]; f.approve(record); record.summary = 'A different rule.';
  assert.ok(ds.checked(f.system, f.store, f.repo).some(e => e.includes('digest mismatch')));
});
test('changed token does not inherit approval', t => {
  const f = fixture(t), record = f.system.records[0]; f.approve(record);
  f.tokens[record.token.pointer.slice(1)].$value.value = 2; f.save();
  assert.ok(ds.checked(f.system, f.store, f.repo).some(e => e.includes('digest mismatch')));
});
test('dependency cycles, duplicates, and missing references fail', t => {
  const f = fixture(t), record = f.system.records[0]; record.dependsOn = [record.id];
  assert.ok(ds.checked(f.system, f.store, f.repo).some(e => e.includes('cycle')));
  record.dependsOn = ['missing'];
  assert.ok(ds.checked(f.system, f.store, f.repo).some(e => e.includes('Missing dependsOn')));
  f.system.records.push(ds.clone(record));
  assert.ok(ds.checked(f.system, f.store, f.repo).some(e => e.includes('duplicate record')));
});
test('token alias cycles, missing targets, and type mismatches fail', () => {
  const tokens = { a: { $type: 'number', $value: '{b}' }, b: { $type: 'number', $value: '{a}' } };
  assert.ok(ds.validate_tokens(tokens).some(e => e.includes('cycle')));
  delete tokens.b; assert.ok(ds.validate_tokens(tokens).some(e => e.includes('Missing token alias')));
  tokens.b = { $type: 'dimension', $value: { value: 1, unit: 'rem' } };
  assert.ok(ds.validate_tokens(tokens).some(e => e.includes('type mismatch')));
});
test('unsupported DTCG types fail explicitly', () => {
  assert.ok(ds.validate_tokens({ font: { $type: 'typography', $value: {} } }).some(e => e.includes('unavailable')));
});
test('drift detects changed and missing sources and blocks context', t => {
  const f = fixture(t); f.approveAll();
  const file = path.join(f.repo, 'theme.css'); fs.appendFileSync(file, '\n/* changed */\n');
  assert.ok(ds.drift(f.system, f.repo).every(r => r.freshness === 'stale'));
  assert.throws(() => ds.select_context(f.system, f.store, f.repo, [f.system.records[0].id], 'app'), /stale or unavailable/);
  fs.unlinkSync(file); assert.ok(ds.drift(f.system, f.repo).every(r => r.freshness === 'unavailable'));
});
test('open conflicts block use and false resolution fails', t => {
  const f = fixture(t), record = f.system.records[0]; record.conflictIds = ['conflict.example'];
  f.system.conflicts = [{ id: 'conflict.example', status: 'open', recordIds: [record.id], evidenceIds: record.evidenceIds, description: 'Two fixture sources disagree.' }];
  f.approveAll();
  assert.throws(() => ds.select_context(f.system, f.store, f.repo, [record.id], 'app'), /unresolved conflict/);
  f.system.conflicts[0].status = 'resolved';
  assert.ok(ds.checked(f.system, f.store, f.repo).some(e => e.includes('resolution requires')));
});
test('full extract, review, use, change, and reconcile cycle', t => {
  const f = fixture(t); f.approveAll();
  const base = ds.clone(f.system), baseStore = path.join(f.root, 'base'); fs.cpSync(f.store, baseStore, { recursive: true });
  const target = f.system.records[0], rid = target.id;
  assert.equal(ds.select_context(f.system, f.store, f.repo, [rid], 'app').records.length, 1);
  target.summary = 'Reviewed replacement fixture summary.';
  assert.ok(ds.reconcile(base, f.system, f.store, f.repo, baseStore).validationErrors.length);
  f.approve(target); f.save();
  const report = ds.reconcile(base, f.system, f.store, f.repo, baseStore);
  assert.deepEqual(report.changedRecordIds, [rid]); assert.deepEqual(report.validationErrors, []); assert.deepEqual(report.requiredDecisions, []);
  assert.deepEqual(ds.checked(f.system, f.store, f.repo), []);
});
test('parser handles strings, comments, functions, and imports', () => {
  const [declarations, warnings] = ds.css_declarations('/* --fake: 2px; */\n@import "other.css";\n.x[data-x=";"] { --text: "a;{b}"; --size: calc(2px + 3px); --ok: 2px; }');
  assert.deepEqual(declarations.map(d => d.name), ['--text', '--size', '--ok']);
  assert.match(warnings[0], /Imported CSS/); assert.equal(declarations[0].raw, '"a;{b}"');
  assert.throws(() => ds.css_declarations('.x { --a: 1px;'), /Unbalanced/);
});
test('path escapes and symlinks outside the root are rejected', t => {
  const f = fixture(t);
  assert.throws(() => ds.safe_path(f.repo, '../outside'), /leaves/);
  fs.symlinkSync(path.join(f.store, 'tokens.tokens.json'), path.join(f.repo, 'escape.css'));
  assert.throws(() => ds.extract(f.repo, 'app', ['escape.css']), /leaves/);
  fs.symlinkSync(f.store, path.join(f.repo, 'linked'));
  assert.throws(() => ds.safe_path(f.repo, 'linked/missing.css'), /leaves/);
  fs.symlinkSync(path.join(f.root, 'missing.css'), path.join(f.repo, 'broken.css'));
  assert.throws(() => ds.safe_path(f.repo, 'broken.css'), /leaves/);
});
test('inventory excludes generated files, dependencies, and symlinks', t => {
  const f = fixture(t);
  for (const dir of ['node_modules', 'dist', '.next']) { fs.mkdirSync(path.join(f.repo, dir)); fs.writeFileSync(path.join(f.repo, dir, 'theme.css'), ':root { --wrong: 2px; }'); }
  fs.symlinkSync(f.store, path.join(f.repo, 'linked'));
  assert.deepEqual(new Set(ds.inventory(f.repo).files.map(r => r.path)), new Set(['theme.css', 'DESIGN.md']));
});
test('CLI fails without overwriting an existing store', t => {
  const f = fixture(t), file = path.join(f.store, 'system.json'), before = fs.readFileSync(file);
  const result = cli('extract', '--repo', f.repo, '--scope', 'app', '--css', 'theme.css', '--out', f.store);
  assert.equal(result.status, 1); assert.deepEqual(fs.readFileSync(file), before);
});
test('malformed records fail with a controlled error', t => {
  const f = fixture(t); f.system.records[0].scope = null; f.save();
  const result = cli('validate', '--repo', f.repo, '--store', f.store);
  assert.equal(result.status, 1); assert.equal(JSON.parse(result.stdout).valid, false); assert.equal(result.stderr, '');
});
test('index includes candidates without promoting them', t => {
  const f = fixture(t), result = cli('index', '--repo', f.repo, '--store', f.store);
  assert.equal(result.status, 0, result.stderr);
  const index = JSON.parse(result.stdout); assert.equal(index.length, 6); assert.ok(index.every(r => r.status === 'candidate'));
});
test('aliases cannot omit governed dependencies', t => {
  const f = fixture(t); f.system.records.find(r => r.binding.name === '--control-gap').dependsOn = [];
  assert.ok(ds.checked(f.system, f.store, f.repo).some(e => e.includes('governed dependency')));
});
test('evidence changes invalidate reviewed content', t => {
  const f = fixture(t); f.approve(f.system.records[0]); f.system.evidence[0].observation.raw = 'A changed source claim.';
  assert.ok(ds.checked(f.system, f.store, f.repo).some(e => e.includes('digest mismatch')));
});
test('resolved conflicts require scoped decisions', t => {
  const f = fixture(t), record = f.system.records[0]; record.conflictIds = ['conflict.example'];
  f.system.conflicts = [{ id: 'conflict.example', status: 'resolved', recordIds: [record.id], evidenceIds: record.evidenceIds, description: 'Fictional conflict.', decisionId: 'decision.' + record.id }];
  f.approve(record); f.system.decisions.at(-1).conflictIds = ['conflict.example'];
  assert.deepEqual(ds.checked(f.system, f.store, f.repo), []);
});
test('ownership changes require review', t => {
  const f = fixture(t), base = ds.clone(f.system); f.system.manifest.ownership.sourcePaths.push('DESIGN.md');
  const report = ds.reconcile(base, f.system, f.store, f.repo, f.store);
  assert.ok(report.metadataChanges.includes('manifest')); assert.ok(report.requiredDecisions.some(d => d.reason.includes('ownership')));
});
test('new DTCG ownership requires an explicit decision', t => {
  const f = fixture(t); f.system.manifest.ownership.mode = 'dtcg-source';
  assert.ok(ds.checked(f.system, f.store, f.repo).some(e => e.includes('ownership decision')));
});
test('unlinked conflicts fail validation', t => {
  const f = fixture(t), record = f.system.records[0];
  f.system.conflicts = [{ id: 'conflict.example', status: 'open', recordIds: [record.id], evidenceIds: record.evidenceIds, description: 'Fictional conflict.' }];
  assert.ok(ds.checked(f.system, f.store, f.repo).some(e => e.includes('back-reference')));
});
test('fresh unchanged reconciliation needs no decision', t => {
  const f = fixture(t), report = ds.reconcile(ds.clone(f.system), f.system, f.store, f.repo, f.store);
  assert.deepEqual(report.changedRecordIds, []); assert.deepEqual(report.requiredDecisions, []); assert.deepEqual(report.validationErrors, []);
});
test('record templates are valid candidates', t => {
  const f = fixture(t);
  for (const name of ['record', 'layout', 'principle', 'content', 'accessibility', 'binding']) {
    const system = ds.bootstrap('example');
    system.records.push(ds.read_json(path.resolve(import.meta.dirname, '../assets/record-templates', name + '.json')));
    assert.deepEqual(ds.checked(system, f.store, f.repo), [], name);
  }
});

test('canonical hashes preserve floats, large integers, Unicode, and numeric keys', () => {
  const root = path.join(FIXTURES, 'python-compat');
  const value = ds.read_json(path.join(root, 'numeric.json'));
  assert.equal(ds.digest(value), fs.readFileSync(path.join(root, 'numeric-digest.txt'), 'utf8').trim());
  assert.equal(ds.digest(ds.clone(value)), ds.digest(value));
});
test('inventory preserves Python path component order', t => {
  const f = fixture(t);
  fs.mkdirSync(path.join(f.repo, 'a')); fs.writeFileSync(path.join(f.repo, 'a/theme.css'), ''); fs.writeFileSync(path.join(f.repo, 'a.css'), '');
  assert.deepEqual(ds.inventory(f.repo).files.map(r => r.path), ['DESIGN.md', 'a/theme.css', 'a.css', 'theme.css']);
});

test('CLI preserves help, required options, and usage exit codes', () => {
  for (const args of [['--help'], ['-h'], ...['bootstrap', 'inventory', 'extract', 'validate', 'context', 'summary', 'index', 'check-drift', 'reconcile', 'digest'].map(c => [c, '--help'])]) {
    const result = cli(...args); assert.equal(result.status, 0, result.stderr); assert.match(result.stdout, /Usage:/);
  }
  for (const args of [[], ['missing'], ['validate'], ['inventory', '--repo', '.', '--store', '.'], ['context', '--repo', '.', '--store', '.', '--scope', 'app']]) {
    const result = cli(...args); assert.equal(result.status, 2); assert.match(result.stderr, /^Error:/);
  }
});
test('CLI runs inventory, extraction, validation, digest, context, drift, and reconciliation', t => {
  const f = fixture(t), out = path.join(f.root, 'cli-store');
  fs.writeFileSync(path.join(f.repo, 'extra.css'), ':root { --extra: 2px; }');
  let result = cli('inventory', '--repo', f.repo);
  assert.equal(result.status, 0, result.stderr); assert.equal(JSON.parse(result.stdout).files.length, 3);
  result = cli('extract', '--repo', f.repo, '--out', out, '--scope', 'app', '--css', 'theme.css', '--css', 'extra.css');
  assert.equal(result.status, 0, result.stderr); assert.equal(JSON.parse(result.stdout).candidateRecords, 7);
  result = cli('validate', '--repo', f.repo, '--store', out);
  assert.equal(result.status, 0, result.stderr); assert.equal(JSON.parse(result.stdout).valid, true);
  f.approveAll();
  const ids = f.system.records.slice(0, 2).map(r => r.id), idArgs = ids.flatMap(id => ['--id', id]);
  result = cli('digest', '--repo', f.repo, '--store', f.store, ...idArgs);
  assert.equal(result.status, 0, result.stderr);
  assert.deepEqual(JSON.parse(result.stdout), Object.fromEntries(ids.map(id => [id, f.system.records.find(r => r.id === id).approval.contentDigest])));
  result = cli('context', '--repo', f.repo, '--store', f.store, '--scope', 'app', ...idArgs);
  assert.equal(result.status, 0, result.stderr); assert.equal(JSON.parse(result.stdout).records.length, 2);
  assert.equal(cli('digest', '--repo', f.repo, '--store', f.store, '--id', 'missing').status, 1);
  result = cli('check-drift', '--repo', f.repo, '--store', f.store);
  assert.equal(result.status, 0, result.stderr); assert.deepEqual(JSON.parse(result.stdout).findings, []);
  result = cli('reconcile', '--repo', f.repo, '--store', f.store, '--base', f.store);
  assert.equal(result.status, 0, result.stderr); assert.deepEqual(JSON.parse(result.stdout).requiredDecisions, []);
  fs.appendFileSync(path.join(f.repo, 'theme.css'), '\n/* changed */');
  result = cli('check-drift', '--repo', f.repo, '--store', f.store);
  assert.equal(result.status, 1); assert.ok(JSON.parse(result.stdout).findings.length);
  result = cli('reconcile', '--repo', f.repo, '--store', f.store, '--base', f.store);
  assert.equal(result.status, 1); assert.ok(JSON.parse(result.stdout).sourceDrift.length);
});

test('integer negative zero preserves Python hash semantics', () => {
  assert.equal(ds.serialize(ds.parse_json('{"integer":-0,"float":-0.0}')), '{"float":-0.0,"integer":0}');
});
