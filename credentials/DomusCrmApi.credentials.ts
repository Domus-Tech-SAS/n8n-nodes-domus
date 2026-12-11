import type {
	IAuthenticateGeneric,
	ICredentialTestRequest,
	ICredentialType,
	INodeProperties,
} from 'n8n-workflow';
import { DOMUS_CRM_BASE_URL } from '../nodes/Domus/constants';

const REJECTED_TOKEN_MESSAGE =
	'Domus rejected the CRM token: the user does not exist or is not active';

export class DomusCrmApi implements ICredentialType {
	name = 'domusCrmApi';

	displayName = 'Domus CRM API';

	icon = 'file:../nodes/Domus/domus.svg' as const;

	documentationUrl = 'https://apind.domus.la/docs';

	properties: INodeProperties[] = [
		{
			displayName: 'Token',
			name: 'token',
			type: 'string',
			typeOptions: { password: true },
			required: true,
			default: '',
			description: 'Access token for the Domus CRM API at apind.domus.la',
		},
	];

	authenticate: IAuthenticateGeneric = {
		type: 'generic',
		properties: {
			headers: {
				Authorization: '={{$credentials.token}}',
			},
		},
	};

	test: ICredentialTestRequest = {
		request: {
			baseURL: DOMUS_CRM_BASE_URL,
			url: '/meetings/types',
			method: 'GET',
		},
		// Domus rejects a token with HTTP 200 and { error: 404, mensaje }, so a 2xx alone proves nothing.
		rules: [
			{
				type: 'responseSuccessBody',
				properties: { key: 'error', value: 404, message: REJECTED_TOKEN_MESSAGE },
			},
			{
				type: 'responseSuccessBody',
				properties: {
					key: 'mensaje',
					value: 'El usuario no existe o no se encuentra activo',
					message: REJECTED_TOKEN_MESSAGE,
				},
			},
		],
	};
}
