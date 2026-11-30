const API_URL = "https://script.google.com/macros/s/AKfycbw3DIST9fFh9UX6QmkGCSXOei5b53KbIAyIaAP4vJngIlG7Zo4bDtMbQP7J-L3ljiOF1g/exec";const API_URL = "COLLEZ_VOTRE_URL_APPS_SCRIPT_ICI";

const homeView = document.getElementById("home-view");
const detailView = document.getElementById("detail-view");
const prechesList = document.getElementById("preches-list");
const loader = document.getElementById("loader");
const emptyState = document.getElementById("empty-state");
const backBtn = document.getElementById("back-btn");
const searchInput = document.getElementById("search-input");
const yearFilter = document.getElementById("year-filter");

let allPreches = [];

function parseDate(dateStr) {
  if (!dateStr) return null;
  const d = new Date(dateStr);
  return isNaN(d.getTime()) ? null : d;
}

function formatDate(dateStr) {
  const d = parseDate(dateStr);
  if (!d) return String(dateStr);
  return d.toLocaleDateString("fr-FR", {
    day: "numeric",
    month: "long",
    year: "numeric"
  });
}

function getYear(dateStr) {
  const d = parseDate(dateStr);
  if (d) return String(d.getFullYear());
  const match = String(dateStr).match(/\b(19|20)\d{2}\b/);
  return match ? match[0] : "";
}

function formatPdfUrl(url) {
  if (!url) return "";
  const cleanUrl = String(url).trim();
  if (cleanUrl.includes("drive.google.com")) {
    return cleanUrl
      .replace(/\/view.*$/, "/preview")
      .replace(/\/edit.*$/, "/preview");
  }
  return cleanUrl;
}

// Met à jour l'URL dans la barre d'adresse sans recharger la page
function setUrlPreche(rowNumber) {
  const url = new URL(window.location.href);
  if (rowNumber) {
    url.searchParams.set("preche", rowNumber);
  } else {
    url.searchParams.delete("preche");
  }
  window.history.pushState({}, "", url.toString());
}

// Lit le numéro de prêche éventuellement présent dans l'URL
function getPrecheRowFromUrl() {
  const params = new URLSearchParams(window.location.search);
  const row = parseInt(params.get("preche"), 10);
  return isNaN(row) ? null : row;
}

function populateYearFilter() {
  const yearsSet = new Set();
  allPreches.forEach((p) => {
    const y = getYear(p.date);
    if (y) yearsSet.add(y);
  });

  const sortedYears = Array.from(yearsSet).sort((a, b) => b - a);
  yearFilter.innerHTML = '<option value="all">Toutes les années</option>';

  sortedYears.forEach((year) => {
    const option = document.createElement("option");
    option.value = year;
    option.textContent = `Année ${year}`;
    yearFilter.appendChild(option);
  });
}

async function fetchPreches() {
  try {
    const response = await fetch(API_URL);
    allPreches = await response.json();

    // Plus récents en premier
    allPreches.reverse();

    loader.classList.add("hidden");
    populateYearFilter();
    renderList();

    // Si l'utilisateur a ouvert un lien direct vers un prêche (?preche=...)
    const targetRow = getPrecheRowFromUrl();
    if (targetRow) {
      const foundPreche = allPreches.find((p) => p.row === targetRow);
      if (foundPreche) {
        openPreche(foundPreche, { updateUrl: false });
      }
    }
  } catch (error) {
    loader.textContent = "Impossible de charger les prêches. Vérifiez votre lien Apps Script.";
    console.error(error);
  }
}

function renderList() {
  const query = searchInput.value.toLowerCase().trim();
  const selectedYear = yearFilter.value;

  const filtered = allPreches.filter((preche) => {
    const titre = String(preche.titre || "").toLowerCase();
    const dateBrute = String(preche.date || "").toLowerCase();
    const dateFormatee = formatDate(preche.date).toLowerCase();
    const year = getYear(preche.date);

    const matchesSearch =
      !query ||
      titre.includes(query) ||
      dateBrute.includes(query) ||
      dateFormatee.includes(query);

    const matchesYear = selectedYear === "all" || year === selectedYear;

    return matchesSearch && matchesYear;
  });

  prechesList.innerHTML = "";

  if (filtered.length === 0) {
    emptyState.classList.remove("hidden");
    return;
  }

  emptyState.classList.add("hidden");

  filtered.forEach((preche) => {
    const card = document.createElement("div");
    card.className = "card";
    card.innerHTML = `
      <h3>${preche.titre}</h3>
      <div class="card-footer">
        <span>📅 ${formatDate(preche.date)}</span>
        <span>👁️ ${preche.vues} lecteurs</span>
      </div>
    `;
    card.addEventListener("click", () => openPreche(preche, { updateUrl: true }));
    prechesList.appendChild(card);
  });
}

async function openPreche(preche, options = { updateUrl: true }) {
  if (options.updateUrl) {
    setUrlPreche(preche.row);
  }

  preche.vues += 1;

  document.getElementById("detail-titre").textContent = preche.titre;
  document.getElementById("detail-vues").textContent = preche.vues;
  document.getElementById("detail-date").textContent = formatDate(preche.date);
  document.getElementById("pdf-viewer").src = formatPdfUrl(preche.lien);

  homeView.classList.add("hidden");
  detailView.classList.remove("hidden");
  window.scrollTo(0, 0);

  try {
    const res = await fetch(`${API_URL}?action=increment&row=${preche.row}`);
    const data = await res.json();
    if (data.success) {
      preche.vues = data.views;
      document.getElementById("detail-vues").textContent = data.views;
    }
  } catch (error) {
    console.error("Erreur lors de la mise à jour des vues :", error);
  }
}

function goHome(options = { updateUrl: true }) {
  if (options.updateUrl) {
    setUrlPreche(null);
  }
  document.getElementById("pdf-viewer").src = "";
  detailView.classList.add("hidden");
  homeView.classList.remove("hidden");
  renderList();
}

// Gère aussi le bouton "Précédent / Suivant" du navigateur
window.addEventListener("popstate", () => {
  const row = getPrecheRowFromUrl();
  if (row) {
    const found = allPreches.find((p) => p.row === row);
    if (found) {
      openPreche(found, { updateUrl: false });
      return;
    }
  }
  goHome({ updateUrl: false });
});

searchInput.addEventListener("input", renderList);
yearFilter.addEventListener("change", renderList);
backBtn.addEventListener("click", () => goHome({ updateUrl: true }));

fetchPreches();
