import assert from 'node:assert/strict';
import test from 'node:test';
import { createRequire } from 'node:module';
import path from 'node:path';
import { pathToFileURL } from 'node:url';

const ROOT = path.resolve(path.dirname(new URL(import.meta.url).pathname.replace(/^\/([A-Za-z]:)/, '$1')), '..');
const requireFromRoot = createRequire(path.join(ROOT, 'package.json'));
const { createServer: createViteServer } = await import(pathToFileURL(requireFromRoot.resolve('vite')).href);
const { JSDOM } = requireFromRoot('jsdom');

test('ProductCatalog deletes the selected SKU only after confirmation', async () => {
  const dom = new JSDOM('<!doctype html><html><body><div id="root"></div></body></html>', {
    url: 'http://127.0.0.1:5184/',
  });

  const savedGlobals = new Map();
  const setGlobal = (key, value) => {
    savedGlobals.set(key, Object.getOwnPropertyDescriptor(globalThis, key));
    Object.defineProperty(globalThis, key, { configurable: true, writable: true, value });
  };
  for (const key of ['window', 'document', 'navigator', 'localStorage', 'HTMLElement', 'HTMLInputElement', 'Event', 'Node', 'NodeFilter', 'MutationObserver']) {
    setGlobal(key, dom.window[key]);
  }
  setGlobal('IS_REACT_ACT_ENVIRONMENT', true);

  process.env.DISABLE_HMR = 'true';
  const server = await createViteServer({
    root: ROOT,
    configFile: false,
    appType: 'custom',
    esbuild: { jsx: 'automatic' },
    optimizeDeps: { noDiscovery: true },
    resolve: { dedupe: ['react', 'react-dom'] },
    plugins: [
      {
        name: 'virtual-catalog-delete-ui-entry',
        enforce: 'pre',
        resolveId(id, importer) {
          if (id === 'virtual:catalog-delete-ui-entry') return '\0virtual:catalog-delete-ui-entry';
          if (id === '../supabase' && importer?.includes('ProductCatalog.tsx')) {
            return '\0virtual:mock-supabase-catalog';
          }
        },
        load(id) {
          if (id === '\0virtual:mock-supabase-catalog') {
            return `export const getActiveBranch = () => 'CENTER';`;
          }
          if (id === '\0virtual:catalog-delete-ui-entry') {
            return `
              import React, { act } from 'react';
              import { createRoot } from 'react-dom/client';
              import { LanguageProvider } from './src/i18n/LanguageContext.tsx';
              import ProductCatalog from './src/components/ProductCatalog.tsx';
              export { React, act, createRoot, LanguageProvider, ProductCatalog };
            `;
          }
        },
      },
    ],
    server: { middlewareMode: true, hmr: false },
    logLevel: 'silent',
  });

  try {
    const mod = await server.ssrLoadModule('virtual:catalog-delete-ui-entry');
    const React = mod.React.default || mod.React;
    const act = mod.act || React.act;
    const { createRoot, LanguageProvider, ProductCatalog } = mod;

    let catalogState = [
      { id: 'SKU-A', skuId: 'SKU-A', skuName: 'Produk A', brand: 'TB', barcode: '111', qtyCtnSize: 24, qtyInnerSize: 6 },
      { id: 'SKU-B', skuId: 'SKU-B', skuName: 'Produk B', brand: 'TB', barcode: '222', qtyCtnSize: 24, qtyInnerSize: 6 },
      { id: 'SKU-C', skuId: 'SKU-C', skuName: 'Produk C', brand: 'TB', barcode: '333', qtyCtnSize: 24, qtyInnerSize: 6 },
      { id: 'SKU-D', skuId: 'SKU-D', skuName: 'Produk D', brand: 'TB', barcode: '444', qtyCtnSize: 24, qtyInnerSize: 6 },
    ];
    let approved = false;
    setGlobal('confirm', message => {
      assert.match(message, /SKU-A/);
      return approved;
    });

    const container = dom.window.document.getElementById('root');
    const root = createRoot(container);
    const flush = async (fn) => {
      await act(async () => {
        if (fn) await fn();
        await new Promise((res) => setTimeout(res, 20));
      });
    };

    const renderCatalog = async () => {
      await flush(() => {
        root.render(
          React.createElement(
            LanguageProvider,
            null,
            React.createElement(ProductCatalog, {
              catalog: catalogState,
              stock: [],
              userRole: 'Administrator',
              onAddCatalogItem: async () => true,
              onUpdateCatalogItem: async () => true,
              onDeleteCatalogItem: async (skuId) => {
                catalogState = catalogState.filter((c) => c.skuId !== skuId);
                return true;
              },
              onBatchImportCatalog: async () => ({ success: true, catalogSavedCount: 0, stockSyncedCount: 0 }),
              onSyncStockToCatalog: async () => ({ addedCount: 0, updatedCatalogCount: 0, syncedStockCount: 0 }),
            })
          )
        );
      });
    };

    await renderCatalog();

    const button = container.querySelector('button[title="Hapus Item"]');
    assert.ok(button);
    await flush(() => button.click());
    assert.equal(catalogState.length, 4);
    approved = true;
    await flush(() => button.click());
    assert.deepEqual(catalogState.map(item => item.skuId), ['SKU-B', 'SKU-C', 'SKU-D']);

    await flush(() => root.unmount());
  } finally {
    await server.close();
    dom.window.close();
    for (const [key, desc] of savedGlobals.entries()) {
      if (desc) Object.defineProperty(globalThis, key, desc);
      else delete globalThis[key];
    }
  }
});
