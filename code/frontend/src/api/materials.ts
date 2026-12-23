import { pathId as id, type Id, type Request } from './request';
import type { Material } from './types';

export function createMaterialsApi(request: Request) {
  return {
    upload: (file: File) => {
      const body = new FormData();
      body.append('file', file);
      return request<Material>('/api/materials', { method: 'POST', body });
    },
    getMaterial: (documentId: Id) => request<Material>(`/api/materials/${id(documentId)}`),
  };
}

export type MaterialsApi = ReturnType<typeof createMaterialsApi>;
