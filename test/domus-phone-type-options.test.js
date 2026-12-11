const assert = require('node:assert/strict');
const { describe, it } = require('node:test');

const {
	DOMUS_PRODUCTION_BASE_URL,
	DOMUS_TEST_BASE_URL,
} = require('../dist/nodes/Domus/constants.js');
const { Domus } = require('../dist/nodes/Domus/Domus.node.js');
const { getPhoneTypes } = require('../dist/nodes/Domus/methods/loadOptions.js');

const getProperty = (properties, name) => properties.find((property) => property.name === name);

/**
 * Fake n8n load-options context. `response` is what Domus answers; `failWith`
 * makes the authenticated request reject, like a 401 or a network error.
 */
const createLoadOptionsContext = ({
	response,
	environment = DOMUS_PRODUCTION_BASE_URL,
	entireAgency = false,
	parameterThrows = false,
	failWith,
	credentialError,
} = {}) => {
	const requests = [];
	const credentialRequests = [];
	const context = {
		getCredentials: async (name) => {
			credentialRequests.push(name);
			if (credentialError) throw credentialError;
			return { environment };
		},
		getCurrentNodeParameter: (name) => {
			if (parameterThrows) throw new Error(`Could not get parameter "${name}"`);
			if (name === 'entireAgency') return entireAgency;
			return undefined;
		},
		getCurrentNodeParameters: () => ({}),
		helpers: {
			httpRequestWithAuthentication: async (credentialName, options) => {
				requests.push({ credentialName, options });
				if (failWith) throw failWith;
				return response;
			},
		},
	};

	return { context, requests, credentialRequests };
};

const getOwnerPhoneTypeFields = (node) =>
	['ownerFields', 'ownerUpdateFields'].map((collectionName) => {
		const collection = getProperty(node.description.properties, collectionName);
		const phones = getProperty(collection.options, 'phones');
		return getProperty(phones.options[0].values, 'type');
	});

describe('Domus phone type options (loadOptions.getPhoneTypes)', () => {
	it('backs the owner create and update phone Type fields with a method the node registers', async () => {
		const node = new Domus();

		for (const field of getOwnerPhoneTypeFields(node)) {
			const loadPhoneTypes = node.methods.loadOptions[field.typeOptions.loadOptionsMethod];
			const { context } = createLoadOptionsContext({
				response: { data: [{ code: 1, name: 'Casa' }] },
			});

			assert.equal(typeof loadPhoneTypes, 'function');
			assert.deepEqual(await loadPhoneTypes.call(context), [{ name: 'Casa', value: '1' }]);
		}
	});

	it('lists the types sorted by name with the Domus code as a string value', async () => {
		const { context } = createLoadOptionsContext({
			response: {
				data: [
					{ code: 2, name: 'Móvil' },
					{ code: '3', name: 'oficina' },
					{ code: 1, name: 'Casa' },
				],
			},
		});

		assert.deepEqual(await getPhoneTypes.call(context), [
			{ name: 'Casa', value: '1' },
			{ name: 'Móvil', value: '2' },
			{ name: 'oficina', value: '3' },
		]);
	});

	it('asks the phone-type catalog of the configured environment without the agency header', async () => {
		const { context, requests, credentialRequests } = createLoadOptionsContext({
			response: { data: [] },
			environment: DOMUS_TEST_BASE_URL,
			entireAgency: true,
		});

		await getPhoneTypes.call(context);

		assert.deepEqual(credentialRequests, ['domusApi']);
		assert.equal(requests.length, 1);
		assert.equal(requests[0].credentialName, 'domusApi');
		assert.deepEqual(requests[0].options, {
			method: 'GET',
			baseURL: DOMUS_TEST_BASE_URL,
			url: '/general/phone-types',
			headers: { Accept: 'application/json' },
			qs: undefined,
		});
	});

	it('still loads when the current operation has no entireAgency parameter', async () => {
		const { context, requests } = createLoadOptionsContext({
			response: { data: [{ code: 4, name: 'Fax' }] },
			parameterThrows: true,
		});

		assert.deepEqual(await getPhoneTypes.call(context), [{ name: 'Fax', value: '4' }]);
		assert.equal(requests[0].options.headers.Inmobiliaria, undefined);
	});

	it('drops unusable rows, falls back to the name without a code, and removes repeated codes', async () => {
		const { context } = createLoadOptionsContext({
			response: {
				data: [
					{ code: 1, name: 'Casa' },
					{ code: 1, name: 'Casa repetida' },
					{ name: 'WhatsApp' },
					{ code: '', name: 'Sin código' },
					{ code: 5, name: '' },
					{ code: 6 },
					{ code: null, name: 'Código nulo' },
					{ code: true, name: 'Código booleano' },
					null,
					'Celular',
				],
			},
		});

		assert.deepEqual(await getPhoneTypes.call(context), [
			{ name: 'Casa', value: '1' },
			{ name: 'Sin código', value: 'Sin código' },
			{ name: 'WhatsApp', value: 'WhatsApp' },
		]);
	});

	it('returns no options when Domus answers an empty list or no data array', async () => {
		for (const response of [
			{ data: [] },
			{},
			{ data: null },
			{ data: { code: 1, name: 'Casa' } },
			{ data: 'Casa' },
		]) {
			const { context } = createLoadOptionsContext({ response });
			assert.deepEqual(await getPhoneTypes.call(context), [], JSON.stringify(response));
		}
	});

	it('surfaces the Domus request error instead of an empty list', async () => {
		const failure = new Error('401 Unauthorized');
		const { context } = createLoadOptionsContext({ failWith: failure });

		await assert.rejects(getPhoneTypes.call(context), failure);
	});

	it('does not call Domus when the credential cannot be read', async () => {
		const failure = new Error('Node does not have any credentials set');
		const { context, requests } = createLoadOptionsContext({
			credentialError: failure,
			response: { data: [{ code: 1, name: 'Casa' }] },
		});

		await assert.rejects(getPhoneTypes.call(context), failure);
		assert.equal(requests.length, 0);
	});
});
