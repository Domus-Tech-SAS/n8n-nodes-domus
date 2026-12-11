const assert = require('node:assert/strict');
const { execFileSync } = require('node:child_process');
const { existsSync, readdirSync, readFileSync } = require('node:fs');
const { describe, it } = require('node:test');
const { join, posix, relative, sep } = require('node:path');

const rootDir = join(__dirname, '..');
const packageJson = JSON.parse(readFileSync(join(rootDir, 'package.json'), 'utf8'));
const declaredPaths = [...packageJson.n8n.nodes, ...packageJson.n8n.credentials];
// n8n carga el nodo desde estas carpetas: además de las entradas declaradas necesita los
// módulos que requieren (./constants, ./methods, ./resources/*) y los iconos.
const builtDirs = ['dist/nodes', 'dist/credentials'];
const runtimeFile = /(?<!\.d)\.js$|\.(svg|png)$/;

function listBuiltRuntimeFiles() {
	return builtDirs.flatMap((dir) =>
		readdirSync(join(rootDir, dir), { recursive: true, withFileTypes: true })
			.filter((entry) => entry.isFile() && runtimeFile.test(entry.name))
			.map((entry) =>
				relative(rootDir, join(entry.parentPath, entry.name)).split(sep).join(posix.sep),
			),
	);
}

function packedPaths() {
	const stdout = execFileSync('npm', ['pack', '--dry-run', '--json'], {
		cwd: rootDir,
		encoding: 'utf8',
		stdio: ['ignore', 'pipe', 'ignore'],
	});
	const [pack] = JSON.parse(stdout);
	return new Set(pack.files.map((file) => posix.normalize(file.path)));
}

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
		const packed = packedPaths();
		const missing = declaredPaths.filter((path) => !packed.has(posix.normalize(path)));

		assert.deepEqual(missing, []);
	});

	it('includes every built module and icon of the nodes and credentials in the npm tarball', () => {
		const built = listBuiltRuntimeFiles();
		const packed = packedPaths();
		const missing = built.filter((path) => !packed.has(path));

		assert.ok(
			built.some((path) => /\.(svg|png)$/.test(path)),
			'el build no generó ningún icono',
		);
		assert.ok(
			built.length > declaredPaths.length,
			'el build no generó módulos además de las entradas',
		);
		assert.deepEqual(missing, []);
	});
});
