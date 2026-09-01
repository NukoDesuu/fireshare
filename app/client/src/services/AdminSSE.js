// nuko-build: use a relative URL so the request goes through whatever proxy is
// in front of the SPA — Vite in dev (see vite.config.js), nginx in prod (see
// app/nginx/prod.conf `location = /api/admin/stream`). The old code hardcoded
// :3001 to bypass the dev proxy, which broke with cross-origin cookies/CORS.
const ADMIN_STREAM_URL = '/api/admin/stream'

class AdminSSEManager {
  constructor() {
    this.eventSource = null
    this.transcodingSubscribers = new Set()
    this.lastTranscodingStatus = null
    this.gameScanSubscribers = new Set()
    this.lastGameScanStatus = null
  }

  // ═══════════════════════════════════════════════════════════════════════════
  // TRANSCODING
  // ═══════════════════════════════════════════════════════════════════════════

  subscribeTranscoding(callback) {
    this.transcodingSubscribers.add(callback)
    if (!this.eventSource) this.connect()
    if (this.lastTranscodingStatus) callback(this.lastTranscodingStatus)
    return () => {
      this.transcodingSubscribers.delete(callback)
      if (this.transcodingSubscribers.size === 0 && this.gameScanSubscribers.size === 0) this.disconnect()
    }
  }

  // ═══════════════════════════════════════════════════════════════════════════
  // GAME SCAN
  // ═══════════════════════════════════════════════════════════════════════════

  subscribeGameScan(callback) {
    this.gameScanSubscribers.add(callback)
    if (!this.eventSource) this.connect()
    if (this.lastGameScanStatus) callback(this.lastGameScanStatus)
    return () => {
      this.gameScanSubscribers.delete(callback)
      if (this.transcodingSubscribers.size === 0 && this.gameScanSubscribers.size === 0) this.disconnect()
    }
  }

  // ═══════════════════════════════════════════════════════════════════════════
  // CONNECTION
  // ═══════════════════════════════════════════════════════════════════════════

  connect() {
    this.eventSource = new EventSource(ADMIN_STREAM_URL, { withCredentials: true })

    this.eventSource.addEventListener('transcoding', (e) => {
      const data = JSON.parse(e.data)
      if (data.is_running && !this.lastTranscodingStatus?.is_running) {
        window.dispatchEvent(new CustomEvent('transcodingStarted'))
      }
      this.lastTranscodingStatus = data
      this.transcodingSubscribers.forEach((cb) => cb(data))
    })

    this.eventSource.addEventListener('gameScan', (e) => {
      const data = JSON.parse(e.data)
      this.lastGameScanStatus = data
      this.gameScanSubscribers.forEach((cb) => cb(data))
    })
  }

  disconnect() {
    this.eventSource?.close()
    this.eventSource = null
    this.lastTranscodingStatus = null
    this.lastGameScanStatus = null
  }
}

const adminSSE = new AdminSSEManager()

export default adminSSE
