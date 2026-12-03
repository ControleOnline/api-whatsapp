const logger = require('../utils/logger.js')
const {transcribeAudioLocal} = require("../lib/helpers/transcribeAudio");
const {WHISPER_PORT, WHISPER_MODEL} = require("../utils/Env.js")

const transcribe = async (req, res) => {
    try {
        if (!req.files || !req.files.audio) {
            return res.status(404).json({
                message: 'Nenhum arquivo de áudio enviado.'
            })
        }

        if (!WHISPER_PORT || !WHISPER_MODEL) {
            return res.status(500).json({
                message: 'Servidor Whisper não iniciado.'
            })
        }

        const audio = req.files.audio

        const media = {
            name: audio.name,
            data: audio.data,
            mimetype: audio.mimetype,
            size: audio.size
        }

        // Converte para WAV 16 kHz (o whisper-server nao le ogg/opus, webm, m4a...) e envia o prompt opcional.
        const texto = await transcribeAudioLocal(media.data, media, req.body?.prompt)

        return res.status(200).json({
            transcription: texto
        })

    } catch (error) {

        logger.error(`Erro ao transcrever áudio: ${error.message}`)

        return res.status(501).json({
            message: 'Não foi possível transcrever o áudio.',
            error: error.message
        })
    }
}

module.exports = { transcribe }
