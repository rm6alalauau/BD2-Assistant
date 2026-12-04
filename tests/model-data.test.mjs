import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import ts from 'typescript';
import { IDBFactory } from 'fake-indexeddb';

async function loadTs(path) {
    const source = await readFile(new URL(path, import.meta.url), 'utf8');
    const { outputText } = ts.transpileModule(source, { compilerOptions: { target: ts.ScriptTarget.ES2022, module: ts.ModuleKind.ESNext } });
    return import('data:text/javascript;base64,' + Buffer.from(outputText).toString('base64'));
}
const { clearDownloadedAssets, updateModelCatalog, normalizeModelCatalog } = await loadTs('../src/model-data.ts');
const { getSpineRuntime } = await loadTs('../src/spine-loader/runtime-version.ts');
const catalog = { characters: [{ id: '001', costumes: [{ id: '001', isBuiltIn: false, src: 'https://assistant.thebd2pulse.com/' }] }] };

test('a shared catalog is resolved against each browser’s bundled costumes', () => {
    const remote = { characters: [{ id: 'test', costumes: [
        { id: '003892', isBuiltIn: true, src: '' },
        { id: '101201', isBuiltIn: false, src: 'https://assistant.thebd2pulse.com/' }
    ] }] };
    const edge = normalizeModelCatalog(remote, ['101201']).characters[0].costumes;
    assert.equal(edge[0].isBuiltIn, false);
    assert.equal(edge[0].src, 'https://assistant.thebd2pulse.com/');
    assert.equal(edge[1].isBuiltIn, true);
    assert.equal(edge[1].src, '');
    assert.equal(remote.characters[0].costumes[0].isBuiltIn, true);
    assert.deepEqual(normalizeModelCatalog(remote, ['003892']), remote);
});
function setup(overrides = {}, brokenFile) {
    const data = { configVersion: '1.1.3', configCatalog: 'spine42', modelsData: catalog,
        characterNames: { A: { ja: 'A' } }, costumeNames: { A: {} }, localModels: [{ id: 'local_example', modelData: { rawDataURIs: { 'model.skel': 'original' } } }], ...overrides };
    const calls = [];
    let writes = 0;
    const storage = { get: async () => structuredClone(data), set: async (values) => { writes++; Object.assign(data, values); } };
    const fetcher = async (url) => {
        const file = url.split('/').pop(); calls.push(file);
        if (file === brokenFile) return new Response('Unavailable', { status: 503 });
        const body = { 'version.json': { version: '1.1.3' }, 'models-spine42.json': catalog,
            'character_names.json': { A: { ja: 'A' } }, 'costume_names.json': { A: {} } }[file];
        return Response.json(body);
    };
    return { data, calls, storage, fetcher, writes: () => writes };
}
test('manual refresh repairs a stale catalog at the same version and preserves imported models', async () => {
    const s = setup({ modelsData: { characters: [{ id: 'old', costumes: [] }] } });
    const imported = structuredClone(s.data.localModels);
    const response = await updateModelCatalog(s.storage, s.fetcher, true);
    assert.equal(response.updated, true);
    assert.deepEqual(s.data.modelsData, catalog);
    assert.deepEqual(s.data.localModels, imported);
    assert.equal(s.writes(), 1);
});
test('missing translation data and old client channel trigger a repair', async () => {
    for (const overrides of [{ costumeNames: undefined }, { configCatalog: undefined }]) {
        const s = setup(overrides);
        assert.equal((await updateModelCatalog(s.storage, s.fetcher)).updated, true);
        assert.ok(s.data.costumeNames);
    }
});
test('a failed download keeps the previous catalog, version and imports intact', async () => {
    const s = setup({}, 'costume_names.json');
    const before = structuredClone(s.data);
    await assert.rejects(updateModelCatalog(s.storage, s.fetcher, true), /HTTP 503/);
    assert.deepEqual(s.data, before);
    assert.equal(s.writes(), 0);
});
test('background check does not redownload a complete current catalog', async () => {
    const s = setup();
    assert.equal((await updateModelCatalog(s.storage, s.fetcher)).updated, false);
    assert.deepEqual(s.calls, ['version.json']);
});
test('cache clearing commits successfully with another tab connected', async () => {
    const idb = new IDBFactory();
    const open = () => new Promise((resolve, reject) => {
        const req = idb.open('PetDLC', 1);
        req.onupgradeneeded = () => req.result.createObjectStore('assets');
        req.onsuccess = () => resolve(req.result); req.onerror = () => reject(req.error);
    });
    const first = await open(); const second = await open();
    await new Promise((resolve) => {
        const tx = first.transaction('assets', 'readwrite');
        tx.objectStore('assets').put(new Blob(['model']), '001_skel');
        tx.oncomplete = resolve;
    });
    await clearDownloadedAssets(first);
    const keys = await new Promise((resolve) => {
        const req = second.transaction('assets').objectStore('assets').getAllKeys();
        req.onsuccess = () => resolve(req.result);
    });
    assert.deepEqual(keys, []);
    first.close(); second.close();
});
test('aborted cache transactions are reported as failure', async () => {
    const db = { transaction() {
        const tx = { error: new Error('aborted'), objectStore: () => ({ clear() { queueMicrotask(() => tx.onabort()); } }) };
        return tx;
    } };
    await assert.rejects(clearDownloadedAssets(db), /aborted/);
});
test('the cache button cannot delete imported model records', async () => {
    const source = await readFile(new URL('../src/popup/index.ts', import.meta.url), 'utf8');
    const handler = source.slice(source.indexOf('const clearCacheBtn ='), source.indexOf('const loadLocalSpineBtn ='));
    assert.doesNotMatch(handler, /storage\.local\.remove|customSpineModels\s*=/);
    assert.match(handler, /result\?\.success/);
});
test('selects the matching runtime from binary and JSON headers', () => {
    for (const version of ['4.1.11', '4.2.43']) {
        const binary = 'data:;base64,' + Buffer.from('\0\0\0\0\0\0\0\0\u0007' + version).toString('base64');
        assert.equal(getSpineRuntime({ 'model.skel': binary }, false), version.slice(0, 3));
        const json = 'data:;base64,' + Buffer.from(JSON.stringify({ skeleton: { spine: version } })).toString('base64');
        assert.equal(getSpineRuntime({ 'model.json': json }, true), version.slice(0, 3));
    }
    assert.equal(getSpineRuntime(null, false), '4.1');
});
