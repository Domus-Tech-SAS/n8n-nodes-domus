const assert = require('node:assert/strict');
const { execFileSync } = require('node:child_process');
const { existsSync, readFileSync } = require('node:fs');
const { describe, it } = require('node:test');
const { join, posix } = require('node:path');

const rootDir = join(__dirname, '..');
const packageJson = JSON.parse(readFileSync(join(rootDir, 'package.json'), 'utf8'));
const declaredPaths = [...packageJson.n8n.nodes, ...packageJson.n8n.credentials];

describe('published package contents', () => {
	it('declares at least one node and one credential', () => {
		assert.ok(packageJson.n8n.nodes.length > 0);
		assert.ok(packageJson.n8n.credentials.length > 0);
	});

	it('builds every declared node and credential into dist/', () => {
		const missing = declaredPaths.filter((path) => !existsSync(join(rootDir, path)));

		assert.deepEqual(missing, []);
	});

	it('includes every declared node and credential in the npm tarball', () => {
		const stdout = execFileSync('npm', ['pack', '--dry-run', '--json'], {
			cwd: rootDir,
			encoding: 'utf8',
			stdio: ['ignore', 'pipe', 'ignore'],
		});
		const [pack] = JSON.parse(stdout);
		const packedPaths = new Set(pack.files.map((file) => posix.normalize(file.path)));
		const missing = declaredPaths.filter((path) => !packedPaths.has(posix.normalize(path)));

		assert.deepEqual(missing, []);
	});
});
