const test = require('node:test')
const assert = require('node:assert/strict')

const { normalizePrompt } = require('../lib/helpers/transcribeAudio.js')
const { transcribeSchema } = require('../schemas/Controller/transcribeSchemas.js')

const audio = { name: 'audio.ogg', data: Buffer.from('OggS'), mimetype: 'audio/ogg', size: 4 }

test('normalizePrompt ignora valores vazios ou que nao sao texto', () => {
  assert.equal(normalizePrompt(undefined), '')
  assert.equal(normalizePrompt(null), '')
  assert.equal(normalizePrompt(123), '')
  assert.equal(normalizePrompt('   '), '')
})

test('normalizePrompt compacta espacos e limita o tamanho', () => {
  assert.equal(normalizePrompt('  Clara,\n Frethical,   CT-e '), 'Clara, Frethical, CT-e')
  assert.equal(normalizePrompt('a'.repeat(1500)).length, 1000)
})

test('transcribeSchema continua aceitando so o audio (compatibilidade)', () => {
  assert.doesNotThrow(() => transcribeSchema.parse({ audio }))
})

test('transcribeSchema aceita prompt opcional e recusa prompt longo demais', () => {
  assert.equal(transcribeSchema.parse({ audio, prompt: 'Clara, Frethical' }).prompt, 'Clara, Frethical')
  assert.throws(() => transcribeSchema.parse({ audio, prompt: 'x'.repeat(1001) }))
})
