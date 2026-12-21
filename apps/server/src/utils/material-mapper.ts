import type { MaterialDetailDTO, MaterialListItemDTO } from '@mp/shared';
import { formatIsoOrNull } from './date.js';

export interface JoinedMaterialRow {
  id: number;
  title: string;
  content: string | null;
  baiduUrl: string | null;
  baiduCode: string | null;
  quarkUrl: string | null;
  quarkCode: string | null;
  linkRemark: string | null;
  coverImage: string | null;
  subjectId: number | null;
  categoryId: number | null;
  subject: string | null;
  category: string | null;
  isTop: number | null;
  sort: number | null;
  status: number | null;
  createTime: Date | null;
  updateTime: Date | null;
  subjectName: string | null;
  categoryName: string | null;
}

function extractTags(row: JoinedMaterialRow): string[] {
  const set = new Set<string>();
  if (row.categoryName?.trim()) {
    set.add(row.categoryName.trim());
  }
  if (row.category?.trim()) {
    for (const part of row.category.split(',')) {
      const cleaned = part.trim();
      if (cleaned) set.add(cleaned);
    }
  }
  return Array.from(set);
}

export function toMaterialListItem(row: JoinedMaterialRow): MaterialListItemDTO {
  return {
    id: row.id,
    title: row.title,
    coverImage: row.coverImage || null,
    subjectId: row.subjectId ?? null,
    subjectName: row.subjectName || row.subject || null,
    categoryId: row.categoryId ?? null,
    categoryName: row.categoryName || row.category || null,
    tags: extractTags(row),
    hasBaidu: Boolean(row.baiduUrl?.trim()),
    hasQuark: Boolean(row.quarkUrl?.trim()),
    isTop: row.isTop ?? 0,
    sort: row.sort ?? 0,
    status: row.status ?? 1,
    createTime: formatIsoOrNull(row.createTime),
    updateTime: formatIsoOrNull(row.updateTime),
  };
}

export function toMaterialDetail(row: JoinedMaterialRow): MaterialDetailDTO {
  return {
    ...toMaterialListItem(row),
    content: row.content ?? null,
    baiduUrl: row.baiduUrl || null,
    baiduCode: row.baiduCode || null,
    quarkUrl: row.quarkUrl || null,
    quarkCode: row.quarkCode || null,
    linkRemark: row.linkRemark || null,
  };
}
