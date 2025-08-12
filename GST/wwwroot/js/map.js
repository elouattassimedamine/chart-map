// --- mapping nom -> code (12 régions) ---
const nameToCode = {
    "Tanger-Tétouan-Al Hoceïma": "01",
    "L'Oriental": "02",
    "Fès-Meknès": "03",
    "Rabat-Salé-Kénitra": "04",
    "Béni Mellal-Khénifra": "05",
    "Casablanca-Settat": "06",
    "Marrakech-Safi": "07",
    "Drâa-Tafilalet": "08",
    "Souss-Massa": "09",
    "Guelmim-Oued Noun": "10",
    "Laâyoune-Sakia El Hamra": "11",
    "Dakhla-Oued Ed-Dahab": "12"
};

function featureCode(p) {
    // Essaie plusieurs champs possibles, puis retombe sur le nom
    return p.code || p.CODE || p.code_reg || p.Code_Region
        || nameToCode[p.name] || nameToCode[p.shapeName]
        || (p.shapeISO && p.shapeISO.startsWith("MA-")
            ? p.shapeISO.split("-")[1].padStart(2, "0") : null);
}


window.mapInterop = (function () {
    let map, geoLayer, valueMap = {}, colorScale = [], legend, lastLevel = 'Region';
    let baseLayers = {};
    let activeBase = null;
    let labelsLayer = null;
    let currentIndicator = "Population";
    let currentUnit = ""; // ex: "%", "hab", etc.

    function initMap(divId) {
        if (map) return;
        console.log("[map] initMap called, version=2");

        map = L.map(divId, { minZoom: 4, maxZoom: 18, zoomControl: true });
        map.setView([31.8, -6.0], 5);

        // Déclare plusieurs fonds
        baseLayers = {
            "Clair (OSM)": L.tileLayer('https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png', {
                attribution: '© OpenStreetMap'
            }),
            "Sombre (Carto)": L.tileLayer('https://cartodb-basemaps-a.global.ssl.fastly.net/dark_all/{z}/{x}/{y}{r}.png', {
                attribution: '&copy; OpenStreetMap &copy; Carto',
                subdomains: 'abcd',
                maxZoom: 19
            }),
            "Satellite (Esri)": L.tileLayer('https://server.arcgisonline.com/ArcGIS/rest/services/World_Imagery/MapServer/tile/{z}/{y}/{x}', {
                attribution: 'Tiles © Esri',
                maxZoom: 18
            })
        };

        // Style par défaut
        activeBase = baseLayers["Clair (OSM)"].addTo(map);

        // Control pour basculer
        L.control.layers({
            "Clair (OSM)": baseLayers["Clair (OSM)"],
            "Sombre (Carto)": baseLayers["Sombre (Carto)"],
            "Satellite (Esri)": baseLayers["Satellite (Esri)"]
        }, null, { position: 'topright' }).addTo(map);
    }

// Permet de changer de style à la volée depuis Blazor
    function setBaseLayer(name) {
        if (!map || !baseLayers[name]) return;
        if (activeBase) map.removeLayer(activeBase);
        activeBase = baseLayers[name].addTo(map);
        activeBase.bringToBack();
    }
    function featureLabel(p) {
        return p.name || p.shapeName || p.CODE || p.code || "N/A";
    }

    function renderLabels() {
        if (!map || !geoLayer) return;

        // Nettoie l'ancien calque de labels
        if (labelsLayer) {
            labelsLayer.remove();
            labelsLayer = null;
        }
        labelsLayer = L.layerGroup().addTo(map);

        const zoom = map.getZoom();
        // taille de police un peu plus grande quand on zoome
        const fontSize = Math.max(10, Math.min(16, 9 + (zoom - 5) * 1.3));

        geoLayer.eachLayer(layer => {
            if (!layer.getBounds) return; // sécurité
            const p = layer.feature?.properties || {};
            const code = featureCode ? featureCode(p) : (p.code || p.CODE);
            const value = valueMap[code];

            const center = layer.getBounds().getCenter();
            const label = featureLabel(p);
            const valueTxt = (value == null || isNaN(value)) ? "N/A"
                : (Math.round(value).toLocaleString() + (currentUnit ? ` ${currentUnit}` : ""));
            const html = `<div style="font-size:${fontSize}px">
                    ${label}<br><span style="font-weight:600">${currentIndicator}: ${valueTxt}</span>
                  </div>`;

            const icon = L.divIcon({ className: "region-label", html, iconSize: null });
            L.marker(center, { icon }).addTo(labelsLayer);
        });
    }

    async function loadChoropleth(geoJsonUrl, values, indicator, unit) {
        if (indicator) currentIndicator = indicator;
        if (unit != null) currentUnit = unit;

        valueMap = {};
        let min = Number.POSITIVE_INFINITY, max = Number.NEGATIVE_INFINITY;

        values.forEach(row => {
            const code = row.geoCode || row.GeoCode || row.code;
            const val  = row.value   ?? row.Value;
            valueMap[code] = val;
            if (typeof val === 'number') { min = Math.min(min, val); max = Math.max(max, val); }
        });
        if (min === Number.POSITIVE_INFINITY) { min = 0; max = 1; }
        makeColorScale(min, max);

        const resp = await fetch(geoJsonUrl);
        const gj = await resp.json();

        if (geoLayer) geoLayer.remove();
        geoLayer = L.geoJSON(gj, { style: styleFeature, onEachFeature }).addTo(map);
        map.fitBounds(geoLayer.getBounds());

        renderLegend(min, max);
        renderLabels(); // <— AJOUT : créer les étiquettes

        // Recalcule les tailles quand on zoome/dézoome
        map.off('zoomend', renderLabels).on('zoomend', renderLabels);
    }


    function makeColorScale(min, max, steps = 6) {
        colorScale = [];
        const step = (max - min) / steps;
        for (let i = 0; i <= steps; i++) colorScale.push(min + i * step);
    }

    function getColor(v) {
        if (v == null || isNaN(v)) return '#d9d9d9';
        for (let i = 1; i < colorScale.length; i++) {
            if (v <= colorScale[i]) return `hsl(220,60%,${62 - i * 7}%)`;
        }
        return 'hsl(220,60%,20%)';
    }

    function styleFeature(feature) {
        const p = feature.properties;
        const code = featureCode(p);
        const v = valueMap[code];
        return {
            fillColor: getColor(v),
            weight: 1,
            opacity: 1,
            color: '#fff',
            fillOpacity: 0.85
        };
    }

    function onEachFeature(feature, layer) {
        const p = feature.properties;
        const code = (typeof featureCode === 'function') ? featureCode(p) : (p.code || p.CODE);
        const v = valueMap[code];

        const label = p.name || p.shapeName || code || 'N/A';
        const valueTxt = (v == null || isNaN(v)) ? "N/A" : Math.round(v).toLocaleString();

        // Tooltip permanent au centre du polygone
        layer.bindTooltip(
            `${label}<br><b>${currentIndicator || 'Population'}: ${valueTxt}</b>`,
            {
                permanent: true,
                direction: 'center',
                className: 'region-label',
                sticky: false,
                opacity: 1
            }
        );

        // (optionnel) survol + clic comme avant
        layer.on({
            mouseover: (e) => e.target.setStyle({ weight: 2, color: '#333' }),
            mouseout:  (e) => geoLayer.resetStyle(e.target),
            click: () => {
                const detail = { code, value: v ?? null, props: p };
                window.dispatchEvent(new CustomEvent('map:featureClick', { detail }));
            }
        });
    }



    async function loadChoropleth(geoJsonUrl, values) {
        valueMap = {};
        let min = Number.POSITIVE_INFINITY, max = Number.NEGATIVE_INFINITY;

        values.forEach(row => {
            const code = row.geoCode || row.GeoCode || row.code;
            const val = row.value ?? row.Value;
            valueMap[code] = val;
            if (typeof val === 'number') { min = Math.min(min, val); max = Math.max(max, val); }
        });
        if (min === Number.POSITIVE_INFINITY) { min = 0; max = 1; }
        makeColorScale(min, max);

        const resp = await fetch(geoJsonUrl);
        const gj = await resp.json();

        if (geoLayer) geoLayer.remove();
        geoLayer = L.geoJSON(gj, { style: styleFeature, onEachFeature }).addTo(map);
        map.fitBounds(geoLayer.getBounds());
        renderLegend(min, max);
    }

    function renderLegend(min, max) {
        if (legend) legend.remove();
        legend = L.control({ position: 'bottomright' });
        legend.onAdd = function () {
            const div = L.DomUtil.create('div', 'legend');
            div.style.background = 'white';
            div.style.padding = '8px 10px';
            div.style.borderRadius = '10px';
            div.style.boxShadow = '0 2px 10px rgba(0,0,0,.1)';
            div.innerHTML = `<div style="font-weight:600;margin-bottom:6px">Population — ${lastLevel}</div>`;
            for (let i = 1; i < colorScale.length; i++) {
                const from = Math.round(colorScale[i - 1]).toLocaleString();
                const to = Math.round(colorScale[i]).toLocaleString();
                div.innerHTML +=
                    `<div style="display:flex;align-items:center;gap:8px;margin:3px 0">
             <span style="display:inline-block;width:18px;height:12px;background:${getColor(colorScale[i])}"></span>
             <span>${from} – ${to}</span>
           </div>`;
            }
            return div;
        };
        legend.addTo(map);
    }

    return { initMap, loadChoropleth };
})();
