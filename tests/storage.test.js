import test from 'node:test';
import assert from 'node:assert/strict';

// localStorage モック（Node 環境用）
function createMockLocalStorage() {
  const store = new Map();
  return {
    getItem(key) {
      return store.has(key) ? store.get(key) : null;
    },
    setItem(key, value) {
      store.set(key, String(value));
    },
    removeItem(key) {
      store.delete(key);
    },
    clear() {
      store.clear();
    }
  };
}

globalThis.localStorage = createMockLocalStorage();

const { Storage, DEFAULT_CAMPAIGNS } = await import('../js/storage.js');

test('Storage.normalizeSerial: 大文字化・ハイフン/空白/アンダースコア除去', () => {
  assert.equal(Storage.normalizeSerial('ab12-cd34 ef56_tn'), 'AB12CD34EF56TN');
  assert.equal(Storage.normalizeSerial('  jr4kar7kq4b8tn  '), 'JR4KAR7KQ4B8TN');
  assert.equal(Storage.normalizeSerial(''), '');
  assert.equal(Storage.normalizeSerial(null), '');
});

test('Storage.normalizeSuffix: 2文字以内の大文字英数字へ正規化', () => {
  assert.equal(Storage.normalizeSuffix('tn'), 'TN');
  assert.equal(Storage.normalizeSuffix('t-n99'), 'TN');
  assert.equal(Storage.normalizeSuffix('  a1  '), 'A1');
  assert.equal(Storage.normalizeSuffix(''), '');
  assert.equal(Storage.normalizeSuffix(null), '');
});

test('Storage.sanitizeUrl: http/https のみ許可し危険なプロトコルを拒否', () => {
  assert.equal(
    Storage.sanitizeUrl('https://ticket.fortunemeets.app/hinatazaka46/18th#/registration'),
    'https://ticket.fortunemeets.app/hinatazaka46/18th#/registration'
  );
  assert.equal(Storage.sanitizeUrl('http://localhost:5173/mock-apply.html'), 'http://localhost:5173/mock-apply.html');
  assert.equal(Storage.sanitizeUrl('javascript:alert(1)'), '');
  assert.equal(Storage.sanitizeUrl('data:text/html,<script>alert(1)</script>'), '');
  assert.equal(Storage.sanitizeUrl('not-a-url'), '');
  assert.equal(Storage.sanitizeUrl(''), '');
});

test('Storage.getDirectRegistrationUrl: forTUNE meets に #/registration を自動補完', () => {
  assert.equal(
    Storage.getDirectRegistrationUrl('https://ticket.fortunemeets.app/hinatazaka46/18th'),
    'https://ticket.fortunemeets.app/hinatazaka46/18th#/registration'
  );
  assert.equal(
    Storage.getDirectRegistrationUrl('https://ticket.fortunemeets.app/hinatazaka46/18th#/mypage'),
    'https://ticket.fortunemeets.app/hinatazaka46/18th#/mypage'
  );
  assert.equal(Storage.getDirectRegistrationUrl('javascript:alert(1)'), '');
});

test('Storage CRUD & 重複チェック & ステータス集計', () => {
  globalThis.localStorage.clear();

  const campaigns = Storage.getCampaigns();
  assert.equal(campaigns.length, DEFAULT_CAMPAIGNS.length);
  assert.equal(campaigns[0].serialSuffix, 'TN');

  const added = Storage.add({ serial: 'abcd-1234-ef56-tn', scanMethod: 'manual' });
  assert.equal(added.serial, 'ABCD1234EF56TN');
  assert.equal(added.status, 'unused');

  const dup = Storage.checkDuplicate('ABCD1234EF56TN');
  assert.ok(dup);
  assert.equal(dup.id, added.id);

  assert.equal(Storage.checkDuplicate('ABCD1234EF56TN', added.id), null);

  Storage.update(added.id, { status: 'used' });
  const stats = Storage.getStats();
  assert.equal(stats.total, 1);
  assert.equal(stats.used, 1);
  assert.equal(stats.unused, 0);
});

test('Storage.parseBatchSerials: 正常・重複・桁不正・サフィックス不一致の分類', () => {
  globalThis.localStorage.clear();
  Storage.add({ serial: 'EXIST1234567TN', scanMethod: 'manual' });

  const input = [
    'VALID1234567TN',
    'VALID1234567TN', // 入力内重複
    'EXIST1234567TN', // 登録済み重複
    'SHORT123',       // 桁不正
    'WRONG1234567XX'  // サフィックス不一致（期待: TN）
  ].join('\n');

  const res = Storage.parseBatchSerials(input, 'camp_18th_single');
  assert.equal(res.expectedSuffix, 'TN');
  assert.equal(res.newSerials.length, 1);
  assert.equal(res.newSerials[0].serial, 'VALID1234567TN');
  assert.equal(res.existingSerials.length, 1);
  assert.equal(res.existingSerials[0].serial, 'EXIST1234567TN');
  assert.equal(res.duplicateInInputCount, 1);
  assert.equal(res.invalidCount, 2);
});

test('Storage.getAll: campaignId 欠落の旧レコード自動マイグレーション', () => {
  globalThis.localStorage.clear();
  globalThis.localStorage.setItem(
    'sorascan_serials_v1',
    JSON.stringify([
      {
        id: 'legacy_1',
        serial: 'LEGACY123456TN',
        status: 'unused',
        createdAt: '2026-01-01T00:00:00.000Z'
      }
    ])
  );

  const list = Storage.getAll();
  assert.equal(list.length, 1);
  assert.equal(list[0].campaignId, 'camp_18th_single');
  assert.ok(list[0].campaignTitle);
});

test('Storage.exportAsJSON & importJSON: ラウンドトリップと危険 URL サニタイズ', () => {
  globalThis.localStorage.clear();
  Storage.add({ serial: 'BACKUP123456TN', note: 'test-note' });
  const exported = Storage.exportAsJSON();

  globalThis.localStorage.clear();
  const payload = JSON.parse(exported);
  payload.campaigns.push({
    id: 'camp_xss',
    title: 'XSS Test',
    shortTitle: 'XSS',
    serialSuffix: 'ZZ',
    applyUrl: 'javascript:alert(1)'
  });

  const result = Storage.importJSON(JSON.stringify(payload));
  assert.equal(result.success, true);
  assert.equal(result.imported, 1);
  assert.equal(result.importedCampaigns, 1);

  const importedCamp = Storage.getCampaigns().find(c => c.id === 'camp_xss');
  assert.ok(importedCamp);
  assert.equal(importedCamp.applyUrl, '');
});
