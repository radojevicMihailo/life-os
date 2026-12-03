#!/usr/bin/env python3
"""Generate a private Apple Shortcut. Sign with macOS `shortcuts sign` before import.

Usage: python3 scripts/iphone-shortcut.py PRIVATE_CONFIG.json OUTPUT.shortcut
Config: origin (HTTPS), token, accountId, accountName, categories [{id, name}].
Keep the config and both unsigned/signed files outside version control.
"""
import json
import os
import plistlib
import sys
import uuid
from urllib.parse import urlsplit


def build_shortcut(config):
    origin = config.get('origin', '').rstrip('/')
    url = urlsplit(origin)
    if url.scheme != 'https' or not url.netloc or url.path or url.query or url.fragment or url.username:
        raise ValueError('origin must be an HTTPS origin without a path or credentials')
    if not config.get('token') or not config.get('accountId') or not config.get('categories'):
        raise ValueError('token, accountId and at least one category are required')
    categories = {c['name']: c['id'] for c in config['categories']}
    if len(categories) != len(config['categories']) or not all(categories) or not all(categories.values()):
        raise ValueError('categories must have unique nonempty names and IDs')
    actions = []

    def action(name, **parameters):
        identifier = str(uuid.uuid4()).upper()
        actions.append({'WFWorkflowActionIdentifier': 'is.workflow.actions.' + name,
                        'WFWorkflowActionParameters': {'UUID': identifier, **parameters}})
        return identifier

    def attachment(identifier):
        return {'OutputUUID': identifier, 'OutputName': 'Result', 'Type': 'ActionOutput'}

    def reference(identifier):
        return {'Value': attachment(identifier), 'WFSerializationType': 'WFTextTokenAttachment'}

    def text(*parts):
        value, ranges = '', {}
        for part in parts:
            if isinstance(part, dict):
                # Shortcuts stores ranges as UTF-16 offsets.
                offset = len(value.encode('utf-16-le')) // 2
                ranges['{%d, 1}' % offset] = part
                value += '\ufffc'
            else:
                value += part
        return {'Value': {'string': value, 'attachmentsByRange': ranges}, 'WFSerializationType': 'WFTextTokenString'}

    def dictionary(items):
        return {'Value': {'WFDictionaryFieldValueItems': [
            {'WFItemType': 0, 'WFKey': text(key), 'WFValue': value if isinstance(value, dict) else text(value)}
            for key, value in items.items()
        ]}, 'WFSerializationType': 'WFDictionaryFieldValue'}

    action('comment', WFCommentActionText='Lična Life OS prečica. Račun: ' + config.get('accountName', 'RSD') + '. Ne deliti: sadrži pristup za unos transakcija. Potreban je internet. Posle prekida veze proveri transakcije pre ponovnog unosa.')
    amount = action('ask', WFAskActionPrompt='Iznos troška (RSD)', WFInputType='Number',
                    WFAskActionAllowsDecimalNumbers=True, WFAskActionAllowsNegativeNumbers=False)
    amount = action('text.replace', WFInput=text(attachment(amount)), WFReplaceTextFind=r'[\s\u00a0\u202f]',
                    WFReplaceTextReplace='', WFReplaceTextRegularExpression=True)
    amount = action('text.replace', WFInput=text(attachment(amount)), WFReplaceTextFind=',',
                    WFReplaceTextReplace='.', WFReplaceTextRegularExpression=False)
    category_map = action('dictionary', WFItems=dictionary(categories))
    keys = action('getvalueforkey', WFInput=reference(category_map), WFGetDictionaryValueType='All Keys')
    chosen = action('choosefromlist', WFInput=reference(keys), WFChooseFromListActionPrompt='Kategorija troška',
                    WFChooseFromListActionSelectMultiple=False)
    category = action('getvalueforkey', WFInput=reference(category_map), WFDictionaryKey=text(attachment(chosen)),
                      WFGetDictionaryValueType='Value')
    # Four independent 31-bit random values are evaluated for each run (124 bits).
    # A fixed per-installation prefix also separates independently generated shortcuts.
    randoms = [action('number.random', WFRandomNumberMinimum=0, WFRandomNumberMaximum=2147483647) for _ in range(4)]
    key_parts = ['iphone-' + str(uuid.uuid4()) + '-']
    for identifier in randoms:
        key_parts.extend([attachment(identifier), '-'])
    response = action('downloadurl', WFURL=origin + '/api/finance/transactions', WFHTTPMethod='POST',
                      WFHTTPBodyType='JSON', WFHTTPHeaders=dictionary({
                          'Authorization': 'Bearer ' + config['token'],
                          'Content-Type': 'application/json',
                          'Idempotency-Key': text(*key_parts),
                      }), WFJSONValues=dictionary({
                          'operation': 'expense', 'accountId': config['accountId'],
                          'categoryId': text(attachment(category)), 'amount': text(attachment(amount)),
                      }))
    transaction = action('getvalueforkey', WFInput=reference(response), WFDictionaryKey='transactionId',
                         WFGetDictionaryValueType='Value')
    group = str(uuid.uuid4()).upper()
    action('conditional', GroupingIdentifier=group, WFControlFlowMode=0, WFCondition=100,
           WFInput={'Type': 'Variable', 'Variable': reference(transaction)})
    action('notification', WFNotificationActionTitle='Trošak je sačuvan',
           WFNotificationActionBody=text(attachment(amount), ' RSD · ', attachment(chosen)),
           WFNotificationActionSound=False)
    action('conditional', GroupingIdentifier=group, WFControlFlowMode=1)
    action('alert', WFAlertActionTitle='Trošak nije sačuvan',
           WFAlertActionMessage=text('Life OS odgovor: ', attachment(response)), WFAlertActionCancelButtonShown=False)
    action('conditional', GroupingIdentifier=group, WFControlFlowMode=2)
    return {
        'WFWorkflowName': 'Dodaj trošak', 'WFWorkflowActions': actions,
        'WFWorkflowClientVersion': '2600', 'WFWorkflowClientRelease': '26.0',
        'WFWorkflowMinimumClientVersion': 900, 'WFWorkflowMinimumClientVersionString': '900',
        'WFWorkflowIcon': {'WFWorkflowIconStartColor': 4292093695, 'WFWorkflowIconGlyphNumber': 61440},
        'WFWorkflowTypes': ['NCWidget'], 'WFWorkflowImportQuestions': [],
        'WFWorkflowInputContentItemClasses': [], 'WFWorkflowOutputContentItemClasses': [],
        'WFWorkflowHasShortcutInputVariables': False, 'WFWorkflowHasOutputFallback': False,
    }


def main():
    if len(sys.argv) != 3:
        raise SystemExit(__doc__)
    with open(sys.argv[1], encoding='utf-8') as source:
        workflow = build_shortcut(json.load(source))
    fd = os.open(sys.argv[2], os.O_WRONLY | os.O_CREAT | os.O_TRUNC, 0o600)
    with os.fdopen(fd, 'wb') as output:
        plistlib.dump(workflow, output, fmt=plistlib.FMT_BINARY)
    print('Private unsigned shortcut generated. Sign before importing.')


if __name__ == '__main__':
    main()
