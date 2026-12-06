import '../../styles/faculty.css';
import React, { useEffect, useMemo, useState } from 'react';
import { inferSection, SECTION_LABELS } from '../../utils/examSections';
import {
  folderNameToSection,
  getCodingFolderName,
  getMcqFolderName,
  groupItemsByFolder,
} from '../../utils/questionFolders';
import ResultReleaseControls from '../../components/ResultReleaseControls';
import JsonImportModal from '../../components/JsonImportModal';
import API, { codingAPI, questionAPI } from '../../services/api';
import { useNavigate, useParams, useLocation } from 'react-router-dom';
import { toast } from 'react-toastify';
import {
  AlertTriangle,
  Calendar,
  CheckSquare,
  ChevronDown,
  ChevronRight,
  Clock,
  Code2,
  FileText,
  Folder,
  FolderOpen,
  Layers,
  Save,
  Search,
  Send,
  Settings2,
  Trash2,
  Upload,
} from 'lucide-react';

const FACULTY_ACCENT = 'var(--app-primary)';

const categoryOptions = [
  'Data Structures & Algorithms',
  'Programming Fundamentals',
  'Database Management',
  'Operating Systems',
  'Computer Networks',
  'Aptitude',
  'Verbal Ability',
  'Custom',
];

const toLocalInput = (date) => {
  const offset = date.getTimezoneOffset() * 60000;
  return new Date(date.getTime() - offset).toISOString().slice(0, 16);
};

const ExamBuilder = () => {
  const navigate = useNavigate();
  const { pathname } = useLocation();
  const examBasePath = pathname.startsWith('/admin/') ? '/admin/exams' : '/faculty/exams';
  const { id: examId } = useParams();
  const isEditing = Boolean(examId);

  const [formData, setFormData] = useState({
    title: '',
    description: '',
    testInstructions: '',
    testInstructionsEnabled: false,
    category: 'Data Structures & Algorithms',
    customCategory: '',
    duration: 60,
    allowRetake: true,
    maxAttempts: 3,
    resultReleaseMode: 'manual',
    resultReleaseDelayHours: 24,
    startDate: toLocalInput(new Date()),
    endDate: toLocalInput(new Date(Date.now() + 14 * 24 * 60 * 60 * 1000)),
    totalMarks: 100,
    passingMarks: 40,
    negativeMarking: true,
    status: 'published',
    questions: [],
    codingProblems: [],
    sectionAssignments: [],
  });

  const [mcqBank, setMcqBank] = useState([]);
  const [codingBank, setCodingBank] = useState([]);
  const [selectionTab, setSelectionTab] = useState('mcq'); // 'mcq' | 'coding' | 'sections'
  const [mcqSearch, setMcqSearch] = useState('');
  const [codingSearch, setCodingSearch] = useState('');
  const [expandedFolders, setExpandedFolders] = useState({});
  const [loading, setLoading] = useState(false);
  const [examLoading, setExamLoading] = useState(isEditing);
  const [showPublishPreview, setShowPublishPreview] = useState(false);
  const [showImportModal, setShowImportModal] = useState(false);
  const [importTargetFolder, setImportTargetFolder] = useState('');

  useEffect(() => {
    fetchBanks();
  }, []);

  useEffect(() => {
    if (!examId) return;
    let active = true;
    const fetchExam = async () => {
      try {
        setExamLoading(true);
        const response = await API.get(`/exams/${examId}`);
        const exam = response.data.exam;
        if (!active) return;
        setFormData((current) => ({
          ...current,
          ...exam,
          customCategory: categoryOptions.includes(exam.category) ? '' : exam.category,
          testInstructionsEnabled: Boolean(exam.testInstructions),
          startDate: toLocalInput(new Date(exam.startDate)),
          endDate: toLocalInput(new Date(exam.endDate)),
          questions: (exam.questions || []).map((question) => question._id || question),
          codingProblems: (exam.codingProblems || []).map((problem) => problem._id || problem),
        }));
      } catch (error) {
        toast.error(error.response?.data?.message || 'Failed to load assessment for editing.');
        navigate(examBasePath);
      } finally {
        if (active) setExamLoading(false);
      }
    };
    fetchExam();
    return () => { active = false; };
  }, [examId, navigate, examBasePath]);

  const fetchBanks = async () => {
    try {
      const [qRes, cRes] = await Promise.all([questionAPI.getAll(), codingAPI.getAll()]);
      setMcqBank(qRes.data.questions || []);
      setCodingBank(cRes.data.problems || []);
    } catch (err) {
      console.error(err);
    }
  };

  const handleImportSuccess = async (result) => {
    const importedQuestions = result?.importedQuestions || [];
    const importedCodingProblems = result?.importedCodingProblems || [];
    const usedTestName = (result?.testName || '').trim();

    await fetchBanks();

    setFormData((prev) => {
      const nextTitle = prev.title.trim() ? prev.title : usedTestName;
      const newQuestionIds = importedQuestions.map((question) => question._id).filter(Boolean);
      const newCodingIds = importedCodingProblems.map((problem) => problem._id).filter(Boolean);
      const mergedQuestions = [...new Set([...prev.questions, ...newQuestionIds])];
      const mergedCoding = [...new Set([...prev.codingProblems, ...newCodingIds])];

      const existingMappings = new Map(
        (prev.sectionAssignments || []).map((assignment) => [String(assignment.questionId), assignment.section])
      );
      importedQuestions.forEach((question) => {
        if (question?._id && !existingMappings.has(String(question._id))) {
          existingMappings.set(String(question._id), question.section || inferSection(question));
        }
      });

      return {
        ...prev,
        title: nextTitle,
        questions: mergedQuestions,
        codingProblems: mergedCoding,
        sectionAssignments: [...existingMappings.entries()].map(([questionId, section]) => ({
          questionId,
          section,
        })),
      };
    });

    if (usedTestName) {
      setExpandedFolders((prev) => ({
        ...prev,
        [`mcq:${usedTestName}`]: true,
        [`coding:${usedTestName}`]: true,
      }));
    }
    if (importedQuestions.length > 0) setSelectionTab('mcq');
    else if (importedCodingProblems.length > 0) setSelectionTab('coding');
  };

  const handleToggleMcq = (qId) => {
    setFormData((prev) => ({
      ...prev,
      questions: prev.questions.includes(qId)
        ? prev.questions.filter((id) => id !== qId)
        : [...prev.questions, qId],
    }));
  };

  const handleToggleCoding = (pId) => {
    setFormData((prev) => ({
      ...prev,
      codingProblems: prev.codingProblems.includes(pId)
        ? prev.codingProblems.filter((id) => id !== pId)
        : [...prev.codingProblems, pId],
    }));
  };

  const toggleFolderSelection = (ids, kind) => {
    if (ids.length === 0) return;
    const key = kind === 'coding' ? 'codingProblems' : 'questions';
    setFormData((prev) => {
      const current = prev[key];
      const allSelected = ids.every((id) => current.includes(id));
      const idSet = new Set(ids);
      return {
        ...prev,
        [key]: allSelected
          ? current.filter((id) => !idSet.has(id))
          : [...new Set([...current, ...ids])],
      };
    });
  };

  const filteredMcq = useMemo(
    () => mcqBank.filter((question) => {
      const term = mcqSearch.trim().toLowerCase();
      if (!term) return true;
      return (
        question.questionText?.toLowerCase().includes(term) ||
        getMcqFolderName(question).toLowerCase().includes(term) ||
        (question.topic || '').toLowerCase().includes(term)
      );
    }),
    [mcqBank, mcqSearch]
  );

  const filteredCoding = useMemo(
    () => codingBank.filter((problem) => {
      const term = codingSearch.trim().toLowerCase();
      if (!term) return true;
      return (
        problem.title?.toLowerCase().includes(term) ||
        getCodingFolderName(problem).toLowerCase().includes(term) ||
        (problem.topic || '').toLowerCase().includes(term)
      );
    }),
    [codingBank, codingSearch]
  );

  const mcqFolders = useMemo(() => groupItemsByFolder(filteredMcq, 'mcq'), [filteredMcq]);
  const codingFolders = useMemo(() => groupItemsByFolder(filteredCoding, 'coding'), [filteredCoding]);

  const isFolderOpen = (kind, folderName, index, hasSearch) => {
    if (hasSearch) return true;
    const key = `${kind}:${folderName}`;
    if (Object.hasOwn(expandedFolders, key)) return expandedFolders[key];
    return index === 0;
  };

  const toggleFolderOpen = (kind, folderName, index) => {
    const key = `${kind}:${folderName}`;
    setExpandedFolders((prev) => {
      const open = Object.hasOwn(prev, key) ? prev[key] : index === 0;
      return { ...prev, [key]: !open };
    });
  };

  const setAllFoldersOpen = (kind, folders, open) => {
    setExpandedFolders((prev) => {
      const next = { ...prev };
      folders.forEach((folder) => {
        next[`${kind}:${folder.name}`] = open;
      });
      return next;
    });
  };

  const selectedMcqMarks = useMemo(
    () => mcqBank.filter((q) => formData.questions.includes(q._id)).reduce((sum, q) => sum + (Number(q.marks) || 0), 0),
    [formData.questions, mcqBank]
  );
  const selectedCodingMarks = useMemo(
    () => codingBank.filter((p) => formData.codingProblems.includes(p._id)).reduce((sum, p) => sum + (Number(p.marks) || 0), 0),
    [formData.codingProblems, codingBank]
  );
  const selectedMarks = selectedMcqMarks + selectedCodingMarks;

  const marksMismatch = formData.totalMarks > 0 && selectedMarks !== Number(formData.totalMarks);
  const passingExceedsTotal = Number(formData.passingMarks) > Number(formData.totalMarks);
  const endBeforeStart = new Date(formData.endDate) <= new Date(formData.startDate);

  const openImportModal = (folderName = '') => {
    setImportTargetFolder(folderName);
    setShowImportModal(true);
  };

  const handleSubmit = (e, statusOverride) => {
    e.preventDefault();
    const status = statusOverride || formData.status;

    if (!formData.title.trim()) return toast.error('Please enter exam title');
    if (formData.category === 'Custom' && !formData.customCategory?.trim()) return toast.error('Please enter a custom category');
    if (!Number(formData.duration) || Number(formData.duration) < 1) return toast.error('Duration must be at least 1 minute');
    if (!Number(formData.totalMarks) || Number(formData.totalMarks) <= 0) return toast.error('Total marks must be greater than 0');
    if (Number(formData.passingMarks) < 0 || Number(formData.passingMarks) > Number(formData.totalMarks)) return toast.error('Passing marks must be between 0 and total marks');
    if (formData.questions.length === 0 && formData.codingProblems.length === 0) {
      return toast.error('Please select at least one MCQ or Coding problem for the exam');
    }
    if (endBeforeStart) return toast.error('End date must be after the start date');

    if (status === 'published') {
      setShowPublishPreview(true);
      return;
    }

    saveExam(status);
  };

  const saveExam = async (status) => {
    const payload = {
      title: formData.title.trim(),
      description: formData.description,
      testInstructions: formData.testInstructionsEnabled ? formData.testInstructions.trim() : '',
      category: formData.category === 'Custom' ? formData.customCategory || 'Custom' : formData.category,
      duration: Number(formData.duration),
      allowRetake: formData.allowRetake,
      maxAttempts: Number(formData.maxAttempts),
      resultReleaseMode: formData.resultReleaseMode,
      resultReleaseDelayHours: Number(formData.resultReleaseDelayHours),
      startDate: new Date(formData.startDate).toISOString(),
      endDate: new Date(formData.endDate).toISOString(),
      totalMarks: Number(formData.totalMarks),
      passingMarks: Number(formData.passingMarks),
      negativeMarking: formData.negativeMarking,
      questions: formData.questions,
      codingProblems: formData.codingProblems,
      sectionAssignments: formData.questions.map((questionId) => ({
        questionId,
        section:
          formData.sectionAssignments?.find((a) => String(a.questionId) === String(questionId))?.section ||
          inferSection(mcqBank.find((q) => q._id === questionId) || {}),
      })),
      status,
    };

    try {
      setLoading(true);
      if (isEditing) {
        await API.put(`/exams/${examId}`, payload);
      } else {
        await API.post('/exams', payload);
      }
      toast.success(status === 'published'
        ? `Exam ${isEditing ? 'updated and published' : 'created and published'} successfully!`
        : 'Exam saved as draft.');
      navigate(examBasePath);
    } catch (err) {
      toast.error(err.response?.data?.message || `Failed to ${isEditing ? 'update' : 'create'} exam`);
    } finally {
      setLoading(false);
      setShowPublishPreview(false);
    }
  };

  if (examLoading) {
    return (
      <div className="loading-panel" role="status">
        <div className="spinner-border text-primary mb-3" />
        <p className="text-muted mb-0">Loading assessment…</p>
      </div>
    );
  }

  return (
    <div className="workspace-page faculty-workspace pb-5">
      {/* Page Header */}
      <div className="page-header d-flex flex-wrap align-items-center justify-content-between gap-3">
        <div>
          <span className="page-eyebrow fw-bold text-uppercase d-block mb-1">Assessment Builder</span>
          <h1 className="page-title fw-bold text-body m-0">{isEditing ? 'Edit Assessment' : 'Create Exam'}</h1>
          <p className="page-description text-muted m-0 mt-1">
            Configure exam details, schedule, and scoring, then select or import questions by folder.
          </p>
        </div>

        <div className="d-flex flex-wrap align-items-center gap-2">
          <div className="px-3 py-2 rounded-3 border bg-body-tertiary small fw-semibold">
            <span className="text-muted">MCQs:</span> <strong className="text-body">{formData.questions.length}</strong>
            <span className="mx-2 text-muted">·</span>
            <span className="text-muted">Coding:</span> <strong className="text-body">{formData.codingProblems.length}</strong>
            <span className="mx-2 text-muted">·</span>
            <span className="text-muted">Marks:</span>{' '}
            <strong className={marksMismatch ? 'text-danger' : 'text-success'}>
              {selectedMarks} / {formData.totalMarks || 0}
            </strong>
          </div>
          {marksMismatch && selectedMarks > 0 && (
            <button
              type="button"
              className="btn btn-outline-primary btn-sm fw-semibold"
              onClick={() => setFormData((prev) => ({ ...prev, totalMarks: selectedMarks }))}
              title="Set Total Marks equal to selected question marks"
            >
              Match Total ({selectedMarks})
            </button>
          )}
        </div>
      </div>

      {isEditing && formData.status === 'published' && (
        <div className="alert alert-info mb-0" role="status">
          Published assessment. If any student has attempted it, content, scoring, and schedule changes are locked to protect existing results.
        </div>
      )}

      <form className="d-flex flex-column gap-4">
        {/* Top Configuration Cards */}
        <div className="row g-4">
          {/* Card 1: General Details & Instructions */}
          <div className="col-12 col-lg-6">
            <div className="card p-4 h-100">
              <div className="d-flex align-items-center gap-2 mb-3">
                <span className="qb-folder-icon" style={{ width: 34, height: 34 }}>
                  <FileText size={17} />
                </span>
                <div>
                  <h5 className="fw-bold text-body mb-0">General Details</h5>
                  <small className="text-muted">Title, category, and candidate instructions</small>
                </div>
              </div>

              <div className="mb-3">
                <label className="form-label text-muted small fw-semibold" htmlFor="exam-title">Exam title *</label>
                <input
                  id="exam-title"
                  type="text"
                  className="form-control"
                  placeholder="e.g. Mid-Term Coding & Algorithms Assessment"
                  value={formData.title}
                  onChange={(e) => setFormData({ ...formData, title: e.target.value })}
                  required
                />
              </div>

              <div className="mb-3">
                <label className="form-label text-muted small fw-semibold" htmlFor="exam-description">Description</label>
                <textarea
                  id="exam-description"
                  className="form-control"
                  rows="2"
                  placeholder="Short summary for candidates..."
                  value={formData.description}
                  onChange={(e) => setFormData({ ...formData, description: e.target.value })}
                />
              </div>

              <div className="mb-3">
                <label className="form-label text-muted small fw-semibold" htmlFor="exam-category">Category</label>
                <select
                  id="exam-category"
                  className="form-select"
                  value={formData.category}
                  onChange={(e) => setFormData({ ...formData, category: e.target.value })}
                >
                  {!categoryOptions.includes(formData.category) && formData.category && (
                    <option value={formData.category}>{formData.category}</option>
                  )}
                  {categoryOptions.map((cat) => <option key={cat} value={cat}>{cat}</option>)}
                </select>
                {formData.category === 'Custom' && (
                  <input
                    type="text"
                    className="form-control mt-2"
                    placeholder="Enter custom category name"
                    value={formData.customCategory}
                    onChange={(e) => setFormData({ ...formData, customCategory: e.target.value })}
                    required
                  />
                )}
              </div>

              <div className="border rounded-3 p-3 bg-body-tertiary mt-auto">
                <div className="form-check form-switch mb-0">
                  <input
                    className="form-check-input"
                    type="checkbox"
                    id="testInstructionsEnabled"
                    checked={formData.testInstructionsEnabled}
                    onChange={(e) => setFormData({ ...formData, testInstructionsEnabled: e.target.checked })}
                  />
                  <label className="form-check-label text-body small fw-semibold" htmlFor="testInstructionsEnabled">
                    Add test-specific instructions (shown before test starts)
                  </label>
                </div>
                {formData.testInstructionsEnabled && (
                  <div className="mt-3">
                    <textarea
                      id="testInstructions"
                      className="form-control"
                      rows="3"
                      maxLength={3000}
                      placeholder="Add any instructions specific to this assessment..."
                      value={formData.testInstructions}
                      onChange={(e) => setFormData({ ...formData, testInstructions: e.target.value })}
                    />
                    <div className="form-text text-end">{formData.testInstructions.length}/3000</div>
                  </div>
                )}
              </div>
            </div>
          </div>

          {/* Card 2: Schedule, Scoring & Policies */}
          <div className="col-12 col-lg-6">
            <div className="card p-4 h-100 d-flex flex-column gap-3">
              <div className="d-flex align-items-center gap-2">
                <span className="qb-folder-icon" style={{ width: 34, height: 34 }}>
                  <Settings2 size={17} />
                </span>
                <div>
                  <h5 className="fw-bold text-body mb-0">Schedule, Scoring & Rules</h5>
                  <small className="text-muted">Availability window, marks, and retake policy</small>
                </div>
              </div>

              <div className="row g-3">
                <div className="col-12 col-sm-6">
                  <label className="form-label text-muted small fw-semibold d-flex align-items-center gap-1" htmlFor="exam-opens">
                    <Calendar size={14} /> Opens
                  </label>
                  <input
                    id="exam-opens"
                    type="datetime-local"
                    className="form-control"
                    value={formData.startDate}
                    onChange={(e) => setFormData({ ...formData, startDate: e.target.value })}
                    required
                  />
                </div>
                <div className="col-12 col-sm-6">
                  <label className="form-label text-muted small fw-semibold d-flex align-items-center gap-1" htmlFor="exam-closes">
                    <Calendar size={14} /> Closes
                  </label>
                  <input
                    id="exam-closes"
                    type="datetime-local"
                    className={`form-control ${endBeforeStart ? 'is-invalid' : ''}`}
                    value={formData.endDate}
                    onChange={(e) => setFormData({ ...formData, endDate: e.target.value })}
                    required
                  />
                  {endBeforeStart && <div className="invalid-feedback d-block">Must be after the opening time</div>}
                </div>
              </div>

              <div className="row g-3">
                <div className="col-12 col-sm-4">
                  <label className="form-label text-muted small fw-semibold d-flex align-items-center gap-1" htmlFor="exam-duration">
                    <Clock size={14} /> Duration (min)
                  </label>
                  <input
                    id="exam-duration"
                    type="number"
                    className="form-control"
                    value={formData.duration}
                    min={1}
                    onChange={(e) => setFormData({ ...formData, duration: Number(e.target.value) })}
                    required
                  />
                </div>
                <div className="col-6 col-sm-4">
                  <label className="form-label text-muted small fw-semibold" htmlFor="exam-total-marks">Total marks</label>
                  <input
                    id="exam-total-marks"
                    type="number"
                    className="form-control"
                    value={formData.totalMarks}
                    min={0}
                    onChange={(e) => setFormData({ ...formData, totalMarks: Number(e.target.value) })}
                    required
                  />
                </div>
                <div className="col-6 col-sm-4">
                  <label className="form-label text-muted small fw-semibold" htmlFor="exam-passing-marks">Passing marks</label>
                  <input
                    id="exam-passing-marks"
                    type="number"
                    className={`form-control ${passingExceedsTotal ? 'is-invalid' : ''}`}
                    value={formData.passingMarks}
                    min={0}
                    onChange={(e) => setFormData({ ...formData, passingMarks: Number(e.target.value) })}
                    required
                  />
                  {passingExceedsTotal && <div className="invalid-feedback d-block">Exceeds total</div>}
                </div>
              </div>

              <div className="form-check form-switch">
                <input
                  className="form-check-input"
                  type="checkbox"
                  id="negMark"
                  checked={formData.negativeMarking}
                  onChange={(e) => setFormData({ ...formData, negativeMarking: e.target.checked })}
                />
                <label className="form-check-label text-body small" htmlFor="negMark">
                  Enable negative marking for wrong MCQs (0.25 penalty)
                </label>
              </div>

              <ResultReleaseControls
                mode={formData.resultReleaseMode}
                delayHours={formData.resultReleaseDelayHours}
                onChange={(changes) => setFormData((prev) => ({ ...prev, ...changes }))}
              />

              <section className="border rounded-3 p-3 bg-body-tertiary">
                <h6 className="fw-bold small mb-2">Retake settings</h6>
                <div className="row g-2 align-items-center">
                  <div className="col-12 col-sm-7">
                    <label className="form-check m-0">
                      <input
                        type="checkbox"
                        className="form-check-input"
                        checked={formData.allowRetake}
                        onChange={(event) => setFormData((prev) => ({ ...prev, allowRetake: event.target.checked }))}
                      />
                      <span className="form-check-label small">Allow retakes for direct group exams</span>
                    </label>
                  </div>
                  <div className="col-12 col-sm-5">
                    <div className="input-group input-group-sm">
                      <span className="input-group-text">Max attempts</span>
                      <input
                        id="exam-max-attempts"
                        type="number"
                        min="0"
                        step="1"
                        className="form-control"
                        value={formData.maxAttempts}
                        onChange={(event) => setFormData((prev) => ({ ...prev, maxAttempts: Math.max(0, Math.floor(Number(event.target.value) || 0)) }))}
                      />
                    </div>
                  </div>
                </div>
              </section>
            </div>
          </div>
        </div>

        {/* Full-Width Folder-Based Question & Coding Selection */}
        <section className="card p-4" aria-label="Question and coding problem selection">
          <div className="d-flex flex-wrap align-items-center justify-content-between gap-3 mb-3">
            <div>
              <h5 className="fw-bold text-body mb-1">Select Questions from Folders</h5>
              <p className="small text-muted mb-0">
                Browse questions organized by category folder, select entire folders or individual items, or import directly into a test folder.
              </p>
            </div>

            <div className="d-flex flex-wrap align-items-center gap-2">
              <div
                className="rounded-3 px-3 py-2 small fw-semibold"
                style={{ backgroundColor: marksMismatch ? 'var(--app-warning-soft)' : `${FACULTY_ACCENT}14`, color: marksMismatch ? 'var(--app-danger)' : FACULTY_ACCENT }}
              >
                {marksMismatch && <AlertTriangle size={14} className="me-1" style={{ marginTop: -2 }} />}
                {selectedMarks} / {formData.totalMarks || 0} marks selected
                <span className="ms-2 text-muted fw-normal">
                  ({selectedMcqMarks}m MCQ · {selectedCodingMarks}m Coding)
                </span>
              </div>

              <button
                type="button"
                className="btn btn-outline-primary btn-sm d-flex align-items-center gap-1 fw-semibold"
                onClick={() => openImportModal(formData.title.trim())}
              >
                <Upload size={15} /> Import Questions (MCQ / Coding)
              </button>
            </div>
          </div>

          {/* Selection Tabs */}
          <ul className="nav nav-tabs mb-4" role="tablist">
            <li className="nav-item" role="presentation">
              <button
                type="button"
                role="tab"
                aria-selected={selectionTab === 'mcq'}
                className={`nav-link fw-bold d-flex align-items-center gap-2 ${selectionTab === 'mcq' ? 'active' : 'text-muted'}`}
                onClick={() => setSelectionTab('mcq')}
              >
                <CheckSquare size={16} />
                MCQ Folders ({mcqBank.length})
                <span className="badge bg-primary">{formData.questions.length} selected</span>
              </button>
            </li>
            <li className="nav-item" role="presentation">
              <button
                type="button"
                role="tab"
                aria-selected={selectionTab === 'coding'}
                className={`nav-link fw-bold d-flex align-items-center gap-2 ${selectionTab === 'coding' ? 'active' : 'text-muted'}`}
                onClick={() => setSelectionTab('coding')}
              >
                <Code2 size={16} />
                Coding Folders ({codingBank.length})
                <span className="badge bg-primary">{formData.codingProblems.length} selected</span>
              </button>
            </li>
            <li className="nav-item" role="presentation">
              <button
                type="button"
                role="tab"
                aria-selected={selectionTab === 'sections'}
                className={`nav-link fw-bold d-flex align-items-center gap-2 ${selectionTab === 'sections' ? 'active' : 'text-muted'}`}
                onClick={() => setSelectionTab('sections')}
              >
                <Layers size={16} />
                Section Mapping ({formData.questions.length})
              </button>
            </li>
          </ul>

          {/* TAB 1: MCQ FOLDERS */}
          {selectionTab === 'mcq' && (
            <div>
              <div className="d-flex flex-wrap align-items-center justify-content-between gap-2 mb-3">
                <div className="position-relative flex-grow-1" style={{ maxWidth: 420 }}>
                  <Search size={15} className="position-absolute text-muted" style={{ top: 10, left: 12 }} />
                  <input
                    type="text"
                    className="form-control form-control-sm ps-5"
                    placeholder="Search MCQs by question text, folder, or topic..."
                    value={mcqSearch}
                    onChange={(e) => setMcqSearch(e.target.value)}
                  />
                </div>
                <div className="d-flex flex-wrap align-items-center gap-2">
                  <button
                    type="button"
                    className="btn btn-outline-secondary btn-sm"
                    onClick={() => setAllFoldersOpen('mcq', mcqFolders, true)}
                  >
                    Expand all
                  </button>
                  <button
                    type="button"
                    className="btn btn-outline-secondary btn-sm"
                    onClick={() => setAllFoldersOpen('mcq', mcqFolders, false)}
                  >
                    Collapse all
                  </button>
                  {formData.questions.length > 0 && (
                    <button
                      type="button"
                      className="btn btn-outline-danger btn-sm d-flex align-items-center gap-1"
                      onClick={() => setFormData((prev) => ({ ...prev, questions: [] }))}
                    >
                      <Trash2 size={14} /> Clear MCQs ({formData.questions.length})
                    </button>
                  )}
                </div>
              </div>

              {mcqFolders.length === 0 ? (
                <div className="text-center py-5 border rounded-3 bg-body-tertiary text-muted">
                  <p className="mb-2">{mcqBank.length === 0 ? 'No MCQs available in question bank yet.' : 'No MCQs match your search.'}</p>
                  <button
                    type="button"
                    className="btn btn-primary btn-sm"
                    onClick={() => openImportModal(formData.title.trim())}
                  >
                    <Upload size={14} className="me-1" /> Import Questions
                  </button>
                </div>
              ) : (
                <div className="qb-folder-stack">
                  {mcqFolders.map((folder, index) => {
                    const open = isFolderOpen('mcq', folder.name, index, Boolean(mcqSearch.trim()));
                    const folderIds = folder.items.map((item) => item._id);
                    const selectedInFolder = folderIds.filter((id) => formData.questions.includes(id)).length;
                    const allSelected = folderIds.length > 0 && selectedInFolder === folderIds.length;

                    return (
                      <div key={folder.name} className="qb-folder-card">
                        <div className={`qb-folder-header ${open ? 'is-open' : ''}`}>
                          <button
                            type="button"
                            className="qb-folder-toggle"
                            aria-expanded={open}
                            onClick={() => toggleFolderOpen('mcq', folder.name, index)}
                          >
                            {open ? <ChevronDown size={18} className="text-muted flex-shrink-0" /> : <ChevronRight size={18} className="text-muted flex-shrink-0" />}
                            <span className="qb-folder-icon">
                              {open ? <FolderOpen size={18} /> : <Folder size={18} />}
                            </span>
                            <div className="min-w-0">
                              <div className="fw-bold text-body text-truncate">{folder.name}</div>
                              <div className="small text-muted">
                                {folder.items.length} question{folder.items.length === 1 ? '' : 's'}
                                {selectedInFolder > 0 && (
                                  <span className="text-primary fw-semibold ms-2">· {selectedInFolder} selected</span>
                                )}
                              </div>
                            </div>
                          </button>

                          <div className="qb-folder-actions">
                            <label className="form-check d-flex align-items-center gap-1 m-0 me-2 small" style={{ cursor: 'pointer' }}>
                              <input
                                type="checkbox"
                                className="form-check-input m-0"
                                aria-label={`Select all MCQs in ${folder.name}`}
                                checked={allSelected}
                                ref={(node) => {
                                  if (!node) return;
                                  node.indeterminate = selectedInFolder > 0 && selectedInFolder < folderIds.length;
                                }}
                                onChange={() => toggleFolderSelection(folderIds, 'mcq')}
                              />
                              <span>Select all</span>
                            </label>
                            <button
                              type="button"
                              className="btn btn-outline-info btn-sm d-flex align-items-center gap-1"
                              onClick={() => openImportModal(folder.name)}
                              title={`Import questions into ${folder.name}`}
                            >
                              <Upload size={14} /> Import
                            </button>
                          </div>
                        </div>

                        {open && (
                          <div className="qb-folder-body">
                            <div className="d-flex flex-column gap-2 overflow-auto" style={{ maxHeight: 320 }}>
                              {folder.items.map((q) => {
                                const selected = formData.questions.includes(q._id);
                                return (
                                  <label
                                    key={q._id}
                                    className={`faculty-choice ${selected ? 'is-selected' : ''}`}
                                  >
                                    <input
                                      type="checkbox"
                                      checked={selected}
                                      onChange={() => handleToggleMcq(q._id)}
                                    />
                                    <span className="faculty-choice-copy">
                                      <strong>{q.questionText}</strong>
                                      <small>
                                        {SECTION_LABELS[inferSection(q)]} · {q.topic || 'General'} · {q.difficulty || 'easy'}
                                      </small>
                                    </span>
                                    <span className={`badge flex-shrink-0 ${selected ? 'bg-primary' : 'bg-secondary'}`}>
                                      {q.marks}m
                                    </span>
                                  </label>
                                );
                              })}
                            </div>
                          </div>
                        )}
                      </div>
                    );
                  })}
                </div>
              )}
            </div>
          )}

          {/* TAB 2: CODING FOLDERS */}
          {selectionTab === 'coding' && (
            <div>
              <div className="d-flex flex-wrap align-items-center justify-content-between gap-2 mb-3">
                <div className="position-relative flex-grow-1" style={{ maxWidth: 420 }}>
                  <Search size={15} className="position-absolute text-muted" style={{ top: 10, left: 12 }} />
                  <input
                    type="text"
                    className="form-control form-control-sm ps-5"
                    placeholder="Search coding problems by title, folder, or topic..."
                    value={codingSearch}
                    onChange={(e) => setCodingSearch(e.target.value)}
                  />
                </div>
                <div className="d-flex flex-wrap align-items-center gap-2">
                  <button
                    type="button"
                    className="btn btn-outline-secondary btn-sm"
                    onClick={() => setAllFoldersOpen('coding', codingFolders, true)}
                  >
                    Expand all
                  </button>
                  <button
                    type="button"
                    className="btn btn-outline-secondary btn-sm"
                    onClick={() => setAllFoldersOpen('coding', codingFolders, false)}
                  >
                    Collapse all
                  </button>
                  {formData.codingProblems.length > 0 && (
                    <button
                      type="button"
                      className="btn btn-outline-danger btn-sm d-flex align-items-center gap-1"
                      onClick={() => setFormData((prev) => ({ ...prev, codingProblems: [] }))}
                    >
                      <Trash2 size={14} /> Clear Coding ({formData.codingProblems.length})
                    </button>
                  )}
                </div>
              </div>

              {codingFolders.length === 0 ? (
                <div className="text-center py-5 border rounded-3 bg-body-tertiary text-muted">
                  <p className="mb-2">{codingBank.length === 0 ? 'No coding problems available yet.' : 'No coding problems match your search.'}</p>
                  <button
                    type="button"
                    className="btn btn-primary btn-sm"
                    onClick={() => openImportModal(formData.title.trim())}
                  >
                    <Upload size={14} className="me-1" /> Import Coding Problems
                  </button>
                </div>
              ) : (
                <div className="qb-folder-stack">
                  {codingFolders.map((folder, index) => {
                    const open = isFolderOpen('coding', folder.name, index, Boolean(codingSearch.trim()));
                    const folderIds = folder.items.map((item) => item._id);
                    const selectedInFolder = folderIds.filter((id) => formData.codingProblems.includes(id)).length;
                    const allSelected = folderIds.length > 0 && selectedInFolder === folderIds.length;

                    return (
                      <div key={folder.name} className="qb-folder-card">
                        <div className={`qb-folder-header ${open ? 'is-open' : ''}`}>
                          <button
                            type="button"
                            className="qb-folder-toggle"
                            aria-expanded={open}
                            onClick={() => toggleFolderOpen('coding', folder.name, index)}
                          >
                            {open ? <ChevronDown size={18} className="text-muted flex-shrink-0" /> : <ChevronRight size={18} className="text-muted flex-shrink-0" />}
                            <span className="qb-folder-icon">
                              {open ? <FolderOpen size={18} /> : <Folder size={18} />}
                            </span>
                            <div className="min-w-0">
                              <div className="fw-bold text-body text-truncate">{folder.name}</div>
                              <div className="small text-muted">
                                {folder.items.length} coding problem{folder.items.length === 1 ? '' : 's'}
                                {selectedInFolder > 0 && (
                                  <span className="text-primary fw-semibold ms-2">· {selectedInFolder} selected</span>
                                )}
                              </div>
                            </div>
                          </button>

                          <div className="qb-folder-actions">
                            <label className="form-check d-flex align-items-center gap-1 m-0 me-2 small" style={{ cursor: 'pointer' }}>
                              <input
                                type="checkbox"
                                className="form-check-input m-0"
                                aria-label={`Select all coding problems in ${folder.name}`}
                                checked={allSelected}
                                ref={(node) => {
                                  if (!node) return;
                                  node.indeterminate = selectedInFolder > 0 && selectedInFolder < folderIds.length;
                                }}
                                onChange={() => toggleFolderSelection(folderIds, 'coding')}
                              />
                              <span>Select all</span>
                            </label>
                            <button
                              type="button"
                              className="btn btn-outline-info btn-sm d-flex align-items-center gap-1"
                              onClick={() => openImportModal(folder.name)}
                              title={`Import coding problems into ${folder.name}`}
                            >
                              <Upload size={14} /> Import
                            </button>
                          </div>
                        </div>

                        {open && (
                          <div className="qb-folder-body">
                            <div className="d-flex flex-column gap-2 overflow-auto" style={{ maxHeight: 320 }}>
                              {folder.items.map((p) => {
                                const selected = formData.codingProblems.includes(p._id);
                                return (
                                  <label
                                    key={p._id}
                                    className={`faculty-choice ${selected ? 'is-selected' : ''}`}
                                  >
                                    <input
                                      type="checkbox"
                                      checked={selected}
                                      onChange={() => handleToggleCoding(p._id)}
                                    />
                                    <span className="faculty-choice-copy">
                                      <strong>{p.title}</strong>
                                      <small>
                                        {p.topic || 'General'} · {p.difficulty || 'easy'}
                                      </small>
                                    </span>
                                    <span className={`badge flex-shrink-0 ${selected ? 'bg-primary' : 'bg-secondary'}`}>
                                      {p.marks}m
                                    </span>
                                  </label>
                                );
                              })}
                            </div>
                          </div>
                        )}
                      </div>
                    );
                  })}
                </div>
              )}
            </div>
          )}

          {/* TAB 3: SECTION MAPPING & SELECTED REVIEW */}
          {selectionTab === 'sections' && (
            <div aria-label="Test section mapping">
              <div className="d-flex flex-wrap align-items-center justify-content-between gap-2 mb-3">
                <p className="small text-muted mb-0">
                  Assign selected MCQs to their live exam section. Selected coding problems ({formData.codingProblems.length}) automatically appear under <strong>Coding Test</strong>.
                </p>
                {formData.questions.length > 0 && (
                  <div className="d-flex align-items-center gap-2">
                    <span className="small text-muted">Set all MCQs to:</span>
                    <select
                      className="form-select form-select-sm"
                      style={{ width: 170 }}
                      defaultValue=""
                      onChange={(e) => {
                        const targetSection = e.target.value;
                        if (!targetSection) return;
                        setFormData((prev) => ({
                          ...prev,
                          sectionAssignments: prev.questions.map((questionId) => ({ questionId, section: targetSection })),
                        }));
                        e.target.value = '';
                      }}
                    >
                      <option value="">Choose section…</option>
                      {Object.entries(SECTION_LABELS).map(([value, label]) => (
                        <option key={value} value={value}>{label}</option>
                      ))}
                    </select>
                  </div>
                )}
              </div>

              {formData.questions.length === 0 ? (
                <div className="text-center py-4 border rounded-3 bg-body-tertiary text-muted small">
                  Select MCQs from the <strong>MCQ Folders</strong> tab to configure their live exam sections.
                </div>
              ) : (
                <div className="d-flex flex-column gap-2 overflow-auto" style={{ maxHeight: 360 }}>
                  {formData.questions.map((questionId, index) => {
                    const question = mcqBank.find((q) => q._id === questionId);
                    const section =
                      formData.sectionAssignments?.find((a) => String(a.questionId) === String(questionId))?.section ||
                      inferSection(question || {});
                    return (
                      <div key={questionId} className="d-flex flex-wrap align-items-center gap-2 p-2 px-3 border rounded-3 bg-body-tertiary">
                        <label htmlFor={`section-${questionId}`} className="small flex-grow-1 m-0" style={{ flexBasis: '55%' }}>
                          <strong>{index + 1}.</strong> {question?.questionText || 'Selected question'}
                          {question && <span className="text-muted ms-2">({getMcqFolderName(question)} · {question.marks}m)</span>}
                        </label>
                        <select
                          id={`section-${questionId}`}
                          className="form-select form-select-sm"
                          style={{ width: 160 }}
                          value={section}
                          onChange={(event) =>
                            setFormData((prev) => ({
                              ...prev,
                              sectionAssignments: [
                                ...(prev.sectionAssignments || []).filter((a) => String(a.questionId) !== String(questionId)),
                                { questionId, section: event.target.value },
                              ],
                            }))
                          }
                        >
                          {Object.entries(SECTION_LABELS).map(([value, label]) => (
                            <option key={value} value={value}>{label}</option>
                          ))}
                        </select>
                        <button
                          type="button"
                          className="btn btn-outline-danger btn-sm"
                          title="Remove from exam"
                          aria-label="Remove question from exam"
                          onClick={() => handleToggleMcq(questionId)}
                        >
                          <Trash2 size={14} />
                        </button>
                      </div>
                    );
                  })}
                </div>
              )}
            </div>
          )}
        </section>

        {/* Sticky action bar */}
        <div className="faculty-sticky-footer rounded-4 border p-3 d-flex flex-column flex-sm-row align-items-sm-center justify-content-between gap-3">
          <div className="small text-muted">
            <strong className="text-body">{formData.questions.length}</strong> MCQ ·{' '}
            <strong className="text-body">{formData.codingProblems.length}</strong> Coding selected ·{' '}
            <strong className={marksMismatch ? 'text-danger' : 'text-body'}>{selectedMarks} / {formData.totalMarks || 0} marks</strong>
            {marksMismatch && <span className="text-danger ms-2">(marks don&apos;t match total)</span>}
          </div>
          <div className="d-flex gap-2">
            <button
              type="button"
              className="btn btn-outline-secondary fw-semibold d-flex align-items-center gap-1"
              disabled={loading}
              onClick={(e) => handleSubmit(e, formData.status === 'published' ? 'published' : 'draft')}
            >
              <Save size={16} /> {isEditing ? 'Save changes' : 'Save as draft'}
            </button>
            <button
              type="button"
              className="btn fw-semibold text-white d-flex align-items-center gap-1"
              style={{ backgroundColor: FACULTY_ACCENT, borderColor: FACULTY_ACCENT }}
              disabled={loading}
              onClick={(e) => handleSubmit(e, 'published')}
            >
              <Send size={16} /> {loading ? 'Saving...' : isEditing ? 'Preview & update' : 'Preview & publish'}
            </button>
          </div>
        </div>
      </form>

      {showPublishPreview && (
        <div className="position-fixed top-0 start-0 w-100 h-100 d-flex align-items-center justify-content-center p-3" style={{ zIndex: 1080, background: 'rgba(10, 15, 30, .65)' }}>
          <section className="card shadow-lg w-100" role="dialog" aria-modal="true" aria-labelledby="exam-publish-preview-title" style={{ maxWidth: 560, maxHeight: '90vh', overflowY: 'auto' }}>
            <div className="card-header d-flex justify-content-between align-items-center">
              <h2 id="exam-publish-preview-title" className="h5 mb-0">Review before publishing</h2>
              <button type="button" className="btn-close" aria-label="Close preview" onClick={() => setShowPublishPreview(false)} />
            </div>
            <div className="card-body">
              <p className="text-muted">Check these details before candidates can see this assessment.</p>
              <dl className="row mb-0 small">
                <dt className="col-5">Title</dt><dd className="col-7">{formData.title}</dd>
                <dt className="col-5">Availability</dt><dd className="col-7">{new Date(formData.startDate).toLocaleString()} – {new Date(formData.endDate).toLocaleString()}</dd>
                <dt className="col-5">Duration</dt><dd className="col-7">{formData.duration} minutes</dd>
                <dt className="col-5">Questions</dt><dd className="col-7">{formData.questions.length} MCQ, {formData.codingProblems.length} coding</dd>
                <dt className="col-5">Marks</dt><dd className="col-7">{selectedMarks} selected / {formData.totalMarks} total · pass at {formData.passingMarks}</dd>
              </dl>
              {marksMismatch && <div className="alert alert-warning mt-3 mb-0">Selected question marks do not equal the configured total. Confirm this is intentional.</div>}
              {isEditing && <div className="alert alert-info mt-3 mb-0">Existing student attempts and results are preserved. Content, scoring, or schedule changes are rejected once an attempt exists.</div>}
            </div>
            <div className="card-footer d-flex justify-content-end gap-2">
              <button type="button" className="btn btn-outline-secondary" disabled={loading} onClick={() => setShowPublishPreview(false)}>Back to edit</button>
              <button type="button" className="btn btn-primary" disabled={loading} onClick={() => saveExam('published')}>
                <Send size={16} /> {loading ? 'Publishing…' : isEditing ? 'Confirm update' : 'Confirm publish'}
              </button>
            </div>
          </section>
        </div>
      )}

      <JsonImportModal
        isOpen={showImportModal}
        onClose={() => {
          setShowImportModal(false);
          setImportTargetFolder('');
        }}
        onSuccess={handleImportSuccess}
        defaultTestName={importTargetFolder || formData.title.trim()}
        initialSection={folderNameToSection(importTargetFolder)}
        requireTestName={true}
        doneButtonLabel="Back to Exam Builder"
      />
    </div>
  );
};

export default ExamBuilder;
