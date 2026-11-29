import assert from 'node:assert/strict';
import {createRequire} from 'node:module';
import test from 'node:test';
import {JSDOM} from 'jsdom';
import React, {act} from 'react';

const require = createRequire(import.meta.url);
require('tsx/cjs');
const Workflow = require('../src/components/StockCountWorkflow.tsx').default;

test('Operator Opname submits an explicit zero count and only supervisor can review it', async () => {
  const dom = new JSDOM('<div id="root"></div>', {url:'http://localhost'});
  const originals = new Map();
  for (const [key,value] of Object.entries({window:dom.window,document:dom.window.document,navigator:dom.window.navigator,IS_REACT_ACT_ENVIRONMENT:true})) {
    originals.set(key,Object.getOwnPropertyDescriptor(globalThis,key));
    Object.defineProperty(globalThis,key,{configurable:true,writable:true,value});
  }
  const {createRoot} = require('react-dom/client');
  const root = createRoot(document.querySelector('#root'));
  const user = {id:'operator',role:'Operator Opname',fullName:'Operator QA'};
  const stock = [{id:'qa-stock',skuId:'QA-17',skuName:'Barang QA',barcode:'8990000000017',qty:6,location:'RAK-QA01',expiredDate:'01/01/2090',warehouseId:'WH-CENTRAL',__wms_revision:3}];
  let stored = [];
  const calls = [];
  async function save(records, approve) {
    calls.push({records,approve});
    stored = records;
    return true;
  }
  const render = (actor = user) => act(() => root.render(React.createElement(Workflow,{user:actor,stock,audits:stored,save})));
  const button = label => [...document.querySelectorAll('button')].find(item=>item.textContent.trim()===label);
  function change(selector, value) {
    const field = document.querySelector(selector);
    assert.ok(field, selector);
    const prototype = field.tagName === 'SELECT' ? dom.window.HTMLSelectElement.prototype : dom.window.HTMLInputElement.prototype;
    Object.getOwnPropertyDescriptor(prototype,'value').set.call(field,value);
    field.dispatchEvent(new dom.window.Event(field.tagName === 'SELECT' ? 'change' : 'input',{bubbles:true}));
  }
  try {
    await render();
    await act(() => change('[aria-label="Kode rak"]','RAK-QA01'));
    await act(() => document.querySelector('form').dispatchEvent(new dom.window.Event('submit',{bubbles:true,cancelable:true})));
    await act(() => change('[aria-label="Barcode atau SKU"]','8990000000017'));
    await act(() => change('label:has(option[value="qa-stock"]) select','qa-stock'));
    assert.equal(button('Kirim hasil hitung').disabled,true);
    await act(() => change('input[type=number]','0'));
    await act(async () => {button('Kirim hasil hitung').click();});
    assert.equal(calls.length,1);
    assert.equal(calls[0].approve,false);
    assert.equal(stored[0].physicalQty,0);
    assert.equal(stored[0].systemQty,6);
    assert.equal(stored[0].stockCount.state,'PENDING');
    assert.equal(stored[0].stockCount.revision,3);
    await render();
    assert.match(document.body.textContent,/Menunggu review/);
    assert.equal(button('Setujui hasil'),undefined);
    assert.equal(button('Hitung ulang'),undefined);
    await render({id:'admin',role:'Administrator',fullName:'Supervisor QA'});
    assert.ok(button('Hitung ulang'));
    await act(async () => {button('Setujui hasil').click();});
    assert.equal(calls[1].approve,true);
  } finally {
    await act(() => root.unmount());
    dom.window.close();
    for (const [key,descriptor] of originals) {
      if (descriptor) Object.defineProperty(globalThis,key,descriptor);
      else delete globalThis[key];
    }
  }
});
