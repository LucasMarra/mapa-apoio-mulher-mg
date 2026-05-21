const state = {
  query: "",
  category: "todos",
  city: "todas",
  userPosition: null,
  selectedId: null,
};

const elements = {
  search: document.querySelector("#searchInput"),
  city: document.querySelector("#citySelect"),
  locationButton: document.querySelector("#locationButton"),
  locationStatus: document.querySelector("#locationStatus"),
  resultCount: document.querySelector("#resultCount"),
  results: document.querySelector("#resultados"),
  selectedSummary: document.querySelector("#selectedSummary"),
  chips: [...document.querySelectorAll(".filter-chip")],
};

let map;
let markerLayer;
let userLocationMarker;
const markers = new Map();

const normalize = (value) =>
  String(value || "")
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase();

const escapeHtml = (value) =>
  String(value || "")
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#039;");

const cleanPhone = (phone) => phone.replace(/[^\d+]/g, "");

const formatDistance = (km) => {
  if (km == null) return "";
  if (km < 1) return `${Math.round(km * 1000)} m`;
  if (km < 10) return `${km.toFixed(1).replace(".", ",")} km`;
  return `${Math.round(km)} km`;
};

const getDistanceKm = (a, b) => {
  const radius = 6371;
  const toRad = (value) => (value * Math.PI) / 180;
  const dLat = toRad(b.lat - a.lat);
  const dLng = toRad(b.lng - a.lng);
  const lat1 = toRad(a.lat);
  const lat2 = toRad(b.lat);
  const h =
    Math.sin(dLat / 2) ** 2 +
    Math.cos(lat1) * Math.cos(lat2) * Math.sin(dLng / 2) ** 2;
  return 2 * radius * Math.asin(Math.sqrt(h));
};

const getGeolocationBlockReason = async () => {
  if (!window.isSecureContext) {
    return "A localização exige HTTPS ou localhost. Escolha uma cidade no filtro.";
  }

  if (!navigator.geolocation) {
    return "Seu navegador não oferece geolocalização. Escolha uma cidade no filtro.";
  }

  if (!navigator.permissions?.query) {
    return "";
  }

  try {
    const permission = await navigator.permissions.query({ name: "geolocation" });
    if (permission.state === "denied") {
      return "Localização bloqueada no navegador. Libere a permissão ou escolha uma cidade.";
    }
  } catch {
    return "";
  }

  return "";
};

const getSearchText = (point) =>
  normalize(
    [
      point.name,
      point.category,
      categoryLabels[point.category],
      point.city,
      point.neighborhood,
      point.address,
      point.summary,
      point.services.join(" "),
    ].join(" ")
  );

const getFilteredPoints = () => {
  const query = normalize(state.query);
  const filtered = supportPoints.filter((point) => {
    const matchesQuery = !query || getSearchText(point).includes(query);
    const matchesCategory =
      state.category === "todos" || point.category === state.category;
    const matchesCity = state.city === "todas" || point.city === state.city;
    return matchesQuery && matchesCategory && matchesCity;
  });

  return filtered
    .map((point) => ({
      ...point,
      distance:
        state.userPosition &&
        getDistanceKm(state.userPosition, { lat: point.lat, lng: point.lng }),
    }))
    .sort((a, b) => {
      if (state.userPosition) {
        return a.distance - b.distance;
      }
      return a.city.localeCompare(b.city, "pt-BR") || a.name.localeCompare(b.name, "pt-BR");
    });
};

const getDirectionsUrl = (point) => {
  const destination = encodeURIComponent(`${point.address}, ${point.city}, MG`);
  const origin = state.userPosition
    ? `&origin=${state.userPosition.lat},${state.userPosition.lng}`
    : "";
  return `https://www.google.com/maps/dir/?api=1${origin}&destination=${destination}`;
};

const getPointUrl = (point) => point.directUrl || getDirectionsUrl(point);

const getMarkerIcon = (point) => {
  const color = categoryColors[point.category] || "#0f766e";
  return L.divIcon({
    className: "point-marker",
    html: `<span style="background:${color}"></span>`,
    iconSize: [28, 28],
    iconAnchor: [14, 14],
    popupAnchor: [0, -12],
  });
};

const initCities = () => {
  const cities = [...new Set(supportPoints.map((point) => point.city))]
    .filter((city) => city !== "Minas Gerais")
    .sort((a, b) => a.localeCompare(b, "pt-BR"));

  cities.forEach((city) => {
    const option = document.createElement("option");
    option.value = city;
    option.textContent = city;
    elements.city.append(option);
  });
};

const initMap = () => {
  if (!window.L) {
    document.querySelector("#map").innerHTML =
      '<div class="map-fallback">Nao foi possivel carregar o mapa. A lista continua disponivel.</div>';
    return;
  }

  map = L.map("map", {
    zoomControl: false,
    scrollWheelZoom: true,
  }).setView([-18.5122, -44.555], 6);

  L.control.zoom({ position: "bottomright" }).addTo(map);

  L.tileLayer("https://tile.openstreetmap.org/{z}/{x}/{y}.png", {
    maxZoom: 18,
    attribution: "&copy; OpenStreetMap",
  }).addTo(map);

  markerLayer = L.layerGroup().addTo(map);
};

const renderMarkers = (points) => {
  if (!map || !markerLayer) return;

  map.invalidateSize({ animate: false });
  markerLayer.clearLayers();
  markers.clear();

  points.forEach((point) => {
    const marker = L.marker([point.lat, point.lng], {
      icon: getMarkerIcon(point),
      title: point.name,
    });

    const pointUrl = getPointUrl(point);
    const pointLabel = point.directUrl ? "Acessar serviço" : "Google Maps";

    marker.bindPopup(`
      <strong>${escapeHtml(point.name)}</strong>
      <span>${escapeHtml(point.city)} - ${escapeHtml(categoryLabels[point.category])}</span>
      <a href="${pointUrl}" target="_blank" rel="noreferrer">${pointLabel}</a>
    `);

    marker.on("click", () => selectPoint(point.id, true));
    marker.addTo(markerLayer);
    markers.set(point.id, marker);
  });

  if (points.length > 1) {
    const bounds = L.latLngBounds(points.map((point) => [point.lat, point.lng]));
    map.fitBounds(bounds.pad(0.16), { animate: false, maxZoom: 11 });
  } else if (points.length === 1) {
    map.setView([points[0].lat, points[0].lng], 14, { animate: false });
  }
};

const renderCard = (point) => {
  const phoneLinks = point.phones.length
    ? point.phones
        .map(
          (phone) =>
            `<a href="tel:${cleanPhone(phone)}" class="inline-link">${escapeHtml(phone)}</a>`
        )
        .join(" ")
    : '<span class="muted">Consultar fonte oficial</span>';

  const distance = point.distance != null ? `<span>${formatDistance(point.distance)}</span>` : "";
  const selectedClass = state.selectedId === point.id ? " is-selected" : "";
  const primaryUrl = getPointUrl(point);
  const primaryLabel = point.directUrl ? "Acessar serviço" : "Google Maps";

  return `
    <article class="result-card${selectedClass}" data-id="${escapeHtml(point.id)}">
      <button class="card-main" type="button" data-select="${escapeHtml(point.id)}">
        <span class="card-topline">
          <span class="category-dot" style="background:${categoryColors[point.category]}"></span>
          <span>${escapeHtml(categoryLabels[point.category])}</span>
          ${distance}
        </span>
        <strong>${escapeHtml(point.name)}</strong>
        <span class="card-summary">${escapeHtml(point.summary)}</span>
      </button>
      <div class="card-primary-actions">
        <a class="route-link" href="${primaryUrl}" target="_blank" rel="noreferrer">
          ${primaryLabel}
        </a>
        <a href="${point.sourceUrl}" target="_blank" rel="noreferrer">Fonte</a>
      </div>
      <dl class="card-details">
        <div>
          <dt>Cidade</dt>
          <dd>${escapeHtml(point.city)} · ${escapeHtml(point.neighborhood)}</dd>
        </div>
        <div>
          <dt>Endereço</dt>
          <dd>
            ${escapeHtml(point.address)}
            ${point.approximateLocation ? '<span class="location-note">Marcador aproximado por cidade</span>' : ""}
          </dd>
        </div>
        <div>
          <dt>Telefone</dt>
          <dd>${phoneLinks}</dd>
        </div>
        <div>
          <dt>Horário</dt>
          <dd>${escapeHtml(point.hours)}</dd>
        </div>
      </dl>
      <div class="service-tags">
        ${point.services.map((service) => `<span>${escapeHtml(service)}</span>`).join("")}
      </div>
    </article>
  `;
};

const renderResults = (points) => {
  const suffix = points.length === 1 ? "ponto" : "pontos";
  elements.resultCount.textContent = `${points.length} ${suffix}`;

  if (!points.length) {
    elements.results.innerHTML = `
      <div class="empty-state">
        <strong>Nenhum ponto encontrado</strong>
        <span>Tente outra cidade, bairro ou tipo de serviço.</span>
      </div>
    `;
    elements.selectedSummary.textContent = "Sem pontos para o filtro atual.";
    return;
  }

  elements.results.innerHTML = points.map(renderCard).join("");
};

const selectPoint = (id, fromMap = false) => {
  const point = supportPoints.find((item) => item.id === id);
  if (!point) return;

  state.selectedId = id;

  document
    .querySelectorAll(".result-card")
    .forEach((card) => card.classList.toggle("is-selected", card.dataset.id === id));

  elements.selectedSummary.textContent = `${point.name} · ${point.city}`;

  if (map && markers.has(id)) {
    const marker = markers.get(id);
    map.setView([point.lat, point.lng], Math.max(map.getZoom(), 12), { animate: true });
    marker.openPopup();
  }

  if (fromMap) {
    const card = document.querySelector(`[data-id="${CSS.escape(id)}"]`);
    if (card) {
      elements.results.scrollTo({
        top: card.offsetTop - elements.results.offsetTop - 12,
        behavior: "smooth",
      });
    }
  }
};

const update = () => {
  const points = getFilteredPoints();

  if (state.selectedId && !points.some((point) => point.id === state.selectedId)) {
    state.selectedId = null;
  }

  renderResults(points);
  renderMarkers(points);

  if (!state.selectedId && points[0]) {
    elements.selectedSummary.textContent = `${points[0].name} · ${points[0].city}`;
  }
};

const bindEvents = () => {
  elements.search.addEventListener("input", (event) => {
    state.query = event.target.value;
    update();
  });

  elements.city.addEventListener("change", (event) => {
    state.city = event.target.value;
    update();
  });

  elements.chips.forEach((chip) => {
    chip.addEventListener("click", () => {
      state.category = chip.dataset.category;
      elements.chips.forEach((item) => {
        item.classList.toggle("is-active", item.dataset.category === state.category);
      });
      update();
    });
  });

  elements.results.addEventListener("click", (event) => {
    const selectButton = event.target.closest("[data-select]");
    if (!selectButton) return;
    selectPoint(selectButton.dataset.select);
  });

  elements.locationButton.addEventListener("click", () => {
    elements.locationButton.disabled = true;

    getGeolocationBlockReason().then((blockReason) => {
      if (blockReason) {
        elements.locationStatus.textContent = blockReason;
        elements.locationButton.disabled = false;
        return;
      }

      elements.locationStatus.textContent = "Aguardando permissão do navegador...";

      navigator.geolocation.getCurrentPosition(
        (position) => {
          state.userPosition = {
            lat: position.coords.latitude,
            lng: position.coords.longitude,
          };
          elements.locationStatus.textContent = "Lista ordenada pela distância.";
          elements.locationButton.disabled = false;
          if (map) {
            if (userLocationMarker) {
              userLocationMarker.remove();
            }
            userLocationMarker = L.circleMarker([state.userPosition.lat, state.userPosition.lng], {
              radius: 7,
              color: "#0f172a",
              fillColor: "#fbbf24",
              fillOpacity: 1,
              weight: 3,
            })
              .bindPopup("Sua localização aproximada")
              .addTo(map);
          }
          update();
        },
        (error) => {
          const messages = {
            1: "Localização negada. Libere a permissão do site ou escolha uma cidade.",
            2: "Não consegui determinar sua posição. Tente novamente ou escolha uma cidade.",
            3: "A busca demorou demais. Tente novamente ou escolha uma cidade.",
          };
          elements.locationStatus.textContent =
            messages[error.code] || "Não foi possível obter sua localização.";
          elements.locationButton.disabled = false;
        },
        { enableHighAccuracy: false, timeout: 15000, maximumAge: 300000 }
      );
    });
  });
};

document.addEventListener("DOMContentLoaded", () => {
  initCities();
  initMap();
  bindEvents();
  update();

  window.addEventListener("load", () => {
    if (!map) return;
    map.invalidateSize({ animate: false });
    renderMarkers(getFilteredPoints());
  });
});
