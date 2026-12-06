const { SECTION_IDS, normalizeSection, inferQuestionSection } = require('../utils/questionSections');
const Question = require('../models/Question');
const CodingProblem = require('../models/CodingProblem');
const TestCase = require('../models/TestCase');

// @desc    Get all questions (with filters)
// @route   GET /api/questions
// @access  Private (Faculty, Admin)
exports.getQuestions = async (req, res, next) => {
  try {
    const { category, section, difficulty, search, page = 1, limit = 20 } = req.query;
    const query = req.collegeId ? { collegeId: req.collegeId } : {};

    if (category) query.category = category;
    if (section) {
      const normalized = normalizeSection(section);
      if (!SECTION_IDS.includes(normalized)) return res.status(400).json({ success: false, message: 'Invalid question section' });
      query.section = normalized;
    }
    if (difficulty) query.difficulty = difficulty;
    if (search) {
      query.questionText = { $regex: search, $options: 'i' };
    }

    // Faculty only sees their own questions or public ones
    if (req.user.role === 'faculty') {
      query.createdBy = req.user._id;
    }

    const count = await Question.countDocuments(query);
    const questions = await Question.find(query)
      .populate('createdBy', 'name email')
      .sort({ createdAt: -1 })
      .skip((page - 1) * limit)
      .limit(Number(limit));

    res.status(200).json({
      success: true,
      count,
      totalPages: Math.ceil(count / limit),
      currentPage: Number(page),
      questions,
    });
  } catch (err) {
    next(err);
  }
};

// @desc    Create new question
// @route   POST /api/questions
// @access  Private (Faculty, Admin)
exports.createQuestion = async (req, res, next) => {
  try {
    req.body.section = normalizeSection(req.body.section) || inferQuestionSection(req.body);
    if (!SECTION_IDS.includes(req.body.section)) return res.status(400).json({ success: false, message: 'Invalid question section' });
    req.body.createdBy = req.user._id;
    if (req.collegeId) req.body.collegeId = req.collegeId;
    const question = await Question.create(req.body);
    res.status(201).json({
      success: true,
      message: 'Question created successfully',
      question,
    });
  } catch (err) {
    next(err);
  }
};

// @desc    Get question by ID
// @route   GET /api/questions/:id
// @access  Private
exports.getQuestionById = async (req, res, next) => {
  try {
    const question = await Question.findOne({ _id: req.params.id, ...(req.collegeId ? { collegeId: req.collegeId } : {}) });
    if (!question) {
      return res.status(404).json({ success: false, message: 'Question not found' });
    }
    res.status(200).json({ success: true, question });
  } catch (err) {
    next(err);
  }
};

// @desc    Update question
// @route   PUT /api/questions/:id
// @access  Private (Faculty, Admin)
exports.updateQuestion = async (req, res, next) => {
  try {
    let question = await Question.findOne({ _id: req.params.id, ...(req.collegeId ? { collegeId: req.collegeId } : {}) });
    if (!question) {
      return res.status(404).json({ success: false, message: 'Question not found' });
    }

    if (req.user.role !== 'admin' && question.createdBy.toString() !== req.user._id.toString()) {
      return res.status(403).json({ success: false, message: 'Not authorized to update this question' });
    }

    if (req.body.section !== undefined) {
      req.body.section = normalizeSection(req.body.section);
      if (!SECTION_IDS.includes(req.body.section)) return res.status(400).json({ success: false, message: 'Invalid question section' });
    }
    const nextOptions = req.body.options || question.options;
    const nextType = req.body.questionType || question.questionType;
    if (['single', 'boolean'].includes(nextType) && nextOptions.filter(option => option.isCorrect).length !== 1) return res.status(400).json({ success: false, message: 'Select exactly one correct answer for this question type' });
    if (nextType === 'boolean' && nextOptions.length !== 2) return res.status(400).json({ success: false, message: 'True/false questions require two options' });
    req.body.createdBy = question.createdBy;
    if (req.collegeId) req.body.collegeId = req.collegeId;
    question = await Question.findOneAndUpdate({ _id: req.params.id, ...(req.collegeId ? { collegeId: req.collegeId } : {}) }, req.body, {
      new: true,
      runValidators: true,
    });

    res.status(200).json({ success: true, message: 'Question updated successfully', question });
  } catch (err) {
    next(err);
  }
};

// @desc    Delete question
// @route   DELETE /api/questions/:id
// @access  Private (Faculty, Admin)
exports.deleteQuestion = async (req, res, next) => {
  try {
    const question = await Question.findOne({ _id: req.params.id, ...(req.collegeId ? { collegeId: req.collegeId } : {}) });
    if (!question) {
      return res.status(404).json({ success: false, message: 'Question not found' });
    }

    const isAdminUser = ['admin', 'college_admin'].includes(req.user.role) || ['admin', 'college_admin'].includes(req.membershipRole);
    if (!isAdminUser && question.createdBy.toString() !== req.user._id.toString()) {
      return res.status(403).json({ success: false, message: 'Not authorized to delete this question' });
    }

    await question.deleteOne();
    res.status(200).json({ success: true, message: 'Question deleted successfully' });
  } catch (err) {
    next(err);
  }
};

// @desc    Bulk delete questions
// @route   POST /api/questions/bulk-delete
// @access  Private (Faculty, Admin)
exports.bulkDeleteQuestions = async (req, res, next) => {
  try {
    const rawIds = Array.isArray(req.body?.ids) ? req.body.ids : [];
    const validIds = [...new Set(rawIds.map((id) => String(id).trim()).filter((id) => /^[a-fA-F0-9]{24}$/.test(id)))];

    if (validIds.length === 0) {
      return res.status(400).json({ success: false, message: 'Provide at least one valid question ID to delete' });
    }

    const isAdminUser = ['admin', 'college_admin'].includes(req.user.role) || ['admin', 'college_admin'].includes(req.membershipRole);
    const filter = {
      _id: { $in: validIds },
      ...(req.collegeId ? { collegeId: req.collegeId } : {}),
    };
    if (!isAdminUser) {
      filter.createdBy = req.user._id;
    }

    const result = await Question.deleteMany(filter);
    const deletedCount = result?.deletedCount || 0;
    if (deletedCount === 0 && typeof Question.exists === 'function') {
      const existsInCollege = await Question.exists({
        _id: { $in: validIds },
        ...(req.collegeId ? { collegeId: req.collegeId } : {}),
      });
      if (existsInCollege) {
        return res.status(403).json({
          success: false,
          message: 'You can only delete questions created by you (or sign in as an admin).',
        });
      }
      return res.status(404).json({ success: false, message: 'No matching questions found' });
    }

    res.status(200).json({
      success: true,
      deletedCount,
      message: `${deletedCount} question${deletedCount === 1 ? '' : 's'} deleted successfully`,
    });
  } catch (err) {
    next(err);
  }
};

// Helper to validate & normalize a single question item from JSON
const parseTags = (rawTags) => {
  if (Array.isArray(rawTags)) return rawTags.map((tag) => String(tag).trim()).filter(Boolean);
  if (typeof rawTags === 'string') return rawTags.split(',').map((tag) => tag.trim()).filter(Boolean);
  return [];
};

const normalizeCodingTestCases = (testCases) => {
  if (testCases === undefined) return { testCases: [], errors: [] };
  if (!Array.isArray(testCases)) {
    return { testCases: [], errors: ['testCases must be an array'] };
  }

  const errors = [];
  const normalized = testCases.map((testCase, index) => {
    if (!testCase || typeof testCase !== 'object' || Array.isArray(testCase)) {
      errors.push(`Test case ${index + 1} must be an object`);
      return null;
    }

    const expectedOutput = testCase.expectedOutput ?? testCase.output;
    if (testCase.input === undefined || expectedOutput === undefined) {
      errors.push(`Test case ${index + 1} requires input and expectedOutput`);
      return null;
    }

    const weight = Number(testCase.weight);
    return {
      input: String(testCase.input),
      expectedOutput: String(expectedOutput),
      isHidden: testCase.isHidden === true || testCase.isHidden === 'true',
      weight: Number.isFinite(weight) && weight > 0 ? weight : 1,
    };
  });

  return { testCases: normalized.filter(Boolean), errors };
};

const validateAndNormalizeQuestion = (item) => {
  const errors = [];

  const rawType = (item.questionType || item.type || 'single').toString().toLowerCase().trim();

  // 0. Coding Problem Check
  if (rawType === 'coding' || item.isCoding || Array.isArray(item.testCases)) {
    const normalizedTestCases = normalizeCodingTestCases(item.testCases);
    errors.push(...normalizedTestCases.errors);
    const title = (item.title || item.question || item.questionText || '').toString().trim();
    const description = (item.description || item.questionText || item.question || '').toString().trim();

    if (!title || !description) {
      errors.push('Coding problem requires title and description');
    }
    if (errors.length > 0) {
      return { valid: false, errors, questionText: title || 'Coding Problem' };
    }

    return {
      valid: true,
      isCoding: true,
      data: {
        title,
        description,
        inputFormat: String(item.inputFormat || '').trim(),
        outputFormat: String(item.outputFormat || '').trim(),
        constraints: String(item.constraints || '').trim(),
        difficulty: ['easy', 'medium', 'hard'].includes(String(item.difficulty || '').toLowerCase()) ? String(item.difficulty).toLowerCase() : 'easy',
        category: String(item.category || 'Data Structures').trim(),
        topic: String(item.topic || 'General').trim(),
        tags: parseTags(item.tags),
        marks: Number(item.marks || 10),
        timeLimit: Number(item.timeLimit || 2),
        memoryLimit: Number(item.memoryLimit || 128),
        allowedLanguages: Array.isArray(item.allowedLanguages) ? item.allowedLanguages : ['javascript', 'python', 'java', 'cpp', 'c'],
        testCases: normalizedTestCases.testCases,
        starterCode: Array.isArray(item.starterCode) ? item.starterCode : [],
      },
    };
  }

  const section = normalizeSection(item.section) || inferQuestionSection(item);
  if (!SECTION_IDS.includes(section)) errors.push('section must be aptitude, reasoning, verbal or general. Use type coding for coding problems.');

  // Objective Question Check
  const questionText = (item.questionText || item.question || '').toString().trim();
  if (!questionText) {
    errors.push('questionText or question is required');
  }

  // Type mapping
  let questionType = 'single';
  if (['single', 'mcq', 'single_correct'].includes(rawType)) {
    questionType = 'single';
  } else if (['multiple', 'multiple_correct', 'checkbox'].includes(rawType)) {
    questionType = 'multiple';
  } else if (['boolean', 'true_false', 'tf'].includes(rawType)) {
    questionType = 'boolean';
  } else {
    errors.push(`Invalid question type '${rawType}'. Allowed: single, multiple, boolean, coding`);
  }

  // Difficulty mapping
  let difficulty = (item.difficulty || 'easy').toString().toLowerCase().trim();
  if (!['easy', 'medium', 'hard'].includes(difficulty)) {
    difficulty = 'easy';
  }

  const marks = Number(item.marks !== undefined ? item.marks : 1);
  if (isNaN(marks) || marks < 0) {
    errors.push('marks must be a non-negative number');
  }

  const negativeMarks = Number(item.negativeMarks !== undefined ? item.negativeMarks : 0);
  let options = [];

  if (questionType === 'boolean') {
    let correctVal = item.correctAnswer !== undefined ? item.correctAnswer : item.isCorrect;
    let isTrueCorrect = false;
    if (typeof correctVal === 'boolean') {
      isTrueCorrect = correctVal;
    } else if (typeof correctVal === 'string') {
      isTrueCorrect = ['true', 't', 'yes', '1'].includes(correctVal.toLowerCase().trim());
    }

    options = [
      { optionText: 'True', isCorrect: isTrueCorrect },
      { optionText: 'False', isCorrect: !isTrueCorrect },
    ];
  } else {
    const rawOptions = item.options;
    if (!Array.isArray(rawOptions) || rawOptions.length < 2) {
      errors.push('options must contain at least 2 items');
    } else {
      if (typeof rawOptions[0] === 'string' || typeof rawOptions[0] === 'number') {
        const ca = item.correctAnswer !== undefined ? item.correctAnswer : item.correctOptions;

        if (ca === undefined || ca === null || ca === '') {
          errors.push('correctAnswer is required when options are strings');
        }

        const correctAnswers = Array.isArray(ca)
          ? ca.map((v) => String(v).trim().toLowerCase())
          : [String(ca).trim().toLowerCase()];

        options = rawOptions.map((optStr, i) => {
          const strVal = String(optStr).trim();
          const strValLower = strVal.toLowerCase();
          const isCorrect =
            correctAnswers.includes(strValLower) ||
            correctAnswers.includes(String(i)) ||
            correctAnswers.includes(String(i + 1));

          return { optionText: strVal, isCorrect };
        });

        if (!options.some((o) => o.isCorrect)) {
          errors.push(`correctAnswer '${ca}' did not match any provided options`);
        }
      } else if (typeof rawOptions[0] === 'object' && rawOptions[0] !== null) {
        options = rawOptions.map((optObj) => ({
          optionText: (optObj.optionText || optObj.text || '').trim(),
          isCorrect: !!optObj.isCorrect,
        }));

        if (options.some((o) => !o.optionText)) {
          errors.push('Each option object must contain non-empty optionText');
        }

        if (!options.some((o) => o.isCorrect)) {
          errors.push('At least one option must have isCorrect set to true');
        }
      } else {
        errors.push('options format is invalid');
      }
    }
  }

  if (errors.length > 0) {
    return { valid: false, errors, questionText };
  }

  return {
    valid: true,
    data: {
      questionText,
      section,
      questionType,
      options,
      marks,
      negativeMarks,
      category: (item.category || 'General').trim(),
      topic: (item.topic || 'General').trim(),
      difficulty,
      explanation: (item.explanation || '').trim(),
      tags: parseTags(item.tags),
    },
  };
};

// @desc    Import Questions from JSON
// @route   POST /api/questions/import-json
// @access  Private (Faculty, Admin)
exports.importQuestionsJson = async (req, res, next) => {
  try {
    let rawItems = [];

    // Parse JSON or CSV from file buffer or body
    if (req.file) {
      const fileName = req.file.originalname.toLowerCase();
      const fileContent = req.file.buffer.toString('utf8');

      if (fileName.endsWith('.csv')) {
        try {
          const XLSX = require('xlsx');
          const workbook = XLSX.read(fileContent, { type: 'string', raw: true });
          rawItems = XLSX.utils.sheet_to_json(workbook.Sheets[workbook.SheetNames[0]], { raw: false, defval: '' }).map(obj => {
            if (obj.optionA || obj.optionB) obj.options = [obj.optionA, obj.optionB, obj.optionC, obj.optionD].filter(Boolean);
            return obj;
          });
        } catch (err) {
          return res.status(400).json({ success: false, message: 'Invalid CSV file format' });
        }
      } else if (fileName.endsWith('.json')) {
        try {
          const parsed = JSON.parse(fileContent);
          if (Array.isArray(parsed)) {
            rawItems = parsed;
          } else if (parsed && Array.isArray(parsed.questions)) {
            rawItems = parsed.questions;
          } else if (parsed && typeof parsed === 'object') {
            rawItems = [parsed];
          }
        } catch (err) {
          return res.status(400).json({ success: false, message: 'Invalid JSON file syntax' });
        }
      } else {
        return res.status(400).json({ success: false, message: 'Only .json and .csv files are supported' });
      }
    } else if (req.body.questions) {
      const parsed = typeof req.body.questions === 'string' ? JSON.parse(req.body.questions) : req.body.questions;
      rawItems = Array.isArray(parsed) ? parsed : (parsed && Array.isArray(parsed.questions) ? parsed.questions : [parsed]);
    } else if (Array.isArray(req.body)) {
      rawItems = req.body;
    } else if (req.body && typeof req.body === 'object') {
      rawItems = [req.body];
    } else {
      return res.status(400).json({ success: false, message: 'File (.json / .csv) or questions data is required' });
    }

    if (!Array.isArray(rawItems) || rawItems.length === 0) {
      return res.status(400).json({ success: false, message: 'File content must be a non-empty array of questions' });
    }

    const skipDuplicates = req.body.skipDuplicates === true || req.body.skipDuplicates === 'true';
    const validateOnly = req.body.validateOnly === true || req.body.validateOnly === 'true';
    const testName = String(req.body.testName || req.body.examTitle || '').trim();

    // Fetch existing questions for duplicate checking
    const existingQuestions = await Question.find({ createdBy: req.user._id, ...(req.collegeId ? { collegeId: req.collegeId } : {}) }).select('questionText category topic section tags');
    const existingMap = new Set(
      existingQuestions.map((q) => `${q.questionText.trim().toLowerCase()}|${(q.category || '').trim().toLowerCase()}|${q.section || inferQuestionSection(q)}`)
    );
    const existingCodingMap = new Set();
    if (typeof CodingProblem.find === 'function') {
      const existingProblems = await CodingProblem.find({
        createdBy: req.user._id,
        ...(req.collegeId ? { collegeId: req.collegeId } : {}),
      }).select('title category');
      existingProblems.forEach((p) => {
        existingCodingMap.add(`${(p.title || '').trim().toLowerCase()}|${(p.category || '').trim().toLowerCase()}|coding`);
      });
    }

    const validationResults = [];
    const validQuestionsToSave = [];
    const validCodingToSave = [];
    const errors = [];
    let duplicateCount = 0;
    let validCount = 0;
    let invalidCount = 0;

    rawItems.forEach((item, index) => {
      const mergedTags = parseTags(item.tags);
      if (testName && !mergedTags.includes(testName)) {
        mergedTags.push(testName);
      }
      const normalizedItem = {
        ...item,
        section: item.section || req.body.section || '',
        ...(testName ? { category: testName, tags: mergedTags } : {}),
      };
      const result = validateAndNormalizeQuestion(normalizedItem);
      const qText = result.isCoding ? result.data.title : (result.data ? result.data.questionText : (result.questionText || ''));
      const qCat = result.data ? result.data.category : (normalizedItem.category || 'General');
      const questionKey = `${qText.trim().toLowerCase()}|${qCat.trim().toLowerCase()}|${result.data?.section || (result.isCoding ? 'coding' : '')}`;
      const isDuplicate = result.isCoding ? existingCodingMap.has(questionKey) : existingMap.has(questionKey);

      if (isDuplicate) {
        duplicateCount++;
      }

      if (result.valid) {
        validCount++;

        validationResults.push({
          index: index + 1,
          questionText: result.isCoding ? result.data.title : result.data.questionText,
          type: result.isCoding ? 'coding' : result.data.questionType,
          difficulty: result.data.difficulty,
          topic: result.data.topic,
          category: result.data.category,
          section: result.isCoding ? 'coding' : result.data.section,
          status: isDuplicate ? 'duplicate' : 'valid',
          message: isDuplicate ? 'Duplicate question detected' : 'Valid',
        });

        if (!isDuplicate || !skipDuplicates) {
          if (result.isCoding) {
            validCodingToSave.push(result.data);
          } else {
            validQuestionsToSave.push({
              ...result.data,
              createdBy: req.user._id,
              collegeId: req.collegeId || undefined,
            });
          }
        }
      } else {
        invalidCount++;
        errors.push({
          index: index + 1,
          questionText: result.questionText || `Question #${index + 1}`,
          message: result.errors.join('; '),
        });

        validationResults.push({
          index: index + 1,
          questionText: result.questionText || `Question #${index + 1}`,
          type: item.type || item.questionType || 'unknown',
          difficulty: item.difficulty || 'unknown',
          topic: item.topic || 'General',
          category: item.category || 'General',
          status: 'invalid',
          message: result.errors.join('; '),
        });
      }
    });

    let insertedQuestions = [];
    const insertedCodingProblems = [];

    if (!validateOnly) {
      if (validQuestionsToSave.length > 0) {
        insertedQuestions = await Question.insertMany(validQuestionsToSave);
      }

      if (validCodingToSave.length > 0) {
        for (const codingItem of validCodingToSave) {
          const { testCases = [], ...codingProblemData } = codingItem;

          const createdProblem = await CodingProblem.create({
            ...codingProblemData,
            createdBy: req.user._id,
            collegeId: req.collegeId || undefined,
          });

          if (testCases.length > 0) {
            const tcDocs = testCases.map((testCase, tcIdx) => ({
              codingProblemId: createdProblem._id,
              input: testCase.input,
              expectedOutput: testCase.expectedOutput,
              isHidden: testCase.isHidden,
              order: tcIdx + 1,
              weight: testCase.weight,
            }));
            await TestCase.insertMany(tcDocs);
          }
          insertedCodingProblems.push(createdProblem);
        }
      }
    }

    const totalImported = validateOnly ? (validQuestionsToSave.length + validCodingToSave.length) : (insertedQuestions.length + insertedCodingProblems.length);

    res.status(200).json({
      success: true,
      total: rawItems.length,
      imported: totalImported,
      skipped: invalidCount + (skipDuplicates ? duplicateCount : 0),
      validCount,
      invalidCount,
      duplicates: duplicateCount,
      errors,
      preview: validationResults,
      importedQuestions: validateOnly ? [] : insertedQuestions,
      importedCodingProblems: validateOnly ? [] : insertedCodingProblems,
      importedQuestionIds: validateOnly ? [] : insertedQuestions.map((q) => q._id),
      importedCodingIds: validateOnly ? [] : insertedCodingProblems.map((p) => p._id),
      ...(testName ? { testName } : {}),
    });
  } catch (err) {
    next(err);
  }
};
