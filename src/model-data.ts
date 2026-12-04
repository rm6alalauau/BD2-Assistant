// Bundled costumes differ between Chrome and Edge. Server flags are not authoritative.
export function normalizeModelCatalog(catalog: any, builtInIds = ['003892']) {
    return { ...catalog, characters: catalog.characters.map((character: any) => ({
        ...character, costumes: character.costumes.map((costume: any) => ({
            ...costume, isBuiltIn: builtInIds.includes(costume.id),
            src: builtInIds.includes(costume.id) ? '' : (costume.src || 'https://assistant.thebd2pulse.com/')
        }))
    })) };
}

// Downloaded assets are disposable. Imported models and the catalog are not.
export function clearDownloadedAssets(db: IDBDatabase): Promise<void> {
    return new Promise((resolve, reject) => {
        const transaction = db.transaction('assets', 'readwrite');
        transaction.objectStore('assets').clear();
        transaction.oncomplete = () => resolve();
        transaction.onerror = () => reject(transaction.error || new Error('Cache clear failed'));
        transaction.onabort = () => reject(transaction.error || new Error('Cache clear aborted'));
    });
}

export async function updateModelCatalog(
    storage: Pick<typeof chrome.storage.local, 'get' | 'set'>,
    fetcher: typeof fetch = fetch,
    force = false
) {
    const base = 'https://assistant.thebd2pulse.com/config/';
    const options: RequestInit = { cache: 'no-store', headers: { 'X-BD2-Client': 'BD2-Assistant-Extension' } };
    const read = async (file: string) => {
        const response = await fetcher(base + file, options);
        if (!response.ok) throw new Error(`${file}: HTTP ${response.status}`);
        return response.json();
    };
    const remote = await read('version.json');
    if (typeof remote.version !== 'string' || !remote.version) throw new Error('Invalid catalog version');
    const local: Record<string, any> = await storage.get(['configVersion', 'configCatalog', 'modelsData', 'characterNames', 'costumeNames']);
    if (!force && local.configVersion === remote.version && local.configCatalog === 'spine42' &&
        local.modelsData?.characters?.length && local.characterNames && local.costumeNames) {
        return { success: true, updated: false, version: remote.version };
    }
    // Older extension releases continue to use models.json (Spine 4.1 only).
    const [modelsData, characterNames, costumeNames] = await Promise.all([
        read('models-spine42.json'), read('character_names.json'), read('costume_names.json')
    ]);
    if (!Array.isArray(modelsData?.characters) || !modelsData.characters.length ||
        !modelsData.characters.every((c: any) => typeof c.id === 'string' && Array.isArray(c.costumes) && c.costumes.length) ||
        !characterNames || Array.isArray(characterNames) || typeof characterNames !== 'object' || !Object.keys(characterNames).length ||
        !costumeNames || Array.isArray(costumeNames) || typeof costumeNames !== 'object' || !Object.keys(costumeNames).length) {
        throw new Error('Invalid model catalog');
    }
    // Commit all files together, only after every response has succeeded.
    await storage.set({ configVersion: remote.version, configCatalog: 'spine42', modelsData: normalizeModelCatalog(modelsData), characterNames, costumeNames });
    return { success: true, updated: true, version: remote.version };
}
