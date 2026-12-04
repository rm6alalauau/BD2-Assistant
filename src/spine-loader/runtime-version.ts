export function getSpineRuntime(rawData: Record<string, string> | null, isJson: boolean): '4.1' | '4.2' {
    const data = rawData?.[isJson ? 'model.json' : 'model.skel'];
    if (!data) return '4.1';
    const comma = data.indexOf(',');
    const payload = data.slice(comma + 1);
    const decoded = data.slice(0, comma).includes(';base64') ? atob(payload) : decodeURIComponent(payload);
    if (isJson) return String(JSON.parse(decoded).skeleton?.spine).startsWith('4.2') ? '4.2' : '4.1';
    // The binary header stores the editor version before skeleton data.
    return /4\.2\.\d+/.test(decoded.slice(0, 80)) ? '4.2' : '4.1';
}
