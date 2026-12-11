const assert = require('node:assert/strict');
const { describe, it } = require('node:test');
const { NodeOperationError } = require('n8n-workflow');

const { DomusCrmApi } = require('../dist/credentials/DomusCrmApi.credentials.js');
const {
	searchMeetingTypes,
	searchProfiles,
} = require('../dist/nodes/Domus/methods/crmListSearch.js');

// Domus answers a rejected CRM token with HTTP 200 and this body, without `data`.
const REJECTED = { error: 404, mensaje: 'El usuario no existe o no se encuentra activo' };

// Same check n8n's CredentialsTester runs on a 2xx response for each
// `responseSuccessBody` rule: the first rule whose key equals its value fails the test.
// n8n-core is not in node_modules, so the tester itself cannot be loaded here.
const runSuccessBodyRules = (rules, body) => {
	for (const rule of rules ?? []) {
		if (
			rule.type === 'responseSuccessBody' &&
			body[rule.properties.key] === rule.properties.value
		) {
			return { status: 'Error', message: rule.properties.message };
		}
	}
	return { status: 'OK' };
};

const createContext = (body) => ({
	getNode: () => ({ name: 'Domus', type: 'n8n-nodes-domus.domus', typeVersion: 1, parameters: {} }),
	getCurrentNodeParameter: (name) => {
		throw new Error(`Could not get parameter "${name}"`);
	},
	getCurrentNodeParameters: () => ({}),
	helpers: {
		httpRequestWithAuthentication: async () => body,
	},
});

describe('Domus CRM rejected token', () => {
	it('fails the credential test when Domus rejects the token with HTTP 200', () => {
		const { rules } = new DomusCrmApi().test;

		const rejected = runSuccessBodyRules(rules, REJECTED);
		assert.equal(rejected.status, 'Error');
		assert.match(rejected.message, /token/i);

		assert.deepEqual(runSuccessBodyRules(rules, { data: [{ code: 1, name: 'Visita' }] }), {
			status: 'OK',
		});
	});

	it('catches the rejection with either rule on its own', () => {
		const { rules } = new DomusCrmApi().test;
		// Another message with the numeric code, and the exact message with the code as a string
		assert.equal(runSuccessBodyRules(rules, { error: 404, mensaje: 'otro' }).status, 'Error');
		assert.equal(
			runSuccessBodyRules(rules, { error: '404', mensaje: REJECTED.mensaje }).status,
			'Error',
		);
	});

	it('throws a NodeOperationError from the CRM list searches when the token is rejected', async () => {
		for (const search of [searchMeetingTypes, searchProfiles]) {
			await assert.rejects(search.call(createContext(REJECTED)), (error) => {
				assert.ok(error instanceof NodeOperationError, search.name);
				assert.equal(error.message, REJECTED.mensaje);
				return true;
			});
		}
	});

	it('keeps returning results when the response carries data', async () => {
		const types = await searchMeetingTypes.call(
			createContext({ error: 0, mensaje: 'ok', data: [{ code: 3, name: 'Visita' }] }),
		);
		assert.deepEqual(types.results, [{ name: 'Visita', value: '3' }]);

		const profiles = await searchProfiles.call(
			createContext({ data: [{ code: 7, first_name: 'Ana', last_name: 'Ruiz' }] }),
		);
		assert.deepEqual(profiles.results, [{ name: 'Ana Ruiz', value: '7' }]);

		// An error code next to a data array is not a rejection
		const withData = await searchMeetingTypes.call(
			createContext({ error: 404, mensaje: 'x', data: [{ code: 3, name: 'Visita' }] }),
		);
		assert.deepEqual(withData.results, [{ name: 'Visita', value: '3' }]);
	});
});
