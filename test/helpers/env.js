const { randomBytes } = require('node:crypto');
const { existsSync, mkdirSync, readFileSync, writeFileSync } = require('node:fs');
const { dirname, resolve } = require('node:path');

const DOMUS_PRODUCTION_HOST = 'api.domus.la';
const DOMUS_OFFICIAL_WRITE_BASE_URL = 'https://newapi.domus.la';
const DOMUS_CRM_BASE_URL = 'https://apind.domus.la';
const DOMUS_CONTACTS_BASE_URL = 'https://api.domus.la';

const loadLocalEnv = (fileName = '.env') => {
	const envPath = resolve(process.cwd(), fileName);
	if (!existsSync(envPath)) return;

	for (const rawLine of readFileSync(envPath, 'utf8').split('\n')) {
		const line = rawLine.trim();
		if (!line || line.startsWith('#')) continue;

		const separator = line.indexOf('=');
		if (separator === -1) continue;

		const key = line.slice(0, separator).trim();
		let value = line.slice(separator + 1).trim();
		if (
			(value.startsWith('"') && value.endsWith('"')) ||
			(value.startsWith("'") && value.endsWith("'"))
		) {
			value = value.slice(1, -1);
		}

		if (key && process.env[key] === undefined) {
			process.env[key] = value;
		}
	}
};

loadLocalEnv();

const readEnv = (name) => {
	const value = process.env[name];
	return typeof value === 'string' ? value.trim() : '';
};

const redactSecret = (value, secret) => {
	if (!secret) return String(value);
	return String(value).split(secret).join('[redacted]');
};

const getDomusTestConfig = () => {
	const token = readEnv('DOMUS_TEST_TOKEN');
	const baseURL = readEnv('DOMUS_TEST_BASE_URL') || 'https://newapi.domus.la';
	const writeEnabled = readEnv('DOMUS_TEST_WRITE') === '1';
	const propertyCode = readEnv('DOMUS_TEST_PROPERTY_CODE');

	return {
		token,
		baseURL,
		writeEnabled,
		propertyCode,
		hasToken: token.length > 0,
	};
};

const normalizeDomusBaseURL = (baseURL) => {
	const url = new URL(baseURL);
	if (url.username || url.password || url.search || url.hash) {
		throw new Error('DOMUS_TEST_BASE_URL must not include credentials, query, or hash');
	}
	if (url.pathname && url.pathname !== '/') {
		throw new Error('DOMUS_TEST_BASE_URL must not include a path');
	}
	return `${url.protocol}//${url.hostname}${url.port ? `:${url.port}` : ''}`;
};

const assertTestingHost = (baseURL) => {
	let hostname = '';
	try {
		hostname = new URL(baseURL).hostname;
	} catch {
		throw new Error(`Invalid DOMUS_TEST_BASE_URL: ${baseURL}`);
	}

	if (hostname === DOMUS_PRODUCTION_HOST) {
		throw new Error('Refusing to run live tests against Domus production');
	}
};

const assertOfficialWriteHost = (baseURL) => {
	let normalized = '';
	try {
		normalized = normalizeDomusBaseURL(baseURL);
	} catch {
		throw new Error(
			`Refusing write tests: host must be exactly ${DOMUS_OFFICIAL_WRITE_BASE_URL}`,
		);
	}

	if (normalized !== DOMUS_OFFICIAL_WRITE_BASE_URL) {
		throw new Error(
			`Refusing write tests: host must be exactly ${DOMUS_OFFICIAL_WRITE_BASE_URL}`,
		);
	}
};

const assertDomusCrmHost = (baseURL) => {
	if (baseURL !== DOMUS_CRM_BASE_URL) {
		throw new Error(`Refusing Domus CRM tests: host must be exactly ${DOMUS_CRM_BASE_URL}`);
	}
};

const assertDomusContactsHost = (baseURL) => {
	if (baseURL !== DOMUS_CONTACTS_BASE_URL) {
		throw new Error(`Refusing Domus contact tests: host must be exactly ${DOMUS_CONTACTS_BASE_URL}`);
	}
};

const assertDomusContactsRequestUrl = (url) => {
	const pathname = url.pathname.replace(/\/+$/, '') || '/';
	if (
		url.origin !== DOMUS_CONTACTS_BASE_URL ||
		url.username ||
		url.password ||
		pathname === '/3.0' ||
		pathname.startsWith('/3.0/')
	) {
		throw new Error(`Refusing Domus contact tests: host must be exactly ${DOMUS_CONTACTS_BASE_URL}`);
	}
};

const getDomusCrmTestConfig = () => {
	const token = readEnv('DOMUS_CRM_TEST_TOKEN');
	const propertyToken = readEnv('DOMUS_TEST_TOKEN');
	if (token && propertyToken && token === propertyToken) {
		throw new Error('DOMUS_CRM_TEST_TOKEN must be different from DOMUS_TEST_TOKEN');
	}

	const configured = readEnv('DOMUS_CRM_TEST_BASE_URL') || DOMUS_CRM_BASE_URL;
	assertDomusCrmHost(configured);

	return {
		token,
		baseURL: DOMUS_CRM_BASE_URL,
		hasToken: token.length > 0,
		writeEnabled: readEnv('DOMUS_CRM_TEST_WRITE') === '1',
	};
};

// Password for the disposable n8n owner in the local Docker test instance.
// Never hardcoded: N8N_E2E_PASSWORD wins; otherwise a random one is created once
// in .n8n/e2e-owner-password (gitignored) and shared by every test runner.
const E2E_PASSWORD_FILE = resolve(process.cwd(), '.n8n', 'e2e-owner-password');
const getE2ePassword = () => {
	const fromEnv = readEnv('N8N_E2E_PASSWORD');
	if (fromEnv) return fromEnv;
	if (existsSync(E2E_PASSWORD_FILE)) return readFileSync(E2E_PASSWORD_FILE, 'utf8').trim();
	const generated = `E2e-${randomBytes(18).toString('base64url')}1!`;
	mkdirSync(dirname(E2E_PASSWORD_FILE), { recursive: true });
	writeFileSync(E2E_PASSWORD_FILE, generated, { mode: 0o600 });
	return generated;
};

const getN8nTestConfig = () => {
	const baseURL = readEnv('N8N_BASE_URL') || 'http://127.0.0.1:5680';
	return {
		baseURL,
		email: readEnv('N8N_E2E_EMAIL') || 'e2e@n8n-nodes-domus.local',
		password: getE2ePassword(),
		firstName: readEnv('N8N_E2E_FIRST_NAME') || 'E2E',
		lastName: readEnv('N8N_E2E_LAST_NAME') || 'Domus',
	};
};

module.exports = {
	DOMUS_CONTACTS_BASE_URL,
	DOMUS_CRM_BASE_URL,
	DOMUS_OFFICIAL_WRITE_BASE_URL,
	assertDomusContactsHost,
	assertDomusContactsRequestUrl,
	assertDomusCrmHost,
	assertOfficialWriteHost,
	assertTestingHost,
	getDomusCrmTestConfig,
	getDomusTestConfig,
	getN8nTestConfig,
	readEnv,
	redactSecret,
};
