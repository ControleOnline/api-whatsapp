const ffmpegInstaller = require('@ffmpeg-installer/ffmpeg')
const { execFile } = require('child_process')
const path = require('path')
const { readFileSync, unlinkSync, writeFile } = require('fs')
const mime = require('mime')
const { promisify } = require('util')

const { pathTmp } = require('../../utils/folderPaths.js')
const { isAudio, isImage, isVideo } = require('../../utils/getMimeFormat.js')

const processAudio = async (audio) => {
  const outputAudio = `${pathTmp}/${new Date().getTime()}.opus`
  const args = [
    '-y', '-i', audio, '-vn', '-c:a', 'libopus', '-b:a', '32k', '-vbr', 'on',
    '-compression_level', '10', '-frame_duration', '60', '-application', 'voip',
    '-map_metadata', '0', outputAudio,
  ]
  return new Promise((resolve, reject) => {
    execFile(ffmpegInstaller.path, args, (error) => {
      if (error) return reject(error)
      return resolve(outputAudio)
    })
  })
}

const TRUE_VALUES = ['1', 'true', 'yes', 'on']
const FALSE_VALUES = ['0', 'false', 'no', 'off']

const parseFlag = (value) => {
  if (value === undefined || value === null || value === '') return undefined
  if (typeof value === 'boolean') return value
  const normalized = String(value).trim().toLowerCase()
  if (TRUE_VALUES.includes(normalized)) return true
  if (FALSE_VALUES.includes(normalized)) return false
  return undefined
}

const isVoiceNoteMime = (mimetype = '') => /^audio\/(ogg|opus|webm)/i.test(mimetype)

/**
 * Nota de voz (ptt) quando:
 * - o cliente pede explicitamente (`ptt=true`), ou
 * - o nome tem `audio-recording` (compatibilidade com o app), ou
 * - o áudio é OGG/Opus/WebM (formato de nota de voz do WhatsApp).
 * `ptt=false` força envio como arquivo de áudio.
 */
const shouldSendAsVoiceNote = ({ name = '', mimetype = '', ptt }) => {
  const flag = parseFlag(ptt)
  if (flag !== undefined) return flag
  return name.includes('audio-recording') || isVoiceNoteMime(mimetype)
}

const resolveMimetype = (media) => {
  const fromName = mime.lookup(media.name || '')
  if (fromName && fromName !== 'application/octet-stream') return fromName
  return media.mimetype || fromName || 'application/octet-stream'
}

const prepareMediaMessageContent = async ({ media, body, publicUrls = {}, ptt }) => {
  const writeFileAsync = promisify(writeFile)
  let mediaRequest
  const mimetype = resolveMimetype(media)

  if (isImage(mimetype)) {
    mediaRequest = {
      caption: body,
      image: media.data,
      imageUrl: publicUrls.imageUrl,
    }
  } else if (isVideo(mimetype)) {
    mediaRequest = {
      caption: body,
      video: media.data,
      videoUrl: publicUrls.videoUrl,
    }
  } else if (isAudio(mimetype)) {
    if (shouldSendAsVoiceNote({ name: media.name, mimetype, ptt })) {
      const extension = path.extname(path.basename(media.name || '')).replace(/[^.\w]/g, '')
      const pathAudio = `${pathTmp}/${Date.now()}-${Math.random().toString(36).slice(2)}${extension}`
      await writeFileAsync(pathAudio, media.data)
      let convert
      try {
        convert = await processAudio(pathAudio)
      } finally {
        try { unlinkSync(pathAudio) } catch (_) {}
      }
      mediaRequest = {
        caption: body,
        audio: readFileSync(convert),
        audioUrl: publicUrls.audioUrl,
        mimetype: 'audio/mp4',
        ptt: true,
      }
      unlinkSync(convert)
    } else {
      mediaRequest = {
        caption: body,
        audio: media.data,
        audioUrl: publicUrls.audioUrl,
        mimetype: /^audio\/ogg$/i.test(mimetype) ? 'audio/ogg; codecs=opus' : mimetype,
      }
    }
  } else {
    mediaRequest = {
      caption: body,
      document: media.data,
      documentUrl: publicUrls.documentUrl,
      mimetype,
      fileName: media.name,
    }
  }

  return mediaRequest
}

module.exports = {
  prepareMediaMessageContent,
  processAudio,
  shouldSendAsVoiceNote,
}
