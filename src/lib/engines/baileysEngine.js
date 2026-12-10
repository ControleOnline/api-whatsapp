const { getWbot, getSessionState, store } = require('../libbaileys.js')
const SessionNotReadyError = require('../errors/SessionNotReadyError.js')
const logger = require('../../utils/logger.js')
const { getLidByJid } = require('../helpers/contactsMemory')
const { replaceNonDigits } = require('../../utils/replaceNonDigits')

const sendWithBaileys = async ({ phone, number, content }) => {
  try {
    const state = getSessionState(phone)
    const wbot = getWbot(phone)
    if (!wbot || state !== 'open') {
      throw new SessionNotReadyError({ phone, state })
    }

    const [contact] = await wbot.onWhatsApp(number)
    if (!contact || !contact.exists) {
      throw new Error(`Contato invalido: ${number}`)
    }

    const jid = replaceNonDigits(contact.jid)
    const lid = getLidByJid(jid)
    const destination = lid ? `${lid}@lid` : `${jid}@s.whatsapp.net`
    const message = await wbot.sendMessage(destination, content)
    if (!message?.key?.id) {
      throw new Error('O WhatsApp não confirmou o envio (sem id da mensagem)')
    }
    store.messages.set(message.key.id, message)

    return {
      engine: 'baileys',
      providerMessageId: message?.key?.id || null,
    }
  } catch (error) {
    logger.error(error)
    throw error
  }
}

module.exports = { sendWithBaileys }
