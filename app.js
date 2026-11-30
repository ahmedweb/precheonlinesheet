var API_URL = "https://script.google.com/macros/s/AKfycbw3DIST9fFh9UX6QmkGCSXOei5b53KbIAyIaAP4vJngIlG7Zo4bDtMbQP7J-L3ljiOF1g/exec";const API_URL = "COLLEZ_VOTRE_URL_APPS_SCRIPT_ICI";

var homeView = document.getElementById("home-view");
var detailView = document.getElementById("detail-view");
var prechesList = document.getElementById("preches-list");
var loader = document.getElementById("loader");
var emptyState = document.getElementById("empty-state");
var backBtn = document.getElementById("back-btn");
var searchInput = document.getElementById("search-input");
var yearFilter = document.getElementById("year-filter");

var allPreches = [];

function parseDate(dateStr) {
  if (!dateStr) return null;
  var d = new Date(dateStr);
  return isNaN(d.getTime()) ? null : d;
}

function formatDate(dateStr) {
  var d = parseDate(dateStr);
  if (!d) return String(dateStr);
  return d.toLocaleDateString("fr-FR", {
    day: "numeric",
    month: "long",
    year: "numeric"
  });
}

function getYear(dateStr) {
  var d = parseDate(dateStr);
  if (d) return String(d.getFullYear());
  var match = String(dateStr).match(/\b(19|20)\d{2}\b/);
  return match ? match[0] : "";
}

function formatPdfUrl(url) {
  if (!url) return "";
  var cleanUrl = String(url).trim();
  if (cleanUrl.includes("drive.google.com")) {
    return cleanUrl
      .replace(/\/view.*$/, "/preview")
      .replace(/\/edit.*$/, "/preview");
  }
  return cleanUrl;
}

function setUrlPreche(rowNumber) {
  var url = new URL(window.location.href);
  if (rowNumber) {
    url.searchParams.set("preche", rowNumber);
  } else {
    url.searchParams.delete("preche");
  }
  window.history.pushState({}, "", url.toString());
}

function getPrecheRowFromUrl() {
  var params = new URLSearchParams(window.location.search);
  var row = parseInt(params.get("preche"), 10);
  return isNaN(row) ? null : row;
}

function populateYearFilter() {
  var yearsSet = new Set();
  allPreches.forEach(function (p) {
    var y = getYear(p.date);
    if (y) yearsSet.add(y);
  });

  var sortedYears = Array.from(yearsSet).sort(function (a, b) {
    return b - a;
  });
  yearFilter.innerHTML = '<option value="all">Toutes les années</option>';

  sortedYears.forEach(function (year) {
    var option = document.createElement("option");
    option.value = year;
    option.textContent = "Année " + year;
    yearFilter.appendChild(option);
  });
}

async function fetchPreches() {
  try {
    var response = await fetch(API_URL);
    allPreches = await response.json();

    allPreches.reverse();

    loader.classList.add("hidden");
    populateYearFilter();
    renderList();

    var targetRow = getPrecheRowFromUrl();
    if (targetRow) {
      var foundPreche = allPreches.find(function (p) {
        return p.row === targetRow;
      });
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
  var query = searchInput.value.toLowerCase().trim();
  var selectedYear = yearFilter.value;

  var filtered = allPreches.filter(function (preche) {
    var titre = String(preche.titre || "").toLowerCase();
    var dateBrute = String(preche.date || "").toLowerCase();
    var dateFormatee = formatDate(preche.date).toLowerCase();
    var year = getYear(preche.date);

    var matchesSearch =
      !query ||
      titre.includes(query) ||
      dateBrute.includes(query) ||
      dateFormatee.includes(query);

    var matchesYear = selectedYear === "all" || year === selectedYear;

    return matchesSearch && matchesYear;
  });

  prechesList.innerHTML = "";

  if (filtered.length === 0) {
    emptyState.classList.remove("hidden");
    return;
  }

  emptyState.classList.add("hidden");

  filtered.forEach(function (preche) {
    var card = document.createElement("div");
    card.className = "card";
    card.innerHTML =
      "<h3>" +
      preche.titre +
      "</h3>" +
      '<div class="card-footer">' +
      "<span>📅 " +
      formatDate(preche.date) +
      "</span>" +
      "<span>👁️ " +
      preche.vues +
      " lecteurs</span>" +
      "</div>";
    card.addEventListener("click", function () {
      openPreche(preche, { updateUrl: true });
    });
    prechesList.appendChild(card);
  });
}

async function openPreche(preche, options) {
  if (!options) options = { updateUrl: true };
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
    var res = await fetch(API_URL + "?action=increment&row=" + preche.row);
    var data = await res.json();
    if (data.success) {
      preche.vues = data.views;
      document.getElementById("detail-vues").textContent = data.views;
    }
  } catch (error) {
    console.error("Erreur lors de la mise à jour des vues :", error);
  }
}

function goHome(options) {
  if (!options) options = { updateUrl: true };
  if (options.updateUrl) {
    setUrlPreche(null);
  }
  document.getElementById("pdf-viewer").src = "";
  detailView.classList.add("hidden");
  homeView.classList.remove("hidden");
  renderList();
}

window.addEventListener("popstate", function () {
  var row = getPrecheRowFromUrl();
  if (row) {
    var found = allPreches.find(function (p) {
      return p.row === row;
    });
    if (found) {
      openPreche(found, { updateUrl: false });
      return;
    }
  }
  goHome({ updateUrl: false });
});

searchInput.addEventListener("input", renderList);
yearFilter.addEventListener("change", renderList);
backBtn.addEventListener("click", function () {
  goHome({ updateUrl: true });
});

fetchPreches();
