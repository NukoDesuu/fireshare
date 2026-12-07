import Api from './Api'

const service = {
  // Field definitions
  getFields() {
    return Api().get('/api/attribute-fields')
  },
  createField(data) {
    return Api().post('/api/attribute-fields', data)
  },
  updateField(key, data) {
    return Api().put(`/api/attribute-fields/${key}`, data)
  },
  reorderFields(keys) {
    return Api().post('/api/attribute-fields/reorder', { keys })
  },
  deleteField(key) {
    return Api().delete(`/api/attribute-fields/${key}`)
  },

  // Per-game enable + options
  getGameAttributes(gameKey, configure = false) {
    return Api().get(`/api/games/${gameKey}/attributes`, { params: configure ? { configure: 1 } : {} })
  },
  enableGameAttribute(gameKey, fieldKey, data = {}) {
    return Api().post(`/api/games/${gameKey}/attributes`, { field_key: fieldKey, ...data })
  },
  disableGameAttribute(gameKey, fieldKey) {
    return Api().delete(`/api/games/${gameKey}/attributes/${fieldKey}`)
  },
  addGameOption(gameKey, fieldKey, value) {
    return Api().post(`/api/games/${gameKey}/attributes/${fieldKey}/options`, { value })
  },

  // Global (game-independent) options, e.g. Platform
  getFieldOptions(fieldKey, gameKey) {
    return Api().get(`/api/attribute-fields/${fieldKey}/options`, { params: gameKey ? { game: gameKey } : {} })
  },
  addGlobalOption(fieldKey, value) {
    return Api().post(`/api/attribute-fields/${fieldKey}/options`, { value })
  },

  updateOption(optionId, data) {
    return Api().put(`/api/attribute-options/${optionId}`, data)
  },
  deleteOption(optionId) {
    return Api().delete(`/api/attribute-options/${optionId}`)
  },

  // Overview
  getOverview() {
    return Api().get('/api/attributes/overview')
  },

  // Browse-by-value — groups every media item by its value for one field
  browseField(key, { mediaType = 'all', perGroup } = {}) {
    return Api().get(`/api/attributes/${key}/browse`, {
      params: { media_type: mediaType, ...(perGroup ? { per_group: perGroup } : {}) },
    })
  },

  // Compact per-clip badges — { id: [{key,label,icon,type,display}] }
  attributeBadges(mediaType, ids, limit = 5) {
    return Api().post(`/api/media/${mediaType}/attribute-badges`, { ids, limit })
  },

  // Values on media
  getMediaAttributes(mediaType, id) {
    return Api().get(`/api/media/${mediaType}/${id}/attributes`)
  },
  setMediaAttributes(mediaType, id, values) {
    return Api().put(`/api/media/${mediaType}/${id}/attributes`, { values })
  },
  bulkSetAttributes(mediaType, ids, values) {
    return Api().post('/api/attributes/bulk', { media_type: mediaType, ids, values })
  },

  // Faceted search — see POST /api/media/search
  search(spec) {
    return Api().post('/api/media/search', spec)
  },
}

export default service
