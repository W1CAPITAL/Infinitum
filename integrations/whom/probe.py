"""Isolated DOC9 SDK readiness/authentication probe; not a CRM data source."""
import argparse
import importlib
import inspect
import json
import os
from contextlib import redirect_stderr, redirect_stdout


ORIGINS = {
    'development': 'https://cloud-dev.doc9.com.br',
    'production': 'https://cloud.doc9.com.br',
}


def load_sdk():
    """Use the public SDK interface and reject ambiguous PJe exports."""
    from whom_integration import WhomClient, SeleniumDriver

    module = importlib.import_module('whom_integration.systems.pje_system')
    systems = [
        cls for _, cls in inspect.getmembers(module, inspect.isclass)
        if cls.__module__ == module.__name__
        and not inspect.isabstract(cls)
        and callable(getattr(cls, 'get_target_url', None))
        and callable(getattr(cls, 'execute_workflow', None))
    ]
    systems = list(set(systems))
    if len(systems) != 1:
        raise ImportError('PJe system interface could not be verified')
    return WhomClient, systems[0], SeleniumDriver


def run_probe(env, authenticate=False, sdk_loader=load_sdk):
    environment = env.get('WHOM_ENVIRONMENT', '')
    token = env.get('WHOM_INTEGRATION_TOKEN', '')
    extension_id = env.get('WHOM_EXTENSION_ID', '')

    def status(value):
        return {'status': value, 'tribunal_verified': False}

    if environment not in ORIGINS or not token.strip() or not extension_id.strip():
        return status('configuration_required')
    try:
        factory, system, driver = sdk_loader()
    except Exception:
        return status('sdk_unavailable')
    if not authenticate:
        return status('ready_for_authentication_test')
    try:
        client = factory(token=token, extension_id=extension_id, base_url=ORIGINS[environment])
        with client.create_session(system, driver) as session:
            result = session.authenticate_and_connect()
            if result is False or (isinstance(result, dict) and result.get('success') is False):
                return status('authentication_failed')
    except Exception:
        return status('authentication_failed')
    # A returned SDK call is not evidence of access to a specific tribunal or case.
    return status('sdk_authentication_returned')


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('--authenticate', action='store_true', help='Opt in to an authorized PJe SDK authentication test')
    args = parser.parse_args()
    with open(os.devnull, 'w') as sink, redirect_stdout(sink), redirect_stderr(sink):
        result = run_probe(os.environ, args.authenticate)
    print(json.dumps(result))
    return 0 if result['status'] in ('ready_for_authentication_test', 'sdk_authentication_returned') else 1


if __name__ == '__main__':
    raise SystemExit(main())
