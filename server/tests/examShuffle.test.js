const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const vm = require('node:vm');
const path = require('node:path');

const root = path.resolve(__dirname, '..');

function response() {
  return {
    code: 200,
    status(code) {
      this.code = code;
      return this;
    },
    json(data) {
      this.data = data;
      return this;
    },
  };
}

function makeChain(value) {
  return {
    populate() { return this; },
    sort() { return this; },
    then(resolve, reject) {
      return Promise.resolve(value).then(resolve, reject);
    },
  };
}

function createHarness() {
  const questions = Array.from({ length: 8 }, (_, idx) => {
    const qId = `q-${idx + 1}`;
    const doc = {
      _id: qId,
      questionText: `Question ${idx + 1}`,
      questionType: idx === 7 ? 'boolean' : 'single',
      options: idx === 7
        ? [{ _id: `${qId}-t`, optionText: 'True', isCorrect: true }, { _id: `${qId}-f`, optionText: 'False', isCorrect: false }]
        : [
            { _id: `${qId}-a`, optionText: `Opt A${idx + 1}`, isCorrect: true },
            { _id: `${qId}-b`, optionText: `Opt B${idx + 1}`, isCorrect: false },
            { _id: `${qId}-c`, optionText: `Opt C${idx + 1}`, isCorrect: false },
            { _id: `${qId}-d`, optionText: `Opt D${idx + 1}`, isCorrect: false },
          ],
      explanation: 'Secret explanation',
      toObject() {
        return {
          _id: this._id,
          questionText: this.questionText,
          questionType: this.questionType,
          options: this.options.map((opt) => ({ ...opt })),
          explanation: this.explanation,
        };
      },
    };
    return doc;
  });

  const codingProblems = Array.from({ length: 6 }, (_, idx) => ({
    _id: `cp-${idx + 1}`,
    title: `Coding ${idx + 1}`,
    description: `Solve coding ${idx + 1}`,
    examples: [{ input: `${idx}`, output: `${idx}` }],
  }));

  const exam = {
    _id: 'exam-1',
    title: 'Shuffled Assessment',
    status: 'published',
    duration: 60,
    totalMarks: 50,
    questions,
    codingProblems,
    sectionAssignments: [],
  };

  const attempts = [];
  const mocks = {
    '../models/Exam': { findOne: () => makeChain(exam) },
    '../models/Question': {},
    '../models/CodingProblem': {},
    '../models/ExamAttempt': {
      findOne: (query) => {
        const found = attempts.find((item) => item.studentId === query.studentId && item.status === query.status) || null;
        return makeChain(found);
      },
      find: (query) => makeChain(attempts.filter((item) => item.studentId === query.studentId)),
      create: async (data) => {
        const created = {
          ...data,
          _id: `att-${attempts.length + 1}`,
          save: async () => created,
        };
        attempts.push(created);
        return created;
      },
    },
    '../models/CodingSubmission': {},
    '../models/Result': {},
    '../models/Certificate': {},
    '../models/ExamAssignment': {},
    './examAssignmentController': {
      isStudentAuthorizedForExam: async () => ({ authorized: true, assignment: null }),
    },
    '../utils/createNotifications': async () => {},
    '../utils/resultRelease': require('../utils/resultRelease'),
    crypto: require('node:crypto'),
  };

  const module = { exports: {} };
  vm.runInNewContext(fs.readFileSync(path.join(root, 'controllers/examController.js'), 'utf8'), {
    module,
    exports: module.exports,
    require: (name) => {
      if (name in mocks) return mocks[name];
      throw new Error(`Unexpected dependency ${name}`);
    },
    console,
    Date,
    Set,
    Map,
    JSON,
    Boolean,
    String,
    Number,
    Array,
  });

  return { controller: module.exports, questions, codingProblems, attempts };
}

test('shuffles MCQ order, MCQ options, and coding problem order per attempt while staying consistent on resume', async () => {
  const { controller, questions, codingProblems } = createHarness();

  const startFor = async (studentId) => {
    const res = response();
    await controller.startExamAttempt(
      { user: { _id: studentId, role: 'student' }, params: { id: 'exam-1' } },
      res,
      (err) => { throw err; }
    );
    assert.equal(res.code, 200);
    return res.data;
  };

  const studentAFirst = await startFor('student-a');
  const studentAResume = await startFor('student-a');
  const studentB = await startFor('student-b');

  // Same attempt resume returns identical order
  assert.deepEqual(
    [...studentAFirst.exam.questions.map((q) => q._id)],
    [...studentAResume.exam.questions.map((q) => q._id)]
  );
  assert.deepEqual(
    [...studentAFirst.exam.codingProblems.map((p) => p._id)],
    [...studentAResume.exam.codingProblems.map((p) => p._id)]
  );
  assert.deepEqual(
    studentAFirst.exam.questions.map((q) => [...q.options.map((o) => o.optionText)]),
    studentAResume.exam.questions.map((q) => [...q.options.map((o) => o.optionText)])
  );

  // Same question & coding problem sets across students, different ordering
  const expectedQIds = questions.map((q) => q._id).sort();
  const expectedCIds = codingProblems.map((p) => p._id).sort();
  assert.deepEqual([...studentAFirst.exam.questions.map((q) => q._id)].sort(), expectedQIds);
  assert.deepEqual([...studentB.exam.questions.map((q) => q._id)].sort(), expectedQIds);
  assert.deepEqual([...studentAFirst.exam.codingProblems.map((p) => p._id)].sort(), expectedCIds);
  assert.deepEqual([...studentB.exam.codingProblems.map((p) => p._id)].sort(), expectedCIds);

  assert.notDeepEqual(
    [...studentAFirst.exam.questions.map((q) => q._id)],
    [...studentB.exam.questions.map((q) => q._id)]
  );
  assert.notDeepEqual(
    [...studentAFirst.exam.codingProblems.map((p) => p._id)],
    [...studentB.exam.codingProblems.map((p) => p._id)]
  );

  // At least one non-boolean MCQ has different option ordering between student A and B
  const nonBooleanA = new Map(studentAFirst.exam.questions.filter((q) => q.questionType !== 'boolean').map((q) => [q._id, [...q.options.map((o) => o.optionText)]]));
  const nonBooleanB = new Map(studentB.exam.questions.filter((q) => q.questionType !== 'boolean').map((q) => [q._id, [...q.options.map((o) => o.optionText)]]));
  const anyOptionsDiffer = [...nonBooleanA.keys()].some((id) => JSON.stringify(nonBooleanA.get(id)) !== JSON.stringify(nonBooleanB.get(id)));
  assert.equal(anyOptionsDiffer, true);

  // Boolean options keep True/False order
  const boolQ = studentAFirst.exam.questions.find((q) => q.questionType === 'boolean');
  assert.deepEqual([...boolQ.options.map((o) => o.optionText)], ['True', 'False']);

  // Coding problem details stay intact (only problem list order is shuffled)
  const cp1A = studentAFirst.exam.codingProblems.find((p) => p._id === 'cp-1');
  assert.equal(cp1A.description, 'Solve coding 1');
  assert.deepEqual([...cp1A.examples.map((ex) => ({ ...ex }))], [{ input: '0', output: '0' }]);
});
