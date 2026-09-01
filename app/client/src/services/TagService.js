import Api from './Api'

const service = {
  getTags() {
    return Api().get('/api/tags')
  },
  getTagVideos(tagId) {
    return Api().get(`/api/tags/${tagId}/videos`)
  },
  getTagImages(tagId) {
    return Api().get(`/api/tags/${tagId}/images`)
  },
  createTag(data) {
    return Api().post('/api/tags', data)
  },
  updateTag(tagId, data) {
    return Api().put(`/api/tags/${tagId}`, data)
  },
  deleteTag(tagId, deleteVideos = false, deleteImages = false) {
    return Api().delete(`/api/tags/${tagId}`, {
      params: { delete_videos: deleteVideos, delete_images: deleteImages },
    })
  },
  getVideoTags(videoId) {
    return Api().get(`/api/videos/${videoId}/tags`)
  },
  addTagToVideo(videoId, tagId) {
    return Api().post(`/api/videos/${videoId}/tags`, { tag_id: tagId })
  },
  removeTagFromVideo(videoId, tagId) {
    return Api().delete(`/api/videos/${videoId}/tags/${tagId}`)
  },
  getImageTags(imageId) {
    return Api().get(`/api/images/${imageId}/tags`)
  },
  addTagToImage(imageId, tagId) {
    return Api().post(`/api/images/${imageId}/tags`, { tag_id: tagId })
  },
  removeTagFromImage(imageId, tagId) {
    return Api().delete(`/api/images/${imageId}/tags/${tagId}`)
  },
  bulkAssign(tagId, videoIds) {
    return Api().post('/api/tags/bulk-assign', { tag_id: tagId, video_ids: videoIds })
  },
  bulkRemove(tagId, videoIds) {
    return Api().post('/api/tags/bulk-remove', { tag_id: tagId, video_ids: videoIds })
  },
  bulkAssignImages(tagId, imageIds) {
    return Api().post('/api/tags/bulk-assign-images', { tag_id: tagId, image_ids: imageIds })
  },
  bulkRemoveImages(tagId, imageIds) {
    return Api().post('/api/tags/bulk-remove-images', { tag_id: tagId, image_ids: imageIds })
  },
}

export default service
