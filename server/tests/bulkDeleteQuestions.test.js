const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const vm = require('node:vm');
const path = require('node:path');

const root = path.resolve(__dirname, '..');
const id1 = '111111111111111111111111';
const id2 = '222222222222222222222222';

function response() {
  return {
    statusCode: 200,
    status(code) {
      this.statusCode = code;
      return this;
    },
    json(body) {
      this.body = body;
      return this;
    },
  };
}

function load(file, mocks) {
  const module = { exports: {} };
  vm.runInNewContext(fs.readFileSync(path.join(root, file), 'utf8'), {
    module,
    exports: module.exports,
    require(name) {
      if (name in mocks) return mocks[name];
      throw new Error(`Unexpected dependency: ${name}`);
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
  return module.exports;
}

test('bulkDeleteQuestions validates IDs and scopes faculty deletions by creator and college', async () => {
  const deleteCalls = [];
  const controller = load('controllers/questionController.js', {
    '../utils/questionSections': require('../utils/questionSections'),
    '../models/Question': {
      deleteMany: async (filter) => {
        deleteCalls.push(filter);
        return { deletedCount: 2 };
      },
    },
    '../models/CodingProblem': {},
    '../models/TestCase': {},
  });

  const badRes = response();
  await controller.bulkDeleteQuestions(
    { user: { _id: 'fac-1', role: 'faculty' }, collegeId: 'col-1', body: { ids: ['invalid-id'] } },
    badRes,
    (err) => { throw err; }
  );
  assert.equal(badRes.statusCode, 400);
  assert.equal(deleteCalls.length, 0);

  const facRes = response();
  await controller.bulkDeleteQuestions(
    { user: { _id: 'fac-1', role: 'faculty' }, collegeId: 'col-1', body: { ids: [id1, id2, id1] } },
    facRes,
    (err) => { throw err; }
  );
  assert.equal(facRes.statusCode, 200);
  assert.equal(facRes.body.deletedCount, 2);
  assert.deepEqual([...deleteCalls[0]._id.$in], [id1, id2]);
  assert.equal(deleteCalls[0].createdBy, 'fac-1');
  assert.equal(deleteCalls[0].collegeId, 'col-1');

  const adminRes = response();
  await controller.bulkDeleteQuestions(
    { user: { _id: 'adm-1', role: 'admin' }, collegeId: 'col-1', body: { ids: [id1] } },
    adminRes,
    (err) => { throw err; }
  );
  assert.equal(adminRes.statusCode, 200);
  assert.equal('createdBy' in deleteCalls[1], false);
});

test('bulkDeleteCodingProblems cascades deletions to test cases and submissions and enforces ownership', async () => {
  const calls = { find: [], tc: [], sub: [], prob: [] };
  const controller = load('controllers/codingController.js', {
    '../models/CodingProblem': {
      find: (filter) => {
        calls.find.push(filter);
        return { select: async () => [{ _id: id1, createdBy: 'fac-1' }, { _id: id2, createdBy: 'fac-2' }] };
      },
      deleteMany: async (filter) => {
        calls.prob.push(filter);
        return { deletedCount: filter._id.$in.length };
      },
    },
    '../models/TestCase': {
      deleteMany: async (filter) => calls.tc.push(filter),
    },
    '../models/CodingSubmission': {
      deleteMany: async (filter) => calls.sub.push(filter),
    },
    '../models/CodingSession': {},
    '../models/Exam': {},
    '../models/ExamAttempt': {},
    '../services/codeRunnerService': {},
  });

  const badRes = response();
  await controller.bulkDeleteCodingProblems(
    { user: { _id: 'fac-1', role: 'faculty' }, body: { ids: [] } },
    badRes,
    (err) => { throw err; }
  );
  assert.equal(badRes.statusCode, 400);

  const forbiddenRes = response();
  await controller.bulkDeleteCodingProblems(
    { user: { _id: 'fac-3', role: 'faculty' }, collegeId: 'col-1', body: { ids: [id1, id2] } },
    forbiddenRes,
    (err) => { throw err; }
  );
  assert.equal(forbiddenRes.statusCode, 403);

  const partialRes = response();
  await controller.bulkDeleteCodingProblems(
    { user: { _id: 'fac-1', role: 'faculty' }, collegeId: 'col-1', body: { ids: [id1, id2] } },
    partialRes,
    (err) => { throw err; }
  );
  assert.equal(partialRes.statusCode, 200);
  assert.equal(partialRes.body.deletedCount, 1);
  assert.equal(partialRes.body.skippedCount, 1);
  assert.equal(calls.find[1].collegeId, 'col-1');
  assert.deepEqual([...calls.tc[0].codingProblemId.$in], [id1]);
  assert.deepEqual([...calls.sub[0].problemId.$in], [id1]);
  assert.deepEqual([...calls.prob[0]._id.$in], [id1]);
});
