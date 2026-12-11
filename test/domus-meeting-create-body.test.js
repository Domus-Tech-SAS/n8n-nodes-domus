const assert = require('node:assert/strict');
const { describe, it } = require('node:test');
const { NodeOperationError } = require('n8n-workflow');

const {
	meetingCreateDescription,
	requireMeetingPlaceOrPropertyCode,
} = require('../dist/nodes/Domus/resources/meeting/create.js');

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
	for (const property of meetingCreateDescription) {
		const send = property.routing?.send;
		if (send?.type !== 'body' || !send.property) continue;
		let value = property.name in parameters ? parameters[property.name] : property.default;
		if (send.value) value = resolveSendValue(send.value, value);
		if (value !== undefined) body[send.property] = value;
	}
	return body;
};

const meeting = {
	startDate: '2026-12-11 09:00:00',
	finishDate: '2026-12-11 10:00:00',
	notes: 'Visita',
};

const context = { getNode: () => ({ name: 'Domus CRM' }) };
const runPreSend = (body) =>
	requireMeetingPlaceOrPropertyCode.call(context, { method: 'POST', url: '/meetings', body });

describe('Meeting Create body', () => {
	it('no envía place cuando solo llega el código del inmueble', async () => {
		const body = buildCreateBody({ ...meeting, place: '', propertyCode: '1234' });
		assert.equal('place' in body, false);
		assert.equal(body.codpro, '1234');
		await runPreSend(body);
	});

	it('no envía codpro cuando solo llega el lugar', async () => {
		const body = buildCreateBody({ ...meeting, place: 'Oficina', propertyCode: '' });
		assert.equal('codpro' in body, false);
		assert.equal(body.place, 'Oficina');
		await runPreSend(body);
	});

	it('sigue exigiendo lugar o código cuando faltan los dos', async () => {
		const body = buildCreateBody({ ...meeting, place: '', propertyCode: '' });
		await assert.rejects(runPreSend(body), NodeOperationError);
	});
});
