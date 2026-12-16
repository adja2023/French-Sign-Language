/* ============================================================
   ecc-secure.js — chiffrement local par courbes elliptiques (WebCrypto, P-256)
   ------------------------------------------------------------
   • ECDH P-256 : chaque prise est chiffrée avec une clé éphémère ECDH →
     HKDF-SHA-256 → AES-256-GCM (schéma « ECIES »). La clé privée de l'appareil
     est NON EXPORTABLE : elle reste dans IndexedDB, le JavaScript ne peut pas la lire.
   • ECDSA P-256 (SHA-256) : signe les exports pour prouver qu'ils n'ont pas été modifiés.
   • Rien ne quitte l'appareil. Aucun serveur. Les points de repère ne sont jamais
     stockés en clair dans le navigateur.
   Limite : protège les données au repos contre un autre script / un vol de fichier,
   pas contre quelqu'un qui contrôle déjà votre session de navigateur.
   ============================================================ */
(function (g) {
  'use strict';
  var subtle = g.crypto && g.crypto.subtle;
  var DB = 'lsf_secure';
  var enc = function (s) { return new TextEncoder().encode(s); };

  function b64(buf) { var a = new Uint8Array(buf), s = ''; for (var i = 0; i < a.length; i++) { s += String.fromCharCode(a[i]); } return btoa(s); }
  function deb64(t) { var s = atob(t), a = new Uint8Array(s.length); for (var i = 0; i < s.length; i++) { a[i] = s.charCodeAt(i); } return a; }

  function ouvrir() {
    return new Promise(function (res, rej) {
      var r = indexedDB.open(DB, 1);
      r.onupgradeneeded = function () { r.result.createObjectStore('kv'); r.result.createObjectStore('prises', { keyPath: 'id' }); };
      r.onsuccess = function () { res(r.result); };
      r.onerror = function () { rej(r.error); };
    });
  }
  function idb(store, mode, fn) {
    return ouvrir().then(function (db) {
      return new Promise(function (res, rej) {
        var t = db.transaction(store, mode), rq = fn(t.objectStore(store));
        t.oncomplete = function () { db.close(); res(rq ? rq.result : undefined); };
        t.onerror = t.onabort = function () { db.close(); rej(t.error); };
      });
    });
  }

  function disponible() { return Boolean(subtle && g.indexedDB && g.isSecureContext); }

  async function paire(nom, algo, usages) {
    var existante = await idb('kv', 'readonly', function (s) { return s.get(nom); });
    if (existante) { return existante; }
    var p = await subtle.generateKey(algo, false, usages);   // false = clé privée non exportable
    await idb('kv', 'readwrite', function (s) { return s.put(p, nom); });
    return p;
  }
  var ECDH = { name: 'ECDH', namedCurve: 'P-256' };
  var ECDSA = { name: 'ECDSA', namedCurve: 'P-256' };
  function pairEcdh() { return paire('ecdh', ECDH, ['deriveBits']); }
  function pairEcdsa() { return paire('ecdsa', ECDSA, ['sign', 'verify']); }

  async function cleAes(priv, pub, sel, usage) {
    var bits = await subtle.deriveBits({ name: 'ECDH', public: pub }, priv, 256);
    var base = await subtle.importKey('raw', bits, 'HKDF', false, ['deriveKey']);
    return subtle.deriveKey({ name: 'HKDF', hash: 'SHA-256', salt: sel, info: enc('LSF-AI prise v1') },
      base, { name: 'AES-GCM', length: 256 }, false, [usage]);
  }

  async function chiffrer(objet, aad) {
    var dev = await pairEcdh();
    var eph = await subtle.generateKey(ECDH, true, ['deriveBits']);
    var sel = g.crypto.getRandomValues(new Uint8Array(16)), iv = g.crypto.getRandomValues(new Uint8Array(12));
    var cle = await cleAes(eph.privateKey, dev.publicKey, sel, 'encrypt');
    var ct = await subtle.encrypt({ name: 'AES-GCM', iv: iv, additionalData: enc(aad || '') }, cle, enc(JSON.stringify(objet)));
    return { v: 1, suite: 'ECDH-P256+HKDF-SHA256+AES-256-GCM', epk: await subtle.exportKey('jwk', eph.publicKey), sel: b64(sel), iv: b64(iv), ct: b64(ct) };
  }
  async function dechiffrer(env, aad) {
    var dev = await pairEcdh();
    var pub = await subtle.importKey('jwk', env.epk, ECDH, false, []);
    var cle = await cleAes(dev.privateKey, pub, deb64(env.sel), 'decrypt');
    var clair = await subtle.decrypt({ name: 'AES-GCM', iv: deb64(env.iv), additionalData: enc(aad || '') }, cle, deb64(env.ct));
    return JSON.parse(new TextDecoder().decode(clair));
  }

  async function signer(texte) {
    var p = await pairEcdsa();
    return b64(await subtle.sign({ name: 'ECDSA', hash: 'SHA-256' }, p.privateKey, enc(texte)));
  }
  async function verifier(texte, signature, jwkPublic) {
    var pub = await subtle.importKey('jwk', jwkPublic, ECDSA, false, ['verify']);
    return subtle.verify({ name: 'ECDSA', hash: 'SHA-256' }, pub, deb64(signature), enc(texte));
  }

  /* ----- Stockage des prises (toujours chiffrées) ----- */
  async function ajouterPrise(meta, donnees) {
    var id = 'p' + Date.now().toString(36) + Math.random().toString(36).slice(2, 7);
    var env = await chiffrer(donnees, id + '|' + meta.signeId);
    await idb('prises', 'readwrite', function (s) { return s.put({ id: id, signeId: meta.signeId, mot: meta.mot, date: new Date().toISOString(), n: donnees.trames.length, env: env }); });
    return id;
  }
  function supprimerPrise(id) { return idb('prises', 'readwrite', function (s) { return s.delete(id); }); }
  function listerPrises() { return idb('prises', 'readonly', function (s) { return s.getAll(); }); }
  async function compter() {
    var c = {}; (await listerPrises()).forEach(function (p) { c[p.signeId] = (c[p.signeId] || 0) + 1; }); return c;
  }
  async function lirePrises() {          // déchiffre localement (clé privée non exportable)
    var out = [], liste = await listerPrises();
    for (var i = 0; i < liste.length; i++) {
      try { var d = await dechiffrer(liste[i].env, liste[i].id + '|' + liste[i].signeId); out.push({ id: liste[i].id, signeId: liste[i].signeId, mot: liste[i].mot, date: liste[i].date, donnees: d }); }
      catch (e) { /* prise illisible (clé changée) : ignorée */ }
    }
    return out;
  }
  async function toutSupprimer() {
    await idb('prises', 'readwrite', function (s) { return s.clear(); });
    await idb('kv', 'readwrite', function (s) { return s.clear(); });   // efface aussi les clés
  }
  async function empreinte() {
    var p = await pairEcdh(), jwk = await subtle.exportKey('jwk', p.publicKey);
    var h = await subtle.digest('SHA-256', enc(jwk.x + jwk.y));
    return Array.prototype.slice.call(new Uint8Array(h, 0, 8)).map(function (x) { return ('0' + x.toString(16)).slice(-2); }).join(':');
  }
  async function exportChiffre() {
    var liste = await listerPrises(), e = await pairEcdsa();
    var corps = { format: 'lsf-ai-export-chiffre', version: 1, date: new Date().toISOString(), courbe: 'P-256', prises: liste };
    var texte = JSON.stringify(corps);
    return JSON.stringify({ corps: texte, signature: await signer(texte), clePubliqueSignature: await subtle.exportKey('jwk', e.publicKey) });
  }

  g.LSFSecure = { disponible: disponible, chiffrer: chiffrer, dechiffrer: dechiffrer, signer: signer, verifier: verifier,
    ajouterPrise: ajouterPrise, supprimerPrise: supprimerPrise, listerPrises: listerPrises, lirePrises: lirePrises, compter: compter,
    toutSupprimer: toutSupprimer, empreinte: empreinte, exportChiffre: exportChiffre };
})(window);
