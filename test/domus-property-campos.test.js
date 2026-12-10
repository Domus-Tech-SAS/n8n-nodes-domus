const assert = require('node:assert/strict');
const { describe, it } = require('node:test');

const { Domus } = require('../dist/nodes/Domus/Domus.node.js');

const propertyFields = (operation) =>
	new Domus().description.properties.filter(
		(property) =>
			property.displayOptions?.show?.resource?.includes('property') &&
			property.displayOptions.show.operation?.includes(operation),
	);

const sentNames = (fields, names) =>
	Object.fromEntries(
		names.map((name) => [name, fields.find((field) => field.name === name)?.routing?.send?.property]),
	);

describe('Domus property write fields', () => {
	it('sends the create fields under the body names Domus expects', () => {
		assert.deepEqual(
			sentNames(propertyFields('create'), [
				'businessType',
				'neighborhoodCode',
				'propertyType',
				'rent',
			]),
			{
				businessType: 'biz',
				neighborhoodCode: 'neighborhood_code',
				propertyType: 'type',
				rent: 'rent',
			},
		);
	});

	it('sends the update fields under the body names Domus expects', () => {
		const updateFields = propertyFields('update').find((field) => field.name === 'updateFields');

		assert.deepEqual(
			sentNames(updateFields.options, ['businessType', 'neighborhoodCode', 'propertyType', 'rent']),
			{
				businessType: 'biz',
				neighborhoodCode: 'neighborhood_code',
				propertyType: 'type',
				rent: 'rent',
			},
		);
	});
});
