const test = require('node:test')
const assert = require('node:assert/strict')
const { markAudioPlayed } = require('../lib/helpers/markAudioPlayed.js')

test('marca lido e escutado no áudio recebido', async () => {
  const calls = []
  const wbot = {
    readMessages: async (keys) => calls.push(['read', keys[0].id]),
    sendReceipt: async (jid, participant, ids, type) => calls.push([type, jid, ids[0]]),
  }
  const ok = await markAudioPlayed(wbot, { key: { id: 'A1', remoteJid: '5511@s.whatsapp.net' } })
  assert.equal(ok, true)
  assert.deepEqual(calls, [['read', 'A1'], ['played', '5511@s.whatsapp.net', 'A1']])
})

test('ignora mensagem enviada por mim e não quebra em erro', async () => {
  assert.equal(await markAudioPlayed({}, { key: { id: 'A', remoteJid: 'x', fromMe: true } }), false)
  const wbot = { readMessages: async () => { throw new Error('x') } }
  assert.equal(await markAudioPlayed(wbot, { key: { id: 'A', remoteJid: 'x' } }), false)
})
