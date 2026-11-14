import Api from './Api'
import { getGameAssetUrl } from '../common/utils'

// Module-level map: game key (steamgriddb_id or slug) -> bust timestamp,
// persists across navigation.
const _assetBusts = {}

export const recordAssetBust = (gameKey) => {
  _assetBusts[gameKey] = Date.now()
}

export const applyAssetBusts = (games) => {
  return games.map((g) => {
    const key = g.key ?? g.steamgriddb_id
    const bust = _assetBusts[key]
    if (!bust) return g
    // Only bust slots the API says exist — keep nulls null so the UI still
    // knows to fall back to the colour block.
    const bustIf = (val, slot) => (val ? getGameAssetUrl(key, slot, bust) : val)
    return {
      ...g,
      hero_url: bustIf(g.hero_url, 'hero_1'),
      banner_url: bustIf(g.banner_url, 'hero_2'),
      logo_url: bustIf(g.logo_url, 'logo_1'),
      icon_url: bustIf(g.icon_url, 'icon_1'),
    }
  })
}

const service = {
  searchSteamGrid(query) {
    return Api().get('/api/steamgrid/search', {
      params: {
        query,
      },
    })
  },
  getGameAssets(gameId) {
    return Api().get(`/api/steamgrid/game/${gameId}/assets`)
  },
  getGameAssetOptions(gameId) {
    return Api().get(`/api/steamgrid/game/${gameId}/assets/options`)
  },
  updateGameAsset(gameId, assetType, url) {
    return Api().put(`/api/games/${gameId}/assets`, { asset_type: assetType, url })
  },
  // Custom games carry their artwork as multipart uploads. The server crops and
  // re-encodes every image, which can outlast the default timeout on large files.
  createCustomGame(formData) {
    return Api().post('/api/games/custom', formData, {
      headers: { 'Content-Type': 'multipart/form-data' },
      timeout: 120000,
    })
  },
  updateCustomGame(gameId, formData) {
    return Api().put(`/api/games/custom/${gameId}`, formData, {
      headers: { 'Content-Type': 'multipart/form-data' },
      timeout: 120000,
    })
  },
  getGames() {
    return Api().get('/api/games')
  },
  getGameVideos(gameId) {
    return Api().get(`/api/games/${gameId}/videos`)
  },
  getGameImages(gameId) {
    return Api().get(`/api/games/${gameId}/images`)
  },
  createGame(gameData) {
    return Api().post('/api/games', gameData)
  },
  createCustomGame({ name, color, release_date }) {
    return Api().post('/api/games', { name, color, release_date })
  },
  updateGame(gameKey, data) {
    return Api().put(`/api/games/${gameKey}`, data)
  },

  // Series (franchise) + collections
  getSeries() {
    return Api().get('/api/game-series')
  },
  createSeries(data) {
    return Api().post('/api/game-series', data)
  },
  updateSeries(id, data) {
    return Api().put(`/api/game-series/${id}`, data)
  },
  deleteSeries(id) {
    return Api().delete(`/api/game-series/${id}`)
  },
  getCollections() {
    return Api().get('/api/game-collections')
  },
  createCollection(data) {
    return Api().post('/api/game-collections', data)
  },
  updateCollection(id, data) {
    return Api().put(`/api/game-collections/${id}`, data)
  },
  deleteCollection(id) {
    return Api().delete(`/api/game-collections/${id}`)
  },
  setGameSeries(gameKey, seriesId, seriesName) {
    return Api().put(`/api/games/${gameKey}/series`, { series_id: seriesId, series_name: seriesName })
  },
  setGameCollections(gameKey, collectionIds) {
    return Api().put(`/api/games/${gameKey}/collections`, { collection_ids: collectionIds })
  },
  uploadCustomAsset(gameKey, assetType, file) {
    const form = new FormData()
    form.append('asset_type', assetType)
    form.append('file', file)
    return Api().put(`/api/games/${gameKey}/custom-asset`, form, {
      headers: { 'Content-Type': 'multipart/form-data' },
    })
  },
  linkVideoToGame(videoId, gameId) {
    return Api().post(`/api/videos/${videoId}/game`, {
      game_id: gameId,
    })
  },
  getVideoGame(videoId) {
    return Api().get(`/api/videos/${videoId}/game`)
  },
  unlinkVideoFromGame(videoId) {
    return Api().delete(`/api/videos/${videoId}/game`)
  },
  deleteGame(gameKey, deleteVideos = false) {
    return Api().delete(`/api/games/${gameKey}`, {
      params: {
        delete_videos: deleteVideos,
      },
    })
  },
  getFolderSuggestions() {
    return Api().get('/api/folder-suggestions')
  },
  dismissFolderSuggestion(folderName) {
    return Api().post(`/api/folder-suggestions/${encodeURIComponent(folderName)}/dismiss`)
  },
  getFolderRules() {
    return Api().get('/api/folder-rules')
  },
  createFolderRule(folderPath, gameId) {
    return Api().post('/api/folder-rules', {
      folder_path: folderPath,
      game_id: gameId,
    })
  },
  deleteFolderRule(ruleId, unlinkVideos = false) {
    return Api().delete(`/api/folder-rules/${ruleId}`, {
      params: {
        unlink_videos: unlinkVideos,
      },
    })
  },
  getImageFolderRules() {
    return Api().get('/api/image-folder-rules')
  },
  createImageFolderRule(folderPath, gameId) {
    return Api().post('/api/image-folder-rules', {
      folder_path: folderPath,
      game_id: gameId,
    })
  },
  deleteImageFolderRule(ruleId, unlinkImages = false) {
    return Api().delete(`/api/image-folder-rules/${ruleId}`, {
      params: {
        unlink_images: unlinkImages,
      },
    })
  },
}

export default service
