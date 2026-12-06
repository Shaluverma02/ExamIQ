import { inferSection, SECTION_LABELS } from '../../utils/examSections';
import {
  folderNameToSection,
  getMcqFolderName,
  getCodingFolderName,
  sortFolderNames,
} from '../../utils/questionFolders';
import '../../styles/faculty.css';
import React, { useContext, useEffect, useMemo, useState } from 'react';
import API, { codingAPI, questionAPI } from '../../services/api';
import { AuthContext } from '../../context/AuthContext';
import {
  Trash2,
  Edit3,
  Sparkles,
  Code2,
  Plus,
  X,
  FileJson,
  Search,
  Filter,
  RefreshCw,
  Eye,
  FileQuestion,
  CheckCircle2,
  AlertTriangle,
  Info,
  BookOpen,
  Folder,
  FolderOpen,
  FolderPlus,
  ChevronRight,
  ChevronDown,
  Upload,
} from 'lucide-react';
import { toast } from 'react-toastify';
import AIQuestionGeneratorModal from '../../components/AIQuestionGeneratorModal';
import JsonImportModal from '../../components/JsonImportModal';
import ConfirmDialog from '../../components/common/ConfirmDialog';

const LANGUAGES = [
  { label: 'JavaScript', value: 'javascript' },
  { label: 'Python', value: 'python' },
  { label: 'Java', value: 'java' },
  { label: 'C++', value: 'cpp' },
  { label: 'C', value: 'c' },
];

const DEFAULT_STARTER_CODE = {
  javascript: `const fs = require('fs');\nconst input = fs.readFileSync(0, 'utf8').trim();\n\n// Write your solution here\n`,
  python: `import sys\ninput_data = sys.stdin.read().strip()\n\n# Write your solution here\n`,
  java: `import java.util.*;\n\npublic class Main {\n public static void main(String[] args) {\n Scanner sc = new Scanner(System.in);\n // Write your solution here\n }\n}`,
  cpp: `#include <bits/stdc++.h>\nusing namespace std;\n\nint main() {\n // Write your solution here\n return 0;\n}`,
  c: `#include <stdio.h>\n\nint main() {\n // Write your solution here\n return 0;\n}`,
};

const createEmptyTestCase = (isHidden = false) => ({
  input: '',
  expectedOutput: '',
  isHidden,
  weight: 1,
});

const createDefaultStarterCode = () =>
  LANGUAGES.map((lang) => ({
    language: lang.value,
    code: DEFAULT_STARTER_CODE[lang.value],
  }));

const QuestionBank = ({ defaultTab = 'mcq' }) => {
  const { user, activeCollege } = useContext(AuthContext);
  const [activeTab, setActiveTab] = useState(defaultTab);

  const [questions, setQuestions] = useState([]);
  const [problems, setProblems] = useState([]);

  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [selectedMcqIds, setSelectedMcqIds] = useState([]);
  const [selectedCodingIds, setSelectedCodingIds] = useState([]);
  const [bulkDeleteTarget, setBulkDeleteTarget] = useState(null);
  const [bulkDeleting, setBulkDeleting] = useState(false);
  const [showNewFolderModal, setShowNewFolderModal] = useState(false);
  const [newFolderName, setNewFolderName] = useState('');
  const [importTargetFolder, setImportTargetFolder] = useState('');
  const [expandedFolders, setExpandedFolders] = useState({});

  const folderStorageKey = `qb_folders_${user?._id || user?.id || 'anon'}_${activeCollege?._id || 'default'}`;
  const [customFolders, setCustomFolders] = useState([]);

  useEffect(() => {
    try {
      const saved = JSON.parse(localStorage.getItem(folderStorageKey) || '[]');
      setCustomFolders(Array.isArray(saved) ? saved : []);
    } catch {
      setCustomFolders([]);
    }
  }, [folderStorageKey]);

  const persistCustomFolders = (updater) => {
    setCustomFolders((prev) => {
      const next = typeof updater === 'function' ? updater(prev) : updater;
      try {
        localStorage.setItem(folderStorageKey, JSON.stringify(next));
      } catch {
        // Ignore storage quota errors
      }
      return next;
    });
  };

  // Search & Filter States
  const [search, setSearch] = useState('');
  const [difficultyFilter, setDifficultyFilter] = useState('');
  const [typeFilter, setTypeFilter] = useState('');
  const [categoryFilter, setCategoryFilter] = useState('');
  const [sectionFilter, setSectionFilter] = useState('');

  // Modals State
  const [showAiModal, setShowAiModal] = useState(false);
  const [showImportModal, setShowImportModal] = useState(false);
  const [showMcqModal, setShowMcqModal] = useState(false);
  const [editingMcqId, setEditingMcqId] = useState(null);
  const [selectedQuestion, setSelectedQuestion] = useState(null); // Preview Drawer

  // MCQ Form State
  const [mcqForm, setMcqForm] = useState({
    questionText: '',
    optionA: '',
    optionB: '',
    optionC: '',
    optionD: '',
    correctAnswer: 'A',
    marks: 2,
    negativeMarks: 0,
    difficulty: 'easy',
    category: 'General',
    section: 'general',
    topic: 'General',
    explanation: '',
  });

  // Coding Form State
  const [showCodingModal, setShowCodingModal] = useState(false);
  const [editingCodingId, setEditingCodingId] = useState(null);
  const [codingForm, setCodingForm] = useState({
    title: '',
    description: '',
    inputFormat: '',
    outputFormat: '',
    constraints: '',
    difficulty: 'easy',
    category: 'Data Structures',
    topic: 'Arrays',
    tags: '',
    marks: 10,
    timeLimit: 2,
    memoryLimit: 128,
    allowedLanguages: ['javascript', 'python', 'java', 'cpp', 'c'],
    starterCode: createDefaultStarterCode(),
    testCases: [createEmptyTestCase(false), createEmptyTestCase(true)],
  });

  useEffect(() => {
    fetchBankData();
  }, []);

  const fetchBankData = async () => {
    try {
      setLoading(true);
      const [qRes, cRes] = await Promise.all([
        questionAPI.getAll(),
        codingAPI.getAll(),
      ]);
      const nextQuestions = qRes.data.questions || [];
      const nextProblems = cRes.data.problems || [];
      setQuestions(nextQuestions);
      setProblems(nextProblems);
      const validMcqSet = new Set(nextQuestions.map((q) => q._id));
      const validCodingSet = new Set(nextProblems.map((p) => p._id));
      setSelectedMcqIds((prev) => prev.filter((id) => validMcqSet.has(id)));
      setSelectedCodingIds((prev) => prev.filter((id) => validCodingSet.has(id)));
    } catch (err) {
      console.error(err);
      toast.error(err.response?.data?.message || 'Failed to load question bank');
    } finally {
      setLoading(false);
    }
  };

  const resetMcqForm = (folderName = '') => {
    const mappedSection = folderNameToSection(folderName);
    setMcqForm({
      questionText: '',
      optionA: '',
      optionB: '',
      optionC: '',
      optionD: '',
      correctAnswer: 'A',
      marks: 2,
      negativeMarks: 0,
      difficulty: 'easy',
      category: folderName || 'General',
      section: mappedSection || 'general',
      topic: 'General',
      explanation: '',
    });
    setEditingMcqId(null);
  };

  const resetCodingForm = (folderName = '') => {
    setCodingForm({
      title: '',
      description: '',
      inputFormat: '',
      outputFormat: '',
      constraints: '',
      difficulty: 'easy',
      category: folderName || 'Data Structures',
      topic: 'Arrays',
      tags: folderName ? folderName : '',
      marks: 10,
      timeLimit: 2,
      memoryLimit: 128,
      allowedLanguages: ['javascript', 'python', 'java', 'cpp', 'c'],
      starterCode: createDefaultStarterCode(),
      testCases: [createEmptyTestCase(false), createEmptyTestCase(true)],
    });
    setEditingCodingId(null);
  };

  // MCQ CREATE / UPDATE
  const handleSaveMcq = async (e) => {
    e.preventDefault();
    if (!mcqForm.questionText.trim()) {
      toast.warning('Question text is required');
      return;
    }

    try {
      setSaving(true);
      const options = [
        { optionText: mcqForm.optionA, isCorrect: mcqForm.correctAnswer === 'A' },
        { optionText: mcqForm.optionB, isCorrect: mcqForm.correctAnswer === 'B' },
        { optionText: mcqForm.optionC, isCorrect: mcqForm.correctAnswer === 'C' },
        { optionText: mcqForm.optionD, isCorrect: mcqForm.correctAnswer === 'D' },
      ];

      const payload = {
        questionText: mcqForm.questionText,
        section: mcqForm.section,
        options,
        marks: Number(mcqForm.marks),
        negativeMarks: Number(mcqForm.negativeMarks),
        difficulty: mcqForm.difficulty,
        category: mcqForm.category || 'General',
        topic: mcqForm.topic || 'General',
        explanation: mcqForm.explanation,
      };

      if (editingMcqId) {
        await API.put(`/questions/${editingMcqId}`, payload);
        toast.success('MCQ Question updated successfully');
      } else {
        await API.post('/questions', payload);
        toast.success('MCQ Question added to bank');
      }

      setShowMcqModal(false);
      resetMcqForm();
      fetchBankData();
    } catch (err) {
      console.error(err);
      toast.error(err.response?.data?.message || 'Failed to save MCQ');
    } finally {
      setSaving(false);
    }
  };

  const handleOpenEditMcq = (q) => {
    setEditingMcqId(q._id);
    const optA = q.options?.[0]?.optionText || '';
    const optB = q.options?.[1]?.optionText || '';
    const optC = q.options?.[2]?.optionText || '';
    const optD = q.options?.[3]?.optionText || '';

    let correctLetter = 'A';
    if (q.options?.[1]?.isCorrect) correctLetter = 'B';
    else if (q.options?.[2]?.isCorrect) correctLetter = 'C';
    else if (q.options?.[3]?.isCorrect) correctLetter = 'D';

    setMcqForm({
      questionText: q.questionText || '',
      optionA: optA,
      optionB: optB,
      optionC: optC,
      optionD: optD,
      correctAnswer: correctLetter,
      marks: q.marks || 2,
      negativeMarks: q.negativeMarks || 0,
      difficulty: q.difficulty || 'easy',
      category: q.category || 'General',
      section: inferSection(q),
      topic: q.topic || 'General',
      explanation: q.explanation || '',
    });
    setShowMcqModal(true);
  };

  // CODING - CREATE / UPDATE
  const handleSaveCoding = async (e) => {
    e.preventDefault();
    if (!codingForm.title.trim()) {
      toast.warning('Problem title is required');
      return;
    }
    if (!codingForm.description.trim()) {
      toast.warning('Problem description is required');
      return;
    }

    try {
      setSaving(true);
      const validTestCases = codingForm.testCases.filter(
        (tc) => (tc.input && tc.input.trim() !== '') || (tc.expectedOutput && tc.expectedOutput.trim() !== '')
      );

      const payload = {
        title: codingForm.title,
        description: codingForm.description,
        inputFormat: codingForm.inputFormat,
        outputFormat: codingForm.outputFormat,
        constraints: codingForm.constraints,
        difficulty: codingForm.difficulty,
        category: codingForm.category,
        topic: codingForm.topic,
        tags: codingForm.tags ? codingForm.tags.split(',').map((t) => t.trim()) : [],
        marks: Number(codingForm.marks),
        timeLimit: Number(codingForm.timeLimit),
        memoryLimit: Number(codingForm.memoryLimit),
        allowedLanguages: codingForm.allowedLanguages,
        starterCode: codingForm.starterCode,
        testCases: validTestCases,
      };

      if (editingCodingId) {
        await API.put(`/coding/${editingCodingId}`, payload);
        toast.success('Coding problem updated');
      } else {
        await API.post('/coding', payload);
        toast.success('Coding problem added to bank');
      }

      setShowCodingModal(false);
      resetCodingForm();
      fetchBankData();
    } catch (err) {
      console.error(err);
      toast.error(err.response?.data?.message || 'Failed to save coding problem');
    } finally {
      setSaving(false);
    }
  };

  const handleEditCoding = async (id) => {
    try {
      const res = await API.get(`/coding/${id}`);
      const problem = res.data.problem;
      const testCases = res.data.testCases || [];

      setEditingCodingId(problem._id);
      setCodingForm({
        title: problem.title || '',
        description: problem.description || '',
        inputFormat: problem.inputFormat || '',
        outputFormat: problem.outputFormat || '',
        constraints: problem.constraints || '',
        difficulty: problem.difficulty || 'easy',
        category: problem.category || 'Data Structures',
        topic: problem.topic || 'Arrays',
        tags: Array.isArray(problem.tags) ? problem.tags.join(', ') : '',
        marks: problem.marks ?? 10,
        timeLimit: problem.timeLimit ?? 2,
        memoryLimit: problem.memoryLimit ?? 128,
        allowedLanguages: Array.isArray(problem.allowedLanguages) ? problem.allowedLanguages : ['javascript', 'python', 'java', 'cpp', 'c'],
        starterCode: Array.isArray(problem.starterCode) && problem.starterCode.length > 0 ? problem.starterCode : createDefaultStarterCode(),
        testCases: testCases.length > 0 ? testCases.map((tc) => ({ input: tc.input || '', expectedOutput: tc.expectedOutput || '', isHidden: !!tc.isHidden, weight: tc.weight || 1 })) : [createEmptyTestCase(false), createEmptyTestCase(true)],
      });
      setShowCodingModal(true);
    } catch (err) {
      toast.error('Failed to load coding problem');
    }
  };

  const handleDeleteQuestion = async (id) => {
    if (!window.confirm('Are you sure you want to delete this question?')) return;
    try {
      await API.delete(`/questions/${id}`);
      toast.info('Question deleted');
      fetchBankData();
    } catch (err) {
      toast.error(err.response?.data?.message || 'Failed to delete question');
    }
  };

  const handleDeleteCoding = async (id) => {
    if (!window.confirm('Delete this coding problem? Associated test cases will also be deleted.')) return;
    try {
      await API.delete(`/coding/${id}`);
      toast.info('Coding problem deleted');
      fetchBankData();
    } catch (err) {
      toast.error(err.response?.data?.message || 'Failed to delete coding problem');
    }
  };

  const toggleMcqSelection = (id) => {
    setSelectedMcqIds((prev) => (prev.includes(id) ? prev.filter((item) => item !== id) : [...prev, id]));
  };

  const toggleCodingSelection = (id) => {
    setSelectedCodingIds((prev) => (prev.includes(id) ? prev.filter((item) => item !== id) : [...prev, id]));
  };

  const toggleSelectAllFiltered = (visibleIds, selectedIds, setSelectedIds) => {
    if (visibleIds.length === 0) return;
    const allSelected = visibleIds.every((id) => selectedIds.includes(id));
    if (allSelected) {
      const visibleSet = new Set(visibleIds);
      setSelectedIds((prev) => prev.filter((id) => !visibleSet.has(id)));
    } else {
      setSelectedIds((prev) => [...new Set([...prev, ...visibleIds])]);
    }
  };

  const handleConfirmBulkDelete = async () => {
    if (!bulkDeleteTarget) return;
    const isMcq = bulkDeleteTarget === 'mcq';
    const ids = isMcq ? selectedMcqIds : selectedCodingIds;
    if (ids.length === 0) {
      setBulkDeleteTarget(null);
      return;
    }

    try {
      setBulkDeleting(true);
      const res = isMcq ? await questionAPI.bulkDelete(ids) : await codingAPI.bulkDelete(ids);
      toast.success(res.data?.message || `${ids.length} item(s) deleted`);
      if (isMcq) setSelectedMcqIds([]);
      else setSelectedCodingIds([]);
      setBulkDeleteTarget(null);
      await fetchBankData();
    } catch (err) {
      toast.error(err.response?.data?.message || 'Failed to delete selected items');
    } finally {
      setBulkDeleting(false);
    }
  };

  // Filtered lists
  const filteredQuestions = questions.filter((q) => {
    const matchesSearch = (q.questionText || '').toLowerCase().includes(search.toLowerCase());
    const matchesDifficulty = !difficultyFilter || q.difficulty === difficultyFilter;
    const matchesType = !typeFilter || (q.questionType || 'single') === typeFilter;
    const matchesCategory = !categoryFilter || (q.category || '').toLowerCase().includes(categoryFilter.toLowerCase());
    return matchesSearch && matchesDifficulty && matchesType && matchesCategory && (!sectionFilter || inferSection(q) === sectionFilter);
  });

  const filteredProblems = problems.filter((p) => {
    const matchesSearch = (p.title || '').toLowerCase().includes(search.toLowerCase()) || (p.description || '').toLowerCase().includes(search.toLowerCase());
    const matchesDifficulty = !difficultyFilter || p.difficulty === difficultyFilter;
    const matchesCategory = !categoryFilter || (p.category || '').toLowerCase().includes(categoryFilter.toLowerCase());
    return matchesSearch && matchesDifficulty && matchesCategory;
  });

  const isAdminUser = ['admin', 'college_admin'].includes(user?.role);
  const currentUserId = String(user?._id || user?.id || '');
  const canDeleteCoding = (problem) => isAdminUser || String(problem?.createdBy?._id || problem?.createdBy || '') === currentUserId;
  const deletableProblems = filteredProblems.filter(canDeleteCoding);
  const hasActiveFilter = Boolean(search.trim() || difficultyFilter || typeFilter || categoryFilter.trim() || sectionFilter);

  const mcqFolders = useMemo(() => {
    const grouped = new Map();
    filteredQuestions.forEach((q) => {
      const folder = getMcqFolderName(q);
      if (!grouped.has(folder)) grouped.set(folder, []);
      grouped.get(folder).push(q);
    });
    if (!search.trim() && !difficultyFilter && !typeFilter && !sectionFilter) {
      customFolders.forEach((folder) => {
        if (!categoryFilter.trim() || folder.toLowerCase().includes(categoryFilter.toLowerCase())) {
          if (!grouped.has(folder)) grouped.set(folder, []);
        }
      });
    }
    return sortFolderNames([...grouped.keys()], 'mcq').map((name) => ({
      name,
      items: grouped.get(name) || [],
    }));
  }, [filteredQuestions, customFolders, search, difficultyFilter, typeFilter, categoryFilter, sectionFilter]);

  const codingFolders = useMemo(() => {
    const grouped = new Map();
    filteredProblems.forEach((p) => {
      const folder = getCodingFolderName(p);
      if (!grouped.has(folder)) grouped.set(folder, []);
      grouped.get(folder).push(p);
    });
    if (!search.trim() && !difficultyFilter) {
      customFolders.forEach((folder) => {
        if (!categoryFilter.trim() || folder.toLowerCase().includes(categoryFilter.toLowerCase())) {
          if (!grouped.has(folder)) grouped.set(folder, []);
        }
      });
    }
    return sortFolderNames([...grouped.keys()], 'coding').map((name) => ({
      name,
      items: grouped.get(name) || [],
    }));
  }, [filteredProblems, customFolders, search, difficultyFilter, categoryFilter]);

  const isFolderOpen = (tabKey, folderName, index) => {
    if (hasActiveFilter) return true;
    const key = `${tabKey}:${folderName}`;
    if (Object.hasOwn(expandedFolders, key)) return expandedFolders[key];
    return index === 0;
  };

  const toggleFolder = (tabKey, folderName, index) => {
    const key = `${tabKey}:${folderName}`;
    setExpandedFolders((prev) => {
      const currentlyOpen = Object.hasOwn(prev, key) ? prev[key] : index === 0;
      return { ...prev, [key]: !currentlyOpen };
    });
  };

  const setAllFoldersExpanded = (tabKey, folders, open) => {
    setExpandedFolders((prev) => {
      const next = { ...prev };
      folders.forEach((folder) => {
        next[`${tabKey}:${folder.name}`] = open;
      });
      return next;
    });
  };

  const registerFolder = (name) => {
    const trimmed = name.trim();
    if (!trimmed) return '';
    persistCustomFolders((prev) => (prev.some((f) => f.toLowerCase() === trimmed.toLowerCase()) ? prev : [...prev, trimmed]));
    setExpandedFolders((prev) => ({
      ...prev,
      [`mcq:${trimmed}`]: true,
      [`coding:${trimmed}`]: true,
    }));
    return trimmed;
  };

  const removeCustomFolder = (folderName) => {
    persistCustomFolders((prev) => prev.filter((f) => f !== folderName));
    toast.info(`Folder "${folderName}" removed`);
  };

  const openImportForFolder = (folderName = '') => {
    setImportTargetFolder(folderName);
    setShowImportModal(true);
  };

  const handleCreateFolder = (andImport = false) => {
    const trimmed = newFolderName.trim();
    if (!trimmed) {
      toast.warning('Please enter a folder name');
      return;
    }
    const created = registerFolder(trimmed);
    setNewFolderName('');
    setShowNewFolderModal(false);
    if (andImport) {
      openImportForFolder(created);
    } else {
      toast.success(`Folder "${created}" created`);
    }
  };

  return (
    <div className="workspace-page faculty-workspace">
      {/* Header Bar */}
      <div className="d-flex justify-content-between align-items-center mb-4 flex-wrap gap-3">
        <div>
          <h1 className="page-title fw-bold text-body m-0 d-flex align-items-center gap-2">
            <BookOpen size={28} className="text-primary" /> Question Bank
          </h1>
          <p className="text-muted small m-0">Manage and organize your assessment questions</p>
        </div>

        <div className="d-flex gap-2 flex-wrap align-items-center">
          <button
            type="button"
            className="btn btn-outline-primary fw-bold btn-sm rounded-pill px-3 d-flex align-items-center gap-2 shadow-sm"
            onClick={() => {
              setNewFolderName('');
              setShowNewFolderModal(true);
            }}
            title="Create a new category folder and import questions into it"
          >
            <FolderPlus size={16} /> New Folder
          </button>

          <button
            type="button"
            className="btn btn-info fw-bold btn-sm rounded-pill px-3 text-dark d-flex align-items-center gap-2 shadow-sm"
            onClick={() => openImportForFolder('')}
            title="Import questions from JSON file"
          >
            <FileJson size={16} /> Import JSON File
          </button>

          <button
            className="btn btn-primary fw-bold btn-sm rounded-pill px-3 d-flex align-items-center gap-2 shadow-sm"
            onClick={() => setShowAiModal(true)}
          >
            <Sparkles size={16} /> Generate with AI
          </button>

          <button
            className="btn btn-warning fw-bold btn-sm rounded-pill px-3 text-dark d-flex align-items-center gap-1"
            onClick={() => {
              resetMcqForm();
              setShowMcqModal(true);
            }}
          >
            <Plus size={16} /> Add Question
          </button>

          <button
            className="btn btn-info fw-bold btn-sm rounded-pill px-3 d-flex align-items-center gap-1 text-dark"
            onClick={() => {
              resetCodingForm();
              setShowCodingModal(true);
            }}
          >
            <Code2 size={16} /> Add Coding Problem
          </button>
        </div>
      </div>

      {/* Tabs Bar */}
      <ul className="nav nav-tabs border mb-4">
        <li className="nav-item">
          <button
            className={`nav-link fw-bold ${activeTab === 'mcq' ? 'active bg-body-tertiary text-body border' : 'text-muted'}`}
            onClick={() => setActiveTab('mcq')}
          >
            MCQ & Objective ({questions.length})
          </button>
        </li>
        <li className="nav-item">
          <button
            className={`nav-link fw-bold ${activeTab === 'coding' ? 'active bg-body-tertiary text-body border' : 'text-muted'}`}
            onClick={() => setActiveTab('coding')}
          >
            Coding Problems ({problems.length})
          </button>
        </li>
      </ul>

      {/* Filter & Search Bar */}
      <div className="card p-3 mb-4 rounded-3 border">
        <div className="row g-2 align-items-center">
          <div className="col-12 col-md-4">
            <div className="input-group input-group-sm">
              <span className="input-group-text bg-body-tertiary border text-muted">
                <Search size={15} />
              </span>
              <input
                type="text"
                className="form-control bg-body-tertiary border text-body"
                placeholder="Search questions by text or keyword..."
                value={search}
                onChange={(e) => setSearch(e.target.value)}
              />
            </div>
          </div>

          <div className="col-6 col-md-2">
            <select
              className="form-select form-select-sm bg-body-tertiary border text-body"
              value={difficultyFilter}
              onChange={(e) => setDifficultyFilter(e.target.value)}
            >
              <option value="">All Difficulties</option>
              <option value="easy">Easy</option>
              <option value="medium">Medium</option>
              <option value="hard">Hard</option>
            </select>
          </div>

          <div className="col-6 col-md-2">
            <select
              className="form-select form-select-sm bg-body-tertiary border text-body"
              value={typeFilter}
              onChange={(e) => setTypeFilter(e.target.value)}
            >
              <option value="">All Types</option>
              <option value="single">Single Choice (MCQ)</option>
              <option value="multiple">Multiple Choice</option>
              <option value="boolean">True / False</option>
            </select>
          </div>

          {activeTab === 'mcq' && <div className="col-6 col-md-2"><select className="form-select form-select-sm" aria-label="Filter question section" value={sectionFilter} onChange={e => setSectionFilter(e.target.value)}><option value="">All sections</option>{Object.entries(SECTION_LABELS).map(([id, label]) => <option key={id} value={id}>{label}</option>)}</select></div>}
          <div className="col-6 col-md-2">
            <input
              type="text"
              className="form-control form-control-sm bg-body-tertiary border text-body"
              placeholder="Filter Category..."
              value={categoryFilter}
              onChange={(e) => setCategoryFilter(e.target.value)}
            />
          </div>

          <div className="col-6 col-md-2">
            <button
              className="btn btn-outline-secondary btn-sm w-100 fw-semibold d-flex align-items-center justify-content-center gap-1"
              onClick={() => {
                setSearch('');
                setDifficultyFilter('');
                setTypeFilter('');
                setCategoryFilter('');
                setSectionFilter('');
              }}
            >
              <RefreshCw size={14} /> Reset
            </button>
          </div>
        </div>
      </div>

      {/* Loading State */}
      {loading && (
        <div className="text-center py-5">
          <div className="spinner-border text-primary" role="status">
            <span className="visually-hidden">Loading question bank...</span>
          </div>
          <p className="text-muted small mt-2">Loading question bank repository...</p>
        </div>
      )}

      {/* TAB 1: MCQ & OBJECTIVE QUESTIONS (FOLDER VIEW) */}
      {!loading && activeTab === 'mcq' && (
        <>
          {mcqFolders.length === 0 ? (
            <div className="card text-center py-5 text-muted rounded-3 border">
              <FileQuestion size={48} className="text-secondary mb-3 opacity-50" />
              <h5 className="fw-bold text-body mb-1">No Question Folders Found</h5>
              <p className="small text-muted mb-4">Create a folder or add questions to organize your bank by category.</p>
              <div className="d-flex justify-content-center flex-wrap gap-2">
                <button
                  type="button"
                  className="btn btn-primary btn-sm rounded-pill fw-bold px-3 d-flex align-items-center gap-1"
                  onClick={() => {
                    setNewFolderName('');
                    setShowNewFolderModal(true);
                  }}
                >
                  <FolderPlus size={16} /> New Folder
                </button>
                <button
                  className="btn btn-warning btn-sm rounded-pill fw-bold px-3 text-dark d-flex align-items-center gap-1"
                  onClick={() => {
                    resetMcqForm();
                    setShowMcqModal(true);
                  }}
                >
                  <Plus size={16} /> Add Question
                </button>
                <button
                  className="btn btn-outline-secondary btn-sm rounded-pill fw-bold px-3 d-flex align-items-center gap-2"
                  onClick={() => openImportForFolder('')}
                >
                  <FileJson size={16} /> Import JSON
                </button>
              </div>
            </div>
          ) : (
            <>
              <div className="d-flex flex-wrap align-items-center justify-content-between gap-2 mb-3">
                <div className="d-flex align-items-center gap-2 small text-muted">
                  <Folder size={16} className="text-primary" />
                  <span><strong>{mcqFolders.length}</strong> folder{mcqFolders.length === 1 ? '' : 's'} · <strong>{filteredQuestions.length}</strong> question{filteredQuestions.length === 1 ? '' : 's'}</span>
                </div>
                <div className="d-flex flex-wrap align-items-center gap-2">
                  <button
                    type="button"
                    className="btn btn-outline-secondary btn-sm"
                    onClick={() => setAllFoldersExpanded('mcq', mcqFolders, true)}
                  >
                    Expand all
                  </button>
                  <button
                    type="button"
                    className="btn btn-outline-secondary btn-sm"
                    onClick={() => setAllFoldersExpanded('mcq', mcqFolders, false)}
                  >
                    Collapse all
                  </button>
                </div>
              </div>

              {selectedMcqIds.length > 0 && (
                <div className="alert alert-danger d-flex flex-wrap align-items-center justify-content-between gap-2 mb-3 py-2 px-3" role="region" aria-label="Bulk question actions">
                  <span className="small fw-semibold">
                    {selectedMcqIds.length} question{selectedMcqIds.length === 1 ? '' : 's'} selected
                  </span>
                  <div className="d-flex align-items-center gap-2">
                    <button
                      type="button"
                      className="btn btn-outline-secondary btn-sm"
                      onClick={() => setSelectedMcqIds([])}
                    >
                      Clear selection
                    </button>
                    <button
                      type="button"
                      className="btn btn-danger btn-sm fw-semibold d-flex align-items-center gap-1"
                      onClick={() => setBulkDeleteTarget('mcq')}
                    >
                      <Trash2 size={14} /> Delete Selected ({selectedMcqIds.length})
                    </button>
                  </div>
                </div>
              )}

              <div className="qb-folder-stack">
                {mcqFolders.map((folder, folderIdx) => {
                  const open = isFolderOpen('mcq', folder.name, folderIdx);
                  const folderIds = folder.items.map((q) => q._id);
                  const allFolderSelected = folderIds.length > 0 && folderIds.every((id) => selectedMcqIds.includes(id));
                  const isCustomEmpty = folder.items.length === 0 && customFolders.includes(folder.name);

                  return (
                    <section key={folder.name} className="qb-folder-card" aria-label={`Folder ${folder.name}`}>
                      <div className={`qb-folder-header ${open ? 'is-open' : ''}`}>
                        <button
                          type="button"
                          className="qb-folder-toggle"
                          aria-expanded={open}
                          onClick={() => toggleFolder('mcq', folder.name, folderIdx)}
                        >
                          {open ? <ChevronDown size={18} className="text-muted flex-shrink-0" /> : <ChevronRight size={18} className="text-muted flex-shrink-0" />}
                          <span className="qb-folder-icon">
                            {open ? <FolderOpen size={19} /> : <Folder size={19} />}
                          </span>
                          <div className="min-w-0">
                            <div className="fw-bold text-body text-truncate">{folder.name}</div>
                            <div className="small text-muted">
                              {folder.items.length} question{folder.items.length === 1 ? '' : 's'}
                            </div>
                          </div>
                        </button>

                        <div className="qb-folder-actions">
                          {folderIds.length > 0 && (
                            <label className="form-check d-flex align-items-center gap-1 m-0 me-2 small" style={{ cursor: 'pointer' }}>
                              <input
                                type="checkbox"
                                className="form-check-input m-0"
                                aria-label={`Select all questions in ${folder.name}`}
                                checked={allFolderSelected}
                                ref={(node) => {
                                  if (!node) return;
                                  const selectedInFolder = folderIds.filter((id) => selectedMcqIds.includes(id)).length;
                                  node.indeterminate = selectedInFolder > 0 && selectedInFolder < folderIds.length;
                                }}
                                onChange={() => toggleSelectAllFiltered(folderIds, selectedMcqIds, setSelectedMcqIds)}
                              />
                              <span className="text-muted">Select all</span>
                            </label>
                          )}
                          <button
                            type="button"
                            className="btn btn-outline-info btn-sm d-flex align-items-center gap-1"
                            onClick={() => openImportForFolder(folder.name)}
                            title={`Import questions into ${folder.name}`}
                          >
                            <Upload size={14} /> Import
                          </button>
                          <button
                            type="button"
                            className="btn btn-outline-primary btn-sm d-flex align-items-center gap-1"
                            onClick={() => {
                              resetMcqForm(folder.name);
                              setShowMcqModal(true);
                            }}
                          >
                            <Plus size={14} /> Add
                          </button>
                          {isCustomEmpty && (
                            <button
                              type="button"
                              className="btn btn-outline-danger btn-sm"
                              title="Remove empty folder"
                              aria-label={`Remove empty folder ${folder.name}`}
                              onClick={() => removeCustomFolder(folder.name)}
                            >
                              <Trash2 size={14} />
                            </button>
                          )}
                        </div>
                      </div>

                      {open && (
                        <div className="qb-folder-body">
                          {folder.items.length === 0 ? (
                            <div className="text-center py-4 text-muted small">
                              <p className="mb-2">No MCQ questions in <strong>{folder.name}</strong> yet.</p>
                              <div className="d-flex justify-content-center gap-2">
                                <button
                                  type="button"
                                  className="btn btn-info btn-sm text-dark fw-semibold d-flex align-items-center gap-1"
                                  onClick={() => openImportForFolder(folder.name)}
                                >
                                  <Upload size={14} /> Import into {folder.name}
                                </button>
                                <button
                                  type="button"
                                  className="btn btn-warning btn-sm text-dark fw-semibold d-flex align-items-center gap-1"
                                  onClick={() => {
                                    resetMcqForm(folder.name);
                                    setShowMcqModal(true);
                                  }}
                                >
                                  <Plus size={14} /> Add Question
                                </button>
                              </div>
                            </div>
                          ) : (
                            <div className="table-responsive m-0">
                              <table className="table table-hover align-middle m-0" style={{ fontSize: '0.88rem' }}>
                                <thead>
                                  <tr className="text-muted text-uppercase fs-7 border-bottom border">
                                    <th className="py-3 ps-3" style={{ width: 42 }}>
                                      <input
                                        type="checkbox"
                                        className="form-check-input"
                                        aria-label={`Select all questions in ${folder.name}`}
                                        checked={allFolderSelected}
                                        ref={(node) => {
                                          if (!node) return;
                                          const selectedInFolder = folderIds.filter((id) => selectedMcqIds.includes(id)).length;
                                          node.indeterminate = selectedInFolder > 0 && selectedInFolder < folderIds.length;
                                        }}
                                        onChange={() => toggleSelectAllFiltered(folderIds, selectedMcqIds, setSelectedMcqIds)}
                                      />
                                    </th>
                                    <th className="py-3" style={{ width: 45 }}>#</th>
                                    <th className="py-3">Question Text</th>
                                    <th className="py-3">Type</th>
                                    <th className="py-3">Difficulty</th>
                                    <th className="py-3">Section / Topic</th>
                                    <th className="py-3">Marks</th>
                                    <th className="py-3 pe-3 text-end">Actions</th>
                                  </tr>
                                </thead>
                                <tbody>
                                  {folder.items.map((q, idx) => (
                                    <tr key={q._id} className={selectedMcqIds.includes(q._id) ? 'table-active' : ''}>
                                      <td className="ps-3">
                                        <input
                                          type="checkbox"
                                          className="form-check-input"
                                          aria-label={`Select question ${idx + 1} in ${folder.name}`}
                                          checked={selectedMcqIds.includes(q._id)}
                                          onChange={() => toggleMcqSelection(q._id)}
                                        />
                                      </td>
                                      <td className="text-muted fw-bold">{idx + 1}</td>
                                      <td className="py-3">
                                        <div className="fw-semibold text-body text-truncate" style={{ maxWidth: 380 }}>
                                          {q.questionText}
                                        </div>
                                      </td>
                                      <td>
                                        <span className="badge bg-secondary font-monospace text-uppercase">
                                          {q.questionType || 'single'}
                                        </span>
                                      </td>
                                      <td>
                                        <span className={`badge ${q.difficulty === 'easy' ? 'bg-success' : q.difficulty === 'hard' ? 'bg-danger' : 'bg-warning'}`}>
                                          {q.difficulty}
                                        </span>
                                      </td>
                                      <td>
                                        <span className="badge bg-primary mb-1">{SECTION_LABELS[inferSection(q)]}</span><br/>
                                        <span className="small text-muted">{q.topic || 'General'}</span>
                                      </td>
                                      <td>
                                        <span className="fw-bold text-info">{q.marks} pts</span>
                                        {q.negativeMarks > 0 && <span className="text-danger small ms-1">(-{q.negativeMarks})</span>}
                                      </td>
                                      <td className="pe-3 text-end py-3">
                                        <div className="d-flex justify-content-end align-items-center gap-1">
                                          <button
                                            className="btn btn-sm btn-outline-info p-1 px-2 border-0"
                                            title="View Details"
                                            aria-label="View Details"
                                            onClick={() => setSelectedQuestion(q)}
                                          >
                                            <Eye size={16} />
                                          </button>
                                          <button
                                            className="btn btn-sm btn-outline-primary p-1 px-2 border-0"
                                            title="Edit Question"
                                            aria-label="Edit Question"
                                            onClick={() => handleOpenEditMcq(q)}
                                          >
                                            <Edit3 size={16} />
                                          </button>
                                          <button
                                            className="btn btn-sm btn-outline-danger p-1 px-2 border-0"
                                            title="Delete Question"
                                            aria-label="Delete Question"
                                            onClick={() => handleDeleteQuestion(q._id)}
                                          >
                                            <Trash2 size={16} />
                                          </button>
                                        </div>
                                      </td>
                                    </tr>
                                  ))}
                                </tbody>
                              </table>
                            </div>
                          )}
                        </div>
                      )}
                    </section>
                  );
                })}
              </div>
            </>
          )}
        </>
      )}

      {/* TAB 2: CODING PROBLEMS (FOLDER VIEW) */}
      {!loading && activeTab === 'coding' && (
        <>
          {codingFolders.length === 0 ? (
            <div className="card text-center py-5 text-muted rounded-3 border">
              <Code2 size={48} className="text-secondary mb-3 opacity-50" />
              <h5 className="fw-bold text-body mb-1">No Coding Problem Folders Found</h5>
              <p className="small text-muted mb-4">Create a folder or add coding challenges to organize them by category.</p>
              <div className="d-flex justify-content-center flex-wrap gap-2">
                <button
                  type="button"
                  className="btn btn-primary btn-sm rounded-pill fw-bold px-3 d-flex align-items-center gap-1"
                  onClick={() => {
                    setNewFolderName('');
                    setShowNewFolderModal(true);
                  }}
                >
                  <FolderPlus size={16} /> New Folder
                </button>
                <button
                  className="btn btn-info btn-sm rounded-pill fw-bold px-4 text-dark d-inline-flex align-items-center gap-2"
                  onClick={() => {
                    resetCodingForm();
                    setShowCodingModal(true);
                  }}
                >
                  <Code2 size={16} /> Add Coding Problem
                </button>
              </div>
            </div>
          ) : (
            <>
              <div className="card p-2 px-3 mb-3 rounded-3 border d-flex flex-row flex-wrap align-items-center justify-content-between gap-2">
                <div className="d-flex flex-wrap align-items-center gap-3">
                  <label className="form-check d-flex align-items-center gap-2 m-0 small fw-semibold" style={{ cursor: deletableProblems.length ? 'pointer' : 'not-allowed' }}>
                    <input
                      type="checkbox"
                      className="form-check-input m-0"
                      disabled={deletableProblems.length === 0}
                      checked={deletableProblems.length > 0 && deletableProblems.every((p) => selectedCodingIds.includes(p._id))}
                      ref={(node) => {
                        if (!node) return;
                        const visibleSelected = deletableProblems.filter((p) => selectedCodingIds.includes(p._id)).length;
                        node.indeterminate = visibleSelected > 0 && visibleSelected < deletableProblems.length;
                      }}
                      onChange={() => toggleSelectAllFiltered(deletableProblems.map((p) => p._id), selectedCodingIds, setSelectedCodingIds)}
                    />
                    <span>Select all deletable ({deletableProblems.length} of {filteredProblems.length})</span>
                  </label>
                  {deletableProblems.length < filteredProblems.length && (
                    <span className="small text-muted">
                      Only problems you created (or admin access) can be deleted.
                    </span>
                  )}
                </div>

                <div className="d-flex flex-wrap align-items-center gap-2">
                  <button
                    type="button"
                    className="btn btn-outline-secondary btn-sm"
                    onClick={() => setAllFoldersExpanded('coding', codingFolders, true)}
                  >
                    Expand all
                  </button>
                  <button
                    type="button"
                    className="btn btn-outline-secondary btn-sm"
                    onClick={() => setAllFoldersExpanded('coding', codingFolders, false)}
                  >
                    Collapse all
                  </button>
                  {selectedCodingIds.length > 0 && (
                    <>
                      <span className="small text-danger fw-semibold">
                        {selectedCodingIds.length} selected
                      </span>
                      <button
                        type="button"
                        className="btn btn-outline-secondary btn-sm"
                        onClick={() => setSelectedCodingIds([])}
                      >
                        Clear
                      </button>
                      <button
                        type="button"
                        className="btn btn-danger btn-sm fw-semibold d-flex align-items-center gap-1"
                        onClick={() => setBulkDeleteTarget('coding')}
                      >
                        <Trash2 size={14} /> Delete Selected ({selectedCodingIds.length})
                      </button>
                    </>
                  )}
                </div>
              </div>

              <div className="qb-folder-stack">
                {codingFolders.map((folder, folderIdx) => {
                  const open = isFolderOpen('coding', folder.name, folderIdx);
                  const folderDeletableIds = folder.items.filter(canDeleteCoding).map((p) => p._id);
                  const allFolderSelected = folderDeletableIds.length > 0 && folderDeletableIds.every((id) => selectedCodingIds.includes(id));
                  const isCustomEmpty = folder.items.length === 0 && customFolders.includes(folder.name);

                  return (
                    <section key={folder.name} className="qb-folder-card" aria-label={`Coding folder ${folder.name}`}>
                      <div className={`qb-folder-header ${open ? 'is-open' : ''}`}>
                        <button
                          type="button"
                          className="qb-folder-toggle"
                          aria-expanded={open}
                          onClick={() => toggleFolder('coding', folder.name, folderIdx)}
                        >
                          {open ? <ChevronDown size={18} className="text-muted flex-shrink-0" /> : <ChevronRight size={18} className="text-muted flex-shrink-0" />}
                          <span className="qb-folder-icon">
                            {open ? <FolderOpen size={19} /> : <Folder size={19} />}
                          </span>
                          <div className="min-w-0">
                            <div className="fw-bold text-body text-truncate">{folder.name}</div>
                            <div className="small text-muted">
                              {folder.items.length} coding problem{folder.items.length === 1 ? '' : 's'}
                            </div>
                          </div>
                        </button>

                        <div className="qb-folder-actions">
                          {folderDeletableIds.length > 0 && (
                            <label className="form-check d-flex align-items-center gap-1 m-0 me-2 small" style={{ cursor: 'pointer' }}>
                              <input
                                type="checkbox"
                                className="form-check-input m-0"
                                aria-label={`Select all deletable coding problems in ${folder.name}`}
                                checked={allFolderSelected}
                                ref={(node) => {
                                  if (!node) return;
                                  const selectedInFolder = folderDeletableIds.filter((id) => selectedCodingIds.includes(id)).length;
                                  node.indeterminate = selectedInFolder > 0 && selectedInFolder < folderDeletableIds.length;
                                }}
                                onChange={() => toggleSelectAllFiltered(folderDeletableIds, selectedCodingIds, setSelectedCodingIds)}
                              />
                              <span className="text-muted">Select deletable</span>
                            </label>
                          )}
                          <button
                            type="button"
                            className="btn btn-outline-info btn-sm d-flex align-items-center gap-1"
                            onClick={() => openImportForFolder(folder.name)}
                            title={`Import coding problems into ${folder.name}`}
                          >
                            <Upload size={14} /> Import
                          </button>
                          <button
                            type="button"
                            className="btn btn-outline-primary btn-sm d-flex align-items-center gap-1"
                            onClick={() => {
                              resetCodingForm(folder.name);
                              setShowCodingModal(true);
                            }}
                          >
                            <Plus size={14} /> Add
                          </button>
                          {isCustomEmpty && (
                            <button
                              type="button"
                              className="btn btn-outline-danger btn-sm"
                              title="Remove empty folder"
                              aria-label={`Remove empty folder ${folder.name}`}
                              onClick={() => removeCustomFolder(folder.name)}
                            >
                              <Trash2 size={14} />
                            </button>
                          )}
                        </div>
                      </div>

                      {open && (
                        <div className="qb-folder-body">
                          {folder.items.length === 0 ? (
                            <div className="text-center py-4 text-muted small">
                              <p className="mb-2">No coding problems in <strong>{folder.name}</strong> yet.</p>
                              <div className="d-flex justify-content-center gap-2">
                                <button
                                  type="button"
                                  className="btn btn-info btn-sm text-dark fw-semibold d-flex align-items-center gap-1"
                                  onClick={() => openImportForFolder(folder.name)}
                                >
                                  <Upload size={14} /> Import into {folder.name}
                                </button>
                                <button
                                  type="button"
                                  className="btn btn-primary btn-sm fw-semibold d-flex align-items-center gap-1"
                                  onClick={() => {
                                    resetCodingForm(folder.name);
                                    setShowCodingModal(true);
                                  }}
                                >
                                  <Code2 size={14} /> Add Coding Problem
                                </button>
                              </div>
                            </div>
                          ) : (
                            <div className="row g-3">
                              {folder.items.map((p) => {
                                const canDelete = canDeleteCoding(p);
                                return (
                                  <div key={p._id} className="col-12 col-md-6 col-lg-4">
                                    <div className={`card p-4 rounded-3 border h-100 d-flex flex-column justify-content-between ${selectedCodingIds.includes(p._id) ? 'border-danger' : ''}`}>
                                      <div>
                                        <div className="d-flex justify-content-between align-items-start mb-2">
                                          <div className="d-flex align-items-center gap-2">
                                            <input
                                              type="checkbox"
                                              className="form-check-input m-0"
                                              aria-label={`Select coding problem ${p.title}`}
                                              disabled={!canDelete}
                                              title={canDelete ? 'Select for bulk delete' : 'Only the creator or an admin can delete this problem'}
                                              checked={selectedCodingIds.includes(p._id)}
                                              onChange={() => toggleCodingSelection(p._id)}
                                            />
                                            <span className={`badge ${p.difficulty === 'easy' ? 'bg-success' : p.difficulty === 'hard' ? 'bg-danger' : 'bg-warning'}`}>
                                              {p.difficulty}
                                            </span>
                                            {!canDelete && <span className="badge bg-secondary">Shared</span>}
                                          </div>
                                          <span className="badge bg-info text-dark font-monospace">{p.marks || 10} Marks</span>
                                        </div>

                                        <h5 className="fw-bold text-body mb-1">{p.title}</h5>

                                        <div className="text-muted small mb-3">
                                          <span>{p.category}</span> · <span>Topic: {p.topic}</span>
                                          {p.createdBy?.name && <> · <span>By {p.createdBy.name}</span></>}
                                        </div>

                                        <p className="text-secondary small mb-3 text-truncate-2" style={{ maxHeight: 42, overflow: 'hidden' }}>
                                          {p.description}
                                        </p>
                                      </div>

                                      <div className="d-flex gap-2 border-top border pt-3 mt-2">
                                        <button
                                          className="btn btn-outline-primary btn-sm flex-fill fw-bold rounded-pill d-flex align-items-center justify-content-center gap-1"
                                          onClick={() => handleEditCoding(p._id)}
                                        >
                                          <Edit3 size={14} /> Edit
                                        </button>
                                        <button
                                          className="btn btn-outline-danger btn-sm rounded-circle p-2"
                                          disabled={!canDelete}
                                          title={canDelete ? 'Delete Problem' : 'Only the creator or an admin can delete this problem'}
                                          aria-label="Delete Problem"
                                          onClick={() => handleDeleteCoding(p._id)}
                                        >
                                          <Trash2 size={14} />
                                        </button>
                                      </div>
                                    </div>
                                  </div>
                                );
                              })}
                            </div>
                          )}
                        </div>
                      )}
                    </section>
                  );
                })}
              </div>
            </>
          )}
        </>
      )}

      {/* QUESTION PREVIEW MODAL */}
      {selectedQuestion && (
        <div className="modal fade show d-block" style={{ backgroundColor: 'rgba(0,0,0,0.85)', zIndex: 1055 }}>
          <div className="modal-dialog modal-dialog-centered modal-lg">
            <div className="modal-content card text-body border ">
              <div className="modal-header border">
                <div className="d-flex align-items-center gap-2">
                  <FileQuestion size={22} className="text-primary" />
                  <h5 className="modal-title fw-bold">Question Preview</h5>
                </div>
                <button
                  type="button"
                  className="btn-close" aria-label="Close dialog"
                  onClick={() => setSelectedQuestion(null)}
                />
              </div>

              <div className="modal-body p-4">
                <div className="d-flex flex-wrap gap-2 mb-3">
                  <span className="badge bg-primary font-monospace">{selectedQuestion.questionType || 'single'}</span>
                  <span className={`badge ${selectedQuestion.difficulty === 'easy' ? 'bg-success' : selectedQuestion.difficulty === 'hard' ? 'bg-danger' : 'bg-warning'}`}>
                    {selectedQuestion.difficulty}
                  </span>
                  <span className="badge bg-body-tertiary border text-info">{selectedQuestion.category || 'General'}</span>
                  <span className="badge bg-body-tertiary border text-body">Topic: {selectedQuestion.topic || 'General'}</span>
                  <span className="badge bg-info text-dark font-monospace">{selectedQuestion.marks} Marks</span>
                </div>

                <h5 className="fw-bold text-body mb-4">{selectedQuestion.questionText}</h5>

                <h6 className="fw-bold text-muted small text-uppercase mb-2">Options</h6>
                <div className="d-flex flex-column gap-2 mb-4">
                  {selectedQuestion.options?.map((opt, i) => (
                    <div
                      key={i}
                      className={`p-3 rounded-3 border d-flex justify-content-between align-items-center ${
                        opt.isCorrect
                          ? 'border-success bg-success bg-opacity-10 text-success'
                          : 'border bg-body-tertiary text-body'
                      }`}
                    >
                      <span><strong>{String.fromCharCode(65 + i)}.</strong> {opt.optionText}</span>
                      {opt.isCorrect && <span className="badge bg-success"><CheckCircle2 size={12} className="me-1" /> Correct</span>}
                    </div>
                  ))}
                </div>

                {selectedQuestion.explanation && (
                  <div className="p-3 rounded-3 bg-body-tertiary border mb-3">
                    <h6 className="fw-bold text-info small mb-1">Explanation:</h6>
                    <p className="text-secondary small m-0">{selectedQuestion.explanation}</p>
                  </div>
                )}
              </div>

              <div className="modal-footer border">
                <button
                  type="button"
                  className="btn btn-outline-primary btn-sm rounded-pill px-3"
                  onClick={() => {
                    const q = selectedQuestion;
                    setSelectedQuestion(null);
                    handleOpenEditMcq(q);
                  }}
                >
                  <Edit3 size={14} className="me-1" /> Edit Question
                </button>
                <button
                  type="button"
                  className="btn btn-secondary btn-sm rounded-pill px-4"
                  onClick={() => setSelectedQuestion(null)}
                >
                  Close
                </button>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* CREATE / EDIT MCQ MODAL */}
      {showMcqModal && (
        <div className="modal fade show d-block" style={{ backgroundColor: 'rgba(0,0,0,0.85)', zIndex: 1055 }}>
          <div className="modal-dialog modal-dialog-centered modal-lg">
            <div className="modal-content card text-body border ">
              <form onSubmit={handleSaveMcq}>
                <div className="modal-header border">
                  <h5 className="modal-title fw-bold">
                    {editingMcqId ? 'Edit MCQ Question' : 'Add MCQ Question'}
                  </h5>
                  <button
                    type="button"
                    className="btn-close" aria-label="Close dialog"
                    onClick={() => {
                      setShowMcqModal(false);
                      resetMcqForm();
                    }}
                  />
                </div>

                <div className="modal-body p-4">
                  <div className="mb-3">
                    <label className="form-label small text-muted fw-semibold">Question Text *</label>
                    <textarea
                      className="form-control bg-body-tertiary border text-body"
                      rows={3}
                      placeholder="e.g. What is the time complexity of Binary Search?"
                      value={mcqForm.questionText}
                      onChange={(e) => setMcqForm({ ...mcqForm, questionText: e.target.value })}
                      required
                    />
                  </div>

                  <div className="row g-2 mb-3">
                    <div className="col-6">
                      <label className="form-label small text-muted fw-semibold">Option A *</label>
                      <input
                        type="text"
                        className="form-control bg-body-tertiary border text-body"
                        placeholder="Option A string"
                        value={mcqForm.optionA}
                        onChange={(e) => setMcqForm({ ...mcqForm, optionA: e.target.value })}
                        required
                      />
                    </div>
                    <div className="col-6">
                      <label className="form-label small text-muted fw-semibold">Option B *</label>
                      <input
                        type="text"
                        className="form-control bg-body-tertiary border text-body"
                        placeholder="Option B string"
                        value={mcqForm.optionB}
                        onChange={(e) => setMcqForm({ ...mcqForm, optionB: e.target.value })}
                        required
                      />
                    </div>
                    <div className="col-6">
                      <label className="form-label small text-muted fw-semibold">Option C *</label>
                      <input
                        type="text"
                        className="form-control bg-body-tertiary border text-body"
                        placeholder="Option C string"
                        value={mcqForm.optionC}
                        onChange={(e) => setMcqForm({ ...mcqForm, optionC: e.target.value })}
                        required
                      />
                    </div>
                    <div className="col-6">
                      <label className="form-label small text-muted fw-semibold">Option D *</label>
                      <input
                        type="text"
                        className="form-control bg-body-tertiary border text-body"
                        placeholder="Option D string"
                        value={mcqForm.optionD}
                        onChange={(e) => setMcqForm({ ...mcqForm, optionD: e.target.value })}
                        required
                      />
                    </div>
                  </div>

                  <div className="row g-3 mb-3">
                    <div className="col-6 col-md-3">
                      <label className="form-label small text-muted fw-semibold">Correct Answer *</label>
                      <select
                        className="form-select bg-body-tertiary border text-body fw-bold"
                        value={mcqForm.correctAnswer}
                        onChange={(e) => setMcqForm({ ...mcqForm, correctAnswer: e.target.value })}
                      >
                        <option value="A">Option A</option>
                        <option value="B">Option B</option>
                        <option value="C">Option C</option>
                        <option value="D">Option D</option>
                      </select>
                    </div>

                    <div className="col-6 col-md-3">
                      <label className="form-label small text-muted fw-semibold">Difficulty</label>
                      <select
                        className="form-select bg-body-tertiary border text-body"
                        value={mcqForm.difficulty}
                        onChange={(e) => setMcqForm({ ...mcqForm, difficulty: e.target.value })}
                      >
                        <option value="easy">Easy</option>
                        <option value="medium">Medium</option>
                        <option value="hard">Hard</option>
                      </select>
                    </div>

                    <div className="col-6 col-md-3">
                      <label className="form-label small text-muted fw-semibold">Marks</label>
                      <input
                        type="number"
                        className="form-control bg-body-tertiary border text-body"
                        value={mcqForm.marks}
                        onChange={(e) => setMcqForm({ ...mcqForm, marks: e.target.value })}
                      />
                    </div>

                    <div className="col-6 col-md-3">
                      <label className="form-label small text-muted fw-semibold">Negative Marks</label>
                      <input
                        type="number"
                        step="0.25"
                        className="form-control bg-body-tertiary border text-body"
                        value={mcqForm.negativeMarks}
                        onChange={(e) => setMcqForm({ ...mcqForm, negativeMarks: e.target.value })}
                      />
                    </div>
                  </div>

                  <div className="mb-3"><label htmlFor="question-bank-section" className="form-label small text-muted fw-semibold">Test section</label><select id="question-bank-section" className="form-select" value={mcqForm.section} onChange={e => setMcqForm({ ...mcqForm, section: e.target.value })}>{Object.entries(SECTION_LABELS).map(([id, label]) => <option key={id} value={id}>{label}</option>)}</select><p className="small text-muted mt-2 mb-0">This section is used automatically when you add the question to an exam. You can change it in the exam builder.</p></div>
                  <div className="row g-2 mb-3">
                    <div className="col-6">
                      <label className="form-label small text-muted fw-semibold">Category</label>
                      <input
                        type="text"
                        className="form-control bg-body-tertiary border text-body"
                        placeholder="e.g. Data Structures"
                        value={mcqForm.category}
                        onChange={(e) => setMcqForm({ ...mcqForm, category: e.target.value })}
                      />
                    </div>
                    <div className="col-6">
                      <label className="form-label small text-muted fw-semibold">Topic</label>
                      <input
                        type="text"
                        className="form-control bg-body-tertiary border text-body"
                        placeholder="e.g. Algorithms"
                        value={mcqForm.topic}
                        onChange={(e) => setMcqForm({ ...mcqForm, topic: e.target.value })}
                      />
                    </div>
                  </div>

                  <div className="mb-2">
                    <label className="form-label small text-muted fw-semibold">Explanation (Optional)</label>
                    <textarea
                      className="form-control bg-body-tertiary border text-body"
                      rows={2}
                      placeholder="Brief notes explaining why the correct option is right..."
                      value={mcqForm.explanation}
                      onChange={(e) => setMcqForm({ ...mcqForm, explanation: e.target.value })}
                    />
                  </div>
                </div>

                <div className="modal-footer border">
                  <button
                    type="button"
                    className="btn btn-secondary btn-sm"
                    onClick={() => {
                      setShowMcqModal(false);
                      resetMcqForm();
                    }}
                  >
                    Cancel
                  </button>
                  <button type="submit" className="btn btn-warning btn-sm fw-bold px-4 text-dark" disabled={saving}>
                    {saving ? 'Saving...' : editingMcqId ? 'Update Question' : 'Save Question'}
                  </button>
                </div>
              </form>
            </div>
          </div>
        </div>
      )}

      {/* CREATE / EDIT CODING MODAL */}
      {showCodingModal && (
        <div className="modal fade show d-block" style={{ backgroundColor: 'rgba(0,0,0,0.85)', zIndex: 1055 }}>
          <div className="modal-dialog modal-dialog-centered modal-xl modal-dialog-scrollable">
            <div className="modal-content card text-body border ">
              <form onSubmit={handleSaveCoding}>
                <div className="modal-header border">
                  <div>
                    <h5 className="modal-title fw-bold">
                      {editingCodingId ? 'Edit Coding Problem' : 'Add Coding Problem'}
                    </h5>
                    <small className="text-muted">Configure problem specifications, starter code and test cases</small>
                  </div>
                  <button
                    type="button"
                    className="btn-close" aria-label="Close dialog"
                    onClick={() => {
                      setShowCodingModal(false);
                      resetCodingForm();
                    }}
                  />
                </div>

                <div className="modal-body p-4">
                  <h6 className="text-info fw-bold mb-3">Problem Information</h6>
                  <div className="row g-3 mb-3">
                    <div className="col-md-8">
                      <label className="form-label small text-muted">Title *</label>
                      <input
                        type="text"
                        className="form-control bg-body-tertiary border text-body"
                        value={codingForm.title}
                        onChange={(e) => setCodingForm({ ...codingForm, title: e.target.value })}
                        required
                      />
                    </div>
                    <div className="col-md-4">
                      <label className="form-label small text-muted">Difficulty</label>
                      <select
                        className="form-select bg-body-tertiary border text-body"
                        value={codingForm.difficulty}
                        onChange={(e) => setCodingForm({ ...codingForm, difficulty: e.target.value })}
                      >
                        <option value="easy">Easy</option>
                        <option value="medium">Medium</option>
                        <option value="hard">Hard</option>
                      </select>
                    </div>

                    <div className="col-12">
                      <label className="form-label small text-muted">Description *</label>
                      <textarea
                        className="form-control bg-body-tertiary border text-body"
                        rows="4"
                        value={codingForm.description}
                        onChange={(e) => setCodingForm({ ...codingForm, description: e.target.value })}
                        required
                      />
                    </div>

                    <div className="col-md-6">
                      <label className="form-label small text-muted">Input Format</label>
                      <textarea
                        className="form-control bg-body-tertiary border text-body"
                        rows="2"
                        value={codingForm.inputFormat}
                        onChange={(e) => setCodingForm({ ...codingForm, inputFormat: e.target.value })}
                      />
                    </div>

                    <div className="col-md-6">
                      <label className="form-label small text-muted">Output Format</label>
                      <textarea
                        className="form-control bg-body-tertiary border text-body"
                        rows="2"
                        value={codingForm.outputFormat}
                        onChange={(e) => setCodingForm({ ...codingForm, outputFormat: e.target.value })}
                      />
                    </div>
                  </div>
                </div>

                <div className="modal-footer border">
                  <button
                    type="button"
                    className="btn btn-secondary btn-sm"
                    onClick={() => {
                      setShowCodingModal(false);
                      resetCodingForm();
                    }}
                  >
                    Cancel
                  </button>
                  <button type="submit" className="btn btn-info btn-sm fw-bold text-dark px-4" disabled={saving}>
                    {saving ? 'Saving...' : editingCodingId ? 'Update Problem' : 'Save Coding Problem'}
                  </button>
                </div>
              </form>
            </div>
          </div>
        </div>
      )}

      {/* AI GENERATOR MODAL */}
      <AIQuestionGeneratorModal
        isOpen={showAiModal}
        onClose={() => setShowAiModal(false)}
        onSuccess={() => fetchBankData()}
      />

      {/* NEW FOLDER MODAL */}
      {showNewFolderModal && (
        <div className="modal fade show d-block" style={{ backgroundColor: 'rgba(0,0,0,0.75)', zIndex: 1060 }} role="dialog" aria-modal="true" aria-labelledby="new-folder-title">
          <div className="modal-dialog modal-dialog-centered">
            <div className="modal-content card text-body border shadow-lg">
              <div className="modal-header border">
                <h5 id="new-folder-title" className="modal-title fw-bold d-flex align-items-center gap-2">
                  <FolderPlus size={20} className="text-primary" /> Create Question Folder
                </h5>
                <button
                  type="button"
                  className="btn-close"
                  aria-label="Close"
                  onClick={() => setShowNewFolderModal(false)}
                />
              </div>
              <div className="modal-body p-4">
                <label htmlFor="new-folder-name" className="form-label fw-semibold">Folder / Category Name *</label>
                <input
                  id="new-folder-name"
                  type="text"
                  className="form-control"
                  placeholder="e.g. Aptitude, Verbal Ability, Java Mid-Term, SQL"
                  value={newFolderName}
                  onChange={(e) => setNewFolderName(e.target.value)}
                  autoFocus
                />
                <p className="small text-muted mt-2 mb-0">
                  Questions or coding problems imported or added to this folder will be saved under this category name in the database.
                </p>
              </div>
              <div className="modal-footer border d-flex flex-wrap justify-content-end gap-2">
                <button type="button" className="btn btn-outline-secondary btn-sm" onClick={() => setShowNewFolderModal(false)}>
                  Cancel
                </button>
                <button type="button" className="btn btn-primary btn-sm fw-semibold" onClick={() => handleCreateFolder(false)}>
                  Create Empty Folder
                </button>
                <button type="button" className="btn btn-info btn-sm text-dark fw-bold d-flex align-items-center gap-1" onClick={() => handleCreateFolder(true)}>
                  <Upload size={14} /> Create & Import Questions
                </button>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* JSON BULK IMPORT MODAL */}
      <JsonImportModal
        isOpen={showImportModal}
        onClose={() => {
          setShowImportModal(false);
          setImportTargetFolder('');
        }}
        defaultTestName={importTargetFolder}
        initialSection={folderNameToSection(importTargetFolder)}
        onSuccess={(result) => {
          if (result?.testName) registerFolder(result.testName);
          fetchBankData();
        }}
      />

      {/* BULK DELETE CONFIRMATION */}
      <ConfirmDialog
        isOpen={Boolean(bulkDeleteTarget)}
        onClose={() => setBulkDeleteTarget(null)}
        onConfirm={handleConfirmBulkDelete}
        loading={bulkDeleting}
        variant="danger"
        title={bulkDeleteTarget === 'coding' ? 'Delete selected coding problems' : 'Delete selected questions'}
        description={
          bulkDeleteTarget === 'coding'
            ? `Are you sure you want to delete ${selectedCodingIds.length} selected coding problem(s)? Associated test cases and submissions will also be deleted.`
            : `Are you sure you want to delete ${selectedMcqIds.length} selected question(s)? This action cannot be undone.`
        }
        confirmLabel={`Delete ${bulkDeleteTarget === 'coding' ? selectedCodingIds.length : selectedMcqIds.length} item(s)`}
      />
    </div>
  );
};

export default QuestionBank;