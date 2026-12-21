export interface SubjectAccent {
  soft: string;
  border: string;
  text: string;
}

// 低饱和莫兰迪纸感色板（与克莱因蓝主色自然和谐，无荧光与老气感）
const SUBJECT_ACCENTS: SubjectAccent[] = [
  { soft: '#FAF1F3', border: '#F2DCE2', text: '#9F3A54' }, // 豆沙绯（考研政治）
  { soft: '#EFF5FF', border: '#D7E6FF', text: '#1E4ED8' }, // 雾钴蓝（考研数学）
  { soft: '#F3F1FC', border: '#E2DCF7', text: '#5B4B9E' }, // 雾丁香（考研英语）
  { soft: '#FAF5EB', border: '#EFE3CA', text: '#8E5B24' }, // 暖杏茶（考研教育学）
  { soft: '#EEF7F4', border: '#D3EBE3', text: '#236B58' }, // 鼠尾草（考研专业二）
  { soft: '#EEF6FA', border: '#D4E8F2', text: '#24637D' }, // 烟岚蓝（其他考研）
  { soft: '#F3F5F8', border: '#E3E8EF', text: '#526071' }, // 石板灰（非考研）
];

export function getSubjectAccent(
  subjectId?: number | null,
  subjectName?: string | null,
): SubjectAccent {
  const s = (subjectName || '').trim();
  if (s.includes('政治')) return SUBJECT_ACCENTS[0]!;
  if (s.includes('数学')) return SUBJECT_ACCENTS[1]!;
  if (s.includes('英语')) return SUBJECT_ACCENTS[2]!;
  if (s.includes('教育')) return SUBJECT_ACCENTS[3]!;
  if (s.includes('专业')) return SUBJECT_ACCENTS[4]!;
  if (s.includes('非考研')) return SUBJECT_ACCENTS[6]!;
  if (s.includes('其他')) return SUBJECT_ACCENTS[5]!;
  const idx = Math.abs(Number(subjectId || 0)) % SUBJECT_ACCENTS.length;
  return SUBJECT_ACCENTS[idx]!;
}
