const logger = require('../../utils/logger.js')

/**
 * Marca o áudio recebido como lido e escutado (recibo `played`) depois que
 * a transcrição deu certo. Falha aqui nunca interrompe o webhook.
 */
const markAudioPlayed = async (wbot, message) => {
  const key = message?.key
  if (!wbot || !key?.id || !key?.remoteJid || key.fromMe) return false

  try {
    if (typeof wbot.readMessages === 'function') {
      await wbot.readMessages([key])
    }
    if (typeof wbot.sendReceipt === 'function') {
      await wbot.sendReceipt(key.remoteJid, key.participant, [key.id], 'played')
    }
    return true
  } catch (error) {
    logger.error(`Falha ao marcar áudio ${key.id} como escutado: ${error.message}`)
    return false
  }
}

module.exports = { markAudioPlayed }
