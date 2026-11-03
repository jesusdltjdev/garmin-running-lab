import test from "node:test";
import assert from "node:assert/strict";
import {
  isValidLatLng,
  resolveSafeHoverCoord,
  sanitizeCoordinates,
  filterStreamGpsPoints
} from "../src/lib/geo-utils.ts";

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

test("1. RECREACIÓN DEL BUG: Leaflet lanza excepción fatal con coordenadas undefined", () => {
  assert.throws(
    () => {
      L.circleMarker([undefined, undefined]);
    },
    {
      name: "Error",
      message: /Invalid LatLng object: \(undefined, undefined\)/
    },
    "L.circleMarker([undefined, undefined]) reproduce exactamente el fallo de Leaflet"
  );

  const marker = L.circleMarker([37.15, -3.60]);
  assert.throws(
    () => {
      marker.setLatLng([undefined, undefined]);
    },
    {
      name: "Error",
      message: /Invalid LatLng object: \(undefined, undefined\)/
    },
    "marker.setLatLng([undefined, undefined]) reproduce exactamente el fallo al arrastrar sliders"
  );
});

test("2. RECREACIÓN DEL BUG: Código legacy fallaba al arrastrar hasta el final (índices flotantes / desbordamiento)", () => {
  const channels = {
    lat: [37.10, 37.11, 37.12, 37.13, 37.14],
    lon: [-3.60, -3.61, -3.62, -3.63, -3.64]
  };

  // ECharts emite valores con decimales cuando el cursor se desliza rápido o al final del slider
  const fractionalHover = 4.8;
  const legacyPass = (fractionalHover !== null && fractionalHover >= 0 && fractionalHover < channels.lat.length);
  assert.equal(legacyPass, true, "El código anterior dejaba pasar 4.8 porque 4.8 < 5");

  const legacyLat = channels.lat[fractionalHover];
  const legacyLon = channels.lon[fractionalHover];
  assert.equal(legacyLat, undefined, "channels.lat[4.8] es undefined porque no es entero");
  assert.equal(legacyLon, undefined, "channels.lon[4.8] es undefined");

  const legacyCheck = (legacyLat === null || legacyLon === null);
  assert.equal(legacyCheck, false, "undefined === null evaluaba false, dejando pasar undefined a Leaflet");
});

test("3. CORRECCIÓN UNITARIA: isValidLatLng rechaza estrictamente cualquier coordenada no válida", () => {
  assert.equal(isValidLatLng(undefined, undefined), false);
  assert.equal(isValidLatLng(null, null), false);
  assert.equal(isValidLatLng(NaN, NaN), false);
  assert.equal(isValidLatLng("37.15", "-3.60"), false);
  assert.equal(isValidLatLng(120.0, -3.60), false); // Latitud fuera de [-90, 90]
  assert.equal(isValidLatLng(37.15, -200.0), false); // Longitud fuera de [-180, 180]

  assert.equal(isValidLatLng(37.122068, -3.631289), true);
  assert.equal(isValidLatLng(0, 0), true);
});

test("4. CORRECCIÓN UNITARIA: resolveSafeHoverCoord resuelve flotantes y desbordamientos en el borde final", () => {
  const channels = {
    lat: [37.10, 37.11, 37.12, 37.13, 37.14],
    lon: [-3.60, -3.61, -3.62, -3.63, -3.64]
  };

  // Arrastre al final con índice flotante (ej. 4.7)
  const coordEndFloat = resolveSafeHoverCoord(channels, 4.7);
  assert.ok(coordEndFloat !== null, "Debe resolver un punto válido");
  assert.deepEqual(coordEndFloat, [37.14, -3.64], "Debe clampear al último índice entero válido (4)");

  // Desbordamiento por arrastrar slider más allá del borde (ej. 5.3 o 100)
  const coordOvershoot = resolveSafeHoverCoord(channels, 5.3);
  assert.deepEqual(coordOvershoot, [37.14, -3.64], "Debe clampear con seguridad al extremo sin devolver undefined");

  // Índices negativos o no válidos
  assert.equal(resolveSafeHoverCoord(channels, null), null);
  assert.equal(resolveSafeHoverCoord(channels, undefined), null);
  assert.equal(resolveSafeHoverCoord(channels, NaN), null);
});

test("5. CORRECCIÓN UNITARIA: Recuperación cuando el punto final del reloj no tiene GPS (null/undefined)", () => {
  const channels = {
    lat: [37.10, 37.11, 37.12, null, null],
    lon: [-3.60, -3.61, -3.62, null, null]
  };

  // Si el usuario arrastra al final exacto (muestra 4), donde el reloj pausó el sensor
  const coordGpsOff = resolveSafeHoverCoord(channels, 4);
  assert.ok(coordGpsOff !== null, "Debe recuperar la coordenada GPS válida más cercana");
  assert.deepEqual(coordGpsOff, [37.12, -3.62], "Debe tomar la muestra 2 como punto de anclaje más próximo");
});

test("6. INTEGRACIÓN CON LEAFLET: El marcador NUNCA falla ni lanza excepción con las coordenadas saneadas", () => {
  const marker = L.circleMarker([37.15, -3.60]);

  const testCases = [
    4.999,
    5.0,
    1312,
    -1.5,
    99.8,
    null,
    undefined,
    NaN
  ];

  const channels = {
    lat: [37.10, 37.11, 37.12, 37.13, 37.14],
    lon: [-3.60, -3.61, -3.62, -3.63, -3.64]
  };

  for (const tc of testCases) {
    const safeCoord = resolveSafeHoverCoord(channels, tc);
    if (safeCoord) {
      assert.doesNotThrow(() => {
        marker.setLatLng(safeCoord);
      }, `marker.setLatLng no debe fallar para valor de hover: ${tc}`);
    }
  }
});

test("7. SANEAMIENTO DE LISTAS: sanitizeCoordinates y filterStreamGpsPoints limpian huecos satelitales", () => {
  const dirtyCoords = [
    [37.15, -3.60],
    [undefined, undefined],
    [null, null],
    [37.16, -3.61],
    [NaN, 0],
    [37.17, -3.62]
  ];

  const clean = sanitizeCoordinates(dirtyCoords);
  assert.equal(clean.length, 3);
  assert.deepEqual(clean, [
    [37.15, -3.60],
    [37.16, -3.61],
    [37.17, -3.62]
  ]);

  const channels = {
    lat: [37.10, undefined, 37.12, null, 37.14],
    lon: [-3.60, undefined, -3.62, null, -3.64]
  };
  const pts = filterStreamGpsPoints(channels);
  assert.equal(pts.length, 3);
  assert.deepEqual(pts.map(p => p.index), [0, 2, 4]);
});
