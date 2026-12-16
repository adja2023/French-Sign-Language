/* ============================================================
   main.js — utilitaires partagés de LSF AI
   Navigation mobile, notifications (toasts), boîte de dialogue
   de confirmation, presse-papiers, détection du mouvement réduit.
   ============================================================ */
(function (global) {
  'use strict';

  const LSF_UI = {};

  /** Respecte la préférence système « mouvement réduit ». */
  LSF_UI.mouvementReduit = function () {
    return window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  };

  /* ---------- Navigation mobile ---------- */
  function initNav() {
    const burger = document.querySelector('.nav__burger');
    const menu = document.querySelector('.nav__menu');
    if (!burger || !menu) { return; }

    function fermer() {
      menu.classList.remove('is-open');
      burger.setAttribute('aria-expanded', 'false');
    }
    burger.addEventListener('click', function () {
      const ouvert = menu.classList.toggle('is-open');
      burger.setAttribute('aria-expanded', String(ouvert));
    });
    document.addEventListener('keydown', function (e) {
      if (e.key === 'Escape' && menu.classList.contains('is-open')) {
        fermer();
        burger.focus();
      }
    });
    document.addEventListener('click', function (e) {
      if (menu.classList.contains('is-open') && !menu.contains(e.target) && !burger.contains(e.target)) {
        fermer();
      }
    });
    menu.addEventListener('click', function (e) {
      if (e.target.closest('a')) { fermer(); }
    });
  }

  /* ---------- Toasts ---------- */
  let region = null;
  function getRegion() {
    if (!region) {
      region = document.createElement('div');
      region.className = 'toast-region';
      region.setAttribute('role', 'status');
      region.setAttribute('aria-live', 'polite');
      document.body.appendChild(region);
    }
    return region;
  }
  LSF_UI.toast = function (message) {
    const r = getRegion();
    const t = document.createElement('div');
    t.className = 'toast';
    t.textContent = message;
    r.appendChild(t);
    requestAnimationFrame(function () { t.classList.add('is-show'); });
    window.setTimeout(function () {
      t.classList.remove('is-show');
      window.setTimeout(function () { t.remove(); }, 300);
    }, 4200);
    if (r.children.length > 3) { r.firstElementChild.remove(); }
  };

  /* ---------- Presse-papiers ---------- */
  LSF_UI.copier = async function (texte) {
    try {
      await navigator.clipboard.writeText(texte);
      return true;
    } catch (e) {
      try {
        const ta = document.createElement('textarea');
        ta.value = texte;
        ta.setAttribute('readonly', '');
        ta.style.position = 'fixed';
        ta.style.left = '-9999px';
        document.body.appendChild(ta);
        ta.select();
        document.execCommand('copy');
        ta.remove();
        return true;
      } catch (e2) {
        return false;
      }
    }
  };

  /* ---------- Boîte de dialogue de confirmation ---------- */
  LSF_UI.confirmer = function (options) {
    return new Promise(function (resolve) {
      let dlg = document.getElementById('lsf-dialog');
      if (!dlg) {
        dlg = document.createElement('dialog');
        dlg.id = 'lsf-dialog';
        dlg.innerHTML =
          '<h3 data-role="titre"></h3>' +
          '<p data-role="texte"></p>' +
          '<div class="dialog-actions">' +
          '  <button class="btn btn--secondary" data-role="annuler">Annuler</button>' +
          '  <button class="btn btn--danger" data-role="confirmer">Confirmer</button>' +
          '</div>';
        document.body.appendChild(dlg);
      }
      dlg.querySelector('[data-role="titre"]').textContent = options.titre || 'Confirmer';
      dlg.querySelector('[data-role="texte"]').textContent = options.texte || '';
      dlg.querySelector('[data-role="confirmer"]').textContent = options.libelleConfirmer || 'Confirmer';
      dlg.querySelector('[data-role="annuler"]').textContent = options.libelleAnnuler || 'Annuler';

      const boutonConfirmer = dlg.querySelector('[data-role="confirmer"]');
      const boutonAnnuler = dlg.querySelector('[data-role="annuler"]');

      function fermer(valeur) {
        dlg.close();
        boutonConfirmer.onclick = null;
        boutonAnnuler.onclick = null;
        dlg.oncancel = null;
        resolve(valeur);
      }
      boutonConfirmer.onclick = function () { fermer(true); };
      boutonAnnuler.onclick = function () { fermer(false); };
      dlg.oncancel = function () { fermer(false); };

      dlg.showModal();
      boutonConfirmer.focus();
    });
  };

  /* ---------- Échappement HTML minimal (données internes uniquement) ---------- */
  LSF_UI.echapper = function (texte) {
    const div = document.createElement('div');
    div.textContent = String(texte);
    return div.innerHTML;
  };

  document.addEventListener('DOMContentLoaded', initNav);
  global.LSF_UI = LSF_UI;
})(window);
