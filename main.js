import './style.css';
import Map from 'ol/Map.js';
import View from 'ol/View.js';
import TileLayer from 'ol/layer/Tile.js';
import OSM from 'ol/source/OSM.js';
import XYZ from 'ol/source/XYZ.js';
import TileWMS from 'ol/source/TileWMS.js';
import Graticule from 'ol/layer/Graticule.js';
import ScaleLine from 'ol/control/ScaleLine.js';
import MousePosition from 'ol/control/MousePosition.js';
import { createStringXY } from 'ol/coordinate.js';
import Overlay from 'ol/Overlay.js';
import proj4 from 'proj4';
import { register } from 'ol/proj/proj4.js';

// Регистриране на използваните координатни системи.
proj4.defs('EPSG:7801', '+proj=lcc +lat_0=42.6678756833333 +lon_0=25.5 +lat_1=42 +lat_2=43.3333333333333 +x_0=500000 +y_0=4725824.3591 +ellps=GRS80 +towgs84=0,0,0,0,0,0,0 +units=m +no_defs +type=crs');
proj4.defs('EPSG:7800', '+proj=utm +zone=35 +ellps=GRS80 +towgs84=0,0,0,0,0,0,0 +units=m +no_defs +type=crs');
register(proj4);

const geoserver = 'https://geoserver.ssp-bg.com/geoserver/Cadastre';
const mapProjection = 'EPSG:3857';

const view = new View({ center: [2521504, 5286881], zoom: 13 });
const map = new Map({ target: 'map', view });

// Базови карти.
const osmMap = new TileLayer({ source: new OSM(), visible: true, title: 'OSM' });
const googleSat = new TileLayer({
  source: new XYZ({ url: 'https://www.google.cn/maps/vt?lyrs=s@189&gl=cn&x={x}&y={y}&z={z}' }),
  visible: false,
  title: 'googleSat'
});
map.addLayer(osmMap);
map.addLayer(googleSat);

// Потребителски WMS слоеве.
const Immovable = new TileLayer({
  source: new TileWMS({
    url: `${geoserver}/wms`,
    params: { VERSION: '1.1.0', tiled: true, LAYERS: 'Cadastre:immovable' },
    serverType: 'geoserver'
  }),
  visible: true,
  opacity: 1,
  title: 'Поземлени имоти'
});
const Buildings = new TileLayer({
  source: new TileWMS({
    url: `${geoserver}/wms`,
    params: { VERSION: '1.1.0', tiled: true, LAYERS: 'Cadastre:buildings' },
    serverType: 'geoserver'
  }),
  visible: true,
  opacity: 1,
  title: 'Сгради'
});
map.addLayer(Immovable);
map.addLayer(Buildings);

// Координатна мрежа и контроли.
map.addLayer(new Graticule({ showLabels: true }));
map.addControl(new ScaleLine({ bar: true, steps: 6, minWidth: 140 }));
const mouseCoordinates = new MousePosition({
  coordinateFormat: createStringXY(0),
  projection: 'EPSG:7801',
  target: document.getElementById('mouse-coordinates'),
  placeholder: 'Преместете курсора върху картата'
});
map.addControl(mouseCoordinates);
document.getElementById('Myprojection').addEventListener('change', (event) => {
  mouseCoordinates.setProjection(event.target.value);
});

// Управление на плаващите панели.
const toolButtons = [...document.querySelectorAll('.tool-button')];
const panels = [...document.querySelectorAll('.floating-panel')];
function closePanels() {
  panels.forEach(panel => { panel.hidden = true; });
  toolButtons.forEach(button => button.classList.remove('active'));
}
toolButtons.forEach(button => button.addEventListener('click', () => {
  const target = document.getElementById(button.dataset.panel);
  const shouldOpen = target.hidden;
  closePanels();
  if (shouldOpen) {
    target.hidden = false;
    button.classList.add('active');
    if (target.id === 'legend-panel') refreshLegend();
  }
}));
document.querySelectorAll('.panel-close').forEach(button => button.addEventListener('click', closePanels));

// Превключване на базова карта.
document.querySelectorAll('input[name="basemap"]').forEach(radio => {
  radio.addEventListener('change', event => {
    const useOsm = event.target.value === 'OSM';
    osmMap.setVisible(useOsm);
    googleSat.setVisible(!useOsm);
  });
});

// Включване/изключване и прозрачност на тематичните слоеве.
const layerSettings = [
  { layer: Immovable, toggle: 'immovable-toggle', slider: 'immovable-opacity', output: 'immovable-opacity-value' },
  { layer: Buildings, toggle: 'buildings-toggle', slider: 'buildings-opacity', output: 'buildings-opacity-value' }
];
layerSettings.forEach(({ layer, toggle, slider, output }) => {
  const checkbox = document.getElementById(toggle);
  const range = document.getElementById(slider);
  const value = document.getElementById(output);
  checkbox.addEventListener('change', () => layer.setVisible(checkbox.checked));
  range.addEventListener('input', () => {
    const percent = Number(range.value);
    layer.setOpacity(percent / 100);
    value.value = `${percent}%`;
    value.textContent = `${percent}%`;
  });
});

// Изтегляне на избрания слой като GeoJSON чрез WFS.
const downloadConfigs = {
  immovable: { typeName: 'Cadastre:immovable', filename: 'Immovable.geojson' },
  buildings: { typeName: 'Cadastre:buildings', filename: 'Buildings.geojson' }
};
document.getElementById('download-button').addEventListener('click', async () => {
  const config = downloadConfigs[document.getElementById('download-layer').value];
  const status = document.getElementById('download-status');
  const url = `${geoserver}/ows?service=WFS&version=1.0.0&request=GetFeature&typeName=${encodeURIComponent(config.typeName)}&outputFormat=${encodeURIComponent('application/json')}`;
  status.textContent = 'Подготовка на данните…';
  try {
    const response = await fetch(url);
    if (!response.ok) throw new Error(`HTTP ${response.status} – ${response.statusText}`);
    const blob = await response.blob();
    const objectUrl = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = objectUrl;
    link.download = config.filename;
    document.body.appendChild(link);
    link.click();
    link.remove();
    URL.revokeObjectURL(objectUrl);
    status.textContent = 'Изтеглянето е стартирано.';
  } catch (error) {
    console.error('Грешка при изтегляне:', error);
    status.textContent = `Грешка при изтегляне: ${error.message}. Провери WFS услугата и CORS настройките.`;
  }
});

// Легенда от GeoServer за включените слоеве.
const legendContent = document.getElementById('legend-content');
function refreshLegend() {
  legendContent.replaceChildren();
  const visibleLayers = [
    { layer: Immovable, name: 'Поземлени имоти', layerName: 'Cadastre:immovable' },
    { layer: Buildings, name: 'Сгради', layerName: 'Cadastre:buildings' }
  ].filter(item => item.layer.getVisible());
  if (!visibleLayers.length) {
    const message = document.createElement('p');
    message.className = 'panel-hint';
    message.textContent = 'Няма включени тематични слоеве.';
    legendContent.append(message);
    return;
  }
  visibleLayers.forEach(item => {
    const wrapper = document.createElement('div');
    wrapper.className = 'legend-item';
    const title = document.createElement('strong');
    title.textContent = item.name;
    const image = document.createElement('img');
    image.alt = `Легенда: ${item.name}`;
    image.src = `${geoserver}/wms?REQUEST=GetLegendGraphic&VERSION=1.0.0&FORMAT=image/png&LAYER=${encodeURIComponent(item.layerName)}`;
    wrapper.append(title, image);
    legendContent.append(wrapper);
  });
}

// Popup за идентифициране на обекти.
const popupElement = document.getElementById('feature-popup');
const popupOverlay = new Overlay({ element: popupElement, autoPan: { animation: { duration: 250 } }, positioning: 'bottom-right', offset: [-12, -12] });
map.addOverlay(popupOverlay);
const featureSelect = document.getElementById('feature-select');
const featureProperties = document.getElementById('feature-properties');
let foundFeatures = [];

document.getElementById('popup-close').addEventListener('click', () => {
  popupElement.hidden = true;
  popupOverlay.setPosition(undefined);
});

function renderFeatureProperties(feature) {
  featureProperties.replaceChildren();
  const properties = feature.properties || {};
  Object.entries(properties).forEach(([key, value]) => {
    if (key === 'geometry') return;
    const row = document.createElement('div');
    row.className = 'property-row';
    const keyElement = document.createElement('span');
    keyElement.className = 'property-key';
    keyElement.textContent = key;
    const valueElement = document.createElement('span');
    valueElement.className = 'property-value';
    valueElement.textContent = value === null || value === undefined ? '—' : String(value);
    row.append(keyElement, valueElement);
    featureProperties.append(row);
  });
}

featureSelect.addEventListener('change', () => {
  const selected = foundFeatures[Number(featureSelect.value)];
  if (selected) renderFeatureProperties(selected);
});

map.on('singleclick', async event => {
  popupElement.hidden = true;
  popupOverlay.setPosition(undefined);
  const resolution = map.getView().getResolution();
  const queryLayers = [
    { name: 'Поземлен имот', layer: Immovable },
    { name: 'Сграда', layer: Buildings }
  ].filter(item => item.layer.getVisible());

  try {
    const results = await Promise.all(queryLayers.map(async item => {
      const url = item.layer.getSource().getFeatureInfoUrl(
        event.coordinate,
        resolution,
        mapProjection,
        { INFO_FORMAT: 'application/json', FEATURE_COUNT: 20, QUERY_LAYERS: item.layer.getSource().getParams().LAYERS }
      );
      if (!url) return [];
      const response = await fetch(url);
      if (!response.ok) throw new Error(`GetFeatureInfo HTTP ${response.status}`);
      const data = await response.json();
      return (data.features || []).map((feature, index) => ({
        ...feature,
        _layerLabel: item.name,
        _displayLabel: `${item.name} ${index + 1}`
      }));
    }));

    foundFeatures = results.flat();
    if (!foundFeatures.length) return;

    featureSelect.replaceChildren();
    foundFeatures.forEach((feature, index) => {
      const option = document.createElement('option');
      option.value = String(index);
      const properties = feature.properties || {};
      const identifier = properties.cad_id ?? properties.id ?? properties.gid ?? properties.objectid ?? properties.name;
      option.textContent = identifier !== undefined && identifier !== null
        ? `${feature._layerLabel} – ${identifier}`
        : `${feature._layerLabel} – обект ${index + 1}`;
      featureSelect.append(option);
    });
    renderFeatureProperties(foundFeatures[0]);
    popupElement.hidden = false;
    popupOverlay.setPosition(event.coordinate);
  } catch (error) {
    console.error('Грешка при GetFeatureInfo:', error);
  }
});
