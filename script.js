let map;
let markers = [];
let coords = [];

const AUTOSAVE_KEY = 'geo_local_autosave';
const SETS_KEY = 'geo_local_sets';

function saveAutosave() {
  localStorage.setItem(AUTOSAVE_KEY, JSON.stringify(coords));
}

function loadAutosave() {
  const raw = localStorage.getItem(AUTOSAVE_KEY);
  if (!raw) return;
  try {
    const arr = JSON.parse(raw);
    if (Array.isArray(arr)) {
      addMarkersFromCoords(arr);
    }
  } catch (e) {
    console.error('Ошибка парсинга autosave', e);
  }
}

function saveSetByName(name) {
  if (!name) { alert('Введите имя набора'); return; }
  const raw = localStorage.getItem(SETS_KEY);
  let sets = raw ? JSON.parse(raw) : {};
  sets[name] = coords.slice();
  localStorage.setItem(SETS_KEY, JSON.stringify(sets));
  renderSavedSets();
}

function deleteSet(name) {
  const raw = localStorage.getItem(SETS_KEY);
  if (!raw) return;
  let sets = JSON.parse(raw);
  if (sets.hasOwnProperty(name)) {
    delete sets[name];
    localStorage.setItem(SETS_KEY, JSON.stringify(sets));
    renderSavedSets();
  }
}

function loadSet(name) {
  const raw = localStorage.getItem(SETS_KEY);
  if (!raw) return;
  let sets = JSON.parse(raw);
  if (!sets[name]) { alert('Набор не найден'); return; }
  clearMap();
  addMarkersFromCoords(sets[name]);
}

function renderSavedSets() {
  const container = document.getElementById('savedSets');
  container.innerHTML = '';
  const raw = localStorage.getItem(SETS_KEY);
  if (!raw) {
    container.innerHTML = '<em>Нет сохранённых наборов</em>';
    return;
  }
  const sets = JSON.parse(raw);
  const names = Object.keys(sets);
  if (names.length === 0) { container.innerHTML = '<em>Нет сохранённых наборов</em>'; return; }
  names.forEach(name => {
    const div = document.createElement('div');
    div.className = 'saved-item';
    div.innerHTML = `
      <strong>${escapeHtml(name)}</strong>
      &nbsp;
      <button data-action="load" data-name="${escapeHtml(name)}">Загрузить</button>
      <button data-action="delete" data-name="${escapeHtml(name)}">Удалить</button>
      <button data-action="zoom" data-name="${escapeHtml(name)}">Zoom</button>
    `;
    container.appendChild(div);
  });
  container.onclick = (e) => {
    const btn = e.target.closest('button');
    if (!btn) return;
    const action = btn.dataset.action;
    const name = btn.dataset.name;
    if (action === 'load') loadSet(name);
    if (action === 'delete') {
      if (confirm('Удалить набор «' + name + '»?')) deleteSet(name);
    }
    if (action === 'zoom') {
      zoomToSet(name);
    }
  };
}

function zoomToSet(name) {
  const raw = localStorage.getItem(SETS_KEY);
  if (!raw) return;
  const sets = JSON.parse(raw);
  if (!sets[name] || sets[name].length === 0) return;
  const arr = sets[name];
  const lats = arr.map(a => a[0]);
  const lons = arr.map(a => a[1]);
  const minLat = Math.min(...lats), maxLat = Math.max(...lats);
  const minLon = Math.min(...lons), maxLon = Math.max(...lons);
  const bounds = [[minLat, minLon], [maxLat, maxLon]];
  map.setBounds(bounds, { checkZoomRange: true });
}

function escapeHtml(s) {
  return String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
}

function addMarkerAt(coordsPair) {
  const placemark = new ymaps.Placemark(
    coordsPair,
    {
      hintContent: `Координаты: ${coordsPair[0].toFixed(6)}, ${coordsPair[1].toFixed(6)}`,
      balloonContent: `Широта: ${coordsPair[0].toFixed(6)}<br>Долгота: ${coordsPair[1].toFixed(6)}`
    },
    {
      draggable: true,
      iconLayout: 'default#image',
      iconImageHref: 'marker.png',
      iconImageSize: [40, 40],
      iconImageOffset: [-20, -40]
    }
  );

  map.geoObjects.add(placemark);
  markers.push(placemark);
  coords.push([coordsPair[0], coordsPair[1]]);
  saveAutosave();

  placemark.events.add('dragend', function () {
    const index = markers.indexOf(placemark);
    if (index >= 0) {
      const pos = placemark.geometry.getCoordinates();
      coords[index] = [pos[0], pos[1]];
      placemark.properties.set({
        hintContent: `Координаты: ${pos[0].toFixed(6)}, ${pos[1].toFixed(6)}`,
        balloonContent: `Широта: ${pos[0].toFixed(6)}<br>Долгота: ${pos[1].toFixed(6)}`
      });
      saveAutosave();
    }
  });

  placemark.events.add('dblclick', function () {
    const index = markers.indexOf(placemark);
    if (index >= 0) {
      map.geoObjects.remove(placemark);
      markers.splice(index, 1);
      coords.splice(index, 1);
      saveAutosave();
    }
  });
}


function addMarkersFromCoords(arr) {
  if (!Array.isArray(arr)) return;
  arr.forEach(c => {
    addMarkerAt([c[0], c[1]]);
  });
}

function clearMap() {
  markers.forEach(m => map.geoObjects.remove(m));
  markers = [];
  coords = [];
  saveAutosave();
}

function exportJSON() {
  const data = { autosave: coords, sets: JSON.parse(localStorage.getItem(SETS_KEY) || '{}') };
  const blob = new Blob([JSON.stringify(data, null, 2)], { type: 'application/json;charset=utf-8' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url; a.download = 'geo-local-export.json';
  document.body.appendChild(a); a.click(); a.remove();
  URL.revokeObjectURL(url);
}

function importJSONFile(file) {
  const reader = new FileReader();
  reader.onload = function (e) {
    try {
      const parsed = JSON.parse(e.target.result);
      if (parsed.autosave && Array.isArray(parsed.autosave)) {
        clearMap();
        addMarkersFromCoords(parsed.autosave);
      }
      if (parsed.sets && typeof parsed.sets === 'object') {
        localStorage.setItem(SETS_KEY, JSON.stringify(parsed.sets));
      }
      renderSavedSets();
      alert('Импорт завершён');
    } catch (err) {
      alert('Ошибка при импорте: ' + err);
    }
  };
  reader.readAsText(file);
}

ymaps.ready(init);

function init() {
  map = new ymaps.Map('map', {
    center: [55.76, 37.64],
    zoom: 9
  });

  if (navigator.geolocation) {
    navigator.geolocation.getCurrentPosition(
      function (pos) {
        const userCoords = [pos.coords.latitude, pos.coords.longitude];
        map.setCenter(userCoords, 15);
        addMarkerAt(userCoords);

        // выводим координаты под картой
        const geoEl = document.getElementById('geoCoords');
        if (geoEl) {
          geoEl.textContent =
            userCoords[0].toFixed(6) + ', ' + userCoords[1].toFixed(6);
        }
      },
      function (err) {
        console.warn("Геолокация недоступна:", err.message);
        const geoEl = document.getElementById('geoCoords');
        if (geoEl) {
          geoEl.textContent = "недоступна";
        }
      }
    );
  }

  map.events.add('click', function (e) {
    const coordsEvent = e.get('coords');
    addMarkerAt(coordsEvent);
  });

  document.getElementById('saveSet').onclick = () => {
    const name = document.getElementById('setName').value.trim();
    saveSetByName(name || prompt('Введите имя для набора маркеров:') || '');
  };
  document.getElementById('clearMap').onclick = () => {
    if (confirm('Очистить карту?')) clearMap();
  };
  document.getElementById('exportJSON').onclick = exportJSON;
  document.getElementById('importBtn').onclick = () => {
    document.getElementById('importFile').click();
  };
  document.getElementById('importFile').onchange = (e) => {
    const f = e.target.files && e.target.files[0];
    if (f) importJSONFile(f);
    e.target.value = '';
  };

  renderSavedSets();
  loadAutosave();
}
