class SessionNotReadyError extends Error {
  constructor({ phone, state }) {
    super(
      `Sessão do número de origem ${phone} não está pronta (estado: ${state}). ` +
        'Inicie com POST /sessions/start e confira GET /sessions/{phone}/status.',
    )
    this.name = 'SessionNotReadyError'
    this.code = 'session_not_ready'
    this.status = 503
    this.phone = phone
    this.state = state
  }
}

module.exports = SessionNotReadyError
