const test = require('node:test')
const assert = require('node:assert/strict')

const {
  shouldSendAsVoiceNote,
} = require('../lib/helpers/prepareMediaMessageContent.js')

test('OGG/Opus sem audio-recording no nome vira nota de voz (#55)', () => {
  assert.equal(shouldSendAsVoiceNote({ name: 'clara.ogg', mimetype: 'audio/ogg' }), true)
  assert.equal(shouldSendAsVoiceNote({ name: 'voz.opus', mimetype: 'audio/opus' }), true)
})

test('nome com audio-recording continua virando nota de voz', () => {
  assert.equal(
    shouldSendAsVoiceNote({ name: 'audio-recording-x.mp3', mimetype: 'audio/mpeg' }),
    true,
  )
})

test('flag ptt explícita tem precedência', () => {
  assert.equal(shouldSendAsVoiceNote({ name: 'a.mp3', mimetype: 'audio/mpeg', ptt: 'true' }), true)
  assert.equal(shouldSendAsVoiceNote({ name: 'a.ogg', mimetype: 'audio/ogg', ptt: 'false' }), false)
  assert.equal(shouldSendAsVoiceNote({ name: 'a.ogg', mimetype: 'audio/ogg', ptt: false }), false)
})

test('MP3 sem flag segue como arquivo de áudio', () => {
  assert.equal(shouldSendAsVoiceNote({ name: 'musica.mp3', mimetype: 'audio/mpeg' }), false)
})
