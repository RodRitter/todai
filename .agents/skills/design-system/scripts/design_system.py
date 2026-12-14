#!/usr/bin/env python3
"""Local design records. No repository code or configuration is executed."""
import argparse
import copy
import hashlib
import json
import re
import sys
from pathlib import Path

VERSION = '0.1'
SKIP = {'.git', 'node_modules', 'vendor', 'dist', 'build', '.next', '.venv', '__pycache__'}
KINDS = {'token', 'component', 'layout', 'principle', 'content', 'accessibility', 'binding', 'observation'}
CONTRACTS = {'component', 'layout', 'principle', 'content', 'accessibility'}
REQUIRED = {'schemaVersion', 'id', 'kind', 'summary', 'status', 'scope', 'evidenceGrade',
            'freshness', 'evidenceIds', 'approval', 'conflictIds', 'dependsOn', 'supersedes'}


def digest(value):
    return hashlib.sha256(json.dumps(value, sort_keys=True, separators=(',', ':'), ensure_ascii=False).encode()).hexdigest()


def file_digest(path):
    return hashlib.sha256(path.read_bytes()).hexdigest()


def read_json(path):
    return json.loads(Path(path).read_text(encoding='utf-8'))


def write_json(path, value):
    Path(path).write_text(json.dumps(value, indent=2, ensure_ascii=False) + '\n', encoding='utf-8')


def safe_path(root, name):
    if not isinstance(name, str) or not name or Path(name).is_absolute():
        raise ValueError('Use a nonempty relative path: ' + str(name))
    root = Path(root).resolve()
    path = (root / name).resolve()
    if not path.is_relative_to(root):
        raise ValueError('Path leaves the selected root: ' + name)
    return path


def walk(root):
    root = Path(root).resolve()
    for path in sorted(root.rglob('*')):
        relative = path.relative_to(root)
        if any(part in SKIP for part in relative.parts) or path.is_symlink():
            continue
        if path.is_file() and path.resolve().is_relative_to(root):
            yield path


def inventory(repo):
    repo = Path(repo).resolve()
    result = {'files': [], 'coverage': 'Source inventory only. No configuration or interface was executed.'}
    for path in walk(repo):
        name = path.name.lower()
        suffix = path.suffix.lower()
        category = None
        if name.endswith('.tokens.json') or 'token' in name and suffix in {'.json', '.css', '.ts', '.js'}:
            category = 'token-source-candidate'
        elif suffix == '.css':
            category = 'css'
        elif suffix in {'.md', '.mdx', '.rst'}:
            category = 'documentation'
        elif name in {'package.json', 'angular.json', 'components.json'} or 'config' in name:
            category = 'configuration'
        elif suffix in {'.tsx', '.jsx', '.vue', '.svelte', '.html', '.scss', '.sass', '.less'}:
            category = 'interface-source'
        if category:
            result['files'].append({'path': path.relative_to(repo).as_posix(), 'category': category,
                                    'sha256': file_digest(path)})
    return result


def bootstrap(scope):
    template = Path(__file__).resolve().parents[1] / 'assets/record-templates/system.json'
    system = read_json(template)
    system['manifest']['scope']['packages'] = [scope]
    return system


def strip_comments(text):
    # Keep source offsets and line numbers. Ignore comment markers inside strings.
    out = list(text)
    i = 0
    quote = None
    while i < len(text):
        c = text[i]
        if c == '\\':
            i += 2
            continue
        if quote:
            if c == quote:
                quote = None
        elif c in "\"'":
            quote = c
        elif text.startswith('/*', i):
            end = text.find('*/', i + 2)
            if end < 0:
                raise ValueError('Unterminated CSS comment')
            for k in range(i, end + 2):
                if out[k] != '\n':
                    out[k] = ' '
            i = end + 2
            continue
        i += 1
    if quote:
        raise ValueError('Unterminated CSS string')
    return ''.join(out)


def css_events(text):
    """Split structural delimiters outside strings, escapes, brackets and functions."""
    start = 0
    quote = None
    parens = brackets = 0
    i = 0
    while i < len(text):
        c = text[i]
        if c == '\\':
            i += 2
            continue
        if quote:
            if c == quote:
                quote = None
        elif c in "\"'":
            quote = c
        elif c == '(':
            parens += 1
        elif c == ')':
            parens -= 1
        elif c == '[':
            brackets += 1
        elif c == ']':
            brackets -= 1
        elif not parens and not brackets and c in '{};':
            yield text[start:i], c, start
            start = i + 1
        if parens < 0 or brackets < 0:
            raise ValueError('Unbalanced CSS function or bracket')
        i += 1
    if quote or parens or brackets:
        raise ValueError('Unbalanced CSS string, function, or bracket')
    if text[start:].strip():
        yield text[start:], '', start


def css_declarations(source):
    text = strip_comments(source)
    stack = []
    declarations, warnings = [], []
    for part, delimiter, offset in css_events(text):
        value = part.strip()
        if delimiter == '{':
            if not value:
                raise ValueError('Missing CSS block selector')
            if any(not frame.startswith('@') for frame in stack):
                warnings.append('Nested style or block value requires manual inspection: ' + value)
            stack.append(value)
        else:
            if value.startswith('--'):
                match = re.fullmatch(r'(--[\w-]+)\s*:\s*(.+)', value, re.S)
                selectors = [frame for frame in stack if not frame.startswith('@')]
                if match and len(selectors) == 1:
                    raw = match[2].strip()
                    declarations.append({'name': match[1], 'raw': raw,
                        'selector': selectors[0], 'conditions': [s for s in stack if s.startswith('@')],
                        'line': text.count('\n', 0, offset + len(part) - len(part.lstrip())) + 1})
                else:
                    warnings.append('Unsupported custom property declaration: ' + value)
            elif value.startswith('@import'):
                warnings.append('Imported CSS was not followed: ' + value)
            if delimiter == '}':
                if not stack:
                    raise ValueError('Unbalanced CSS closing brace')
                stack.pop()
    if stack:
        raise ValueError('Unbalanced CSS block')
    return declarations, warnings


def literal(raw):
    """Lossless supported subset. Other CSS remains raw evidence."""
    if re.fullmatch(r'-?(?:\d+(?:\.\d+)?|\.\d+)(px|rem)', raw):
        number = re.match(r'(-?[\d.]+)(px|rem)', raw)
        return {'$type': 'dimension', '$value': {'value': float(number[1]), 'unit': number[2]}}
    if re.fullmatch(r'-?(?:\d+(?:\.\d+)?|\.\d+)', raw):
        return {'$type': 'number', '$value': float(raw)}
    if re.fullmatch(r'#[0-9a-fA-F]{3,4}|#[0-9a-fA-F]{6}(?:[0-9a-fA-F]{2})?', raw):
        hex_value = raw[1:]
        if len(hex_value) in {3, 4}:
            hex_value = ''.join(c * 2 for c in hex_value)
        channels = [int(hex_value[i:i + 2], 16) / 255 for i in range(0, len(hex_value), 2)]
        return {'$type': 'color', '$value': {'colorSpace': 'srgb', 'components': channels[:3],
                                          'alpha': channels[3] if len(channels) == 4 else 1}}
    return None


def extract(repo, scope, css_paths):
    system = bootstrap(scope)
    tokens, observations, warnings = {}, [], []
    for name in sorted(css_paths):
        path = safe_path(repo, name)
        declarations, errors = css_declarations(path.read_text(encoding='utf-8'))
        warnings.extend({'path': name, 'message': error} for error in errors)
        occurrences = {}
        for declaration in declarations:
            key = (declaration['name'], declaration['selector'], tuple(declaration['conditions']))
            occurrences[key] = occurrences.get(key, 0) + 1
            identity = digest([name, key, occurrences[key]])[:20]
            observations.append(dict(declaration, path=name, key='t' + identity, sha256=file_digest(path)))
    # Resolve only direct references in the same authored context, or a unique unconditional :root.
    for item in observations:
        projected = literal(item['raw'])
        reference = re.fullmatch(r'var\((--[\w-]+)\)', item['raw'])
        if reference:
            same = [o for o in observations if o['name'] == reference[1] and
                    (o['path'], o['selector'], o['conditions']) == (item['path'], item['selector'], item['conditions'])]
            global_matches = [o for o in observations if o['name'] == reference[1] and
                              o['selector'] == ':root' and not o['conditions']]
            matches = same if same else global_matches
            if len(matches) == 1:
                projected = {'$value': '{' + matches[0]['key'] + '}'}
        item['projected'] = projected
    # Alias types come from terminal literals. Ambiguous, unsupported, and cyclic aliases stay observations.
    by_key = {o['key']: o for o in observations}
    def resolved_type(key, seen):
        if key in seen:
            return None
        token = by_key[key]['projected']
        if not token:
            return None
        if '$type' in token:
            return token['$type']
        return resolved_type(token['$value'][1:-1], seen | {key})
    for item in observations:
        token_type = resolved_type(item['key'], set())
        record_id = ('token.' if token_type else 'observation.') + item['key']
        evidence_id = 'ev.' + item['key']
        evidence = {'id': evidence_id, 'sourceKind': 'repository',
                    'sourceRevision': {'kind': 'sha256', 'id': item['sha256']},
                    'locator': {'path': item['path'], 'symbol': item['selector'], 'line': item['line']},
                    'scope': copy.deepcopy(system['manifest']['scope']),
                    'observation': {k: item[k] for k in ['name', 'raw', 'selector', 'conditions']}}
        system['evidence'].append(evidence)
        record = {'schemaVersion': VERSION, 'id': record_id, 'kind': 'token' if token_type else 'observation',
                  'summary': item['name'] + ' in ' + item['selector'], 'status': 'candidate',
                  'scope': copy.deepcopy(system['manifest']['scope']), 'evidenceGrade': 'observed',
                  'freshness': 'current', 'evidenceIds': [evidence_id], 'approval': None,
                  'conflictIds': [], 'dependsOn': [], 'supersedes': [],
                  'binding': {'path': item['path'], 'name': item['name'], 'selector': item['selector'],
                              'conditions': item['conditions']}}
        if token_type:
            tokens[item['key']] = dict(item['projected'], **{'$type': token_type})
            record['token'] = {'file': 'tokens.tokens.json', 'pointer': '/' + item['key']}
            if isinstance(item['projected']['$value'], str):
                record['dependsOn'] = ['token.' + item['projected']['$value'][1:-1]]
        else:
            record['unresolved'] = item['raw']
        system['records'].append(record)
    system['manifest']['ownership'] = {'mode': 'existing-source' if css_paths else 'unassigned',
        'sourcePaths': sorted(css_paths), 'projectionPath': 'tokens.tokens.json'}
    system['manifest']['adapters'] = [{'name': 'plain-css', 'version': VERSION,
        'coverage': 'Authored custom properties only. No cascade or rendered verification.', 'warnings': warnings}]
    system['manifest']['inventory'] = inventory(repo)
    return system, tokens


def pointer(document, path):
    if path == '':
        return document
    if not isinstance(path, str) or not path.startswith('/'):
        raise ValueError('Invalid JSON pointer')
    node = document
    for part in path[1:].split('/'):
        node = node[part.replace('~1', '/').replace('~0', '~')]
    return node


def record_digest(system, record, store):
    content = {key: value for key, value in record.items() if key not in {'status', 'approval', 'freshness'}}
    evidence = {e['id']: e for e in system['evidence']}
    content['evidenceContent'] = [evidence[eid] for eid in sorted(record['evidenceIds'])]
    if record['kind'] == 'token':
        token = record['token']
        content['tokenContent'] = pointer(read_json(safe_path(store, token['file'])), token['pointer'])
    return digest(content)


def drift(system, repo):
    findings = []
    for evidence in system['evidence']:
        if evidence.get('sourceKind') != 'repository':
            continue
        path = safe_path(repo, evidence['locator']['path'])
        revision = evidence.get('sourceRevision', {})
        if not path.is_file():
            state = 'unavailable'
        elif revision.get('kind') != 'sha256':
            state = 'unavailable'
        else:
            state = 'current' if file_digest(path) == revision.get('id') else 'stale'
        if state != 'current':
            findings.append({'evidenceId': evidence['id'], 'freshness': state,
                             'path': evidence['locator']['path']})
    return findings


def cycle_errors(graph, label):
    errors, done, active = [], set(), set()
    def visit(key):
        if key in active:
            errors.append(label + ' cycle at ' + key)
            return
        if key in done:
            return
        active.add(key)
        for target in graph.get(key, []):
            if target in graph:
                visit(target)
        active.remove(key)
        done.add(key)
    for key in graph:
        visit(key)
    return errors


def validate_tokens(document):
    nodes, errors = {}, []
    types = {'color', 'dimension', 'fontFamily', 'fontWeight', 'duration', 'cubicBezier', 'number',
             'strokeStyle', 'border', 'transition', 'shadow', 'gradient', 'typography'}
    def visit(node, path='', inherited=None):
        if not isinstance(node, dict):
            errors.append('Invalid token group: ' + path)
            return
        effective = node.get('$type', inherited)
        if '$value' in node:
            nodes[path] = (node, effective)
        else:
            for key, value in node.items():
                if not key.startswith('$'):
                    if '.' in key or '{' in key or '}' in key or not key:
                        errors.append('Invalid token name: ' + key)
                    visit(value, path + '.' + key if path else key, effective)
    visit(document)
    graph = {}
    def references(value):
        if isinstance(value, str):
            match = re.fullmatch(r'\{([^{}]+)\}', value)
            return [match[1]] if match else []
        if isinstance(value, dict):
            return [ref for v in value.values() for ref in references(v)]
        if isinstance(value, list):
            return [ref for v in value for ref in references(v)]
        return []
    for path, (node, token_type) in nodes.items():
        value = node['$value']
        refs = references(value)
        graph[path] = refs
        for target in refs:
            if target not in nodes:
                errors.append('Missing token alias: ' + target)
            elif nodes[target][1] != token_type:
                errors.append('Token alias type mismatch: ' + path)
        if token_type not in types:
            errors.append('Missing or unsupported token type: ' + path)
        alias = isinstance(value, str) and re.fullmatch(r'\{[^{}]+\}', value)
        if alias:
            continue
        if token_type == 'dimension':
            if not isinstance(value, dict) or value.get('unit') not in {'px', 'rem'} or type(value.get('value')) not in {int, float}:
                errors.append('Invalid dimension: ' + path)
        elif token_type == 'number':
            if type(value) not in {int, float}:
                errors.append('Invalid number: ' + path)
        elif token_type == 'color':
            if (not isinstance(value, dict) or value.get('colorSpace') != 'srgb' or
                not isinstance(value.get('components'), list) or len(value['components']) != 3 or
                any(type(v) not in {int, float} or not 0 <= v <= 1 for v in value['components']) or
                type(value.get('alpha', 1)) not in {int, float} or not 0 <= value.get('alpha', 1) <= 1):
                errors.append('Invalid or unsupported color: ' + path)
        else:
            # Fail closed until an adapter and value validator support these DTCG types.
            errors.append('Value validation unavailable for token type ' + str(token_type) + ': ' + path)
    return errors + cycle_errors(graph, 'Token alias')


def validate(system, store, repo):
    errors = []
    if system.get('schemaVersion') != VERSION:
        errors.append('Unsupported system schemaVersion')
    for field in ['manifest', 'records', 'evidence', 'decisions', 'conflicts', 'proposals']:
        if field not in system:
            errors.append('Missing system field: ' + field)
    if errors:
        return errors
    def indexed(items, category):
        result = {}
        if not isinstance(items, list):
            raise ValueError(category + ' must be an array')
        for item in items:
            key = item.get('id')
            if not isinstance(key, str) or not key or key in result:
                errors.append('Missing or duplicate ' + category + ' identifier: ' + str(key))
            result[key] = item
        return result
    records = indexed(system['records'], 'record')
    evidence = indexed(system['evidence'], 'evidence')
    decisions = indexed(system['decisions'], 'decision')
    conflicts = indexed(system['conflicts'], 'conflict')
    indexed(system['proposals'], 'proposal')
    manifest = system['manifest']
    ownership = manifest['ownership']
    manifest_scope = manifest['scope']
    if manifest_scope.get('platform') != 'web' or not isinstance(manifest_scope.get('packages'), list) or not manifest_scope['packages']:
        errors.append('Manifest requires web package scope')
    if manifest.get('validationProfile') != 'local-0.1':
        errors.append('Unsupported validation profile')
    if ownership['mode'] not in {'unassigned', 'existing-source', 'dtcg-source'}:
        errors.append('Invalid ownership mode')
    for path in ownership['sourcePaths']:
        if not safe_path(repo, path).is_file():
            errors.append('Missing owned source: ' + path)
    if ownership['mode'] == 'existing-source' and not ownership['sourcePaths']:
        errors.append('Existing ownership requires source paths')
    safe_path(store, ownership['projectionPath'])
    if ownership['mode'] == 'dtcg-source' and not ownership.get('decisionId') in decisions:
        errors.append('DTCG ownership requires an approved ownership decision')
    checked_files = set()
    token_records = {}
    for record in records.values():
        if record.get('kind') == 'token':
            token = record['token']
            key = (token['file'], token['pointer'])
            if key in token_records:
                errors.append('Duplicate token governance pointer: ' + str(key))
            token_records[key] = record['id']
    for ev in evidence.values():
        for field in ['sourceKind', 'sourceRevision', 'locator', 'scope', 'observation']:
            if field not in ev:
                errors.append('Missing evidence field ' + field + ': ' + str(ev.get('id')))
        if ev.get('sourceKind') == 'repository':
            safe_path(repo, ev['locator']['path'])
            if ev.get('sourceRevision', {}).get('kind') != 'sha256':
                errors.append('Repository evidence requires a SHA-256 digest: ' + ev['id'])
    for decision in decisions.values():
        if decision.get('status') not in {'proposed', 'approved', 'rejected', 'superseded'}:
            errors.append('Invalid decision status: ' + decision['id'])
        if decision.get('status') == 'approved':
            source = evidence.get(decision.get('evidenceId'), {})
            if (source.get('sourceKind') != 'discussion' or source.get('authorRole') != 'human' or
                not all(source.get(key) for key in ['author', 'date', 'decisionText', 'sourceRevision']) or
                not all(source.get('locator', {}).get(key) for key in ['thread', 'message']) or
                source.get('scope') != decision.get('scope')):
                errors.append('Decision requires original scoped human evidence: ' + decision['id'])
    if ownership['mode'] == 'dtcg-source':
        decision = decisions.get(ownership.get('decisionId'), {})
        if decision.get('status') != 'approved' or decision.get('scope') != manifest_scope or decision.get('ownership') != ownership:
            errors.append('DTCG ownership decision does not approve the declared ownership')
    for conflict in conflicts.values():
        if conflict.get('status') not in {'open', 'resolved'}:
            errors.append('Invalid conflict status: ' + conflict['id'])
        if not conflict.get('recordIds') or not conflict.get('evidenceIds') or not conflict.get('description'):
            errors.append('Conflict requires records, evidence, and description: ' + conflict['id'])
        for rid in conflict.get('recordIds', []):
            if rid not in records or conflict['id'] not in records[rid].get('conflictIds', []):
                errors.append('Missing conflict back-reference: ' + conflict['id'])
        for eid in conflict.get('evidenceIds', []):
            if eid not in evidence:
                errors.append('Missing conflict evidence: ' + eid)
        if conflict.get('status') == 'resolved':
            decision = decisions.get(conflict.get('decisionId'), {})
            if decision.get('status') != 'approved' or conflict['id'] not in decision.get('conflictIds', []):
                errors.append('Conflict resolution requires an approved decision: ' + conflict['id'])
            for rid in conflict.get('recordIds', []):
                if rid in records and records[rid]['scope'] != decision.get('scope'):
                    errors.append('Conflict decision scope mismatch: ' + conflict['id'])
    for proposal in system['proposals']:
        if proposal.get('status') not in {'proposed', 'approved', 'rejected', 'superseded'}:
            errors.append('Invalid proposal status: ' + proposal['id'])
        for field in ['summary', 'recordIds', 'evidenceIds', 'alternatives', 'recommendation', 'impact', 'verification']:
            if field not in proposal:
                errors.append('Missing proposal field ' + field + ': ' + proposal['id'])
        for field, target in [('recordIds', records), ('evidenceIds', evidence)]:
            for ref in proposal.get(field, []):
                if ref not in target:
                    errors.append('Missing proposal reference: ' + ref)
    for record in records.values():
        rid = str(record.get('id'))
        missing = REQUIRED - record.keys()
        if missing:
            errors.append('Missing record fields ' + ', '.join(sorted(missing)) + ': ' + rid)
            continue
        if record['schemaVersion'] != VERSION or record['kind'] not in KINDS:
            errors.append('Unsupported record schema or kind: ' + rid)
        if not isinstance(record['summary'], str) or not record['summary']:
            errors.append('Record requires a summary: ' + rid)
        if record['status'] not in {'candidate', 'approved', 'deprecated', 'retired'}:
            errors.append('Invalid status: ' + rid)
        if record['evidenceGrade'] not in {'observed', 'corroborated', 'inferred', 'unknown'}:
            errors.append('Invalid evidence grade: ' + rid)
        if record['freshness'] not in {'current', 'stale', 'unavailable'}:
            errors.append('Invalid freshness: ' + rid)
        scope = record['scope']
        if not isinstance(scope, dict) or scope.get('platform') != 'web' or not isinstance(scope.get('packages'), list) or not scope['packages']:
            errors.append('Record requires web package scope: ' + rid)
        elif not set(scope['packages']).issubset(manifest_scope['packages']):
            errors.append('Record package is outside manifest scope: ' + rid)
        if record['kind'] == 'binding' and not record.get('binding'):
            errors.append('Binding record requires native mapping: ' + rid)
        for field, target in [('evidenceIds', evidence), ('dependsOn', records), ('supersedes', records), ('conflictIds', conflicts)]:
            if not isinstance(record[field], list) or any(not isinstance(v, str) for v in record[field]):
                errors.append('Invalid reference list ' + field + ': ' + rid)
                continue
            for ref in record[field]:
                if ref not in target:
                    errors.append('Missing ' + field + ' reference ' + ref + ': ' + rid)
        if record['kind'] in CONTRACTS:
            contract = record.get('contract', {})
            fields = {'purpose', 'rules', 'reason', 'exceptions', 'verification'}
            if record['kind'] == 'component':
                fields |= {'useWhen', 'avoidWhen', 'variants', 'states', 'inputs', 'composition', 'accessibility', 'examples'}
            if record['kind'] == 'layout':
                fields |= {'regions', 'readingOrder', 'spacing', 'width', 'responsive', 'overflow', 'empty', 'longContent'}
            if fields - contract.keys():
                errors.append('Missing contract fields: ' + rid)
            if record['status'] == 'approved' and (not contract.get('rules') or not contract.get('verification')):
                errors.append('Approved contract requires rules and verification: ' + rid)
        if record['kind'] == 'token':
            token = record['token']
            token_path = safe_path(store, token['file'])
            node = pointer(read_json(token_path), token['pointer'])
            if not isinstance(node, dict) or '$value' not in node:
                errors.append('Token pointer does not identify a token: ' + rid)
            value = node.get('$value')
            alias = re.fullmatch(r'\{([^{}]+)\}', value) if isinstance(value, str) else None
            if alias:
                target_pointer = '/' + '/'.join(part.replace('~', '~0').replace('/', '~1') for part in alias[1].split('.'))
                target_record = token_records.get((token['file'], target_pointer))
                if target_record is None or target_record not in record['dependsOn']:
                    errors.append('Alias target requires a governed dependency: ' + rid)
            if token['file'] != ownership['projectionPath']:
                errors.append('Token file differs from declared owner: ' + rid)
            if token_path not in checked_files:
                errors.extend(validate_tokens(read_json(token_path)))
                checked_files.add(token_path)
            if record['status'] == 'approved' and ownership['mode'] == 'unassigned':
                errors.append('Approved token requires an owner: ' + rid)
        approval = record['approval']
        if record['status'] in {'approved', 'deprecated', 'retired'}:
            if not record['evidenceIds']:
                errors.append('Established record requires evidence: ' + rid)
            if not isinstance(approval, dict):
                errors.append('Established record requires approval: ' + rid)
                continue
            decision = decisions.get(approval.get('decisionId'), {})
            current_digest = record_digest(system, record, store)
            if approval.get('contentDigest') != current_digest or decision.get('recordDigests', {}).get(rid) != current_digest:
                errors.append('Approval content digest mismatch: ' + rid)
            if decision.get('status') != 'approved' or decision.get('scope') != scope:
                errors.append('Approval decision status or scope mismatch: ' + rid)
            source = evidence.get(decision.get('evidenceId'), {})
            if (source.get('sourceKind') != 'discussion' or source.get('authorRole') != 'human' or
                not all(source.get(key) for key in ['author', 'date', 'decisionText', 'sourceRevision']) or
                not all(source.get('locator', {}).get(key) for key in ['thread', 'message']) or source.get('scope') != scope):
                errors.append('Approval requires scoped original human decision evidence: ' + rid)
        elif approval is not None:
            errors.append('Candidate approval must be null: ' + rid)
    errors.extend(cycle_errors({rid: r.get('dependsOn', []) for rid, r in records.items()}, 'Dependency'))
    return errors


def checked(system, store, repo):
    try:
        return validate(system, store, repo)
    except (KeyError, TypeError, ValueError, OSError, AttributeError) as exc:
        return ['Invalid record structure or source: ' + str(exc)]


def select_context(system, store, repo, ids, scope):
    errors = checked(system, store, repo)
    if errors:
        raise ValueError('\n'.join(errors))
    records = {r['id']: r for r in system['records']}
    selected = set(ids)
    for rid in ids:
        if rid not in records:
            raise ValueError('Unknown record: ' + rid)
    # Principles apply across the selected task scope, even without explicit selection.
    selected.update(r['id'] for r in records.values() if r['kind'] == 'principle' and
                    scope in r['scope']['packages'] and r['status'] == 'approved')
    pending = list(selected)
    while pending:
        for dependency in records[pending.pop()]['dependsOn']:
            if dependency not in selected:
                selected.add(dependency)
                pending.append(dependency)
    stale = {f['evidenceId']: f for f in drift(system, repo)}
    conflicts = {c['id']: c for c in system['conflicts']}
    blockers = []
    for rid in sorted(selected):
        record = records[rid]
        if record['status'] != 'approved':
            blockers.append(rid + ': status is ' + record['status'])
        if scope not in record['scope']['packages']:
            blockers.append(rid + ': outside selected package')
        # Never treat scoped states as general rules. The caller must inspect these conditions.
        if record['freshness'] != 'current' or any(e in stale for e in record['evidenceIds']):
            blockers.append(rid + ': evidence is stale or unavailable')
        for cid in record['conflictIds']:
            if conflicts[cid].get('status') != 'resolved':
                blockers.append(rid + ': unresolved conflict ' + cid)
    if blockers:
        raise ValueError('\n'.join(blockers))
    decision_ids = {records[r]['approval']['decisionId'] for r in selected}
    decisions = [d for d in system['decisions'] if d['id'] in decision_ids]
    evidence_ids = {eid for r in selected for eid in records[r]['evidenceIds']}
    evidence_ids.update(d['evidenceId'] for d in decisions)
    token_context = []
    for rid in sorted(selected):
        record = records[rid]
        if record['kind'] == 'token':
            token = record['token']
            token_context.append({'recordId': rid, **token,
                'token': pointer(read_json(safe_path(store, token['file'])), token['pointer'])})
    return {'scope': {'platform': 'web', 'packages': [scope]},
            'records': [records[r] for r in sorted(selected)],
            'tokens': token_context, 'decisions': decisions,
            'evidence': [e for e in system['evidence'] if e['id'] in evidence_ids],
            'note': 'Apply each record only within its full scope. Verify themes, routes, widths, states, and fonts separately.'}


def reconcile(base, system, store, repo, base_store):
    errors = checked(system, store, repo)
    old = {r['id']: r for r in base['records']}
    new = {r['id']: r for r in system['records']}
    changed, approvals = [], []
    for rid in sorted(old.keys() | new.keys()):
        before, after = old.get(rid), new.get(rid)
        if before is None or after is None or record_digest(base, before, base_store) != record_digest(system, after, store) or before['status'] != after['status']:
            changed.append(rid)
            # A current, valid approval can cover an already reviewed change. Never create one here.
            approved_change = (after is not None and after['status'] == 'approved' and not errors)
            if not approved_change:
                approvals.append({'recordId': rid, 'reason': 'Review a new, changed, or removed record. No approval was created.'})
    affected = set(changed)
    while True:
        prior = len(affected)
        affected.update(rid for rid, r in new.items() if set(r['dependsOn']) & affected)
        if len(affected) == prior:
            break
    findings = drift(system, repo)
    metadata_changes = [field for field in ['manifest', 'evidence', 'decisions', 'conflicts', 'proposals']
                        if base.get(field) != system.get(field)]
    open_conflicts = [c['id'] for c in system['conflicts'] if c.get('status') != 'resolved']
    if base['manifest']['ownership'] != system['manifest']['ownership']:
        approvals.append({'recordId': None, 'reason': 'Review changed token ownership. No approval was created.'})
    return {'changedRecordIds': changed, 'affectedRecordIds': sorted(affected),
            'requiredDecisions': approvals, 'sourceDrift': findings, 'validationErrors': errors,
            'metadataChanges': metadata_changes, 'unresolvedConflictIds': open_conflicts,
            'note': 'Read decision sources and conflicts. This report does not grant approval.'}


def save_new(out, system, tokens):
    out = Path(out)
    if out.exists() and any(out.iterdir()):
        raise ValueError('Output directory must be empty. Use a separate extraction snapshot for reconciliation.')
    out.mkdir(parents=True, exist_ok=True)
    write_json(out / 'system.json', system)
    write_json(out / 'tokens.tokens.json', tokens)


def main(argv=None):
    parser = argparse.ArgumentParser(description=__doc__)
    sub = parser.add_subparsers(dest='command', required=True)
    for command in ['bootstrap', 'inventory', 'extract', 'validate', 'context', 'summary', 'index', 'check-drift', 'reconcile', 'digest']:
        p = sub.add_parser(command)
        p.add_argument('--repo', type=Path, required=True, help='Repository source root')
        if command in {'bootstrap', 'extract'}:
            p.add_argument('--out', type=Path, required=True, help='Empty output directory')
            p.add_argument('--scope', required=True, help='Package identifier')
        if command == 'extract':
            p.add_argument('--css', action='append', default=[], help='Selected CSS path relative to repository; repeat as needed')
        if command not in {'bootstrap', 'inventory', 'extract'}:
            p.add_argument('--store', type=Path, required=True)
        if command in {'context', 'digest'}:
            p.add_argument('--id', action='append', default=[], required=True)
        if command == 'context':
            p.add_argument('--scope', required=True)
        if command == 'summary':
            p.add_argument('--check', type=Path, help='Check an existing generated summary for drift')
        if command == 'reconcile':
            p.add_argument('--base', type=Path, required=True, help='Previous store directory, including its token projection')
    args = parser.parse_args(argv)
    try:
        repo = args.repo.resolve(strict=True)
        if not repo.is_dir():
            raise ValueError('Repository root must be a directory')
        if args.command == 'inventory':
            result = inventory(repo)
        elif args.command == 'bootstrap':
            save_new(args.out, bootstrap(args.scope), {})
            result = {'created': str(args.out), 'status': 'blank', 'approvedRules': 0}
        elif args.command == 'extract':
            system, tokens = extract(repo, args.scope, args.css)
            save_new(args.out, system, tokens)
            result = {'created': str(args.out), 'candidateRecords': len(system['records']),
                      'projectedTokens': len(tokens), 'warnings': system['manifest']['adapters'][0]['warnings']}
        else:
            system = read_json(args.store / 'system.json')
            if args.command == 'validate':
                errors = checked(system, args.store, repo)
                print(json.dumps({'valid': not errors, 'errors': errors}, indent=2))
                return 1 if errors else 0
            if args.command == 'check-drift':
                errors = checked(system, args.store, repo)
                if errors:
                    raise ValueError('\n'.join(errors))
                findings = drift(system, repo)
                print(json.dumps({'findings': findings, 'coverage': 'Repository file digests only. No rendered verification.'}, indent=2))
                return 1 if findings else 0
            if args.command == 'context':
                result = select_context(system, args.store, repo, args.id, args.scope)
            elif args.command == 'digest':
                result = {r['id']: record_digest(system, r, args.store) for r in system['records'] if r['id'] in args.id}
                if len(result) != len(set(args.id)):
                    raise ValueError('Unknown record identifier')
            elif args.command == 'index':
                errors = checked(system, args.store, repo)
                if errors:
                    raise ValueError('\n'.join(errors))
                result = [{'id': r['id'], 'summary': r['summary'], 'kind': r['kind'],
                           'status': r['status'], 'scope': r['scope'], 'file': 'system.json'}
                          for r in sorted(system['records'], key=lambda r: r['id'])]
            elif args.command == 'summary':
                approved = [r for r in system['records'] if r['status'] == 'approved']
                sections = ['# Design system', '', 'Generated view. Edit the owned records and regenerate this view.', '']
                for package in system['manifest']['scope']['packages']:
                    ids = [r['id'] for r in approved if package in r['scope']['packages']]
                    if not ids:
                        continue
                    context = select_context(system, args.store, repo, ids, package)
                    sections += ['## ' + package, '']
                    for record in context['records']:
                        sections += ['### ' + record['id'], '', record['summary'], '',
                                     'Scope: `' + json.dumps(record['scope'], sort_keys=True) + '`.', '']
                        if record['kind'] == 'token':
                            token = record['token']
                            value = pointer(read_json(safe_path(args.store, token['file'])), token['pointer'])
                            sections += ['```json', json.dumps(value, indent=2), '```', '']
                        elif 'contract' in record:
                            sections += ['```json', json.dumps(record['contract'], indent=2), '```', '']
                        if 'binding' in record:
                            sections += ['Binding: `' + json.dumps(record['binding'], sort_keys=True) + '`.', '']
                        sections += ['Record: `system.json`, identifier `' + record['id'] + '`.', '']
                if not approved:
                    errors = checked(system, args.store, repo)
                    if errors:
                        raise ValueError('\n'.join(errors))
                    sections += ['No approved design rules exist. Review candidates before implementation.', '']
                rendered = '\n'.join(sections) + '\n'
                if args.check:
                    if args.check.read_text(encoding='utf-8') != rendered:
                        raise ValueError('Generated summary drift: ' + str(args.check))
                    print(json.dumps({'summaryCurrent': True}))
                else:
                    print(rendered, end='')
                return 0
            elif args.command == 'reconcile':
                result = reconcile(read_json(args.base / 'system.json'), system, args.store, repo, args.base)
                print(json.dumps(result, indent=2))
                return 1 if result['requiredDecisions'] or result['sourceDrift'] or result['validationErrors'] or result['unresolvedConflictIds'] else 0
        print(json.dumps(result, indent=2))
        return 0
    except (OSError, ValueError, KeyError, TypeError, AttributeError) as exc:
        print('Error: ' + str(exc), file=sys.stderr)
        return 1


if __name__ == '__main__':
    sys.exit(main())
