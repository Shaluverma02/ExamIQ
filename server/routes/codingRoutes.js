const express = require('express');
const router = express.Router();
const {
  getCodingProblems,
  getCodingProblemById,
  createCodingProblem,
  updateCodingProblem,
  deleteCodingProblem,
  bulkDeleteCodingProblems,
  runTrialCode,
  submitCode,
  startAssessmentSession,
  recordViolation,
} = require('../controllers/codingController');
const { protect, authorize } = require('../middleware/auth');
const validate = require('../middleware/validateCoding');

router.use(protect);

router.post('/run', validate.execution, runTrialCode);
router.post('/submit', validate.execution, submitCode);
router.post('/assessment/start', startAssessmentSession);
router.post('/assessment/violation', recordViolation);
router.post('/bulk-delete', authorize('faculty', 'admin', 'college_admin'), bulkDeleteCodingProblems);

router.route('/')
  .get(getCodingProblems)
  .post(authorize('faculty', 'admin', 'college_admin'), createCodingProblem);

router.route('/:id')
  .get(getCodingProblemById)
  .put(authorize('faculty', 'admin', 'college_admin'), updateCodingProblem)
  .delete(authorize('faculty', 'admin', 'college_admin'), deleteCodingProblem);

module.exports = router;
