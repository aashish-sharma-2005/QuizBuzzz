const router = require('express').Router();
const rateLimit = require('express-rate-limit');
const env = require('../config/env');
const { protect } = require('../middleware/auth');
const { requireRole } = require('../middleware/role');
const auth = require('../controllers/auth.controller');
const quiz = require('../controllers/quiz.controller');
const section = require('../controllers/section.controller');
const question = require('../controllers/question.controller');
const competition = require('../controllers/competition.controller');
const result = require('../controllers/result.controller');

const teacher = [protect, requireRole('teacher')];
const student = [protect, requireRole('student')];
const authLimiter = rateLimit({ windowMs: 15 * 60 * 1000, max: env.AUTH_RATE_MAX, standardHeaders: true, legacyHeaders: false, message: { message: 'Too many attempts. Please wait a few minutes' } });

// Auth
router.get('/auth/config', auth.config);
router.post('/auth/register', authLimiter, auth.register);
router.post('/auth/login', authLimiter, auth.login);
router.post('/auth/logout', protect, auth.logout);
router.get('/auth/me', protect, auth.me);

// Quizzes, sections, questions (teacher)
router.get('/quizzes', teacher, quiz.list);
router.post('/quizzes', teacher, quiz.create);
router.get('/quizzes/:id', teacher, quiz.get);
router.put('/quizzes/:id', teacher, quiz.update);
router.delete('/quizzes/:id', teacher, quiz.remove);
router.post('/quizzes/:id/publish', teacher, quiz.publish);
router.post('/quizzes/:id/unpublish', teacher, quiz.unpublish);
router.post('/quizzes/:quizId/sections', teacher, section.create);
router.put('/quizzes/:quizId/sections/reorder', teacher, section.reorder);
router.put('/sections/:id', teacher, section.update);
router.delete('/sections/:id', teacher, section.remove);
router.post('/sections/:sectionId/questions', teacher, question.create);
router.put('/questions/:id', teacher, question.update);
router.delete('/questions/:id', teacher, question.remove);

// Competitions
router.post('/competitions', teacher, competition.create);
router.get('/competitions', teacher, competition.list);
router.get('/competitions/active', student, competition.active);
router.get('/competitions/lookup/:code', student, competition.lookup);
router.post('/competitions/join', student, competition.join);
router.get('/competitions/:id', teacher, competition.get);

// Results
router.get('/results/me', student, result.myHistory);
router.get('/results/me/:id', student, result.myResult);
router.get('/results/competition/:id', teacher, result.forCompetition);
router.get('/results/competition/:id/csv', teacher, result.csv);
router.get('/results/competition/:id/student/:studentId', teacher, result.studentReview);

module.exports = router;
