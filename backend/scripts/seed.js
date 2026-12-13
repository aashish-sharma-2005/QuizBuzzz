/**
 * Creates a demo teacher, a demo student and a ready-to-host quiz.
 *   npm run seed        (teacher@quizbuzz.demo / student@quizbuzz.demo, password: demo1234)
 * Never run this against a production database you care about.
 */
require('dotenv').config();
const bcrypt = require('bcrypt');
const mongoose = require('mongoose');
const User = require('../src/models/User');
const Quiz = require('../src/models/Quiz');
const Section = require('../src/models/Section');
const Question = require('../src/models/Question');

(async () => {
  await mongoose.connect(process.env.MONGO_URI || 'mongodb://127.0.0.1:27017/quizbuzz');
  const password = await bcrypt.hash('demo1234', 10);
  const teacher = await User.findOneAndUpdate({ email: 'teacher@quizbuzz.demo' }, { $setOnInsert: { name: 'Demo Teacher', password, role: 'teacher' } }, { upsert: true, new: true });
  await User.findOneAndUpdate({ email: 'student@quizbuzz.demo' }, { $setOnInsert: { name: 'Demo Student', password, role: 'student' } }, { upsert: true });
  if (!(await Quiz.exists({ createdBy: teacher._id, title: 'General Knowledge Blitz' }))) {
    const quiz = await Quiz.create({ title: 'General Knowledge Blitz', description: 'A quick warm-up', createdBy: teacher._id, status: 'published' });
    const data = {
      Science: [['Which planet is known as the Red Planet?', ['Venus', 'Mars', 'Jupiter', 'Mercury'], 1], ['What gas do plants absorb?', ['Oxygen', 'Nitrogen', 'Carbon dioxide', 'Helium'], 2]],
      Geography: [['What is the capital of Australia?', ['Sydney', 'Melbourne', 'Canberra', 'Perth'], 2], ['Which is the longest river in India?', ['Yamuna', 'Ganga', 'Godavari', 'Narmada'], 1]],
    };
    let so = 0;
    for (const [title, qs] of Object.entries(data)) {
      const sec = await Section.create({ quizId: quiz._id, title, order: so++ });
      await Question.insertMany(qs.map(([questionText, options, correctOption], order) => ({ quizId: quiz._id, sectionId: sec._id, questionText, options, correctOption, order })));
    }
  }
  console.log('Seeded. Teacher: teacher@quizbuzz.demo  Student: student@quizbuzz.demo  Password: demo1234');
  await mongoose.disconnect();
})();
