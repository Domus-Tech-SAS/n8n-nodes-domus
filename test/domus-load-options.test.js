const assert = require('node:assert/strict');
const { describe, it } = require('node:test');

const { DOMUS_TEST_BASE_URL } = require('../dist/nodes/Domus/constants.js');
const { Domus } = require('../dist/nodes/Domus/Domus.node.js');
const { getPhoneTypes } = require('../dist/nodes/Domus/methods/loadOptions.js');

describe('Domus load options', () => {
	it('lists phone types as name/value options from the credential host', async () => {
		const requests = [];
		const context = {
			getCredentials: async () => ({ environment: DOMUS_TEST_BASE_URL }),
			getCurrentNodeParameter: () => undefined,
			getCurrentNodeParameters: () => ({}),
			helpers: {
				httpRequestWithAuthentication: async (credentialName, options) => {
					requests.push({ credentialName, options });
					return {
						data: [
							{ code: 2, name: 'Móvil' },
							{ code: 1, name: 'Fijo' },
							{ code: 1, name: 'Fijo' },
						],
					};
				},
			},
		};

		assert.equal(new Domus().methods.loadOptions.getPhoneTypes, getPhoneTypes);
		assert.deepEqual(await getPhoneTypes.call(context), [
			{ name: 'Fijo', value: '1' },
			{ name: 'Móvil', value: '2' },
		]);
		assert.equal(requests.length, 1);
		assert.equal(requests[0].credentialName, 'domusApi');
		assert.equal(requests[0].options.baseURL, DOMUS_TEST_BASE_URL);
		assert.equal(requests[0].options.url, '/general/phone-types');
		assert.equal(requests[0].options.headers.Inmobiliaria, undefined);
	});
});
