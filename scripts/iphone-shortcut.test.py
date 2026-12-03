import importlib.util
import unittest
import sys
sys.dont_write_bytecode = True
from pathlib import Path

spec = importlib.util.spec_from_file_location('iphone_shortcut', Path(__file__).with_name('iphone-shortcut.py'))
module = importlib.util.module_from_spec(spec)
spec.loader.exec_module(module)

class ShortcutTests(unittest.TestCase):
    def config(self):
        return {'origin': 'https://life-os.example', 'token': 'private-test-token', 'accountId': 'account-test', 'accountName': 'RSD', 'categories': [{'id': 'food-id', 'name': 'Hrana'}, {'id': 'transport-id', 'name': 'Prevoz'}]}

    def test_rejects_unencrypted_origin_and_incomplete_setup(self):
        for changes in [{'origin': 'http://example.com'}, {'origin': 'https://example.com/unexpected'}, {'token': ''}, {'categories': []}, {'accountId': ''}]:
            with self.subTest(changes=changes), self.assertRaises(ValueError):
                module.build_shortcut(self.config() | changes)

    def test_generated_workflow_posts_the_chosen_category_and_decimal_amount(self):
        # Execute the dataflow emitted by the generator; no generator helpers are used to derive expected results.
        for amount in ['250', '1234,50', '0.75']:
            workflow = module.build_shortcut(self.config())
            outputs = {}
            request = None
            last = None
            def resolve(value):
                if not isinstance(value, dict):
                    return value
                data = value.get('Value', {})
                if value.get('WFSerializationType') == 'WFTextTokenAttachment':
                    return outputs[data['OutputUUID']]
                if value.get('WFSerializationType') == 'WFTextTokenString':
                    result = data['string']
                    for key, attachment in sorted(data.get('attachmentsByRange', {}).items(), reverse=True):
                        start = int(key.split(',')[0][1:])
                        result = result[:start] + str(outputs[attachment['OutputUUID']]) + result[start + 1:]
                    return result
                if value.get('WFSerializationType') == 'WFDictionaryFieldValue':
                    return {resolve(x['WFKey']): resolve(x['WFValue']) for x in data['WFDictionaryFieldValueItems']}
                raise AssertionError('Unknown serialization')
            for action in workflow['WFWorkflowActions']:
                name = action['WFWorkflowActionIdentifier'].removeprefix('is.workflow.actions.')
                p = action['WFWorkflowActionParameters']
                if name == 'ask':
                    last = amount
                elif name == 'text.replace':
                    import re
                    last = re.sub(p['WFReplaceTextFind'], p['WFReplaceTextReplace'], str(resolve(p['WFInput'])))
                elif name == 'dictionary':
                    last = resolve(p['WFItems'])
                elif name == 'getvalueforkey':
                    source = resolve(p['WFInput'])
                    last = list(source) if p.get('WFGetDictionaryValueType') == 'All Keys' else source[resolve(p['WFDictionaryKey'])]
                elif name == 'choosefromlist':
                    self.assertIn('Prevoz', resolve(p['WFInput']))
                    last = 'Prevoz'
                elif name == 'number.random':
                    last = 123456789
                elif name == 'downloadurl':
                    request = {k: resolve(p[k]) for k in ['WFURL', 'WFHTTPHeaders', 'WFJSONValues']}
                    break
                elif name == 'comment':
                    continue
                else:
                    raise AssertionError(name)
                outputs[p['UUID']] = last
            self.assertEqual(request['WFURL'], 'https://life-os.example/api/finance/transactions')
            self.assertEqual(request['WFHTTPHeaders']['Authorization'], 'Bearer private-test-token')
            self.assertEqual(request['WFJSONValues'], {'operation': 'expense', 'accountId': 'account-test', 'categoryId': 'transport-id', 'amount': {'250': '250', '1234,50': '1234.50', '0.75': '0.75'}[amount]})
            self.assertGreater(len(request['WFHTTPHeaders']['Idempotency-Key']), 30)

if __name__ == '__main__':
    unittest.main()
