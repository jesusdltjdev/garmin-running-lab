import test from "node:test";
import assert from "node:assert/strict";
import { resolveTileLayerConfig } from "../src/lib/map-tile-provider.ts";

// Mock minimal browser environment for Leaflet
global.window = {
  addEventListener: () => {},
  removeEventListener: () => {},
  requestAnimationFrame: () => {},
  screen: {},
  navigator: globalThis.navigator || { userAgent: "node" }
};
global.document = {
  createElement: () => ({ getContext: () => ({}) }),
  documentElement: { style: {} }
};

const L = (await import("leaflet")).default;

test("1. PREVENCIÓN DEL WATERMARK: El modo oscuro por defecto NUNCA usa Carto sin API key", () => {
  const config = resolveTileLayerConfig("dark", { cartoApiKey: null });

  // No debe apuntar al CDN de Carto sin clave (origen de la marca "API KEY REQUIRED")
  assert.ok(
    !config.url.includes("basemaps.cartocdn.com"),
    "La capa por defecto no debe solicitar teselas anónimas a basemaps.cartocdn.com"
  );
  assert.equal(config.id, "dark");
  assert.equal(config.provider, "osm-dark");
  assert.ok(config.url.includes("tile.openstreetmap.org"));
  assert.equal(
    config.options.className,
    "osm-dark-tiles",
    "Debe incluir la clase CSS osm-dark-tiles para la inversión cromática del modo oscuro"
  );
  assert.equal(config.options.maxZoom, 19);
});

test("2. AUTENTICACIÓN CARTO: Con API key válida genera URL autenticada (?key=...)", () => {
  const apiKey = "carto_pk_test_abcdef123456";
  const config = resolveTileLayerConfig("dark", { cartoApiKey: apiKey });

  assert.equal(config.id, "dark");
  assert.equal(config.provider, "carto-dark");
  assert.ok(config.url.includes("basemaps.cartocdn.com/dark_all"));
  assert.ok(config.url.includes(`?key=${apiKey}`));
  assert.equal(config.options.maxZoom, 20);
  assert.equal(config.options.subdomains, "abcd");
});

test("3. SEGURIDAD ANTE CLAVES VACÍAS: Claves con espacios o vacías se descartan", () => {
  const configEmpty = resolveTileLayerConfig("dark", { cartoApiKey: "" });
  const configWhitespace = resolveTileLayerConfig("dark", { cartoApiKey: "   " });

  assert.equal(configEmpty.provider, "osm-dark");
  assert.ok(!configEmpty.url.includes("basemaps.cartocdn.com"));

  assert.equal(configWhitespace.provider, "osm-dark");
  assert.ok(!configWhitespace.url.includes("basemaps.cartocdn.com"));
});

test("4. ALTERNATIVA ESRI DARK: Soporta Esri World Dark Gray sin API key", () => {
  const config = resolveTileLayerConfig("dark", { preferEsriDark: true, cartoApiKey: null });

  assert.equal(config.id, "dark");
  assert.equal(config.provider, "esri-dark");
  assert.ok(config.url.includes("World_Dark_Gray_Base"));
  assert.equal(config.options.maxNativeZoom, 16);
  assert.equal(config.options.maxZoom, 19);
});

test("5. INTEGRIDAD CAPAS AUXILIARES: Satélite y Relieve mantienen sus proveedores oficiales", () => {
  const sat = resolveTileLayerConfig("satellite");
  assert.equal(sat.id, "satellite");
  assert.equal(sat.provider, "esri-satellite");
  assert.ok(sat.url.includes("World_Imagery"));
  assert.equal(sat.options.maxZoom, 19);

  const topo = resolveTileLayerConfig("topo");
  assert.equal(topo.id, "topo");
  assert.equal(topo.provider, "opentopomap");
  assert.ok(topo.url.includes("tile.opentopomap.org"));
  assert.equal(topo.options.maxZoom, 17);
});

test("6. COMPATIBILIDAD LEAFLET: L.tileLayer instancia todas las configuraciones sin lanzar errores", () => {
  const styles = [
    resolveTileLayerConfig("dark"),
    resolveTileLayerConfig("dark", { preferEsriDark: true }),
    resolveTileLayerConfig("dark", { cartoApiKey: "test-token" }),
    resolveTileLayerConfig("satellite"),
    resolveTileLayerConfig("topo")
  ];

  for (const cfg of styles) {
    const layer = L.tileLayer(cfg.url, cfg.options);
    assert.ok(layer, `TileLayer instanciado exitosamente para ${cfg.provider}`);
    assert.equal(typeof layer.getAttribution, "function");
    assert.ok(layer.getAttribution().length > 0, "Debe tener atribución legal no vacía");
  }
});
