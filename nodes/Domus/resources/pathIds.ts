import {
	NodeOperationError,
	type IExecuteSingleFunctions,
	type IHttpRequestOptions,
	type PreSendAction,
} from 'n8n-workflow';

const readId = (value: unknown): string =>
	value === undefined || value === null ? '' : String(value).trim();

const isDotSegment = (id: string): boolean => id === '.' || id === '..';

const assertNotDotSegment = (
	context: IExecuteSingleFunctions,
	name: string,
	id: string,
): void => {
	if (isDotSegment(id)) {
		throw new NodeOperationError(
			context.getNode(),
			`The "${name}" parameter is "${id}", which is not a valid id. Map a value or check the input item.`,
		);
	}
};

/**
 * Builds `base/id[/optionalId]` from node parameters, trimmed and encoded.
 * n8n does not enforce `required` when an expression resolves to empty, and an
 * empty id would turn Get or Update into a request on the list route.
 * `.` and `..` are rejected too: encodeURIComponent keeps them and the URL
 * parser resolves them, so they would also change the route.
 * `0` is a valid id. An empty optional id is left out of the path.
 */
export const pathWithIds = (
	base: string,
	ids: readonly string[],
	optionalId?: string,
): PreSendAction =>
	async function (
		this: IExecuteSingleFunctions,
		requestOptions: IHttpRequestOptions,
	): Promise<IHttpRequestOptions> {
		const segments = ids.map((name) => {
			const id = readId(this.getNodeParameter(name));
			if (id === '') {
				throw new NodeOperationError(
					this.getNode(),
					`The "${name}" parameter is empty. Map a value or check the input item.`,
				);
			}
			assertNotDotSegment(this, name, id);
			return id;
		});

		if (optionalId) {
			const value = this.getNodeParameter(optionalId, '');
			const id = value ? readId(value) : '';
			if (id !== '') {
				assertNotDotSegment(this, optionalId, id);
				segments.push(id);
			}
		}

		requestOptions.url = [base, ...segments.map((id) => encodeURIComponent(id))].join('/');
		return requestOptions;
	};
