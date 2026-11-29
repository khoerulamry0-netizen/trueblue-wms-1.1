import { useState } from 'react';
import type { PhysicalAuditItem, StockItem, UserAccount } from '../types';
import { getBarcodeForSku, findSkuId } from '../data/barcodeMap';
import BarcodeScannerModal from './BarcodeScannerModal';

type Props = {
  stock: StockItem[];
  audits: PhysicalAuditItem[];
  user: UserAccount | null;
  save: (records: PhysicalAuditItem[], approve?: boolean) => Promise<boolean>;
};

export default function StockCountWorkflow({ stock, audits, user, save }: Props) {
  const [mode, setMode] = useState<'DCC' | 'OPNAME'>('DCC');
  const [rackInput, setRackInput] = useState('');
  const [rack, setRack] = useState('');
  const [warehouse, setWarehouse] = useState('WH-CENTRAL');
  const [barcode, setBarcode] = useState('');
  const [selectedId, setSelectedId] = useState('');
  const [counts, setCounts] = useState<Record<string, {qty: number; row: StockItem}>>({});
  const [scanner, setScanner] = useState<'rack' | 'product' | null>(null);
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState('');
  const [emptyChecked, setEmptyChecked] = useState(false);
  const [finding, setFinding] = useState('');
  const [scopeInput, setScopeInput] = useState('');
  const [completedRacks, setCompletedRacks] = useState<Record<string, PhysicalAuditItem[]>>({});
  const [sessionId, setSessionId] = useState(() => crypto.randomUUID());
  const warehouses = [...new Set(['WH-CENTRAL', ...stock.map(row => row.warehouseId || 'WH-CENTRAL')])];
  const rows = stock.filter(row => row.location.trim().toUpperCase() === rack && (row.warehouseId || 'WH-CENTRAL') === warehouse);
  const targetRacks = [...new Set(scopeInput.toUpperCase().split(/[,\n]/).map(value => value.trim()).filter(Boolean))];
  const hasStagedRacks = Object.keys(completedRacks).length > 0;
  const query = barcode.trim().toUpperCase();
  const matching = rows.filter(row => !query || findSkuId(query).toUpperCase() === row.skuId.toUpperCase() ||
    [row.barcode, row.skuId, getBarcodeForSku(row.skuId)].some(value => value?.toUpperCase() === query));
  const selected = matching.find(row => row.id === selectedId);
  const canReview = ['Admin', 'Administrator'].includes(user?.role || '');
  const sessions = new Map<string, PhysicalAuditItem[]>();
  for (const record of audits) {
    if (record.stockCount?.mode !== mode) continue;
    const id = record.stockCount.sessionId;
    const session = sessions.get(id);
    if (session) session.push(record);
    else sessions.set(id, [record]);
  }

  function openRack(value: string) {
    if (!value.trim()) return;
    if (mode === 'OPNAME' && targetRacks.length && !targetRacks.includes(value.trim().toUpperCase())) {
      setMessage('Rak ini di luar cakupan sesi opname.');
      return;
    }
    if ((Object.keys(counts).length || finding.trim()) && !window.confirm('Buang draf hitung yang belum dikirim?')) return;
    setRack(value.trim().toUpperCase());
    setCounts({});
    setBarcode('');
    setSelectedId('');
    setEmptyChecked(false);
    setFinding('');
    setMessage('');
  }

  async function persist(records: PhysicalAuditItem[], approve = false) {
    setBusy(true);
    try {
      return await save(records, approve);
    } finally {
      setBusy(false);
    }
  }

  async function submit() {
    const entries = Object.values(counts);
    if (mode === 'OPNAME' && rows.some(row => !counts[row.id])) {
      setMessage('Hitung semua baris SKU dan ED di rak ini sebelum mengirim.');
      return;
    }
    if (!entries.length && !finding.trim() && !(mode === 'OPNAME' && !rows.length && emptyChecked)) return;

    const timestamp = new Date().toISOString();
    const operator = user?.fullName || '';
    const records: PhysicalAuditItem[] = entries.map(({ qty, row }) => ({
      id: crypto.randomUUID(), timestamp, operator,
      skuId: row.skuId, skuName: row.skuName, location: row.location, expiredDate: row.expiredDate,
      systemQty: row.qty, physicalQty: qty, difference: qty - row.qty,
      status: qty === row.qty ? 'MATCH' : qty > row.qty ? 'PLUS' : 'MINUS',
      notes: mode === 'DCC' ? 'DCC Harian' : 'Opname per Lokasi',
      stockCount: { sessionId, mode, state: 'PENDING', stockId: row.id, warehouseId: warehouse, revision: row.__wms_revision ?? null },
    }));
    if (finding.trim() || !entries.length) records.push({
      id: crypto.randomUUID(), timestamp, operator, skuId: '', skuName: finding.trim() ? 'Temuan fisik' : 'Rak kosong', location: rack, expiredDate: '-',
      systemQty: 0, physicalQty: 0, difference: 0, status: 'MATCH', notes: finding.trim() || 'Rak diperiksa dan kosong',
      stockCount: {sessionId, mode, state:'PENDING', stockId:'', warehouseId:warehouse, revision:null},
    });
    const staged = {...completedRacks, [rack]: records};
    if (mode === 'OPNAME' && targetRacks.some(target => !staged[target])) {
      setCompletedRacks(staged);
      setCounts({});
      setRack('');
      setRackInput('');
      setEmptyChecked(false);
      setSelectedId('');
      setFinding('');
      setMessage('Rak tercatat di draf sesi. Lanjutkan ke rak berikutnya.');
      return;
    }
    if (await persist(mode === 'OPNAME' ? Object.values(staged).flat() : records)) {
      setCompletedRacks({});
      setSessionId(crypto.randomUUID());
      setCounts({});
      setEmptyChecked(false);
      setSelectedId('');
      setFinding('');
      setMessage('Hasil hitung terkirim untuk pemeriksaan supervisor.');
    }
  }

  return <section className="mx-auto grid max-w-6xl gap-5 p-3 sm:p-6">
    <h1 className="text-2xl font-bold">DCC &amp; Stock Opname</h1>
    <div className="flex flex-wrap gap-2" role="group" aria-label="Jenis penghitungan">
      {(['DCC', 'OPNAME'] as const).map(value => <button key={value} type="button" aria-pressed={mode === value}
        className="rounded-lg border px-4 py-2 aria-pressed:bg-teal-700 aria-pressed:text-white"
        disabled={busy || hasStagedRacks || Object.keys(counts).length > 0} onClick={() => setMode(value)}>
        {value === 'DCC' ? 'DCC Harian' : 'Opname per Lokasi'}
      </button>)}
    </div>
    <div className="grid gap-4 rounded-xl border p-4">
      <h2 className="text-lg font-semibold">1. Pilih atau scan rak</h2>
      {mode === 'OPNAME' && <div className="grid gap-2">
        <label className="grid gap-1">Cakupan sesi (opsional)
          <input className="rounded border p-2" value={scopeInput}
            placeholder="Contoh: RAK-B01, RAK-B02, RAK-B03"
            disabled={busy || hasStagedRacks || Boolean(rack)}
            onChange={event => setScopeInput(event.target.value)} />
        </label>
        {targetRacks.length > 0 && <p role="status">{Object.keys(completedRacks).length} dari {targetRacks.length} rak selesai</p>}
      </div>}
      <label>Gudang <select className="rounded border p-2" value={warehouse} disabled={busy || hasStagedRacks || Object.keys(counts).length > 0}
        onChange={event => { setWarehouse(event.target.value); setRack(''); setEmptyChecked(false); }}>
        {warehouses.map(id => <option key={id}>{id}</option>)}
      </select></label>
      <form className="flex flex-wrap gap-2" onSubmit={event => { event.preventDefault(); openRack(rackInput); }}>
        <input aria-label="Kode rak" className="min-w-0 flex-1 rounded border p-2" placeholder="Kode rak, mis. RAK-B02"
          value={rackInput} onChange={event => setRackInput(event.target.value)} />
        <button className="rounded border px-3" type="submit" disabled={busy}>Buka rak</button>
        <button className="rounded bg-teal-700 px-3 py-2 text-white" type="button" disabled={busy} onClick={() => setScanner('rack')}>Scan rak</button>
      </form>
      {rack && <>
        <h2 className="text-lg font-semibold">2. Scan barang di {rack}</h2>
        <div className="flex flex-wrap gap-2">
          <input aria-label="Barcode atau SKU" value={barcode} className="min-w-0 flex-1 rounded border p-2"
            onChange={event => { setBarcode(event.target.value); setSelectedId(''); }} placeholder="Barcode atau SKU" />
          <button className="rounded bg-teal-700 px-3 py-2 text-white" type="button" onClick={() => setScanner('product')}>Scan barcode</button>
        </div>
        {matching.length > 0 && <label>Barang dan ED
          <select className="block w-full rounded border p-2" value={selectedId} onChange={event => setSelectedId(event.target.value)}>
            <option value="">Pilih barang dan ED</option>
            {matching.map(row => <option key={row.id} value={row.id}>{row.skuId} · {row.skuName} · {row.expiredDate}{counts[row.id] ? ' ✓' : ''}</option>)}
          </select>
        </label>}
        {!matching.length && <p>{rows.length ? 'Barcode atau SKU tidak ditemukan di rak ini.' : 'Belum ada stok tercatat di rak ini.'}</p>}
        {selected && <label className="grid gap-1">3. Qty fisik (pcs)
          <input key={selected.id} type="number" inputMode="numeric" min={0} step={1} className="w-full rounded border p-3 text-xl"
            placeholder="Belum dihitung" value={counts[selected.id]?.qty ?? ''}
            onChange={event => {
              const value = event.target.value;
              setCounts(previous => {
                const next = {...previous};
                if (value === '') delete next[selected.id];
                else if (Number.isSafeInteger(Number(value)) && Number(value) >= 0) next[selected.id] = {
                  qty: Number(value), row: previous[selected.id]?.row ?? selected,
                };
                return next;
              });
            }} />
        </label>}
        {mode === 'OPNAME' && !rows.length && <label><input type="checkbox" checked={emptyChecked} onChange={event => setEmptyChecked(event.target.checked)} /> Rak sudah diperiksa dan kosong</label>}
        <label className="grid gap-1">Temuan fisik
          <textarea className="rounded border p-2" value={finding} maxLength={500}
            onChange={event => { setFinding(event.target.value); if (event.target.value.trim()) setEmptyChecked(false); }}
            placeholder="Catat SKU, ED, qty, dan kondisi barang yang belum tercatat atau salah rak" />
        </label>
        <p>{Object.keys(counts).length} dari {rows.length} baris dihitung</p>
        <button className="rounded bg-teal-700 px-4 py-3 font-semibold text-white disabled:opacity-50" disabled={busy || (!Object.keys(counts).length && !emptyChecked && !finding.trim())}
          onClick={() => void submit()}>Kirim hasil hitung</button>
      </>}
      {message && <p role="status">{message}</p>}
    </div>
    {(canReview || [...sessions.values()].some(records => records[0].operator === user?.fullName)) && <section className="grid gap-3">
      <h2 className="text-lg font-semibold">Review hasil hitung</h2>
      {!sessions.size && <p>Belum ada hasil hitung untuk mode ini.</p>}
      {[...sessions].filter(([, records]) => canReview || records[0].operator === user?.fullName).map(([id, records]) => <article key={id} className="grid gap-2 rounded-xl border p-4">
        <h3 className="font-semibold">{[...new Set(records.map(record => record.location))].join(', ')} · {records[0].operator} · {records[0].stockCount?.state === 'PENDING' ? 'Menunggu review' : records[0].stockCount?.state === 'RECOUNT' ? 'Hitung ulang' : 'Disetujui'}</h3>
        <div className="overflow-x-auto"><table className="w-full text-left">
          <thead><tr>{['Rak', 'SKU', 'ED', 'Sistem', 'Fisik', 'Selisih'].map(label => <th key={label} className="p-2">{label}</th>)}</tr></thead>
          <tbody>{records.map(record => <tr key={record.id} className="border-t">
            <td className="p-2">{record.location}</td><td className="p-2">{record.skuId || record.skuName}{!record.skuId && <small className="block">{record.notes}</small>}</td><td className="p-2">{record.expiredDate}</td>
            <td className="p-2">{record.systemQty}</td><td className="p-2">{record.physicalQty}</td><td className="p-2">{record.difference}</td>
          </tr>)}</tbody>
        </table></div>
        {canReview && records.every(record => record.stockCount?.state === 'PENDING') && <div className="flex flex-wrap gap-2">
          <button className="rounded border px-3 py-2" disabled={busy} onClick={() => void persist(records.map(record => ({
            ...record, stockCount: {...record.stockCount!, state:'RECOUNT'},
          })))}>Hitung ulang</button>
          <button className="rounded bg-teal-700 px-3 py-2 text-white" disabled={busy} onClick={() => void persist(records, true)}>Setujui hasil</button>
        </div>}
      </article>)}
    </section>}
    {scanner && <BarcodeScannerModal isOpen stock={stock} onClose={() => setScanner(null)}
      title={scanner === 'rack' ? 'Scan barcode rak' : 'Scan barcode produk'}
      onScanSuccess={value => {
        if (scanner === 'rack') { setRackInput(value); openRack(value); }
        else { setBarcode(value); setSelectedId(''); }
        setScanner(null);
      }} />}
  </section>;
}
