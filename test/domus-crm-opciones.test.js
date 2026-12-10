const assert = require('node:assert/strict');
const { describe, it } = require('node:test');

const {
	DOMUS_API_RESOURCES,
	DOMUS_CONTACTS_BASE_URL,
	DOMUS_CRM_BASE_URL,
} = require('../dist/nodes/Domus/constants.js');
const { Domus } = require('../dist/nodes/Domus/Domus.node.js');
const {
	searchMeetingResults,
	searchOpportunityStatuses,
	searchProfiles,
} = require('../dist/nodes/Domus/methods/crmListSearch.js');

const EXPECTED_BASE_URL = {
	contact: DOMUS_CONTACTS_BASE_URL,
	meeting: DOMUS_CRM_BASE_URL,
	opportunity: DOMUS_CRM_BASE_URL,
	profile: DOMUS_CRM_BASE_URL,
	...Object.fromEntries(DOMUS_API_RESOURCES.map((resource) => [resource, undefined])),
};

const createContext = ({ data, current = {}, parameters = {} }) => {
	const requests = [];
	const context = {
		getCurrentNodeParameter: (name) => {
			if (name in current) return current[name];
			throw new Error(`Could not get parameter "${name}"`);
		},
		getCurrentNodeParameters: () => parameters,
		helpers: {
			httpRequestWithAuthentication: async (credentialName, options) => {
				requests.push({ credentialName, options });
				return { data };
			},
		},
	};

	return { context, requests };
};

describe('Domus CRM operation hosts', () => {
	it('sends every operation to the host of its resource', () => {
		const operations = new Domus().description.properties.filter(
			(property) => property.name === 'operation',
		);
		let checked = 0;

		for (const property of operations) {
			for (const resource of property.displayOptions.show.resource) {
				assert.ok(resource in EXPECTED_BASE_URL, `unclassified resource ${resource}`);
				for (const option of property.options) {
					assert.equal(
						option.routing?.request?.baseURL,
						EXPECTED_BASE_URL[resource],
						`${resource}.${option.value}`,
					);
					checked += 1;
				}
			}
		}

		assert.ok(checked > 0);
	});
});

describe('Domus CRM selectors', () => {
	const meetingResults = [
		{ code: 1, name: 'Interesado', status: 1 },
		{ code: 2, name: 'Descartado', status: 2 },
		{ code: 3, name: 'Sin estado' },
	];

	for (const [label, status] of [
		['a locator with spaces', { mode: 'list', value: ' 1 ' }],
		['a numeric locator', { value: 1 }],
		['a string with spaces', ' 1 '],
		['a number', 1],
	]) {
		it(`reads the meeting status from the node parameters as ${label}`, async () => {
			const { context, requests } = createContext({
				data: meetingResults,
				parameters: { status },
			});

			assert.deepEqual(await searchMeetingResults.call(context), {
				results: [
					{ name: 'Interesado', value: '1' },
					{ name: 'Sin estado', value: '3' },
				],
			});
			assert.equal(requests.length, 1);
			assert.deepEqual(requests[0].options.qs, { status: '1' });
		});
	}

	it('prefers the current status parameter over the node parameters', async () => {
		const { context, requests } = createContext({
			data: meetingResults,
			current: { status: { mode: 'list', value: '2' } },
			parameters: { status: '1' },
		});

		assert.deepEqual(await searchMeetingResults.call(context), {
			results: [
				{ name: 'Descartado', value: '2' },
				{ name: 'Sin estado', value: '3' },
			],
		});
		assert.deepEqual(requests[0].options.qs, { status: '2' });
	});

	it('deduplicates, trims, and sorts option names', async () => {
		const { context } = createContext({
			data: [
				{ code: 3, name: 'Cerrada' },
				{ code: 1, name: '  Ganada  ' },
				{ code: 3, name: 'Cerrada otra vez' },
				{ code: 2, name: 'Ámbar' },
			],
		});

		assert.deepEqual(await searchOpportunityStatuses.call(context), {
			results: [
				{ name: 'Ámbar', value: '2' },
				{ name: 'Cerrada', value: '3' },
				{ name: 'Ganada', value: '1' },
			],
		});
	});

	it('deduplicates and sorts profiles by full name', async () => {
		const { context } = createContext({
			data: [
				{ code: 7, first_name: 'Zoe', last_name: 'Prueba' },
				{ code: 5, first_name: 'Ángel', last_name: 'Ficticio' },
				{ code: 7, first_name: 'Zoe', last_name: 'Duplicada' },
				{ code: 6, first_name: 'Bruno', last_name: 'Ejemplo' },
			],
		});

		assert.deepEqual(await searchProfiles.call(context), {
			results: [
				{ name: 'Ángel Ficticio', value: '5' },
				{ name: 'Bruno Ejemplo', value: '6' },
				{ name: 'Zoe Prueba', value: '7' },
			],
		});
	});
});
