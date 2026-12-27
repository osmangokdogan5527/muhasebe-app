import assert from 'node:assert/strict';
import test from 'node:test';
import { effectiveExpiry, LEGACY_END, nextYear, offlineAllowed, OFFLINE_LIMIT, warningTone } from '../src/admin/licensePolicy';

test('Geçiş tarihi süresiz ve özel lisanslardan ayrılır', () => {
  const parse = (v: unknown) => typeof v === 'number' ? v : null;
  assert.equal(effectiveExpiry({}, parse), LEGACY_END);
  assert.equal(new Date(LEGACY_END).toISOString(), '2027-12-28T20:59:59.999Z');
  assert.equal(effectiveExpiry({licenseExpiresAt: null}, parse), null);
  assert.equal(effectiveExpiry({licenseExpiresAt: 123}, parse), 123);
  assert.equal(effectiveExpiry({licenseExpiresAt: 'bozuk'}, parse), 0);
});

test('Çevrimdışı doğrulama 24 saat sonra ya da saat geri alınırsa geçersiz', () => {
  assert.equal(offlineAllowed(0, 1), false);
  assert.equal(offlineAllowed(LEGACY_END, LEGACY_END - 301000), false);
  assert.equal(offlineAllowed(LEGACY_END, LEGACY_END + OFFLINE_LIMIT - 1), true);
  assert.equal(offlineAllowed(LEGACY_END, LEGACY_END + OFFLINE_LIMIT), false);
});

test('Yenileme kalan süreyi korur ve Türkiye gün sonunda biter', () => {
  assert.equal(nextYear(LEGACY_END, 100).toISOString(), '2028-12-28T20:59:59.999Z');
  assert.equal(nextYear(1, Date.parse('2028-02-28T22:00Z')).toISOString(), '2029-02-28T20:59:59.999Z');
});

test('Uyarı eşikleri', () => {
  assert.deepEqual([30,8,7,4,3,1].map(warningTone), ['amber','amber','orange','orange','red','red']);
});
