const NodeCache = require('node-cache')
const {
  default: makeWASocket,
  DisconnectReason,
  fetchLatestWaWebVersion,
  makeCacheableSignalKeyStore,
  isJidBroadcast,
  isJidNewsletter,
  isJidGroup,
} = require('baileys')
const P = require('pino')
const { format } = require('date-fns')
const logger = require('../utils/logger.js')
const slugfy = require('../utils/slugfy.js')
const { baileysMessageListeners } = require('./listeners.js')
const env = require('../utils/Env.js')
const { createSessionStorage } = require('./storage/sessionStorage.js')

const sessionStorage = createSessionStorage()

const loggerBaileys = P({
  timestamp: () => `,"time":"${new Date().toJSON()}"`,
  level: 'fatal',
})

const store = {
  messages: new NodeCache({ stdTTL: 20, checkperiod: 30 }),
};

const sessions = []
const retriesQrCodeMap = new Map()

const getWbot = (phone) => {
  const sessionIndex = sessions.findIndex((s) => s.phone === phone)

  if (sessionIndex === -1) {
    return null
  }
  return sessions[sessionIndex]
}

/**
 * Estado real da sessão Baileys: not_loaded | connecting | open | close | logged_out.
 */
const getSessionState = (phone) => {
  const wbot = getWbot(phone)
  if (!wbot) return 'not_loaded'
  if (wbot.connectionState === 'open' && wbot.user) return 'open'
  if (wbot.connectionState === 'open') return 'connecting'
  return wbot.connectionState || 'connecting'
}

const removeWbot = async (phone) => {
  const sessionIndex = sessions.findIndex((s) => s.phone === phone)
  if (sessionIndex !== -1) {
    try {
      await sessions[sessionIndex].logout()
    } catch (error) {
      logger.error(error)
    }

    try {
      sessions[sessionIndex].ev.removeAllListeners('connection.update')
    } catch (error) {
      logger.error(error)
    }

    try {
      sessions[sessionIndex].ev.removeAllListeners('chats.update')
    } catch (error) {
      logger.error(error)
    }

    try {
      await sessions[sessionIndex].ws.close()
    } catch (error) {
      logger.error(error)
    }

    try {
      sessions.splice(sessionIndex, 1)
    } catch (error) {
      logger.error(error)
    }
  }

  try {
    await sessionStorage.deleteSession(phone)
    await sessionStorage.deleteContacts(phone)
    await sessionStorage.deleteAuthState(phone)
  } catch (error) {
    logger.error(error)
  }
}

const initBaileysSocket = async (phone) => {
  let version
  if (env.WA_VERSION) {
    version = env.WA_VERSION
    console.log('Usando versão manual do WhatsApp Web:', version)
  } else {
    const versionInfo = await fetchLatestWaWebVersion()
    version = versionInfo.version
    console.log(
      'Usando versão automática do WhatsApp Web:',
      version,
      versionInfo.isLatest ? '(latest)' : '(fallback)',
    )
  }

  console.log('Iniciando Baileys phone:', phone, 'Versão:', version)
  // eslint-disable-next-line no-async-promise-executor
  return new Promise(async (resolve, reject) => {
    try {
      // Será armazenado por cliente, cada cliente pode ter mais de uma sessão
      const { state, saveCreds } = await sessionStorage.createAuthState(phone)

      let retriesQrCode = 0
      const sock = makeWASocket({
        logger: loggerBaileys,
        linkPreviewImageThumbnailWidth: 150,
        generateHighQualityLinkPreview: true,
        receivedPendingNotifications: true,
        browser: ['ApiBaileys', '', ''],
        // Evitar a msg de "Time Out", para não reiniciar o backend
        defaultQueryTimeoutMs: 0,
        // Ignora as mensagens de status do contato ou newsletter ou grupos
        shouldIgnoreJid: jid => isJidBroadcast(jid) || isJidNewsletter(jid) || isJidGroup(jid),
        auth: {
          creds: state.creds,
          keys: makeCacheableSignalKeyStore(
            state.keys,
            P({
              timestamp: () =>
                `,"time":"${format(new Date(), 'dd/MM/yyyy HH:mm:ss')}"`,
              level: 'info',
            }),
          ),
        },
        version,
        syncFullHistory: true,
        getMessage: async (key) => {
          logger.info(`Buscando mensagem no cache ${key.id}`);
          const msg = store.messages.get(key.id);

          if (!msg) logger.info(`Mensagem ${key.id} não encontrada no cache`);

          return msg;
        },
      })

      sock.phone = phone
      sock.connectionState = 'connecting'

      sock.ev.on('connection.update', async (update) => {
        const { connection, lastDisconnect, qr, isOnline } = update

        if (connection) sock.connectionState = connection
        if (isOnline || update?.receivedPendingNotifications) sock.connectionState = 'open'

        sock.phone = phone

        if (qr) {
          const retries = retriesQrCodeMap.get(phone) || 0

          if (retries && retries > 3) {
            try {
              await sessionStorage.deleteContacts(phone)
              await sessionStorage.deleteAuthState(phone)
            } catch (e) {
              logger.error('Erro ao excluir a sessão', e)
            }

            await sock.ws.close()
            retriesQrCodeMap.delete(phone)
            return
          }
          retriesQrCodeMap.set(phone, (retriesQrCode += 1))

          sock.qr = qr
        }

        const sessionIndex = sessions.findIndex((s) => s.phone === phone)

        if (sessionIndex === -1) {
          sessions.push(sock)
        } else {
          sessions[sessionIndex] = sock
        }

        if (
          connection === 'open' ||
          update?.receivedPendingNotifications ||
          isOnline
        ) {
          const sessionIndex = sessions.findIndex((s) => s.phone === phone)

          if (sessionIndex === -1) {
            sessions.push(sock)
          } else {
            sessions[sessionIndex] = sock
          }

          logger.info(`Sessão ${phone} pronta!`)
          logger.info(`Existe(m) ${sessions.length} sessão(ões) criada(s).`)
          console.log(sessions.map((s) => s.phone))
          resolve(sock)
        }

        if (connection === 'close') {
          const code = lastDisconnect?.error?.output?.statusCode
          const shouldReconnect = code !== DisconnectReason.loggedOut

          if (!shouldReconnect) {
            sock.connectionState = 'logged_out'
            try {
              await removeWbot(phone)
              logger.info(`Conexão: ${phone} encerrada.`)
            } catch (error) {
              logger.error(`Erro ao excluir a sessão ${error}`)
            }
          }

          // reconnect if not logged out
          if (shouldReconnect) {
            setTimeout(() => initBaileysSocket(phone), 2000)
          }
        }
      })

      baileysMessageListeners(sock, phone)
      // credentials updated -- save them
      sock.ev.on('creds.update', async () => {
        await saveCreds()
      })

      resolve(sock)
    } catch (error) {
      logger.error(error)
      reject(initBaileysSocket(phone))
    }
  })
}

module.exports = { getWbot, getSessionState, initBaileysSocket, removeWbot, store }
