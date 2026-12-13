// 本地 HTTP 伺服器（監聽 127.0.0.1:9789），接收 CheckinPage 的列印請求
const http = require('http')
const fs = require('fs')
const path = require('path')
const { buildImageTicketBuffer, sendToPrinter } = require('./printer')
const { buildDonorTicketContent } = require('./ticketTemplate')
const { buildTicketImageBuffer } = require('./ticketImage')

// 打包成 .exe 後 __dirname 指向 pkg 快照內部，config.json 要跟著 exe 放外面才能編輯
const baseDir = process.pkg ? path.dirname(process.execPath) : path.join(__dirname, '..')
const configPath = path.join(baseDir, 'config.json')

function loadConfig() {
  const raw = fs.readFileSync(configPath, 'utf-8')
  return JSON.parse(raw)
}

function sendJson(res, status, data) {
  res.writeHead(status, {
    'Content-Type': 'application/json; charset=utf-8',
    'Access-Control-Allow-Origin': '*',
    'Access-Control-Allow-Methods': 'POST, GET, OPTIONS',
    'Access-Control-Allow-Headers': 'Content-Type',
  })
  res.end(JSON.stringify(data))
}

function readBody(req) {
  return new Promise((resolve, reject) => {
    let data = ''
    req.on('data', chunk => { data += chunk })
    req.on('end', () => resolve(data))
    req.on('error', reject)
  })
}

const server = http.createServer(async (req, res) => {
  if (req.method === 'OPTIONS') {
    res.writeHead(204, {
      'Access-Control-Allow-Origin': '*',
      'Access-Control-Allow-Methods': 'POST, GET, OPTIONS',
      'Access-Control-Allow-Headers': 'Content-Type',
    })
    res.end()
    return
  }

  if (req.method === 'GET' && req.url === '/health') {
    sendJson(res, 200, { ok: true })
    return
  }

  if (req.method === 'POST' && req.url === '/print') {
    try {
      const body = await readBody(req)
      const payload = body ? JSON.parse(body) : {}
      const config = loadConfig()
      const content = buildDonorTicketContent(payload)
      const imageBuffer = await buildTicketImageBuffer(content)
      const copies = Math.min(10, Math.max(1, parseInt(payload.copies, 10) || 1))
      for (let i = 0; i < copies; i++) {
        const buffer = buildImageTicketBuffer(imageBuffer)
        await sendToPrinter(buffer, { printerName: config.printerName })
      }
      sendJson(res, 200, { ok: true })
    } catch (err) {
      sendJson(res, 500, { ok: false, error: err.message })
    }
    return
  }

  sendJson(res, 404, { ok: false, error: 'not found' })
})

const config = loadConfig()
server.listen(config.serverPort, '127.0.0.1', () => {
  console.log(`[print-agent] 監聽 http://127.0.0.1:${config.serverPort}`)
  console.log(`[print-agent] 印表機：${config.printerName}`)
})
