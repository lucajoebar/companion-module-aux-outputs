import { WebSocketServer } from 'ws'
import { encode, decode } from '@msgpack/msgpack'
import { ObsLink } from '../dist/obs.js'
import {
  parseState, parseFeatures, allToggleTarget, targetOf, findAux, stateText, sourceLabel, auxChoices, sourceChoices,
  snapshotChoices, BASE_FEATURES,
} from '../dist/types.js'
import { BuildPresets } from '../dist/presets.js'
import { UpdateActions } from '../dist/actions.js'
import { UpdateFeedbacks } from '../dist/feedbacks.js'

let failures = 0
const ok = (cond, msg) => { console.log((cond ? 'PASS ' : 'FAIL ') + msg); if (!cond) failures++ }
const sleep = (ms) => new Promise((r) => setTimeout(r, ms))

// ---- stato finto del plugin 0.8 (stessa forma di FillState) ----
const mk = (n, extra = {}) => ({ aux: n, screen: `MON${n}|S${n}`, monitor: `MON${n}`, resolution: '1920x1080', name: `AUX ${n}`,
  source: '', sourceKind: 'black', scale: 'fit', onAir: false, wantsOn: false, monitorPresent: true,
  identify: false, locked: false, virtual: false, label: `AUX ${n}`, ndi: false, omt: false, streamName: `AUX ${n}`, netResolution: 'canvas', netWidth: 1920, netHeight: 1080, ...extra })
const plugin = { auxes: [mk(1), mk(2, { name: 'Palco' }), mk(3)], scenes: [{ name: 'Scena 1' }, { name: 'Scena 2' }],
  sources: [{ name: 'Camera 1' }], snapshots: [], lastSnapshot: '', ndiAvailable: false, omtAvailable: true }
const savedSnapshots = new Map() // nome -> stato delle uscite

const FEATURES_08 = ['outputs', 'sources', 'onair', 'scale', 'alloff', 'identify', 'lock', 'snapshots', 'hotkeys', 'ndi', 'omt', 'netresolution']
const pick = (a) => ({ source: a.source, sourceKind: a.sourceKind, scale: a.scale, onAir: a.onAir })
const same = (a, b) => a.source === b.source && a.sourceKind === b.sourceKind && a.scale === b.scale && a.onAir === b.onAir
function snapshotList() {
  return [...savedSnapshots.entries()].map(([name, outs], i) => ({
    name, index: i + 1, active: plugin.auxes.every((a) => !outs[a.aux] || same(pick(a), outs[a.aux])),
  }))
}
// Il plugin 0.7.0 non conosce identify/locked/snapshots
function stateFor(m) {
  const full = { ...plugin, snapshots: snapshotList() }
  if (m !== 'v07') return full
  return { auxes: plugin.auxes.map(({ identify, locked, ...rest }) => rest), scenes: plugin.scenes, sources: plugin.sources }
}

// Come si presenta il plugin dentro obs-websocket:
//  'ok'        plugin 0.8 (vendor registrato, API 1, elenco funzioni)
//  'v07'       plugin 0.7.0: stesse richieste di base, GetInfo senza elenco funzioni
//  'novendor'  plugin assente o compilato senza controllo remoto: nessun vendor registrato
//  'oldplugin' plugin vecchio: vendor registrato ma con altri nomi di richiesta
//  'api2'      plugin con un'API remota piu nuova di quella supportata dal modulo
let mode = 'ok'
const BASE_REQ = ['GetInfo', 'GetState', 'SetSource', 'SetOnAir', 'SetScaleMode', 'AllOff']
const REQUESTS = { ok: [...BASE_REQ, 'SetIdentify', 'SetLock', 'SaveSnapshot', 'RecallSnapshot', 'DeleteSnapshot', 'RenameSnapshot', 'SetNetwork', 'SetNetworkResolution'],
  v07: BASE_REQ, oldplugin: ['GetAuxOutputs', 'SetAuxOutputSource', 'SetAuxOutputScale', 'SetAuxOutputState'] }
const identifiedSubs = []
const wss = new WebSocketServer({ port: 4466, handleProtocols: (p) => (p.has('obswebsocket.msgpack') ? 'obswebsocket.msgpack' : false) })
let clients = new Set()
const emit = () => { for (const c of clients) if ((c.subs & 512) !== 0) c.send(encode({ op: 5, d: { eventType: 'VendorEvent', eventIntent: 512,
  eventData: { vendorName: 'obs-aux-outputs', eventType: 'AuxStateChanged', eventData: stateFor(mode) } } })) }
const seen = []
wss.on('connection', (ws) => {
  clients.add(ws); ws.on('close', () => clients.delete(ws))
  ws.send(encode({ op: 0, d: { obsWebSocketVersion: '5.5.0', rpcVersion: 1 } }))
  ws.on('message', (raw) => {
    const m = decode(raw)
    if (m.op === 1) {
      // obs-websocket: senza eventSubscriptions vale 'All', che include i Vendors (512)
      ws.subs = m.d.eventSubscriptions ?? 0x7ff; identifiedSubs.push(ws.subs)
      return ws.send(encode({ op: 2, d: { negotiatedRpcVersion: 1 } }))
    }
    if (m.op !== 6) return
    const { requestType, requestId, requestData } = m.d
    const reply = (result, code, responseData, comment) => ws.send(encode({ op: 7, d: { requestType, requestId,
      requestStatus: { result, code, comment }, responseData } }))
    if (requestType !== 'CallVendorRequest') return reply(false, 204, undefined, 'unknown')
    const { requestType: rt, requestData: rd } = requestData
    // messaggi identici a quelli di obs-websocket (RequestHandler_General.cpp)
    if (mode === 'novendor') return reply(false, 600, undefined, 'No vendor was found by that name.')
    const known = REQUESTS[mode] ?? REQUESTS.ok
    if (!known.includes(rt)) return reply(false, 600, undefined, 'No request was found by that name.')
    seen.push([rt, rd])
    const inner = (body) => reply(true, 100, { vendorName: 'obs-aux-outputs', requestType: rt, responseData: body })
    const done = () => { inner({ success: true }); setTimeout(emit, 30) }
    const find = () => plugin.auxes.find((a) => a.aux === rd.aux)
    const locked = (a) => { if (a.locked) { inner({ success: false, error: 'Output locked' }); return true } return false }
    if (rt === 'GetInfo') {
      if (mode === 'v07') return inner({ success: true, pluginVersion: '0.7.0', apiVersion: 1 })
      return inner({ success: true, pluginVersion: '1.0.0', apiVersion: mode === 'api2' ? 2 : 1, features: FEATURES_08.map((name) => ({ name })) })
    }
    if (rt === 'GetState') return inner({ success: true, ...stateFor(mode) })
    if (rt === 'SetSource') {
      const a = find(); if (!a) return inner({ success: false, error: 'Aux not found' }); if (locked(a)) return
      a.source = rd.source.startsWith('@') ? (rd.source === '@black' ? '' : rd.source) : rd.source
      a.sourceKind = rd.source === '@black' ? 'black' : rd.source === '@program' ? 'program' : rd.source === '@preview' ? 'preview' : 'scene'
      return done()
    }
    if (rt === 'SetOnAir') {
      const a = find(); if (!a) return inner({ success: false, error: 'Aux not found' }); if (locked(a)) return
      a.onAir = rd.onAir === undefined ? !a.onAir : rd.onAir; a.wantsOn = a.onAir
      return done()
    }
    if (rt === 'SetIdentify') {
      const a = find(); if (!a) return inner({ success: false, error: 'Aux not found' })
      const want = rd.on === undefined ? !a.identify : rd.on
      if (want && a.locked) return inner({ success: false, error: 'Output locked' })
      a.identify = want; return done()
    }
    if (rt === 'SetLock') {
      const a = find(); if (!a) return inner({ success: false, error: 'Aux not found' })
      a.locked = rd.locked === undefined ? !a.locked : rd.locked; if (a.locked) a.identify = false
      return done()
    }
    if (rt === 'SetNetwork') {
      const a = find(); if (!a) return inner({ success: false, error: 'Aux not found' }); if (locked(a)) return
      const p = rd.protocol; if (p !== 'ndi' && p !== 'omt') return inner({ success: false, error: 'Unknown protocol: ' + p })
      const want = rd.on === undefined ? !a[p] : rd.on
      if (want && !plugin[p + 'Available']) return inner({ success: false, error: p === 'ndi' ? 'NDI runtime not installed' : 'OMT libraries not available' })
      a[p] = want; return done()
    }
    if (rt === 'SetNetworkResolution') {
      const a = find(); if (!a) return inner({ success: false, error: 'Aux not found' }); if (locked(a)) return
      const v = String(rd.resolution || '').toLowerCase(); const m = /^(\d{2,5})\s*[x*]\s*(\d{2,5})$/.exec(v)
      if (v === 'canvas') { a.netResolution = 'canvas'; a.netWidth = 1920; a.netHeight = 1080 }
      else if (m) { a.netResolution = `${m[1]}x${m[2]}`; a.netWidth = +m[1]; a.netHeight = +m[2] }
      else return inner({ success: false, error: 'Invalid resolution: ' + rd.resolution })
      return done()
    }
    if (rt === 'SaveSnapshot') {
      if (!rd.name) return inner({ success: false, error: 'Missing snapshot name' })
      savedSnapshots.set(rd.name, Object.fromEntries(plugin.auxes.map((a) => [a.aux, pick(a)])))
      plugin.lastSnapshot = rd.name; return done()
    }
    if (rt === 'RecallSnapshot') {
      const outs = savedSnapshots.get(rd.name); if (!outs) return inner({ success: false, error: 'Snapshot not found: ' + rd.name })
      for (const a of plugin.auxes) if (outs[a.aux] && !a.locked) Object.assign(a, outs[a.aux], { wantsOn: outs[a.aux].onAir })
      plugin.lastSnapshot = rd.name; return done()
    }
    if (rt === 'DeleteSnapshot') {
      if (!savedSnapshots.delete(rd.name)) return inner({ success: false, error: 'Snapshot not found: ' + rd.name })
      if (plugin.lastSnapshot === rd.name) plugin.lastSnapshot = ''
      return done()
    }
    if (rt === 'RenameSnapshot') {
      if (!savedSnapshots.has(rd.name)) return inner({ success: false, error: 'Snapshot not found: ' + rd.name })
      if (!rd.newName) return inner({ success: false, error: 'Missing new snapshot name' })
      if (rd.newName !== rd.name && savedSnapshots.has(rd.newName)) return inner({ success: false, error: 'Snapshot name already in use: ' + rd.newName })
      const entries = [...savedSnapshots].map(([k, v]) => [k === rd.name ? rd.newName : k, v])
      savedSnapshots.clear(); for (const [k, v] of entries) savedSnapshots.set(k, v)
      if (plugin.lastSnapshot === rd.name) plugin.lastSnapshot = rd.newName
      return done()
    }
    inner({ success: false, error: 'unknown request' })
  })
})

// ---- funzioni pure ----
const parsed = parseState({ success: true, ...plugin, snapshots: [{ name: 'Apertura', index: 1, active: true }, { name: 'Pausa', index: 2 }], lastSnapshot: 'Pausa' })
ok(parsed && parsed.auxes.length === 3 && parsed.scenes[0] === 'Scena 1' && parsed.sources[0] === 'Camera 1', 'parseState legge auxes, scene e fonti')
ok(parsed.snapshots.length === 2 && parsed.snapshots[0].active === true && parsed.snapshots[1].active === false && parsed.lastSnapshot === 'Pausa', 'parseState legge snapshot e ultimo richiamato')
const old = parseState({ auxes: [{ aux: 1, name: 'AUX 1', sourceKind: 'black', scale: 'fit' }], scenes: [], sources: [] })
ok(old && old.auxes[0].identify === false && old.auxes[0].locked === false && old.snapshots.length === 0 && old.lastSnapshot === '', 'stato del plugin 0.7.0: nuovi campi con valori predefiniti')
ok(parseState({ nope: 1 }) === null, 'parseState rifiuta dati non validi')
const withNet = parseState({ auxes: [{ aux: 1, name: 'Palco', monitor: 'MON1' }, { aux: 2, name: 'Regia', virtual: true, label: 'NET 1', ndi: true, streamName: 'Regia' }], scenes: [], sources: [], ndiAvailable: true })
ok(withNet.auxes[1].virtual && withNet.auxes[1].ndi && !withNet.auxes[1].omt && withNet.ndiAvailable && !withNet.omtAvailable && old.auxes[0].virtual === false, 'parseState legge aux di rete e stato NDI/OMT')
ok(auxChoices(withNet, false)[1].label === '2: Regia (network only)', 'scelte aux: le aux di rete sono indicate come tali')
ok(allToggleTarget({ auxes: [{ ndi: true }, { ndi: false }] }, 'ndi') === false, '"tutte" + inverti vale anche per NDI/OMT')
ok(JSON.stringify(targetOf('2')) === '{"aux":2}' && targetOf('MON1|S1').screen === 'MON1|S1' && targetOf(3).aux === 3, 'targetOf distingue numero e id monitor')
ok(findAux(parsed, '2')?.name === 'Palco' && findAux(parsed, 'MON3|S3')?.aux === 3 && !findAux(parsed, '9'), 'findAux per numero e per monitor')
ok(stateText({ onAir: false, wantsOn: true }) === 'WAITING' && sourceLabel({ sourceKind: 'program', source: '@program' }) === 'Program', 'etichette di stato e sorgente')
ok(auxChoices(parsed, true)[0].id === 'all' && auxChoices({ auxes: [], scenes: [], sources: [], snapshots: [] }, false).length === 4, 'scelte aux: "all" e 4 predefinite')
ok(sourceChoices(parsed).length === 3 + 2 + 1, 'scelte sorgente: 3 speciali + scene + fonti')
ok(snapshotChoices(parsed).map((c) => c.id).join() === 'Apertura,Pausa', 'scelte snapshot per nome')
ok([...parseFeatures(undefined)].join() === BASE_FEATURES.join(), 'plugin senza elenco funzioni (0.7.0) -> funzioni di base')
ok(parseFeatures([{ name: 'identify' }, 'lock']).has('identify') && parseFeatures(['lock']).has('lock'), 'elenco funzioni letto in entrambe le forme')
const mixed = { auxes: [{ onAir: true, identify: false, locked: false }, { onAir: false, identify: false, locked: false }] }
ok(allToggleTarget(mixed, 'onAir') === false && allToggleTarget(mixed, 'identify') === true, '"tutte" + inverti: se almeno una e attiva spegne tutte, altrimenti accende tutte')

// ---- preset: ogni riferimento esiste e usa azioni e feedback realmente definiti dal modulo ----
const fake = { state: parsed, setActionDefinitions(d) { this.actions = d }, setFeedbackDefinitions(d) { this.fbs = d } }
UpdateActions(fake); UpdateFeedbacks(fake)
const { structure, presets } = BuildPresets(parsed)
const ids = new Set(Object.keys(presets))
const refs = []
for (const s of structure) for (const d of s.definitions) typeof d === 'string' ? refs.push(d) : d.type === 'template' ? refs.push(d.presetId) : refs.push(...d.presets)
ok(refs.every((r) => ids.has(r)), `tutti i preset referenziati esistono (${refs.length} riferimenti, ${ids.size} preset)`)
let bad = []
for (const [pid, p] of Object.entries(presets)) {
  for (const st of p.steps) for (const a of st.down) if (!fake.actions[a.actionId]) bad.push(`${pid}:${a.actionId}`)
  for (const f of p.feedbacks) if (!fake.fbs[f.feedbackId]) bad.push(`${pid}:${f.feedbackId}`)
}
ok(bad.length === 0, `azioni e feedback dei preset sono definiti dal modulo ${bad.join(' ')}`)
ok(structure.find((s) => s.id === 'scenes')?.definitions.length === 3, 'un gruppo di scene per ogni uscita (3)')
const snapSec = structure.find((s) => s.id === 'snapshots')
ok(snapSec && snapSec.definitions.some((d) => d.presetId === 'snapshot_recall' && d.templateValues.length === 2), 'sezione snapshot con un tasto per snapshot')
ok(BuildPresets({ ...parsed, snapshots: [] }).structure.find((s) => s.id === 'snapshots').definitions.length === 1, 'senza snapshot resta solo il tasto "salva"')
ok(['aux_identify', 'aux_lock', 'all_identify', 'snapshot_save', 'aux_ndi', 'aux_omt'].every((p) => ids.has(p)), 'preset per identificazione, blocco, identifica tutte, salva snapshot, NDI e OMT')

// ---- ObsLink contro il finto OBS (plugin 0.8) ----
const statuses = []; let latest = null; let info = null
const link = new ObsLink({ onStatus: (s, m) => statuses.push(s), onState: (s) => { latest = s }, onPluginInfo: (i) => { info = i } })
link.configure('127.0.0.1', 4466, ''); link.start()
await sleep(600)
ok(link.isConnected && statuses.includes('connected') && latest?.auxes.length === 3, 'si connette e legge GetState')
ok(info && info.pluginVersion === '1.0.0' && info.features.has('snapshots') && info.features.has('identify'), 'GetInfo: versione e funzioni del plugin')

await link.request('SetSource', { aux: 1, source: 'Scena 2' })
await sleep(300)
ok(latest.auxes[0].source === 'Scena 2' && latest.auxes[0].sourceKind === 'scene', 'SetSource -> evento AuxStateChanged aggiorna lo stato')

await link.request('SetOnAir', { aux: 2 })
await sleep(300)
ok(latest.auxes[1].onAir === true, 'SetOnAir (toggle) acceso')
await link.request('SetOnAir', { aux: 2, onAir: false })
await sleep(300)
ok(latest.auxes[1].onAir === false, 'SetOnAir spento')

let err = null
try { await link.request('SetSource', { aux: 9, source: '@black' }) } catch (e) { err = e }
ok(err && /Aux not found/.test(err.message), 'errore del plugin (success=false) diventa eccezione')
ok(seen.some(([t, d]) => t === 'SetOnAir' && d.onAir === undefined), 'toggle: nessun campo onAir inviato')

// identificazione e blocco
await link.request('SetIdentify', { aux: 3, on: true })
await sleep(200)
ok(latest.auxes[2].identify === true, 'SetIdentify accende la schermata di test')
await link.request('SetLock', { aux: 3, locked: true })
await sleep(200)
ok(latest.auxes[2].locked === true && latest.auxes[2].identify === false, 'SetLock blocca e toglie il test')
err = null
try { await link.request('SetSource', { aux: 3, source: 'Camera 1' }) } catch (e) { err = e }
ok(err && /Output locked/.test(err.message), "un'uscita bloccata rifiuta i comandi")
await link.request('SetLock', { aux: 3, locked: false })

// uscite di rete (1.1.0)
await link.request('SetNetwork', { aux: 2, protocol: 'omt', on: true })
await sleep(200)
ok(latest.auxes[1].omt === true && latest.auxes[1].ndi === false && latest.omtAvailable === true, 'SetNetwork accende OMT')
err = null
try { await link.request('SetNetwork', { aux: 2, protocol: 'ndi', on: true }) } catch (e) { err = e }
ok(err && /NDI runtime not installed/.test(err.message), 'NDI senza runtime: errore chiaro dal plugin')
await link.request('SetNetwork', { aux: 2, protocol: 'omt' })
await sleep(200)
ok(latest.auxes[1].omt === false, 'SetNetwork senza "on" inverte lo stato')
await link.request('SetNetworkResolution', { aux: 2, resolution: '1080x1920' })
await sleep(200)
ok(latest.auxes[1].netWidth === 1080 && latest.auxes[1].netHeight === 1920, 'SetNetworkResolution imposta la risoluzione di rete')

// snapshot: salva, cambia, richiama
await link.request('SaveSnapshot', { name: 'Apertura' })
await sleep(200)
ok(latest.snapshots.length === 1 && latest.snapshots[0].active && latest.lastSnapshot === 'Apertura', 'SaveSnapshot: snapshot salvato e attivo')
await link.request('SetSource', { aux: 1, source: '@program' })
await sleep(200)
ok(latest.snapshots[0].active === false, 'cambiando un\'uscita lo snapshot non e piu attivo')
await link.request('RecallSnapshot', { name: 'Apertura' })
await sleep(200)
ok(latest.snapshots[0].active === true && latest.auxes[0].source === 'Scena 2', 'RecallSnapshot ripristina le uscite')
await link.request('SaveSnapshot', { name: 'Finale' })
await link.request('RenameSnapshot', { name: 'Apertura', newName: 'Atto 1' })
await sleep(200)
ok(latest.snapshots[0].name === 'Atto 1' && latest.snapshots[1].name === 'Finale', 'RenameSnapshot rinomina e mantiene la posizione')
err = null
try { await link.request('RenameSnapshot', { name: 'Atto 1', newName: 'Finale' }) } catch (e) { err = e }
ok(err && /already in use/.test(err.message), 'RenameSnapshot rifiuta un nome gia usato')
await link.request('DeleteSnapshot', { name: 'Finale' })
await link.request('DeleteSnapshot', { name: 'Atto 1' })
await sleep(200)
ok(latest.snapshots.length === 0 && latest.lastSnapshot === '', 'DeleteSnapshot elimina')

// riconnessione: chiudo il socket lato server
const before = statuses.length
for (const c of clients) c.close()
await sleep(400)
ok(statuses.slice(before).includes('disconnected'), 'rileva la disconnessione')
await sleep(5600)
ok(link.isConnected, 'si riconnette da solo dopo 5 secondi')

link.stop()
await sleep(200)

// Diagnosi: ogni caso deve dare il suo stato e messaggio
async function diagnose(m) {
  mode = m
  const st = []; const msgs = []; let inf = null; let s = null
  const l = new ObsLink({ onStatus: (x, msg) => { st.push(x); if (msg) msgs.push(msg) }, onState: (x) => { s = x }, onPluginInfo: (i) => { inf = i } })
  l.configure('127.0.0.1', 4466, ''); l.start()
  await sleep(700)
  const res = { st, msgs, connected: l.isConnected, info: inf, state: s }
  l.stop(); await sleep(100)
  return res
}
let r = await diagnose('novendor')
ok(r.st.includes('plugin_missing') && !r.connected && /not registered/.test(r.msgs.join(' ')), 'plugin assente/senza controllo remoto -> plugin_missing con spiegazione')
r = await diagnose('oldplugin')
ok(r.st.includes('plugin_outdated') && !r.connected && /too old/.test(r.msgs.join(' ')), 'plugin vecchio (altri nomi) -> plugin_outdated, non piu "plugin non trovato"')
r = await diagnose('api2')
ok(r.st.includes('plugin_outdated') && /Update this Companion module/.test(r.msgs.join(' ')), 'API del plugin piu nuova -> chiede di aggiornare il modulo')
r = await diagnose('v07')
ok(r.connected && r.info && !r.info.features.has('snapshots') && r.info.features.has('onair') && r.state.auxes[0].locked === false,
  'plugin 0.7.0 -> connesso, solo funzioni di base, stato letto con valori predefiniti')
r = await diagnose('ok')
ok(r.st.includes('connected') && !r.st.includes('plugin_missing'), 'plugin attuale -> connesso')
ok(identifiedSubs.length > 0 && identifiedSubs.every((x) => x === 512), 'il modulo si iscrive solo agli eventi vendor (512)')

// OBS spento
const st3 = []
const link3 = new ObsLink({ onStatus: (s) => st3.push(s), onState: () => {} })
link3.configure('127.0.0.1', 4499, ''); link3.start()
await sleep(700)
ok(st3.includes('error') && !link3.isConnected, 'OBS irraggiungibile -> stato error')
link3.stop()

wss.close()
console.log(failures === 0 ? '\nTUTTI I TEST PASSATI' : `\n${failures} TEST FALLITI`)
process.exit(failures === 0 ? 0 : 1)
