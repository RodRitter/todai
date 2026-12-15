#!/usr/bin/env node
// Local design records. No repository code or configuration is executed.
import * as fs from 'node:fs';
import path from 'node:path';
import { createHash } from 'node:crypto';
import { parseArgs } from 'node:util';
import { fileURLToPath } from 'node:url';

const VERSION = '0.1';
const SKIP = new Set(['.git', 'node_modules', 'vendor', 'dist', 'build', '.next', '.venv', '__pycache__']);
const KINDS = new Set(['token', 'component', 'layout', 'principle', 'content', 'accessibility', 'binding', 'observation']);
const CONTRACTS = new Set(['component', 'layout', 'principle', 'content', 'accessibility']);
const REQUIRED = ['schemaVersion', 'id', 'kind', 'summary', 'status', 'scope', 'evidenceGrade', 'freshness', 'evidenceIds', 'approval', 'conflictIds', 'dependsOn', 'supersedes'];
const object = (v) => v !== null && typeof v === 'object' && !Array.isArray(v) && !JSON.isRawJSON(v);
const number = (v) => typeof v === 'number' || JSON.isRawJSON(v);
const numeric = (v) => JSON.isRawJSON(v) ? Number(v.rawJSON) : v;
const truthy = (v) => Boolean(v) && (!Array.isArray(v) || v.length > 0) && (!object(v) || Object.keys(v).length > 0);
const compare = (a, b) => {
  const aa = Array.from(a, c => c.codePointAt(0)), bb = Array.from(b, c => c.codePointAt(0));
  for (let i = 0; i < Math.min(aa.length, bb.length); i++) if (aa[i] !== bb[i]) return aa[i] - bb[i];
  return aa.length - bb.length;
};
const sorted = (items) => [...items].sort(compare);
const equal = (a, b) => serialize(a) === serialize(b);

// Python stores floats separately from integers. Preserve that distinction for
// existing approval hashes, including 1.0, negative zero, and exponent notation.
function floatText(value) {
  if (!Number.isFinite(value)) throw new Error('Non-finite JSON number');
  if (Object.is(value, -0)) return '-0.0';
  const abs = Math.abs(value);
  let text = abs !== 0 && (abs < 1e-4 || abs >= 1e16) ? value.toExponential() : String(value);
  if (text.includes('e')) {
    const [mantissa, exponent] = text.split('e');
    const n = Number(exponent);
    text = `${mantissa}e${n < 0 ? '-' : '+'}${String(Math.abs(n)).padStart(2, '0')}`;
  } else if (!text.includes('.')) text += '.0';
  return text;
}
const float = (value) => JSON.rawJSON(floatText(value));
export function parse_json(text) {
  return JSON.parse(text, (_key, value, context) => {
    if (typeof value !== 'number') return value;
    if (/[.eE]/.test(context.source)) return float(value);
    return Number.isSafeInteger(value) ? (value === 0 ? 0 : value) : JSON.rawJSON(BigInt(context.source).toString());
  });
}
export function serialize(value, { sort = true, indent = null, ascii = false, spaced = false } = {}, depth = 0) {
  const opts = { sort, indent, ascii, spaced };
  const string = (v) => {
    const text = JSON.stringify(v);
    return ascii ? text.replace(/[\u007f-\uffff]/g, c => '\\u' + c.charCodeAt(0).toString(16).padStart(4, '0')) : text;
  };
  if (JSON.isRawJSON(value)) return value.rawJSON;
  if (typeof value === 'string') return string(value);
  if (value === null || typeof value === 'boolean') return JSON.stringify(value);
  if (typeof value === 'number') {
    if (!Number.isFinite(value)) throw new Error('Non-finite JSON number');
    return Number.isInteger(value) && !Object.is(value, -0) ? String(value) : floatText(value);
  }
  if (value === undefined) return undefined;
  const array = Array.isArray(value);
  const keys = array ? value.map((_, i) => i) : (sort ? sorted(Object.keys(value)) : Object.keys(value));
  const entries = keys.map(key => (array ? '' : string(key) + (indent !== null || spaced ? ': ' : ':')) + serialize(value[key], opts, depth + 1));
  const [open, close] = array ? ['[', ']'] : ['{', '}'];
  if (!entries.length) return open + close;
  if (indent !== null) return open + '\n' + entries.map(e => ' '.repeat((depth + 1) * indent) + e).join(',\n') + '\n' + ' '.repeat(depth * indent) + close;
  return open + entries.join(spaced ? ', ' : ',') + close;
}
export const clone = (value) => parse_json(serialize(value, { sort: false }));
export const digest = (value) => createHash('sha256').update(serialize(value)).digest('hex');
export const file_digest = (file) => createHash('sha256').update(fs.readFileSync(file)).digest('hex');
export const read_json = (file) => parse_json(fs.readFileSync(file, 'utf8'));
export const write_json = (file, value) => fs.writeFileSync(file, serialize(value, { sort: false, indent: 2 }) + '\n');

// Resolve existing ancestors as well as the final path to detect symlink escapes.
function resolvePath(file) {
  file = path.resolve(file);
  try { return fs.realpathSync(file); } catch (error) {
    if (error.code !== 'ENOENT') throw error;
    const parent = path.dirname(file);
    if (parent === file) throw error;
    try {
      const stat = fs.lstatSync(file);
      if (stat.isSymbolicLink()) return resolvePath(path.resolve(parent, fs.readlinkSync(file)));
    } catch (missing) { if (missing.code !== 'ENOENT') throw missing; }
    return path.join(resolvePath(parent), path.basename(file));
  }
}
export function safe_path(root, name) {
  if (typeof name !== 'string' || !name || path.isAbsolute(name)) throw new Error('Use a nonempty relative path: ' + String(name));
  root = resolvePath(root);
  const result = resolvePath(path.join(root, name));
  const relative = path.relative(root, result);
  if (relative === '..' || relative.startsWith('..' + path.sep) || path.isAbsolute(relative)) throw new Error('Path leaves the selected root: ' + name);
  return result;
}
const isFile = (file) => { try { return fs.statSync(file).isFile(); } catch (e) { if (e.code === 'ENOENT') return false; throw e; } };
export function inventory(repo) {
  repo = resolvePath(repo);
  const files = [];
  function walk(dir) {
    for (const entry of fs.readdirSync(dir, { withFileTypes: true }).sort((a, b) => compare(a.name, b.name))) {
      if (SKIP.has(entry.name) || entry.isSymbolicLink()) continue;
      const file = path.join(dir, entry.name);
      if (entry.isDirectory()) walk(file);
      else if (entry.isFile()) files.push(file);
    }
  }
  walk(repo);
  const result = { files: [], coverage: 'Source inventory only. No configuration or interface was executed.' };
  for (const file of files) {
    const name = path.basename(file).toLowerCase(), suffix = path.extname(file).toLowerCase();
    let category;
    if (name.endsWith('.tokens.json') || name.includes('token') && ['.json', '.css', '.ts', '.js'].includes(suffix)) category = 'token-source-candidate';
    else if (suffix === '.css') category = 'css';
    else if (['.md', '.mdx', '.rst'].includes(suffix)) category = 'documentation';
    else if (['package.json', 'angular.json', 'components.json'].includes(name) || name.includes('config')) category = 'configuration';
    else if (['.tsx', '.jsx', '.vue', '.svelte', '.html', '.scss', '.sass', '.less'].includes(suffix)) category = 'interface-source';
    if (category) result.files.push({ path: path.relative(repo, file).split(path.sep).join('/'), category, sha256: file_digest(file) });
  }
  return result;
}
export function bootstrap(scope) {
  const system = read_json(path.resolve(import.meta.dirname, '../assets/record-templates/system.json'));
  system.manifest.scope.packages = [scope];
  return system;
}
export function save_new(out, system, tokens) {
  if (fs.existsSync(out) && fs.readdirSync(out).length) throw new Error('Output directory must be empty. Use a separate extraction snapshot for reconciliation.');
  fs.mkdirSync(out, { recursive: true });
  write_json(path.join(out, 'system.json'), system);
  write_json(path.join(out, 'tokens.tokens.json'), tokens);
}

export function strip_comments(text) {
  const out = text.split('');
  let quote = null;
  for (let i = 0; i < text.length; i++) {
    const c = text[i];
    if (c === '\\') { i++; continue; }
    if (quote) { if (c === quote) quote = null; }
    else if ('"\''.includes(c)) quote = c;
    else if (text.startsWith('/*', i)) {
      const end = text.indexOf('*/', i + 2);
      if (end < 0) throw new Error('Unterminated CSS comment');
      for (let k = i; k < end + 2; k++) if (out[k] !== '\n') out[k] = ' ';
      i = end + 1;
    }
  }
  if (quote) throw new Error('Unterminated CSS string');
  return out.join('');
}
function* css_events(text) {
  let start = 0, quote = null, parens = 0, brackets = 0;
  for (let i = 0; i < text.length; i++) {
    const c = text[i];
    if (c === '\\') { i++; continue; }
    if (quote) { if (c === quote) quote = null; }
    else if ('"\''.includes(c)) quote = c;
    else if (c === '(') parens++;
    else if (c === ')') parens--;
    else if (c === '[') brackets++;
    else if (c === ']') brackets--;
    else if (!parens && !brackets && '{};'.includes(c)) { yield [text.slice(start, i), c, start]; start = i + 1; }
    if (parens < 0 || brackets < 0) throw new Error('Unbalanced CSS function or bracket');
  }
  if (quote || parens || brackets) throw new Error('Unbalanced CSS string, function, or bracket');
  if (text.slice(start).trim()) yield [text.slice(start), '', start];
}
export function css_declarations(source) {
  const text = strip_comments(source), stack = [], declarations = [], warnings = [];
  for (const [part, delimiter, offset] of css_events(text)) {
    const value = part.trim();
    if (delimiter === '{') {
      if (!value) throw new Error('Missing CSS block selector');
      if (stack.some(s => !s.startsWith('@'))) warnings.push('Nested style or block value requires manual inspection: ' + value);
      stack.push(value);
    } else {
      if (value.startsWith('--')) {
        const match = /^(--[\p{L}\p{N}_-]+)\s*:\s*(.+)$/su.exec(value);
        const selectors = stack.filter(s => !s.startsWith('@'));
        if (match && selectors.length === 1) declarations.push({ name: match[1], raw: match[2].trim(), selector: selectors[0], conditions: stack.filter(s => s.startsWith('@')),
          line: text.slice(0, offset + part.length - part.trimStart().length).split('\n').length });
        else warnings.push('Unsupported custom property declaration: ' + value);
      } else if (value.startsWith('@import')) warnings.push('Imported CSS was not followed: ' + value);
      if (delimiter === '}') {
        if (!stack.length) throw new Error('Unbalanced CSS closing brace');
        stack.pop();
      }
    }
  }
  if (stack.length) throw new Error('Unbalanced CSS block');
  return [declarations, warnings];
}
export function literal(raw) {
  const dimension = /^(-?(?:\d+(?:\.\d+)?|\.\d+))(px|rem)$/.exec(raw);
  if (dimension) return { $type: 'dimension', $value: { value: float(Number(dimension[1])), unit: dimension[2] } };
  if (/^-?(?:\d+(?:\.\d+)?|\.\d+)$/.test(raw)) return { $type: 'number', $value: float(Number(raw)) };
  if (/^(?:#[0-9a-fA-F]{3,4}|#[0-9a-fA-F]{6}(?:[0-9a-fA-F]{2})?)$/.test(raw)) {
    let hex = raw.slice(1);
    if ([3, 4].includes(hex.length)) hex = Array.from(hex, c => c + c).join('');
    const channels = hex.match(/../g).map(c => float(parseInt(c, 16) / 255));
    return { $type: 'color', $value: { colorSpace: 'srgb', components: channels.slice(0, 3), alpha: channels.length === 4 ? channels[3] : 1 } };
  }
  return null;
}
export function extract(repo, scope, css_paths) {
  const system = bootstrap(scope), tokens = Object.create(null), observations = [], warnings = [];
  for (const name of sorted(css_paths)) {
    const file = safe_path(repo, name);
    // Match universal newline handling used by the original reader.
    const [declarations, errors] = css_declarations(fs.readFileSync(file, 'utf8').replace(/\r\n?/g, '\n'));
    warnings.push(...errors.map(message => ({ path: name, message })));
    const occurrences = new Map();
    for (const declaration of declarations) {
      const key = [declaration.name, declaration.selector, declaration.conditions], keyText = serialize(key);
      const count = (occurrences.get(keyText) ?? 0) + 1;
      occurrences.set(keyText, count);
      const identity = digest([name, key, count]).slice(0, 20);
      observations.push({ ...declaration, path: name, key: 't' + identity, sha256: file_digest(file) });
    }
  }
  for (const item of observations) {
    let projected = literal(item.raw);
    const reference = /^var\((--[\p{L}\p{N}_-]+)\)$/u.exec(item.raw);
    if (reference) {
      const same = observations.filter(o => o.name === reference[1] && equal([o.path, o.selector, o.conditions], [item.path, item.selector, item.conditions]));
      const globalMatches = observations.filter(o => o.name === reference[1] && o.selector === ':root' && !o.conditions.length);
      const matches = same.length ? same : globalMatches;
      if (matches.length === 1) projected = { $value: '{' + matches[0].key + '}' };
    }
    item.projected = projected;
  }
  const byKey = new Map(observations.map(o => [o.key, o]));
  function resolvedType(key, seen) {
    if (seen.has(key)) return null;
    const token = byKey.get(key).projected;
    if (!token) return null;
    if ('$type' in token) return token.$type;
    return resolvedType(token.$value.slice(1, -1), new Set([...seen, key]));
  }
  for (const item of observations) {
    const tokenType = resolvedType(item.key, new Set()), recordId = (tokenType ? 'token.' : 'observation.') + item.key, evidenceId = 'ev.' + item.key;
    system.evidence.push({ id: evidenceId, sourceKind: 'repository', sourceRevision: { kind: 'sha256', id: item.sha256 },
      locator: { path: item.path, symbol: item.selector, line: item.line }, scope: clone(system.manifest.scope),
      observation: Object.fromEntries(['name', 'raw', 'selector', 'conditions'].map(k => [k, item[k]])) });
    const record = { schemaVersion: VERSION, id: recordId, kind: tokenType ? 'token' : 'observation', summary: item.name + ' in ' + item.selector, status: 'candidate',
      scope: clone(system.manifest.scope), evidenceGrade: 'observed', freshness: 'current', evidenceIds: [evidenceId], approval: null, conflictIds: [], dependsOn: [], supersedes: [],
      binding: { path: item.path, name: item.name, selector: item.selector, conditions: item.conditions } };
    if (tokenType) {
      tokens[item.key] = { ...item.projected, $type: tokenType };
      record.token = { file: 'tokens.tokens.json', pointer: '/' + item.key };
      if (typeof item.projected.$value === 'string') record.dependsOn = ['token.' + item.projected.$value.slice(1, -1)];
    } else record.unresolved = item.raw;
    system.records.push(record);
  }
  system.manifest.ownership = { mode: css_paths.length ? 'existing-source' : 'unassigned', sourcePaths: sorted(css_paths), projectionPath: 'tokens.tokens.json' };
  system.manifest.adapters = [{ name: 'plain-css', version: VERSION, coverage: 'Authored custom properties only. No cascade or rendered verification.', warnings }];
  system.manifest.inventory = inventory(repo);
  return [system, tokens];
}
export function pointer(document, pointerPath) {
  if (pointerPath === '') return document;
  if (typeof pointerPath !== 'string' || !pointerPath.startsWith('/')) throw new Error('Invalid JSON pointer');
  let node = document;
  for (const part of pointerPath.slice(1).split('/')) {
    const key = part.replaceAll('~1', '/').replaceAll('~0', '~');
    if (!object(node) || !Object.hasOwn(node, key)) throw new Error('Missing JSON pointer: ' + pointerPath);
    node = node[key];
  }
  return node;
}
export function record_digest(system, record, store) {
  const content = Object.fromEntries(Object.entries(record).filter(([key]) => !['status', 'approval', 'freshness'].includes(key)));
  const evidence = new Map(system.evidence.map(e => [e.id, e]));
  content.evidenceContent = sorted(record.evidenceIds).map(id => {
    if (!evidence.has(id)) throw new Error('Missing evidence: ' + id);
    return evidence.get(id);
  });
  if (record.kind === 'token') content.tokenContent = pointer(read_json(safe_path(store, record.token.file)), record.token.pointer);
  return digest(content);
}

export function drift(system, repo) {
  const findings = [];
  for (const evidence of system.evidence) {
    if (evidence.sourceKind !== 'repository') continue;
    const file = safe_path(repo, evidence.locator.path), revision = evidence.sourceRevision ?? {};
    const state = !isFile(file) || revision.kind !== 'sha256' ? 'unavailable' : file_digest(file) === revision.id ? 'current' : 'stale';
    if (state !== 'current') findings.push({ evidenceId: evidence.id, freshness: state, path: evidence.locator.path });
  }
  return findings;
}
export function cycle_errors(graph, label) {
  const errors = [], done = new Set(), active = new Set();
  function visit(key) {
    if (active.has(key)) { errors.push(label + ' cycle at ' + key); return; }
    if (done.has(key)) return;
    active.add(key);
    for (const target of graph.get(key) ?? []) if (graph.has(target)) visit(target);
    active.delete(key); done.add(key);
  }
  for (const key of graph.keys()) visit(key);
  return errors;
}
export function validate_tokens(document) {
  const nodes = new Map(), errors = [];
  const types = new Set(['color', 'dimension', 'fontFamily', 'fontWeight', 'duration', 'cubicBezier', 'number', 'strokeStyle', 'border', 'transition', 'shadow', 'gradient', 'typography']);
  function visit(node, tokenPath = '', inherited = null) {
    if (!object(node)) { errors.push('Invalid token group: ' + tokenPath); return; }
    const effective = Object.hasOwn(node, '$type') ? node.$type : inherited;
    if (Object.hasOwn(node, '$value')) nodes.set(tokenPath, [node, effective]);
    else for (const [key, value] of Object.entries(node)) {
      if (!key.startsWith('$')) {
        if (/[.{}]/.test(key) || !key) errors.push('Invalid token name: ' + key);
        visit(value, tokenPath ? tokenPath + '.' + key : key, effective);
      }
    }
  }
  visit(document);
  const graph = new Map();
  function references(value) {
    if (typeof value === 'string') { const match = /^\{([^{}]+)\}$/.exec(value); return match ? [match[1]] : []; }
    if (object(value) || Array.isArray(value)) return Object.values(value).flatMap(references);
    return [];
  }
  for (const [tokenPath, [node, tokenType]] of nodes) {
    const value = node.$value, refs = references(value);
    graph.set(tokenPath, refs);
    for (const target of refs) {
      if (!nodes.has(target)) errors.push('Missing token alias: ' + target);
      else if (nodes.get(target)[1] !== tokenType) errors.push('Token alias type mismatch: ' + tokenPath);
    }
    if (!types.has(tokenType)) errors.push('Missing or unsupported token type: ' + tokenPath);
    if (typeof value === 'string' && /^\{[^{}]+\}$/.test(value)) continue;
    if (tokenType === 'dimension') {
      if (!object(value) || !['px', 'rem'].includes(value.unit) || !number(value.value)) errors.push('Invalid dimension: ' + tokenPath);
    } else if (tokenType === 'number') {
      if (!number(value)) errors.push('Invalid number: ' + tokenPath);
    } else if (tokenType === 'color') {
      const channel = v => number(v) && numeric(v) >= 0 && numeric(v) <= 1;
      if (!object(value) || value.colorSpace !== 'srgb' || !Array.isArray(value.components) || value.components.length !== 3 ||
        !value.components.every(channel) || !channel(Object.hasOwn(value, 'alpha') ? value.alpha : 1)) errors.push('Invalid or unsupported color: ' + tokenPath);
    } else errors.push('Value validation unavailable for token type ' + String(tokenType) + ': ' + tokenPath);
  }
  return [...errors, ...cycle_errors(graph, 'Token alias')];
}
function humanSource(source, scope) {
  return source.sourceKind === 'discussion' && source.authorRole === 'human' &&
    ['author', 'date', 'decisionText', 'sourceRevision'].every(key => truthy(source[key])) &&
    ['thread', 'message'].every(key => truthy(source.locator?.[key])) && equal(source.scope, scope);
}
export function validate(system, store, repo) {
  const errors = [];
  if (system.schemaVersion !== VERSION) errors.push('Unsupported system schemaVersion');
  for (const field of ['manifest', 'records', 'evidence', 'decisions', 'conflicts', 'proposals']) if (!Object.hasOwn(system, field)) errors.push('Missing system field: ' + field);
  if (errors.length) return errors;
  function indexed(items, category) {
    if (!Array.isArray(items)) throw new Error(category + ' must be an array');
    const result = new Map();
    for (const item of items) {
      const key = item.id;
      if (typeof key !== 'string' || !key || result.has(key)) errors.push('Missing or duplicate ' + category + ' identifier: ' + String(key));
      result.set(key, item);
    }
    return result;
  }
  const records = indexed(system.records, 'record'), evidence = indexed(system.evidence, 'evidence'), decisions = indexed(system.decisions, 'decision'), conflicts = indexed(system.conflicts, 'conflict');
  indexed(system.proposals, 'proposal');
  const manifest = system.manifest, ownership = manifest.ownership, manifestScope = manifest.scope;
  if (manifestScope.platform !== 'web' || !Array.isArray(manifestScope.packages) || !manifestScope.packages.length) errors.push('Manifest requires web package scope');
  if (manifest.validationProfile !== 'local-0.1') errors.push('Unsupported validation profile');
  if (!['unassigned', 'existing-source', 'dtcg-source'].includes(ownership.mode)) errors.push('Invalid ownership mode');
  for (const source of ownership.sourcePaths) if (!isFile(safe_path(repo, source))) errors.push('Missing owned source: ' + source);
  if (ownership.mode === 'existing-source' && !ownership.sourcePaths.length) errors.push('Existing ownership requires source paths');
  safe_path(store, ownership.projectionPath);
  if (ownership.mode === 'dtcg-source' && !decisions.has(ownership.decisionId)) errors.push('DTCG ownership requires an approved ownership decision');
  const checkedFiles = new Set(), tokenRecords = new Map();
  for (const record of records.values()) {
    if (record.kind === 'token') {
      const key = serialize([record.token.file, record.token.pointer]);
      if (tokenRecords.has(key)) errors.push('Duplicate token governance pointer: ' + key);
      tokenRecords.set(key, record.id);
    }
  }
  for (const ev of evidence.values()) {
    for (const field of ['sourceKind', 'sourceRevision', 'locator', 'scope', 'observation']) if (!Object.hasOwn(ev, field)) errors.push('Missing evidence field ' + field + ': ' + String(ev.id));
    if (ev.sourceKind === 'repository') {
      safe_path(repo, ev.locator.path);
      if (ev.sourceRevision?.kind !== 'sha256') errors.push('Repository evidence requires a SHA-256 digest: ' + ev.id);
    }
  }
  for (const decision of decisions.values()) {
    if (!['proposed', 'approved', 'rejected', 'superseded'].includes(decision.status)) errors.push('Invalid decision status: ' + decision.id);
    if (decision.status === 'approved' && !humanSource(evidence.get(decision.evidenceId) ?? {}, decision.scope)) errors.push('Decision requires original scoped human evidence: ' + decision.id);
  }
  if (ownership.mode === 'dtcg-source') {
    const decision = decisions.get(ownership.decisionId) ?? {};
    if (decision.status !== 'approved' || !equal(decision.scope, manifestScope) || !equal(decision.ownership, ownership)) errors.push('DTCG ownership decision does not approve the declared ownership');
  }
  for (const conflict of conflicts.values()) {
    if (!['open', 'resolved'].includes(conflict.status)) errors.push('Invalid conflict status: ' + conflict.id);
    if (!truthy(conflict.recordIds) || !truthy(conflict.evidenceIds) || !truthy(conflict.description)) errors.push('Conflict requires records, evidence, and description: ' + conflict.id);
    for (const rid of conflict.recordIds ?? []) if (!records.has(rid) || !(records.get(rid).conflictIds ?? []).includes(conflict.id)) errors.push('Missing conflict back-reference: ' + conflict.id);
    for (const eid of conflict.evidenceIds ?? []) if (!evidence.has(eid)) errors.push('Missing conflict evidence: ' + eid);
    if (conflict.status === 'resolved') {
      const decision = decisions.get(conflict.decisionId) ?? {};
      if (decision.status !== 'approved' || !(decision.conflictIds ?? []).includes(conflict.id)) errors.push('Conflict resolution requires an approved decision: ' + conflict.id);
      for (const rid of conflict.recordIds ?? []) if (records.has(rid) && !equal(records.get(rid).scope, decision.scope)) errors.push('Conflict decision scope mismatch: ' + conflict.id);
    }
  }
  for (const proposal of system.proposals) {
    if (!['proposed', 'approved', 'rejected', 'superseded'].includes(proposal.status)) errors.push('Invalid proposal status: ' + proposal.id);
    for (const field of ['summary', 'recordIds', 'evidenceIds', 'alternatives', 'recommendation', 'impact', 'verification']) if (!Object.hasOwn(proposal, field)) errors.push('Missing proposal field ' + field + ': ' + proposal.id);
    for (const [field, target] of [['recordIds', records], ['evidenceIds', evidence]]) for (const ref of proposal[field] ?? []) if (!target.has(ref)) errors.push('Missing proposal reference: ' + ref);
  }
  for (const record of records.values()) {
    const rid = String(record.id), missing = REQUIRED.filter(key => !Object.hasOwn(record, key));
    if (missing.length) { errors.push('Missing record fields ' + sorted(missing).join(', ') + ': ' + rid); continue; }
    if (record.schemaVersion !== VERSION || !KINDS.has(record.kind)) errors.push('Unsupported record schema or kind: ' + rid);
    if (typeof record.summary !== 'string' || !record.summary) errors.push('Record requires a summary: ' + rid);
    if (!['candidate', 'approved', 'deprecated', 'retired'].includes(record.status)) errors.push('Invalid status: ' + rid);
    if (!['observed', 'corroborated', 'inferred', 'unknown'].includes(record.evidenceGrade)) errors.push('Invalid evidence grade: ' + rid);
    if (!['current', 'stale', 'unavailable'].includes(record.freshness)) errors.push('Invalid freshness: ' + rid);
    const scope = record.scope;
    if (!object(scope) || scope.platform !== 'web' || !Array.isArray(scope.packages) || !scope.packages.length) errors.push('Record requires web package scope: ' + rid);
    else if (!scope.packages.every(p => manifestScope.packages.includes(p))) errors.push('Record package is outside manifest scope: ' + rid);
    if (record.kind === 'binding' && !truthy(record.binding)) errors.push('Binding record requires native mapping: ' + rid);
    for (const [field, target] of [['evidenceIds', evidence], ['dependsOn', records], ['supersedes', records], ['conflictIds', conflicts]]) {
      if (!Array.isArray(record[field]) || record[field].some(v => typeof v !== 'string')) { errors.push('Invalid reference list ' + field + ': ' + rid); continue; }
      for (const ref of record[field]) if (!target.has(ref)) errors.push('Missing ' + field + ' reference ' + ref + ': ' + rid);
    }
    if (CONTRACTS.has(record.kind)) {
      const contract = record.contract ?? {}, fields = ['purpose', 'rules', 'reason', 'exceptions', 'verification'];
      if (record.kind === 'component') fields.push('useWhen', 'avoidWhen', 'variants', 'states', 'inputs', 'composition', 'accessibility', 'examples');
      if (record.kind === 'layout') fields.push('regions', 'readingOrder', 'spacing', 'width', 'responsive', 'overflow', 'empty', 'longContent');
      if (fields.some(f => !Object.hasOwn(contract, f))) errors.push('Missing contract fields: ' + rid);
      if (record.status === 'approved' && (!truthy(contract.rules) || !truthy(contract.verification))) errors.push('Approved contract requires rules and verification: ' + rid);
    }
    if (record.kind === 'token') {
      const token = record.token, tokenPath = safe_path(store, token.file), node = pointer(read_json(tokenPath), token.pointer);
      if (!object(node) || !Object.hasOwn(node, '$value')) errors.push('Token pointer does not identify a token: ' + rid);
      const value = node.$value, alias = typeof value === 'string' ? /^\{([^{}]+)\}$/.exec(value) : null;
      if (alias) {
        const targetPointer = '/' + alias[1].split('.').map(p => p.replaceAll('~', '~0').replaceAll('/', '~1')).join('/');
        const targetRecord = tokenRecords.get(serialize([token.file, targetPointer]));
        if (targetRecord === undefined || !record.dependsOn.includes(targetRecord)) errors.push('Alias target requires a governed dependency: ' + rid);
      }
      if (token.file !== ownership.projectionPath) errors.push('Token file differs from declared owner: ' + rid);
      if (!checkedFiles.has(tokenPath)) { errors.push(...validate_tokens(read_json(tokenPath))); checkedFiles.add(tokenPath); }
      if (record.status === 'approved' && ownership.mode === 'unassigned') errors.push('Approved token requires an owner: ' + rid);
    }
    const approval = record.approval;
    if (['approved', 'deprecated', 'retired'].includes(record.status)) {
      if (!record.evidenceIds.length) errors.push('Established record requires evidence: ' + rid);
      if (!object(approval)) { errors.push('Established record requires approval: ' + rid); continue; }
      const decision = decisions.get(approval.decisionId) ?? {}, currentDigest = record_digest(system, record, store);
      if (approval.contentDigest !== currentDigest || decision.recordDigests?.[rid] !== currentDigest) errors.push('Approval content digest mismatch: ' + rid);
      if (decision.status !== 'approved' || !equal(decision.scope, scope)) errors.push('Approval decision status or scope mismatch: ' + rid);
      if (!humanSource(evidence.get(decision.evidenceId) ?? {}, scope)) errors.push('Approval requires scoped original human decision evidence: ' + rid);
    } else if (approval !== null) errors.push('Candidate approval must be null: ' + rid);
  }
  errors.push(...cycle_errors(new Map([...records].map(([rid, r]) => [rid, r.dependsOn ?? []])), 'Dependency'));
  return errors;
}
export function checked(system, store, repo) {
  try { return validate(system, store, repo); }
  catch (error) { return ['Invalid record structure or source: ' + error.message]; }
}

export function select_context(system, store, repo, ids, scope) {
  const errors = checked(system, store, repo);
  if (errors.length) throw new Error(errors.join('\n'));
  const records = new Map(system.records.map(r => [r.id, r])), selected = new Set(ids);
  for (const rid of ids) if (!records.has(rid)) throw new Error('Unknown record: ' + rid);
  for (const r of records.values()) if (r.kind === 'principle' && r.scope.packages.includes(scope) && r.status === 'approved') selected.add(r.id);
  const pending = [...selected];
  while (pending.length) for (const dependency of records.get(pending.pop()).dependsOn) {
    if (!selected.has(dependency)) { selected.add(dependency); pending.push(dependency); }
  }
  const stale = new Set(drift(system, repo).map(f => f.evidenceId)), conflicts = new Map(system.conflicts.map(c => [c.id, c])), blockers = [];
  for (const rid of sorted(selected)) {
    const record = records.get(rid);
    if (record.status !== 'approved') blockers.push(rid + ': status is ' + record.status);
    if (!record.scope.packages.includes(scope)) blockers.push(rid + ': outside selected package');
    if (record.freshness !== 'current' || record.evidenceIds.some(e => stale.has(e))) blockers.push(rid + ': evidence is stale or unavailable');
    for (const cid of record.conflictIds) if (conflicts.get(cid).status !== 'resolved') blockers.push(rid + ': unresolved conflict ' + cid);
  }
  if (blockers.length) throw new Error(blockers.join('\n'));
  const decisionIds = new Set([...selected].map(r => records.get(r).approval.decisionId));
  const decisions = system.decisions.filter(d => decisionIds.has(d.id));
  const evidenceIds = new Set([...selected].flatMap(r => records.get(r).evidenceIds));
  for (const d of decisions) evidenceIds.add(d.evidenceId);
  const tokenContext = [];
  for (const rid of sorted(selected)) {
    const record = records.get(rid);
    if (record.kind === 'token') tokenContext.push({ recordId: rid, ...record.token, token: pointer(read_json(safe_path(store, record.token.file)), record.token.pointer) });
  }
  return { scope: { platform: 'web', packages: [scope] }, records: sorted(selected).map(r => records.get(r)), tokens: tokenContext, decisions,
    evidence: system.evidence.filter(e => evidenceIds.has(e.id)), note: 'Apply each record only within its full scope. Verify themes, routes, widths, states, and fonts separately.' };
}

export function reconcile(base, system, store, repo, base_store) {
  const errors = checked(system, store, repo), old = new Map(base.records.map(r => [r.id, r])), current = new Map(system.records.map(r => [r.id, r]));
  const changed = [], approvals = [];
  for (const rid of sorted(new Set([...old.keys(), ...current.keys()]))) {
    const before = old.get(rid), after = current.get(rid);
    if (!before || !after || record_digest(base, before, base_store) !== record_digest(system, after, store) || before.status !== after.status) {
      changed.push(rid);
      if (!(after && after.status === 'approved' && !errors.length)) approvals.push({ recordId: rid, reason: 'Review a new, changed, or removed record. No approval was created.' });
    }
  }
  const affected = new Set(changed);
  while (true) {
    const prior = affected.size;
    for (const [rid, r] of current) if (r.dependsOn.some(d => affected.has(d))) affected.add(rid);
    if (affected.size === prior) break;
  }
  const findings = drift(system, repo);
  const metadataChanges = ['manifest', 'evidence', 'decisions', 'conflicts', 'proposals'].filter(f => !equal(base[f], system[f]));
  const openConflicts = system.conflicts.filter(c => c.status !== 'resolved').map(c => c.id);
  if (!equal(base.manifest.ownership, system.manifest.ownership)) approvals.push({ recordId: null, reason: 'Review changed token ownership. No approval was created.' });
  return { changedRecordIds: changed, affectedRecordIds: sorted(affected), requiredDecisions: approvals, sourceDrift: findings, validationErrors: errors,
    metadataChanges, unresolvedConflictIds: openConflicts, note: 'Read decision sources and conflicts. This report does not grant approval.' };
}

export function summary(system, store, repo) {
  const approved = system.records.filter(r => r.status === 'approved');
  const sections = ['# Design system', '', 'Generated view. Edit the owned records and regenerate this view.', ''];
  for (const pkg of system.manifest.scope.packages) {
    const ids = approved.filter(r => r.scope.packages.includes(pkg)).map(r => r.id);
    if (!ids.length) continue;
    const context = select_context(system, store, repo, ids, pkg);
    sections.push('## ' + pkg, '');
    for (const record of context.records) {
      sections.push('### ' + record.id, '', record.summary, '', 'Scope: `' + serialize(record.scope, { spaced: true, ascii: true }) + '`.', '');
      if (record.kind === 'token') sections.push('```json', serialize(pointer(read_json(safe_path(store, record.token.file)), record.token.pointer), { sort: false, indent: 2, ascii: true }), '```', '');
      else if (Object.hasOwn(record, 'contract')) sections.push('```json', serialize(record.contract, { sort: false, indent: 2, ascii: true }), '```', '');
      if (Object.hasOwn(record, 'binding')) sections.push('Binding: `' + serialize(record.binding, { spaced: true, ascii: true }) + '`.', '');
      sections.push('Record: `system.json`, identifier `' + record.id + '`.', '');
    }
  }
  if (!approved.length) {
    const errors = checked(system, store, repo);
    if (errors.length) throw new Error(errors.join('\n'));
    sections.push('No approved design rules exist. Review candidates before implementation.', '');
  }
  return sections.join('\n') + '\n';
}
const COMMANDS = ['bootstrap', 'inventory', 'extract', 'validate', 'context', 'summary', 'index', 'check-drift', 'reconcile', 'digest'];
function commandOptions(command) {
  const options = { repo: { type: 'string' }, help: { type: 'boolean', short: 'h' } };
  const required = ['repo'];
  function add(name, multiple = false, mandatory = true) {
    options[name] = { type: 'string', ...(multiple ? { multiple: true } : {}) };
    if (mandatory) required.push(name);
  }
  if (['bootstrap', 'extract'].includes(command)) { add('out'); add('scope'); }
  if (command === 'extract') add('css', true, false);
  if (!['bootstrap', 'inventory', 'extract'].includes(command)) add('store');
  if (['context', 'digest'].includes(command)) add('id', true);
  if (command === 'context') add('scope');
  if (command === 'summary') add('check', false, false);
  if (command === 'reconcile') add('base');
  return { options, required };
}
function help(command) {
  if (!command) return 'Local design records. No repository code or configuration is executed.\n\nUsage: node design_system.mjs <command> [options]\n\nCommands: ' + COMMANDS.join(', ') + '\nUse <command> --help for command options.\n';
  const { options, required } = commandOptions(command);
  const descriptions = { repo: 'Repository source root', out: 'Empty output directory', scope: 'Package identifier', css: 'CSS path relative to repository; repeat as needed', store: 'Design record store directory', id: 'Record identifier; repeat as needed', check: 'Check an existing generated summary for drift', base: 'Previous store directory, including its token projection', help: 'Show this help' };
  return 'Usage: node design_system.mjs ' + command + ' [options]\n\n' + Object.keys(options).map(key => `  --${key}${options[key].type === 'string' ? ' <value>' : ''}${required.includes(key) ? ' (required)' : ''}  ${descriptions[key]}`).join('\n') + '\n';
}
export function main(argv = process.argv.slice(2)) {
  const command = argv[0];
  if (command === '--help' || command === '-h') { process.stdout.write(help()); return 0; }
  let args;
  try {
    if (!COMMANDS.includes(command)) throw new Error(command ? 'Unknown command: ' + command : 'A command is required');
    const { options, required } = commandOptions(command);
    args = parseArgs({ args: argv.slice(1), options }).values;
    if (args.help) { process.stdout.write(help(command)); return 0; }
    for (const key of required) if (args[key] === undefined) throw new Error('Missing required option: --' + key);
  } catch (error) { console.error('Error: ' + error.message); return 2; }
  const print = value => console.log(serialize(value, { sort: false, indent: 2, ascii: true }));
  try {
    const repo = fs.realpathSync(args.repo);
    if (!fs.statSync(repo).isDirectory()) throw new Error('Repository root must be a directory');
    let result;
    if (command === 'inventory') result = inventory(repo);
    else if (command === 'bootstrap') {
      save_new(args.out, bootstrap(args.scope), {});
      result = { created: args.out, status: 'blank', approvedRules: 0 };
    } else if (command === 'extract') {
      const [system, tokens] = extract(repo, args.scope, args.css ?? []);
      save_new(args.out, system, tokens);
      result = { created: args.out, candidateRecords: system.records.length, projectedTokens: Object.keys(tokens).length, warnings: system.manifest.adapters[0].warnings };
    } else {
      const system = read_json(path.join(args.store, 'system.json'));
      if (command === 'validate') { const errors = checked(system, args.store, repo); print({ valid: !errors.length, errors }); return errors.length ? 1 : 0; }
      if (command === 'check-drift' || command === 'index') {
        const errors = checked(system, args.store, repo);
        if (errors.length) throw new Error(errors.join('\n'));
      }
      if (command === 'check-drift') {
        const findings = drift(system, repo);
        print({ findings, coverage: 'Repository file digests only. No rendered verification.' });
        return findings.length ? 1 : 0;
      }
      if (command === 'context') result = select_context(system, args.store, repo, args.id, args.scope);
      else if (command === 'digest') {
        result = Object.fromEntries(system.records.filter(r => args.id.includes(r.id)).map(r => [r.id, record_digest(system, r, args.store)]));
        if (Object.keys(result).length !== new Set(args.id).size) throw new Error('Unknown record identifier');
      } else if (command === 'index') result = [...system.records].sort((a, b) => compare(a.id, b.id)).map(r => ({ id: r.id, summary: r.summary, kind: r.kind, status: r.status, scope: r.scope, file: 'system.json' }));
      else if (command === 'summary') {
        const rendered = summary(system, args.store, repo);
        if (args.check !== undefined) {
          if (fs.readFileSync(args.check, 'utf8').replace(/\r\n?/g, '\n') !== rendered) throw new Error('Generated summary drift: ' + args.check);
          print({ summaryCurrent: true });
        } else process.stdout.write(rendered);
        return 0;
      } else if (command === 'reconcile') {
        result = reconcile(read_json(path.join(args.base, 'system.json')), system, args.store, repo, args.base);
        print(result);
        return ['requiredDecisions', 'sourceDrift', 'validationErrors', 'unresolvedConflictIds'].some(k => result[k].length) ? 1 : 0;
      }
    }
    print(result);
    return 0;
  } catch (error) { console.error('Error: ' + error.message); return 1; }
}
if (process.argv[1] && resolvePath(process.argv[1]) === fileURLToPath(import.meta.url)) process.exitCode = main();
