import copy
import importlib.util
import json
from pathlib import Path
import shutil
import subprocess
import sys
import tempfile
import unittest

SCRIPT = Path(__file__).resolve().parents[1] / 'scripts/design_system.py'
spec = importlib.util.spec_from_file_location('design_system', SCRIPT)
ds = importlib.util.module_from_spec(spec)
spec.loader.exec_module(ds)
FIXTURES = Path(__file__).parent / 'fixtures'


class DesignSystemTests(unittest.TestCase):
    def setUp(self):
        self.temp = tempfile.TemporaryDirectory()
        self.addCleanup(self.temp.cleanup)
        self.root = Path(self.temp.name)
        self.repo = self.root / 'repo'
        shutil.copytree(FIXTURES / 'established', self.repo)
        self.store = self.root / 'store'
        self.system, self.tokens = ds.extract(self.repo, 'app', ['theme.css'])
        ds.save_new(self.store, self.system, self.tokens)

    def save(self):
        ds.write_json(self.store / 'system.json', self.system)
        ds.write_json(self.store / 'tokens.tokens.json', self.tokens)

    def approve(self, record, system=None, store=None):
        # Test-only simulated decision. No fixture approval applies to a real project.
        system = system or self.system
        store = store or self.store
        eid = 'human.' + record['id']
        did = 'decision.' + record['id']
        source = {'id': eid, 'sourceKind': 'discussion', 'sourceRevision': {'kind': 'fixture', 'id': 'r1'},
                  'locator': {'thread': 'fixture-thread', 'message': 'fixture-message'},
                  'scope': copy.deepcopy(record['scope']), 'observation': 'Simulated approval for testing.',
                  'authorRole': 'human', 'author': 'Fixture reviewer', 'date': '2026-12-14',
                  'decisionText': 'Approved for this fictional test only.'}
        system['evidence'] = [e for e in system['evidence'] if e['id'] != eid] + [source]
        content = ds.record_digest(system, record, store)
        decision = {'id': did, 'status': 'approved', 'scope': copy.deepcopy(record['scope']),
                    'evidenceId': eid, 'recordDigests': {record['id']: content}}
        system['decisions'] = [d for d in system['decisions'] if d['id'] != did] + [decision]
        record['status'] = 'approved'
        record['approval'] = {'decisionId': did, 'contentDigest': content}

    def approve_all(self):
        for record in self.system['records']:
            self.approve(record)
        self.save()

    def cli(self, *args):
        return subprocess.run([sys.executable, str(SCRIPT), *args], capture_output=True, text=True)

    def test_established_extraction_preserves_context_and_aliases(self):
        self.assertEqual([], ds.checked(self.system, self.store, self.repo))
        self.assertEqual(6, len(self.tokens))
        records = self.system['records']
        alias = next(r for r in records if r['binding']['name'] == '--control-gap')
        self.assertEqual(1, len(alias['dependsOn']))
        node = ds.pointer(self.tokens, alias['token']['pointer'])
        self.assertTrue(node['$value'].startswith('{'))
        ink = [r for r in records if r['binding']['name'] == '--ink']
        self.assertEqual(2, len(ink))
        columns = next(r for r in records if r['binding']['name'] == '--columns')
        self.assertEqual(['@media (max-width: 40rem)'], columns['binding']['conditions'])
        self.assertTrue(all(r['status'] == 'candidate' and r['approval'] is None for r in records))

    def test_repeated_extraction_is_semantically_identical(self):
        again, tokens = ds.extract(self.repo, 'app', ['theme.css'])
        self.assertEqual(self.system, again)
        self.assertEqual(self.tokens, tokens)

    def test_legacy_values_remain_separate_and_unresolved(self):
        repo = FIXTURES / 'legacy'
        system, tokens = ds.extract(repo, 'legacy', ['styles.css'])
        store = self.root / 'legacy'
        ds.save_new(store, system, tokens)
        self.assertEqual([], ds.checked(system, store, repo))
        self.assertEqual(12, len(system['records']))
        self.assertEqual(7, len(tokens))
        unresolved = {r['unresolved'] for r in system['records'] if r['kind'] == 'observation'}
        self.assertIn('clamp(1rem, 2vw, 3rem)', unresolved)
        self.assertIn('var(--b)', unresolved)
        self.assertIn('10%', unresolved)
        equals = [r for r in system['records'] if r['binding']['name'].startswith('--equal-role')]
        self.assertEqual(2, len(equals))
        self.assertNotEqual(equals[0]['token']['pointer'], equals[1]['token']['pointer'])

    def test_blank_has_no_rules_and_plain_summary(self):
        out = self.root / 'blank'
        result = self.cli('bootstrap', '--repo', str(FIXTURES / 'blank'), '--scope', 'blank', '--out', str(out))
        self.assertEqual(0, result.returncode, result.stderr)
        system = ds.read_json(out / 'system.json')
        self.assertEqual([], system['records'])
        self.assertEqual({}, ds.read_json(out / 'tokens.tokens.json'))
        result = self.cli('summary', '--repo', str(FIXTURES / 'blank'), '--store', str(out))
        self.assertEqual(0, result.returncode)
        self.assertIn('No approved design rules', result.stdout)

    def test_candidates_cannot_enter_context_or_summary(self):
        rid = self.system['records'][0]['id']
        with self.assertRaisesRegex(ValueError, 'status is candidate'):
            ds.select_context(self.system, self.store, self.repo, [rid], 'app')
        result = self.cli('summary', '--repo', str(self.repo), '--store', str(self.store))
        self.assertEqual(0, result.returncode)
        self.assertNotIn('--space-2', result.stdout)

    def test_approval_requires_human_source_and_matching_scope(self):
        record = self.system['records'][0]
        self.approve(record)
        self.assertEqual([], ds.checked(self.system, self.store, self.repo))
        source = self.system['evidence'][-1]
        source['authorRole'] = 'agent'
        self.assertTrue(any('human' in e for e in ds.checked(self.system, self.store, self.repo)))
        source['authorRole'] = 'human'
        source['scope']['packages'] = ['other']
        self.assertTrue(any('human' in e for e in ds.checked(self.system, self.store, self.repo)))

    def test_changed_rule_does_not_inherit_approval(self):
        record = self.system['records'][0]
        self.approve(record)
        record['summary'] = 'A different rule.'
        self.assertTrue(any('digest mismatch' in e for e in ds.checked(self.system, self.store, self.repo)))

    def test_changed_token_does_not_inherit_approval(self):
        record = self.system['records'][0]
        self.approve(record)
        self.tokens[record['token']['pointer'][1:]]['$value']['value'] = 2
        self.save()
        self.assertTrue(any('digest mismatch' in e for e in ds.checked(self.system, self.store, self.repo)))

    def test_context_includes_dependencies_and_scoped_principles(self):
        self.approve_all()
        principle = ds.read_json(SCRIPT.parents[1] / 'assets/record-templates/record.json')
        principle.update(id='principle.example', kind='principle', scope={'platform': 'web', 'packages': ['app']},
                         freshness='current', evidenceGrade='observed', evidenceIds=[self.system['evidence'][0]['id']])
        principle['contract']['rules'] = ['Preserve fixture data.']
        principle['contract']['verification'] = ['Inspect the fixture.']
        self.system['records'].append(principle)
        self.approve(principle)
        alias = next(r for r in self.system['records'] if r.get('binding', {}).get('name') == '--control-gap')
        context = ds.select_context(self.system, self.store, self.repo, [alias['id']], 'app')
        self.assertEqual({alias['id'], alias['dependsOn'][0], principle['id']}, {r['id'] for r in context['records']})
        self.assertEqual(2, len(context['tokens']))
        self.assertEqual(3, len(context['decisions']))
        self.assertTrue(any(e.get('authorRole') == 'human' for e in context['evidence']))
        with self.assertRaisesRegex(ValueError, 'outside selected package'):
            ds.select_context(self.system, self.store, self.repo, [alias['id']], 'other')

    def test_dependency_cycle_duplicate_and_missing_references_fail(self):
        record = self.system['records'][0]
        record['dependsOn'] = [record['id']]
        self.assertTrue(any('cycle' in e for e in ds.checked(self.system, self.store, self.repo)))
        record['dependsOn'] = ['missing']
        self.assertTrue(any('Missing dependsOn' in e for e in ds.checked(self.system, self.store, self.repo)))
        self.system['records'].append(copy.deepcopy(record))
        self.assertTrue(any('duplicate record' in e for e in ds.checked(self.system, self.store, self.repo)))

    def test_token_alias_cycles_missing_targets_and_type_mismatches_fail(self):
        tokens = {'a': {'$type': 'number', '$value': '{b}'}, 'b': {'$type': 'number', '$value': '{a}'}}
        self.assertTrue(any('cycle' in e for e in ds.validate_tokens(tokens)))
        del tokens['b']
        self.assertTrue(any('Missing token alias' in e for e in ds.validate_tokens(tokens)))
        tokens['b'] = {'$type': 'dimension', '$value': {'value': 1, 'unit': 'rem'}}
        self.assertTrue(any('type mismatch' in e for e in ds.validate_tokens(tokens)))

    def test_unsupported_dtcg_type_is_explicit_failure(self):
        self.assertTrue(any('unavailable' in e for e in ds.validate_tokens({'font': {'$type': 'typography', '$value': {}}})))

    def test_drift_detects_changed_and_missing_sources_and_blocks_context(self):
        self.approve_all()
        rid = self.system['records'][0]['id']
        path = self.repo / 'theme.css'
        path.write_text(path.read_text() + '\n/* changed */\n')
        self.assertTrue(all(f['freshness'] == 'stale' for f in ds.drift(self.system, self.repo)))
        with self.assertRaisesRegex(ValueError, 'stale or unavailable'):
            ds.select_context(self.system, self.store, self.repo, [rid], 'app')
        path.unlink()
        self.assertTrue(all(f['freshness'] == 'unavailable' for f in ds.drift(self.system, self.repo)))

    def test_open_conflict_blocks_and_false_resolution_fails(self):
        record = self.system['records'][0]
        record['conflictIds'] = ['conflict.example']
        self.system['conflicts'] = [{'id': 'conflict.example', 'status': 'open', 'recordIds': [record['id']],
                                     'evidenceIds': record['evidenceIds'], 'description': 'Two fixture sources disagree.'}]
        self.approve_all()
        with self.assertRaisesRegex(ValueError, 'unresolved conflict'):
            ds.select_context(self.system, self.store, self.repo, [record['id']], 'app')
        self.system['conflicts'][0]['status'] = 'resolved'
        self.assertTrue(any('resolution requires' in e for e in ds.checked(self.system, self.store, self.repo)))

    def test_reconcile_reports_changed_token_and_transitive_impact(self):
        base_store = self.root / 'base'
        shutil.copytree(self.store, base_store)
        base = copy.deepcopy(self.system)
        target = self.system['records'][0]
        self.tokens[target['token']['pointer'][1:]]['$value']['value'] = 4
        self.save()
        report = ds.reconcile(base, self.system, self.store, self.repo, base_store)
        self.assertIn(target['id'], report['changedRecordIds'])
        alias = next(r for r in self.system['records'] if r['binding']['name'] == '--control-gap')
        self.assertIn(alias['id'], report['affectedRecordIds'])
        self.assertTrue(report['requiredDecisions'])

    def test_full_extract_review_use_change_reconcile_cycle(self):
        self.approve_all()
        base = copy.deepcopy(self.system)
        base_store = self.root / 'base'
        shutil.copytree(self.store, base_store)
        rid = self.system['records'][0]['id']
        self.assertEqual(1, len(ds.select_context(self.system, self.store, self.repo, [rid], 'app')['records']))
        target = self.system['records'][0]
        target['summary'] = 'Reviewed replacement fixture summary.'
        report = ds.reconcile(base, self.system, self.store, self.repo, base_store)
        self.assertTrue(report['validationErrors'])
        self.approve(target)
        self.save()
        report = ds.reconcile(base, self.system, self.store, self.repo, base_store)
        self.assertEqual([rid], report['changedRecordIds'])
        self.assertEqual([], report['validationErrors'])
        self.assertEqual([], report['requiredDecisions'])
        self.assertEqual([], ds.checked(self.system, self.store, self.repo))

    def test_summary_and_summary_drift_check(self):
        self.approve_all()
        args = ('summary', '--repo', str(self.repo), '--store', str(self.store))
        result = self.cli(*args)
        self.assertEqual(0, result.returncode, result.stderr)
        summary = self.root / 'DESIGN.md'
        summary.write_text(result.stdout)
        self.assertEqual(0, self.cli(*args, '--check', str(summary)).returncode)
        summary.write_text(result.stdout + 'unapproved edit\n')
        result = self.cli(*args, '--check', str(summary))
        self.assertEqual(1, result.returncode)
        self.assertIn('summary drift', result.stderr)

    def test_parser_handles_strings_comments_functions_and_reports_imports(self):
        source = '''/* --fake: 2px; */\n@import "other.css";\n.x[data-x=";"] { --text: "a;{b}"; --size: calc(2px + 3px); --ok: 2px; }'''
        declarations, warnings = ds.css_declarations(source)
        self.assertEqual(['--text', '--size', '--ok'], [d['name'] for d in declarations])
        self.assertIn('Imported CSS', warnings[0])
        self.assertEqual('"a;{b}"', declarations[0]['raw'])
        with self.assertRaises(ValueError):
            ds.css_declarations('.x { --a: 1px;')

    def test_path_escape_and_symlink_are_rejected(self):
        with self.assertRaises(ValueError):
            ds.safe_path(self.repo, '../outside')
        (self.repo / 'escape.css').symlink_to(self.store / 'tokens.tokens.json')
        with self.assertRaises(ValueError):
            ds.extract(self.repo, 'app', ['escape.css'])

    def test_inventory_excludes_generated_and_dependency_files(self):
        (self.repo / 'node_modules').mkdir()
        (self.repo / 'node_modules' / 'theme.css').write_text(':root { --wrong: 2px; }')
        names = {f['path'] for f in ds.inventory(self.repo)['files']}
        self.assertEqual({'theme.css', 'DESIGN.md'}, names)

    def test_cli_fails_without_overwriting_existing_store(self):
        before = (self.store / 'system.json').read_bytes()
        result = self.cli('extract', '--repo', str(self.repo), '--scope', 'app', '--css', 'theme.css', '--out', str(self.store))
        self.assertEqual(1, result.returncode)
        self.assertEqual(before, (self.store / 'system.json').read_bytes())

    def test_malformed_record_fails_with_controlled_error(self):
        self.system['records'][0]['scope'] = None
        self.save()
        result = self.cli('validate', '--repo', str(self.repo), '--store', str(self.store))
        self.assertEqual(1, result.returncode)
        self.assertNotIn('Traceback', result.stderr)

    def test_index_has_candidates_without_promoting_them(self):
        result = self.cli('index', '--repo', str(self.repo), '--store', str(self.store))
        self.assertEqual(0, result.returncode, result.stderr)
        index = json.loads(result.stdout)
        self.assertEqual(6, len(index))
        self.assertTrue(all(r['status'] == 'candidate' for r in index))

    def test_alias_cannot_omit_governed_dependency(self):
        alias = next(r for r in self.system['records'] if r['binding']['name'] == '--control-gap')
        alias['dependsOn'] = []
        self.assertTrue(any('governed dependency' in e for e in ds.checked(self.system, self.store, self.repo)))

    def test_evidence_change_invalidates_reviewed_content(self):
        record = self.system['records'][0]
        self.approve(record)
        self.system['evidence'][0]['observation']['raw'] = 'A changed source claim.'
        self.assertTrue(any('digest mismatch' in e for e in ds.checked(self.system, self.store, self.repo)))

    def test_resolved_conflict_requires_scoped_decision(self):
        record = self.system['records'][0]
        record['conflictIds'] = ['conflict.example']
        conflict = {'id': 'conflict.example', 'status': 'resolved', 'recordIds': [record['id']],
                    'evidenceIds': record['evidenceIds'], 'description': 'Fictional conflict.',
                    'decisionId': 'decision.' + record['id']}
        self.system['conflicts'] = [conflict]
        self.approve(record)
        self.system['decisions'][-1]['conflictIds'] = ['conflict.example']
        self.assertEqual([], ds.checked(self.system, self.store, self.repo))

    def test_ownership_changes_require_review(self):
        base = copy.deepcopy(self.system)
        self.system['manifest']['ownership']['sourcePaths'].append('DESIGN.md')
        report = ds.reconcile(base, self.system, self.store, self.repo, self.store)
        self.assertIn('manifest', report['metadataChanges'])
        self.assertTrue(any('ownership' in d['reason'] for d in report['requiredDecisions']))

    def test_new_dtcg_owner_requires_an_explicit_decision(self):
        self.system['manifest']['ownership']['mode'] = 'dtcg-source'
        self.assertTrue(any('ownership decision' in e for e in ds.checked(self.system, self.store, self.repo)))

    def test_unlinked_conflict_fails_validation(self):
        record = self.system['records'][0]
        self.system['conflicts'] = [{'id': 'conflict.example', 'status': 'open', 'recordIds': [record['id']],
                                     'evidenceIds': record['evidenceIds'], 'description': 'Fictional conflict.'}]
        self.assertTrue(any('back-reference' in e for e in ds.checked(self.system, self.store, self.repo)))

    def test_fresh_unchanged_reconciliation_needs_no_decision(self):
        report = ds.reconcile(copy.deepcopy(self.system), self.system, self.store, self.repo, self.store)
        self.assertEqual([], report['changedRecordIds'])
        self.assertEqual([], report['requiredDecisions'])
        self.assertEqual([], report['validationErrors'])

    def test_record_templates_are_valid_candidates(self):
        root = SCRIPT.parents[1] / 'assets/record-templates'
        for name in ['record', 'layout', 'principle', 'content', 'accessibility', 'binding']:
            system = ds.bootstrap('example')
            system['records'].append(ds.read_json(root / (name + '.json')))
            self.assertEqual([], ds.checked(system, self.store, self.repo), name)


if __name__ == '__main__':
    unittest.main()
