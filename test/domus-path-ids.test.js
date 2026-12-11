const assert = require('node:assert/strict');
const { describe, it } = require('node:test');
const { NodeOperationError } = require('n8n-workflow');

const { Domus } = require('../dist/nodes/Domus/Domus.node.js');

const REQUIRED_ID = /\{\{\$parameter\.(\w+)\}\}/g;
const OPTIONAL_ID = /\{\{\$parameter\.(\w+) \? "\/" \+ \$parameter\.\w+ : ""\}\}/g;

// Every operation whose URL interpolates a parameter into the path.
const pathIdOperations = () =>
	new Domus().description.properties
		.filter((property) => property.name === 'operation')
		.flatMap((property) =>
			property.options.map((option) => ({
				label: `${property.displayOptions.show.resource[0]} ${option.value}`,
				url: option.routing?.request?.url,
				preSend: option.routing?.send?.preSend ?? [],
			})),
		)
		.filter(({ url }) => typeof url === 'string' && url.includes('$parameter.'));

const requiredIds = (url) =>
	[...url.replace(OPTIONAL_ID, '').matchAll(REQUIRED_ID)].map((m) => m[1]);
const optionalIds = (url) => [...url.matchAll(OPTIONAL_ID)].map((m) => m[1]);

// The URL n8n documents for the operation, with each id trimmed and encoded.
const expectedUrl = (url, values) =>
	url
		.slice(1)
		.replace(OPTIONAL_ID, (_, name) => {
			const value = String(values[name] ?? '').trim();
			return value === '' ? '' : `/${encodeURIComponent(value)}`;
		})
		.replace(REQUIRED_ID, (_, name) => encodeURIComponent(String(values[name]).trim()));

const runPreSend = async (operation, values) => {
	const context = {
		getNode: () => ({ name: 'Domus' }),
		getNodeParameter: (name) => values[name],
	};
	let options = { method: 'GET', url: '/stale', qs: {} };
	for (const preSend of operation.preSend) options = await preSend.call(context, options);
	return options;
};

describe('Domus ids in the request path', () => {
	const operations = pathIdOperations();

	it('covers every operation with an id in the path', () => {
		assert.equal(operations.length, 19);
	});

	for (const operation of operations) {
		const required = requiredIds(operation.url);
		// A different value per id, so a swapped order changes the URL.
		const base = Object.fromEntries(required.map((name, i) => [name, String(5580 + i)]));

		describe(operation.label, () => {
			for (const name of required) {
				for (const empty of ['', '   ', undefined, null]) {
					it(`fails before the request when ${name} is ${JSON.stringify(empty)}`, async () => {
						await assert.rejects(
							runPreSend(operation, { ...base, [name]: empty }),
							NodeOperationError,
						);
					});
				}

				// The URL parser resolves "." and "..", so they would change the route.
				for (const dot of ['.', '..', ' . ', ' .. ']) {
					it(`fails before the request when ${name} is ${JSON.stringify(dot)}`, async () => {
						await assert.rejects(
							runPreSend(operation, { ...base, [name]: dot }),
							NodeOperationError,
						);
					});
				}
			}

			it('keeps ids with dots that the URL parser leaves alone', async () => {
				const values = Object.fromEntries(required.map((name, i) => [name, `...${i}`]));
				const { url } = await runPreSend(operation, values);
				assert.equal(url, expectedUrl(operation.url, values));
			});

			it('trims the ids and keeps 0 as a valid id', async () => {
				const values = Object.fromEntries(required.map((name, i) => [name, ` ${i} `]));
				const { url } = await runPreSend(operation, values);
				assert.equal(url, expectedUrl(operation.url, values));
				assert.equal(url.includes(' '), false);

				const numeric = Object.fromEntries(required.map((name, i) => [name, i]));
				assert.equal(
					(await runPreSend(operation, numeric)).url,
					expectedUrl(operation.url, numeric),
				);
			});

			it('encodes ids with reserved characters', async () => {
				const values = Object.fromEntries(required.map((name, i) => [name, `12/3?x=${i}#f`]));
				const { url } = await runPreSend(operation, values);
				assert.equal(url, expectedUrl(operation.url, values));
				assert.equal(url.includes('12%2F3%3Fx%3D0%23f'), true);
			});

			for (const name of optionalIds(operation.url)) {
				it(`leaves out ${name} when it is empty and encodes it when present`, async () => {
					for (const empty of ['', '   ', undefined]) {
						const values = { ...base, [name]: empty };
						assert.equal(
							(await runPreSend(operation, values)).url,
							expectedUrl(operation.url, values),
						);
					}
					const values = { ...base, [name]: ' 37/57 ' };
					const { url } = await runPreSend(operation, values);
					const last = base[required[required.length - 1]];
					assert.equal(url.endsWith(`/${last}/37%2F57`), true, url);

					for (const dot of ['.', '..', ' .. ']) {
						await assert.rejects(
							runPreSend(operation, { ...base, [name]: dot }),
							NodeOperationError,
						);
					}
				});
			}
		});
	}
});
