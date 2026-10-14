"""Actual HTTP round-trips for frontend-compatible form payloads.

Uses the previously approved new-fixture lifecycle. Not a browser form test.
"""
import argparse
import io
import json
import sys
import unittest
from urllib.error import HTTPError
from urllib.request import Request, urlopen
from urllib.request import build_opener, HTTPCookieProcessor
from http.cookiejar import CookieJar

import test_backend as base


class Response:
    def __init__(self,response):
        self.status_code=response.code
        raw=response.read()
        self.payload=json.loads(raw) if raw else None

    def get_json(self):
        return self.payload


class HTTPClient:
    def __init__(self):
        self.opener = build_opener(HTTPCookieProcessor(CookieJar()))

    def open(self,path,method='GET',json=None,headers=None):
        import json as serializer
        req=Request('http://127.0.0.1:5000'+path,method=method,
                    data=serializer.dumps(json).encode() if json is not None else None,
                    headers={'Accept':'application/json',**({'Content-Type':'application/json'} if json is not None else {}), **(headers or {})})
        try:return Response(self.opener.open(req,timeout=20))
        except HTTPError as error:return Response(error)


class HTTPWorkflows(base.BackendTests):
    def setUp(self):
        super().setUp()
        self.client=HTTPClient()
        self.authenticate_client()


if __name__=='__main__':
    parser=argparse.ArgumentParser()
    parser.add_argument('--allow-fixture-commit-and-cleanup',action='store_true')
    if not parser.parse_args().allow_fixture_commit_and_cleanup:
        parser.error('New-fixture commit/cleanup approval is required')
    base.APP=base.create_app({'TESTING':True,'LOGIN_IP_LIMIT':1000})
    before=base.fingerprint()
    selected=['test_customer_crud_and_duplicate','test_reservation_create_overlap_capacity_back_to_back',
              'test_order_items_and_trigger_totals','test_payment_partial_overpay_idempotency_and_closure']
    output=io.StringIO()
    result=unittest.TextTestRunner(stream=output,verbosity=2).run(unittest.TestSuite(HTTPWorkflows(name) for name in selected))
    after=base.fingerprint()
    target=base.ROOT/'docs/frontend_test_results';target.mkdir(exist_ok=True)
    (target/'api_http_workflows.txt').write_text(output.getvalue(),encoding='utf-8')
    (target/'api_http_workflows.json').write_text(json.dumps({'tests_run':result.testsRun,'failures':len(result.failures),'errors':len(result.errors),
        'before_sha256':before,'after_sha256':after,'dataset_preserved':before==after,'browser_forms_tested':False,'tests':selected},indent=2),encoding='utf-8')
    print(output.getvalue());sys.exit(0 if result.wasSuccessful() and before==after else 1)
