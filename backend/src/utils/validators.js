const { z } = require("zod");

const trimmed = (min, max, label) =>
  z.string({ required_error: `${label} is required` }).trim().min(min, `${label} is required`).max(max, `${label} is too long`);

const register = z.object({
  name: trimmed(2, 60, "Name"),
  email: z.string().trim().toLowerCase().email("Enter a valid email address"),
  password: z.string().min(6, "Password must be at least 6 characters").max(100),
  role: z.enum(["teacher", "student"], { errorMap: () => ({ message: "Choose teacher or student" }) }),
  teacherCode: z.string().optional(),
});

const login = z.object({
  email: z.string().trim().toLowerCase().email("Enter a valid email address"),
  password: z.string().min(1, "Password is required"),
});

const quiz = z.object({
  title: trimmed(2, 120, "Title"),
  description: z.string().trim().max(500).optional().default(""),
});

const section = z.object({
  title: trimmed(1, 120, "Section title"),
  description: z.string().trim().max(300).optional().default(""),
});

const question = z
  .object({
    questionText: trimmed(3, 500, "Question"),
    options: z.array(z.string().trim().min(1, "Options cannot be empty").max(200)).min(2, "Add at least 2 options").max(6, "At most 6 options"),
    correctOption: z.number().int().min(0, "Choose the correct option"),
  })
  .refine((q) => q.correctOption < q.options.length, { message: "Choose the correct option", path: ["correctOption"] })
  .refine((q) => new Set(q.options.map((o) => o.toLowerCase())).size === q.options.length, {
    message: "Options must be different from each other",
    path: ["options"],
  });

const joinCode = z.object({ code: z.string().trim().toUpperCase().min(4, "Enter the join code").max(10) });

const objectId = z.string().regex(/^[a-f\d]{24}$/i, "Invalid id");

module.exports = { register, login, quiz, section, question, joinCode, objectId, z };
