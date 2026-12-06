import { inferSection } from './examSections';

export const SECTION_FOLDER_NAMES = {
  aptitude: 'Aptitude',
  reasoning: 'Reasoning',
  verbal: 'Verbal Ability',
  general: 'General',
};

export const folderNameToSection = (folderName = '') => {
  const normalized = folderName.trim().toLowerCase();
  if (normalized === 'aptitude' || normalized === 'apti') return 'aptitude';
  if (normalized === 'reasoning' || normalized === 'logical reasoning') return 'reasoning';
  if (normalized === 'verbal' || normalized === 'verbal ability' || normalized === 'english') return 'verbal';
  return '';
};

export const getMcqFolderName = (question) => {
  const rawCategory = (question?.category || '').trim();
  const lower = rawCategory.toLowerCase();
  if (rawCategory && lower !== 'general') {
    if (lower === 'aptitude' || lower === 'apti') return 'Aptitude';
    if (lower === 'reasoning' || lower === 'logical reasoning') return 'Reasoning';
    if (lower === 'verbal' || lower === 'verbal ability') return 'Verbal Ability';
    return rawCategory;
  }
  const sectionKey = inferSection(question || {});
  return SECTION_FOLDER_NAMES[sectionKey] || 'General';
};

export const getCodingFolderName = (problem) => {
  const rawCategory = (problem?.category || '').trim();
  return rawCategory || 'Data Structures';
};

export const sortFolderNames = (names, kind = 'mcq') => {
  const priority = kind === 'mcq'
    ? ['Aptitude', 'Reasoning', 'Verbal Ability']
    : ['Data Structures', 'Algorithms'];
  return [...names].sort((a, b) => {
    if (a === 'General' && b !== 'General') return 1;
    if (b === 'General' && a !== 'General') return -1;
    const idxA = priority.indexOf(a);
    const idxB = priority.indexOf(b);
    if (idxA !== -1 && idxB !== -1) return idxA - idxB;
    if (idxA !== -1) return -1;
    if (idxB !== -1) return 1;
    return a.localeCompare(b);
  });
};

export const groupItemsByFolder = (items, kind = 'mcq', extraFolders = []) => {
  const grouped = new Map();
  const getName = kind === 'coding' ? getCodingFolderName : getMcqFolderName;
  items.forEach((item) => {
    const folder = getName(item);
    if (!grouped.has(folder)) grouped.set(folder, []);
    grouped.get(folder).push(item);
  });
  extraFolders.forEach((folder) => {
    const trimmed = String(folder || '').trim();
    if (trimmed && !grouped.has(trimmed)) grouped.set(trimmed, []);
  });
  return sortFolderNames([...grouped.keys()], kind).map((name) => ({
    name,
    items: grouped.get(name) || [],
  }));
};
