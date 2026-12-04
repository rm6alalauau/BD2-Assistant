type Copy = { title: string; dismiss: string; notes: string[]; confirm: string; clearing: string; done: string; failed: string };
const copy: Record<string, Copy> = {
    'zh-TW': {
        title: '這次更新', dismiss: '知道了',
        notes: ['清除下載快取會保留本地匯入模型與角色目錄。', '檢查更新可重新下載目錄，修復缺少的服裝資料。', '新增 7 款角色服裝／造型，支援新版模型。', '舊版已刪除的本地模型需從原檔重新匯入。'],
        confirm: '清除此網站下載的模型快取？角色目錄及本地匯入模型會保留；雲端模型使用時會重新下載。',
        clearing: '清除中…', done: '下載快取已清除，頁面已重新載入。本地匯入模型與角色目錄已保留。',
        failed: '清除失敗。請在一般網頁重新整理後再試；本地匯入模型與角色目錄未刪除。'
    },
    'zh-CN': {
        title: '本次更新', dismiss: '知道了',
        notes: ['清除下载缓存会保留本地导入模型和角色目录。', '检查更新可重新下载目录，修复缺少的服装数据。', '新增 7 款角色服装／造型，支持新版模型。', '旧版已删除的本地模型需从原文件重新导入。'],
        confirm: '清除此网站下载的模型缓存？角色目录和本地导入模型会保留；云端模型使用时会重新下载。',
        clearing: '清除中…', done: '下载缓存已清除，页面已重新加载。本地导入模型和角色目录已保留。',
        failed: '清除失败。请在普通网页刷新后再试；本地导入模型和角色目录未删除。'
    },
    en: {
        title: 'What’s new', dismiss: 'Got it',
        notes: ['Clearing downloads now preserves imported models and the character catalog.', 'Check Updates can refresh the catalog even at the same version.', 'Added 7 costumes / skins and support for newer models.', 'Local models deleted by an older release must be imported again from the original files.'],
        confirm: 'Clear downloaded model assets for this website? Imported models and the catalog are kept. Cloud models will download again when used.',
        clearing: 'Clearing…', done: 'Download cache cleared and page reloaded. Imported models and the catalog were kept.',
        failed: 'Could not clear the cache. Refresh a regular web page and try again. Imported models and the catalog were not deleted.'
    },
    ja: {
        title: '今回の更新', dismiss: '確認しました',
        notes: ['ダウンロードキャッシュを削除しても、インポートしたモデルとキャラ一覧を保持します。', '更新チェックで同じバージョンの一覧も再取得できます。', '衣装・スキンを7種類追加し、新形式のモデルに対応しました。', '旧版で削除されたローカルモデルは元のファイルから再インポートしてください。'],
        confirm: 'このサイトでダウンロードしたモデルのキャッシュを削除しますか？インポートしたモデルと一覧は保持されます。クラウドモデルは使用時に再ダウンロードします。',
        clearing: '削除中…', done: 'キャッシュを削除し、ページを再読み込みしました。インポートしたモデルと一覧は保持されています。',
        failed: '削除できませんでした。通常のウェブページを再読み込みしてお試しください。インポートしたモデルと一覧は削除されていません。'
    },
    ko: {
        title: '업데이트 안내', dismiss: '확인',
        notes: ['다운로드 캐시를 삭제해도 가져온 모델과 캐릭터 목록은 유지됩니다.', '업데이트 확인으로 같은 버전의 목록도 다시 받을 수 있습니다.', '코스튬·스킨 7종과 새로운 모델 형식 지원을 추가했습니다.', '이전 버전에서 삭제한 로컬 모델은 원본 파일에서 다시 가져와야 합니다.'],
        confirm: '이 사이트에서 다운로드한 모델 캐시를 삭제할까요? 가져온 모델과 목록은 유지되며, 클라우드 모델은 사용 시 다시 다운로드됩니다.',
        clearing: '삭제 중…', done: '다운로드 캐시를 삭제하고 페이지를 새로고침했습니다. 가져온 모델과 목록은 유지됩니다.',
        failed: '캐시를 삭제하지 못했습니다. 일반 웹페이지를 새로고침한 후 다시 시도하세요. 가져온 모델과 목록은 삭제되지 않았습니다.'
    }
};

export const getCacheMessages = (language: string) => copy[language] || copy.en;

let request = 0;
export async function setupReleaseNotes(language: string) {
    const sequence = ++request;
    const version = chrome.runtime.getManifest().version;
    const saved = await chrome.storage.local.get('releaseNotesSeen');
    if (sequence !== request || saved.releaseNotesSeen === version) return;
    let panel = document.getElementById('release-notes');
    if (!panel) {
        panel = document.createElement('section');
        panel.id = 'release-notes';
        panel.className = 'control-group';
        panel.style.border = '1px solid #e72857';
        document.querySelector('h2')?.after(panel);
    }
    const text = getCacheMessages(language);
    const title = document.createElement('h3');
    title.textContent = `${text.title} · ${version}`;
    title.style.marginTop = '0';
    const list = document.createElement('ul');
    list.style.cssText = 'padding-left:18px;line-height:1.6;font-size:12px';
    for (const note of text.notes) {
        const item = document.createElement('li');
        item.textContent = note;
        list.append(item);
    }
    const button = document.createElement('button');
    button.textContent = text.dismiss;
    button.style.cssText = 'background:transparent;color:inherit;border:1px solid #666;border-radius:6px;padding:6px 12px;cursor:pointer';
    button.addEventListener('click', async () => {
        button.disabled = true;
        try {
            await chrome.storage.local.set({ releaseNotesSeen: version });
            ++request;
            panel?.remove();
        } catch {
            button.disabled = false;
        }
    });
    panel.replaceChildren(title, list, button);
}
