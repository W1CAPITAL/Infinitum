import unittest
from contextlib import contextmanager
from unittest.mock import Mock

from probe import run_probe


class ProbeTests(unittest.TestCase):
    def setUp(self):
        self.env = {
            'WHOM_ENVIRONMENT': 'development',
            'WHOM_INTEGRATION_TOKEN': 'test-token',
            'WHOM_EXTENSION_ID': 'test-integration-id',
        }
        self.session = Mock()
        self.session.authenticate_and_connect.return_value = None
        self.client = Mock()

        @contextmanager
        def create_session(*args, **kwargs):
            yield self.session

        self.client.create_session.side_effect = create_session
        self.factory = Mock(return_value=self.client)
        self.loader = Mock(return_value=(self.factory, object(), object()))

    def test_missing_concession_does_not_load_sdk(self):
        result = run_probe({}, True, self.loader)
        self.assertEqual(result['status'], 'configuration_required')
        self.loader.assert_not_called()

    def test_unrecognized_environment_is_rejected(self):
        result = run_probe(dict(self.env, WHOM_ENVIRONMENT='unknown'), True, self.loader)
        self.assertEqual(result['status'], 'configuration_required')
        self.loader.assert_not_called()

    def test_readiness_does_not_authenticate(self):
        result = run_probe(self.env, False, self.loader)
        self.assertEqual(result['status'], 'ready_for_authentication_test')
        self.factory.assert_not_called()

    def test_explicit_authentication_does_not_claim_verified_tribunal_access(self):
        result = run_probe(self.env, True, self.loader)
        self.assertEqual(result['status'], 'sdk_authentication_returned')
        self.assertFalse(result['tribunal_verified'])
        self.session.authenticate_and_connect.assert_called_once_with()
        self.session.execute_workflow.assert_not_called()
        self.assertEqual(self.factory.call_args.kwargs['base_url'], 'https://cloud-dev.doc9.com.br')

    def test_failure_never_returns_credentials_or_exception_text(self):
        self.session.authenticate_and_connect.side_effect = RuntimeError('test-token')
        result = run_probe(self.env, True, self.loader)
        self.assertEqual(result['status'], 'authentication_failed')
        self.assertNotIn('test-token', str(result))

    def test_explicit_false_is_failure(self):
        self.session.authenticate_and_connect.return_value = False
        self.assertEqual(run_probe(self.env, True, self.loader)['status'], 'authentication_failed')

    def test_unavailable_sdk_is_distinguished(self):
        self.loader.side_effect = ImportError('not installed')
        result = run_probe(self.env, False, self.loader)
        self.assertEqual(result['status'], 'sdk_unavailable')


if __name__ == '__main__':
    unittest.main()
