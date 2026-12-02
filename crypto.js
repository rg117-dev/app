/* Gemeinsame Krypto-Funktionen (Entsperr-Seite und Verschlüsselungswerkzeug).
   PBKDF2-SHA256 (600000 Runden) -> AES-GCM 256. Schlüssel nicht exportierbar. */
(function (g) {
  'use strict';
  var ITER = 600000, SALT_TEXT = 'app-salt-v1';
  var enc = new TextEncoder(), dec = new TextDecoder();
  var subtle = g.crypto.subtle;

  function b64e(u8) {
    var s = '';
    for (var i = 0; i < u8.length; i += 0x8000) s += String.fromCharCode.apply(null, u8.subarray(i, i + 0x8000));
    return btoa(s);
  }
  function b64d(s) { return Uint8Array.from(atob(s), function (c) { return c.charCodeAt(0); }); }

  async function salt() {
    var h = await subtle.digest('SHA-256', enc.encode(SALT_TEXT));
    return new Uint8Array(h).slice(0, 16);
  }
  // Fester Salt: so bleibt der auf dem Gerät gemerkte Schlüssel nach jedem Monatsupdate gültig.
  async function deriveKey(pass) {
    var base = await subtle.importKey('raw', enc.encode(String(pass).trim().normalize('NFKC')), 'PBKDF2', false, ['deriveKey']);
    return subtle.deriveKey({ name: 'PBKDF2', salt: await salt(), iterations: ITER, hash: 'SHA-256' },
      base, { name: 'AES-GCM', length: 256 }, false, ['encrypt', 'decrypt']);
  }
  async function encrypt(key, obj) {
    var iv = g.crypto.getRandomValues(new Uint8Array(12));
    var ct = await subtle.encrypt({ name: 'AES-GCM', iv: iv }, key, enc.encode(JSON.stringify(obj)));
    return JSON.stringify({ v: 1, iv: b64e(iv), ct: b64e(new Uint8Array(ct)) });
  }
  async function decrypt(key, text) {
    var f = JSON.parse(text);
    if (f.v !== 1) throw new Error('Unbekanntes Format');
    var pt = await subtle.decrypt({ name: 'AES-GCM', iv: b64d(f.iv) }, key, b64d(f.ct));
    return JSON.parse(dec.decode(pt));
  }

  // Schlüssel auf dem Gerät merken (IndexedDB, nicht exportierbar)
  function db() {
    return new Promise(function (res, rej) {
      var r = indexedDB.open('k1', 1);
      r.onupgradeneeded = function () { r.result.createObjectStore('k'); };
      r.onsuccess = function () { res(r.result); };
      r.onerror = function () { rej(r.error); };
    });
  }
  async function saveKey(key) {
    var d = await db();
    return new Promise(function (res, rej) {
      var t = d.transaction('k', 'readwrite'); t.objectStore('k').put(key, 'key');
      t.oncomplete = res; t.onerror = function () { rej(t.error); };
    });
  }
  async function loadKey() {
    try {
      var d = await db();
      return await new Promise(function (res, rej) {
        var q = d.transaction('k').objectStore('k').get('key');
        q.onsuccess = function () { res(q.result || null); }; q.onerror = function () { rej(q.error); };
      });
    } catch (e) { return null; }
  }
  async function clearKey() {
    try {
      var d = await db();
      return await new Promise(function (res) {
        var t = d.transaction('k', 'readwrite'); t.objectStore('k').delete('key'); t.oncomplete = res; t.onerror = res;
      });
    } catch (e) { /* nichts zu löschen */ }
  }

  g.AppCrypto = { deriveKey: deriveKey, encrypt: encrypt, decrypt: decrypt, saveKey: saveKey, loadKey: loadKey, clearKey: clearKey, ITER: ITER };
})(typeof window !== 'undefined' ? window : globalThis);
