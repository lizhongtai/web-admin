import { http } from './request'

export interface UploadedFileDto {
  id: number
  fileName: string
  fileUrl: string
  contentType?: string
  fileSize?: number
}

/** 上传文件（multipart/form-data） */
export function uploadFile(file: File, bizType = 'common') {
  const formData = new FormData()
  formData.append('file', file)
  return http.post<UploadedFileDto>('/api/files/upload', formData, {
    params: { bizType },
    headers: { 'Content-Type': 'multipart/form-data' }
  })
}

/** 获取文件元信息与访问地址 */
export function getFileInfo(id: number) {
  return http.get<UploadedFileDto>(`/api/files/${id}`)
}
