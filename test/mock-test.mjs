import { WebSocketServer } from 'ws'
import { encode, decode } from '@msgpack/msgpack'
import { ObsLink } from '../dist/obs.js'
import { parseState, targetOf, findAux, stateText, sourceLabel, auxChoices, sourceChoices } from '../dist/types.js'
import { BuildPresets } from '../dist/presets.js'

let failures = 0
const ok = (cond, msg) => { console.log((cond ? 'PASS ' : 'FAIL ') + msg); if (!cond) failures++ }
const sleep = (ms) => new Promise((r) => setTimeout(r, ms))

// ---- stato finto del plugin (stessa forma di FillState) ----
const mk = (n, extra = {}) => ({ aux: n, screen: `MON${n}|S${n}`, monitor: `MON${n}`, resolution: '1920x1080', name: `AUX ${n}`,
  source: '', sourceKind: 'black', scale: 'fit', onAir: false, wantsOn: false, monitorPresent: true, ...extra })
const plugin = { auxes: [mk(1), mk(2, { name: 'Palco' }), mk(3)], scenes: [{ name: 'Scena 1' }, { name: 'Scena 2' }], sources: [{ name: 'Camera 1' }] }

// Come si presenta il plugin dentro obs-websocket:
//  'ok'        plugin attuale (vendor registrato, API 1)
//  'novendor'  plugin assente o compilato senza controllo remoto: nessun vendor registrato
//  'oldplugin' plugin vecchio: vendor registrato ma con altri nomi di richiesta
//  'api2'      plugin con un'API remota piu nuova di quella supportata dal modulo
let mode = 'ok'
const REQUESTS = { ok: ['GetInfo', 'GetState', 'SetSource', 'SetOnAir', 'SetScaleMode', 'AllOff'],
  oldplugin: ['GetAuxOutputs', 'SetAuxOutputSource', 'SetAuxOutputScale', 'SetAuxOutputState'] }
const identifiedSubs = []
const wss = new WebSocketServer({ port: 4466, handleProtocols: (p) => (p.has('obswebsocket.msgpack') ? 'obswebsocket.msgpack' : false) })
let clients = new Set()
const emit = () => { for (const c of clients) if ((c.subs & 512) !== 0) c.send(encode({ op: 5, d: { eventType: 'VendorEvent', eventIntent: 512,
  eventData: { vendorName: 'obs-aux-outputs', eventType: 'AuxStateChanged', eventData: plugin } } })) }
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
    if (mode === 'novendor') return reply(false, 600, undefined, 'No vendor was found by that name.')
    const known = mode === 'oldplugin' ? REQUESTS.oldplugin : REQUESTS.ok
    if (!known.includes(rt)) return reply(false, 600, undefined, 'No request was found by that name.')
    seen.push([rt, rd])
    const inner = (body) => reply(true, 100, { vendorName: 'obs-aux-outputs', requestType: rt, responseData: body })
    const find = () => plugin.auxes.find((a) => a.aux === rd.aux)
    if (rt === 'GetInfo') return inner({ success: true, pluginVersion: '0.7.0', apiVersion: mode === 'api2' ? 2 : 1 })
    if (rt === 'GetState') return inner({ success: true, ...plugin })
    if (rt === 'SetSource') {
      const a = find(); if (!a) return inner({ success: false, error: 'Aux not found' })
      a.source = rd.source.startsWith('@') ? (rd.source === '@black' ? '' : rd.source) : rd.source
      a.sourceKind = rd.source === '@black' ? 'black' : rd.source === '@program' ? 'program' : rd.source === '@preview' ? 'preview' : 'scene'
      inner({ success: true }); return setTimeout(emit, 30)
    }
    if (rt === 'SetOnAir') {
      const a = find(); if (!a) return inner({ success: false, error: 'Aux not found' })
      a.onAir = rd.onAir === undefined ? !a.onAir : rd.onAir; a.wantsOn = a.onAir
      inner({ success: true }); return setTimeout(emit, 30)
    }
    inner({ success: false, error: 'unknown request' })
  })
})

// ---- funzioni pure ----
const parsed = parseState({ success: true, ...plugin })
ok(parsed && parsed.auxes.length === 3 && parsed.scenes[0] === 'Scena 1' && parsed.sources[0] === 'Camera 1', 'parseState legge auxes, scene e fonti')
ok(parseState({ nope: 1 }) === null, 'parseState rifiuta dati non validi')
ok(JSON.stringify(targetOf('2')) === '{"aux":2}' && targetOf('MON1|S1').screen === 'MON1|S1' && targetOf(3).aux === 3, 'targetOf distingue numero e id monitor')
ok(findAux(parsed, '2')?.name === 'Palco' && findAux(parsed, 'MON3|S3')?.aux === 3 && !findAux(parsed, '9'), 'findAux per numero e per monitor')
ok(stateText({ onAir: false, wantsOn: true }) === 'WAITING' && sourceLabel({ sourceKind: 'program', source: '@program' }) === 'Program', 'etichette di stato e sorgente')
ok(auxChoices(parsed, true)[0].id === 'all' && auxChoices({ auxes: [], scenes: [], sources: [] }, false).length === 4, 'scelte aux: "all" e 4 predefinite')
ok(sourceChoices(parsed).length === 3 + 2 + 1, 'scelte sorgente: 3 speciali + scene + fonti')

// ---- struttura dei preset: ogni id referenziato esiste ----
const { structure, presets } = BuildPresets(parsed)
const ids = new Set(Object.keys(presets))
const refs = []
for (const s of structure) for (const d of s.definitions) typeof d === 'string' ? refs.push(d) : d.type === 'template' ? refs.push(d.presetId) : refs.push(...d.presets)
ok(refs.every((r) => ids.has(r)), `tutti i preset referenziati esistono (${refs.length} riferimenti, ${ids.size} preset)`)
const actionIds = new Set(['set_source', 'on_air', 'scale_mode', 'all_off', 'refresh_state'])
const fbIds = new Set(['on_air', 'source_is', 'scale_is', 'monitor_connected', 'waiting_for_monitor'])
let bad = 0
for (const p of Object.values(presets)) {
  for (const st of p.steps) for (const a of st.down) if (!actionIds.has(a.actionId)) bad++
  for (const f of p.feedbacks) if (!fbIds.has(f.feedbackId)) bad++
}
ok(bad === 0, 'azioni e feedback dei preset sono definiti dal modulo')
ok(structure.find((s) => s.id === 'scenes')?.definitions.length === 3, 'un gruppo di scene per ogni uscita (3)')

// ---- ObsLink contro il finto OBS ----
const statuses = []; let latest = null; let states = 0
const link = new ObsLink({ onStatus: (s, m) => statuses.push(s), onState: (s) => { latest = s; states++ } })
link.configure('127.0.0.1', 4466, ''); link.start()
await sleep(600)
ok(link.isConnected && statuses.includes('connected') && latest?.auxes.length === 3, 'si connette e legge GetState')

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
  const st = []; const msgs = []
  const l = new ObsLink({ onStatus: (x, msg) => { st.push(x); if (msg) msgs.push(msg) }, onState: () => {} })
  l.configure('127.0.0.1', 4466, ''); l.start()
  await sleep(700)
  const res = { st, msgs, connected: l.isConnected }
  l.stop(); await sleep(100)
  return res
}
let r = await diagnose('novendor')
ok(r.st.includes('plugin_missing') && !r.connected && /not registered/.test(r.msgs.join(' ')), 'plugin assente/senza controllo remoto -> plugin_missing con spiegazione')
r = await diagnose('oldplugin')
ok(r.st.includes('plugin_outdated') && !r.connected && /too old/.test(r.msgs.join(' ')), 'plugin vecchio (altri nomi) -> plugin_outdated, non piu "plugin non trovato"')
r = await diagnose('api2')
ok(r.st.includes('plugin_outdated') && /Update this Companion module/.test(r.msgs.join(' ')), 'API del plugin piu nuova -> chiede di aggiornare il modulo')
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
