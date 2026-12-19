// Lecture du CSV (gère les guillemets et les retours à la ligne)
function parserCSV(texte) {
  var lignes = [], ligne = [], champ = '', guillemets = false;
  for (var i = 0; i < texte.length; i++) {
    var c = texte[i];
    if (guillemets) {
      if (c === '"' && texte[i + 1] === '"') { champ += '"'; i++; }
      else if (c === '"') { guillemets = false; }
      else { champ += c; }
    } else if (c === '"') {
      guillemets = true;
    } else if (c === ',') {
      ligne.push(champ); champ = '';
    } else if (c === '\n' || c === '\r') {
      if (c === '\r' && texte[i + 1] === '\n') i++;
      ligne.push(champ); lignes.push(ligne); ligne = []; champ = '';
    } else {
      champ += c;
    }
  }
  if (champ !== '' || ligne.length) { ligne.push(champ); lignes.push(ligne); }
  return lignes;
}

// Date au format jour/mois/année (ou 2026-11-27)
function parserDate(s) {
  var m = s.match(/^(\d{1,2})\/(\d{1,2})\/(\d{4})/);
  if (m) return new Date(Number(m[3]), Number(m[2]) - 1, Number(m[1]));
  m = s.match(/^(\d{4})-(\d{2})-(\d{2})/);
  if (m) return new Date(Number(m[1]), Number(m[2]) - 1, Number(m[3]));
  return null;
}

function formaterDate(d) {
  if (!d) return '';
  return d.toLocaleDateString('fr-FR', { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' });
}

// Transforme n'importe quel lien Google Drive en lien d'aperçu intégrable
function lienApercu(url) {
  var m = url.match(/\/d\/([-\w]{20,})/) || url.match(/[?&]id=([-\w]{20,})/);
  return m ? 'https://drive.google.com/file/d/' + m[1] + '/preview' : '';
}

function lienSur(url) {
  return /^https:\/\//.test(url) ? url : '';
}

async function lireSheet() {
  const reponse = await fetch(CONFIG.CSV_URL);
  const texte = await reponse.text();
  return parserCSV(texte).slice(1).map(function (c) {
    const v = function (i) { return (c[i] || '').trim(); };
    return {
      id: 'p' + v(0).replace(/\D/g, ''),
      titre: v(1),
      date: parserDate(v(2)),
      resume: v(3),
      apercu: lienApercu(v(4)),
      lien: lienSur(v(4))
    };
  }).filter(function (p) { return p.id.length > 1 && p.titre; });
}

// Appel au script Apps Script (vues et likes) — avec anti-cache
async function appelScript(id, extra) {
  try {
    const url = CONFIG.SCRIPT_URL
      + '?id=' + encodeURIComponent(id)
      + (extra || '')
      + '&_t=' + Date.now();
    const r = await fetch(url, { cache: 'no-store' });
    const texte = await r.text();
    try {
      return JSON.parse(texte);
    } catch (e) {
      console.error('Réponse non JSON de Apps Script :', texte);
      return {};
    }
  } catch (e) {
    console.error('Erreur appelScript :', e);
    return {};
  }
}

async function lireVues(id, ajouter) {
  const data = await appelScript(id, ajouter ? '&add=1' : '');
  return data.vues || 0;
}

function creer(balise, classe, texte) {
  const el = document.createElement(balise);
  el.className = classe;
  el.textContent = texte;
  return el;
}

async function chargerAccueil() {
  if (CONFIG.FORM_URL && document.getElementById('ajout')) {
    const ajout = document.getElementById('ajout');
    ajout.href = CONFIG.FORM_URL;
    ajout.hidden = false;
  }
  const liste = document.getElementById('liste');
  const preches = await lireSheet();
  preches.sort(function (a, b) { return (b.date || 0) - (a.date || 0); });
  for (const p of preches) {
    const li = document.createElement('li');
    li.className = 'carte';
    const a = document.createElement('a');
    a.href = 'preche.html?id=' + encodeURIComponent(p.id);
    const vues = creer('span', 'carte-vues', '… lecteurs');
    a.append(creer('span', 'carte-titre', p.titre), creer('span', 'carte-date', formaterDate(p.date)), creer('span', 'carte-resume', p.resume), vues);
    li.appendChild(a);
    liste.appendChild(li);
    lireVues(p.id, false).then(function (n) { vues.textContent = n + ' lecteurs'; });
  }
}

// Boutons de partage (WhatsApp, Facebook, Telegram, copier, partage du téléphone)
function initPartage(p) {
  const lien = location.href;
  const texte = 'Prêche du vendredi: ' + p.titre;
  document.getElementById('p-whatsapp').href = 'https://wa.me/?text=' + encodeURIComponent(texte + ' ' + lien);
  document.getElementById('p-facebook').href = 'https://www.facebook.com/sharer/sharer.php?u=' + encodeURIComponent(lien);
  document.getElementById('p-telegram').href = 'https://t.me/share/url?url=' + encodeURIComponent(lien) + '&text=' + encodeURIComponent(texte);

  const copier = document.getElementById('p-copier');
  copier.addEventListener('click', async function () {
    try {
      await navigator.clipboard.writeText(lien);
      copier.textContent = 'Lien copié ✓';
    } catch (e) {
      window.prompt('Copie ce lien:', lien);
    }
  });

  if (navigator.share) {
    const natif = document.getElementById('p-natif');
    natif.hidden = false;
    natif.addEventListener('click', function () {
      navigator.share({ title: p.titre, text: texte, url: lien }).catch(function () {});
    });
  }
}

function afficherLike(bouton, aime) {
  bouton.setAttribute('aria-pressed', aime ? 'true' : 'false');
  bouton.querySelector('.coeur').textContent = aime ? '♥' : '♡';
  bouton.classList.toggle('aime', aime);
}

// Un like par visiteur (mémorisé dans son navigateur), qu'on peut retirer
function initLike(id, total) {
  const bouton = document.getElementById('like');
  if (!bouton) return;
  const compteur = document.getElementById('likes');
  const cle = 'like_' + id;
  let aime = false;
  try { aime = localStorage.getItem(cle) === '1'; } catch (e) {}
  compteur.textContent = total;
  afficherLike(bouton, aime);

  bouton.addEventListener('click', async function () {
    bouton.disabled = true;
    const nouveau = !aime;
    const data = await appelScript(id, '&like=' + (nouveau ? 1 : -1));
    if (typeof data.likes === 'number') {
      aime = nouveau;
      try { localStorage.setItem(cle, aime ? '1' : '0'); } catch (e) {}
      compteur.textContent = data.likes;
      afficherLike(bouton, aime);
    }
    bouton.disabled = false;
  });
}

async function chargerPreche() {
  const id = new URLSearchParams(location.search).get('id');
  const preches = await lireSheet();
  const p = preches.find(function (x) { return x.id === id; });
  if (!p) {
    document.getElementById('titre').textContent = 'Prêche introuvable';
    return;
  }
  document.title = p.titre;
  document.getElementById('titre').textContent = p.titre;
  document.getElementById('date').textContent = formaterDate(p.date);

  const cadre = document.getElementById('pdf');
  if (p.apercu) { cadre.src = p.apercu; } else { cadre.hidden = true; }
  if (p.lien) {
    const ouvrir = document.getElementById('ouvrir');
    ouvrir.href = p.lien;
    ouvrir.hidden = false;
  }

  initPartage(p);

  // Une seule vue par session (sessionStorage au lieu de localStorage)
  const cle = 'vu_' + id;
  let dejaVu = false;
  try { dejaVu = sessionStorage.getItem(cle) === '1'; } catch (e) {}
  const data = await appelScript(id, dejaVu ? '' : '&add=1');
  if (!dejaVu) { try { sessionStorage.setItem(cle, '1'); } catch (e) {} }

  console.log('Réponse Apps Script :', data);

  document.getElementById('vues').textContent = data.vues || 0;
  initLike(id, data.likes || 0);
}

// Remplacement propre du badge Netlify (sans casser le DOM)
document.addEventListener("DOMContentLoaded", function () {
  document.querySelectorAll('*').forEach(function (el) {
    el.childNodes.forEach(function (n) {
      if (n.nodeType === 3 && /Powered by Netlify/i.test(n.textContent)) {
        n.textContent = n.textContent.replace(/Powered by Netlify/gi, "Mosquée Bilal");
      }
    });
  });
});
