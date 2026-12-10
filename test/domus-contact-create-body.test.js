const assert = require('node:assert/strict');
const { describe, it } = require('node:test');
const { NodeOperationError } = require('n8n-workflow');

const {
	contactCreateDescription,
	requireContactEmailOrPhone,
} = require('../dist/nodes/Domus/resources/contact/create.js');

// Arma el cuerpo como el RoutingNode de n8n: toma el valor del parámetro (o su
// default) y, si `routing.send.value` existe, lo resuelve con `$value`. Las
// claves que quedan en undefined no se envían.
const resolveSendValue = (expression, $value) => {
	const match = /^=\{\{(.*)\}\}$/s.exec(expression);
	assert.ok(match, `expresión no soportada: ${expression}`);
	return new Function('$value', `return (${match[1]});`)($value);
};

const buildCreateBody = (parameters) => {
	const body = {};
	for (const property of contactCreateDescription) {
		const send = property.routing?.send;
		if (send?.type !== 'body') continue;
		let value = property.name in parameters ? parameters[property.name] : property.default;
		if (send.value) value = resolveSendValue(send.value, value);
		if (value !== undefined) body[send.property] = value;
	}
	return body;
};

const context = { getNode: () => ({ name: 'Domus CRM' }) };
const runPreSend = (body) =>
	requireContactEmailOrPhone.call(context, { method: 'POST', url: '/contacts', body });

describe('Contact Create body', () => {
	it('no envía email cuando solo llega el teléfono', async () => {
		const body = buildCreateBody({ name: 'Ana', source: 3, email: '', phone: '300 111' });
		assert.equal('email' in body, false);
		assert.equal(body.phone, '300 111');
		await runPreSend(body);
	});

	it('no envía phone cuando solo llega el email', async () => {
		const body = buildCreateBody({ name: 'Ana', source: 3, email: 'ana@example.com', phone: '' });
		assert.equal('phone' in body, false);
		assert.equal(body.email, 'ana@example.com');
		await runPreSend(body);
	});

	it('sigue exigiendo email o teléfono cuando faltan los dos', async () => {
		const body = buildCreateBody({ name: 'Ana', source: 3, email: '', phone: '' });
		await assert.rejects(runPreSend(body), NodeOperationError);
	});
});
