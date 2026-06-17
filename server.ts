import express from "express";
import path from "path";
import fs from "fs";
import { fileURLToPath } from "url";
import { GoogleGenAI, Type } from "@google/genai";
import dotenv from "dotenv";

dotenv.config();

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const app = express();
const PORT = 3000;

app.use(express.json({ limit: '20mb' }));

// DB persistent storage path
const DB_FILE_PATH = path.join(process.cwd(), "study_buddy_db.json");

// Lazy-initialized Gemini client
let aiClient: any = null;
function getGemini(): GoogleGenAI | null {
  if (!aiClient) {
    const apiKey = process.env.GEMINI_API_KEY;
    if (!apiKey) {
      console.log("No GEMINI_API_KEY environment variable found. Falling back to structured AI mock responses.");
      return null;
    }
    aiClient = new GoogleGenAI({
      apiKey,
      httpOptions: {
        headers: {
          'User-Agent': 'aistudio-build',
        }
      }
    });
  }
  return aiClient;
}

// Initial mockup data
const INITIAL_DB = {
  users: [
    {
      id: "demo-user",
      email: "shindemanohar096@gmail.com",
      name: "Manohar Shinde",
      joinedAt: "2026-06-01T00:00:00Z",
      streak: 5,
      totalHours: 12.5,
      completedTasks: 8,
      weakSubjects: [
        { subject: "History", score: 45, topic: "Timeline of French Revolution" },
        { subject: "Physics", score: 55, topic: "Rotational Mechanics equations" }
      ],
      subjects: [
        { name: "Mathematics", progress: 85, color: "from-blue-500 to-indigo-600" },
        { name: "Physics", progress: 55, color: "from-purple-500 to-pink-600" },
        { name: "Biology", progress: 95, color: "from-emerald-500 to-teal-600" },
        { name: "History", progress: 45, color: "from-amber-500 to-orange-600" }
      ],
      badges: [
        { id: "b1", name: "Alpha Learner", description: "Completed your first AI-generated Quiz", iconName: "BookOpen", unlockedAt: "2026-06-12T14:30:00Z" },
        { id: "b2", name: "Streak Starter", description: "Maintained a 5-day active study streak", iconName: "Zap", unlockedAt: "2026-06-15T09:15:00Z" },
        { id: "b3", name: "Doubt Demolisher", description: "Solved 10 conceptual doubts with AI", iconName: "Award", unlockedAt: null },
        { id: "b4", name: "Summit Revisionist", description: "Mastered at least 5 revision spaced cards", iconName: "CheckCircle", unlockedAt: null }
      ],
      recentActivity: [
        { id: "act1", type: "quiz", title: "Finished Mathematics Algebra Quiz: Scored 80%", timestamp: "2026-06-16T18:30:00Z" },
        { id: "act2", type: "chat", title: "Asked AI Chatbot: Explaining Quantum Entanglement simply", timestamp: "2026-06-16T15:20:00Z" },
        { id: "act3", type: "summarize", title: "Uploaded Study Notes on Cellular Respiration", timestamp: "2026-06-15T11:45:00Z" }
      ]
    }
  ],
  chats: [
    {
      id: "demo-chat-xml",
      title: "Explaining Photosynthesis",
      messages: [
        { id: "m1", sender: "user", text: "How does photosynthesis work in simple terms?", timestamp: "2026-06-16T10:00:00Z" },
        { id: "m2", sender: "assistant", text: "Think of photosynthesis like a plant's kitchen! 🍃\n\n1. **Ingredients**: Carbon dioxide from the air and water from the soil.\n2. **The Chef/Stove**: Sunlight, captured by chlorophyll (the pigments that make leaves green).\n3. **The Meal**: The plant turns carbon dioxide and water into glucose (food) and oxygen (which it releases for us to breathe).\n\nEssentially, plants take light and turn it into food energy. Easy right?", timestamp: "2026-06-16T10:01:00Z", bookmarked: true }
      ],
      updatedAt: "2026-06-16T10:01:00Z"
    }
  ],
  summaries: [
    {
      id: "sum-1",
      title: "Cellular Respiration Crash Notes",
      originalName: "Biology_Chapter4.txt",
      summary: "This cellular respiration note highlights the metabolic pathway cells use to produce ATP. It reviews Glycolysis (in cytoplasm), Krebs Cycle (mitochondrial matrix), and Electron Transport Chain (inner membrane), focusing on oxygen requirements and energy yields.",
      keyPoints: [
        "Glycolysis yields 2 net ATP and behaves as an anaerobic phase.",
        "The Krebs cycle releases CO2 and produces NADH and FADH2 carrier molecules.",
        "Oxygen is the ultimate electron acceptor in the Electron Transport Chain (ETC).",
        "ATP Synthase acts like a rotary engine using proton concentration gradients to synthesize ATP."
      ],
      actionItems: [
        "Memorize the total ATP output range: 32-36 net ATP.",
        "Understand the difference between aerobic respiration and fermentation."
      ],
      createdAt: "2026-06-15T11:45:00Z"
    }
  ],
  quizzes: [
    {
      id: "quiz-demo-1",
      subject: "Biology",
      score: 80,
      completedAt: "2026-06-16T18:30:00Z",
      questions: [
        {
          id: "q1",
          question: "Which organelle is known as the powerhouse of the cell?",
          options: ["Nucleus", "Ribosome", "Mitochondria", "Golgi Apparatus"],
          correctAnswer: 2,
          explanation: "Mitochondria produce most of the chemical energy needed to power the cell's biochemical reactions via ATP."
        },
        {
          id: "q2",
          question: "What pigment captures sunlight for photosynthesis?",
          options: ["Carotenoid", "Chlorophyll", "Hemoglobin", "Melanin"],
          correctAnswer: 1,
          explanation: "Chlorophyll is the green pigment in chloroplasts that absorbs light energy necessary for photosynthesis."
        }
      ],
      isCustom: false
    }
  ],
  flashcards: [
    { id: "fc1", subject: "Physics", front: "What is Newton's Second Law of Motion?", back: "The acceleration of an object is dependent upon two variables - the net force acting upon the object and the mass of the object (F = ma).", mastered: true, createdAt: "2026-06-14T09:00:00Z" },
    { id: "fc2", subject: "Math", front: "What is the formula for the quadratic equation solution?", back: "x = (-b ± √(b² - 4ac)) / (2a)", mastered: false, createdAt: "2026-06-14T09:10:00Z" },
    { id: "fc3", subject: "Biology", front: "What is the primary function of lysosomes?", back: "To break down waste materials, foreign particles, and cellular debris using digestive enzymes.", mastered: false, createdAt: "2026-06-14T09:15:00Z" }
  ],
  studyPlanners: [
    {
      id: "plan-manohar",
      weeklyGoal: "Prepare for upcoming physics mock unit test and wrap up history reading assignment.",
      dailyGoals: [
        { id: "g1", text: "Read Chapter 4 Optics (2 hours)", completed: true },
        { id: "g2", text: "Solve 5 Algebra MCQs", completed: false },
        { id: "g3", text: "Review Biology flashcards (15 mins)", completed: true }
      ],
      timetable: [
        { id: "t1", time: "09:00 AM - 10:30 AM", subject: "Physics", activity: "Solve Rotational Physics formulas, run doubt solver", completed: true },
        { id: "t2", time: "11:00 AM - 12:30 PM", subject: "Mathematics", activity: "Algebra formulas practice", completed: false },
        { id: "t3", time: "03:00 PM - 04:30 PM", subject: "History", activity: "French Revolution reading", completed: true }
      ]
    }
  ],
  doubts: [
    {
      id: "doubt-1",
      subject: "Mathematics",
      problem: "Explain why derivative of x^2 is 2x using first principles limit.",
      summary: "First principles derivation proving that as change in x approaches 0, the tangent slope of x^2 limits to 2x.",
      steps: [
        { title: "Standard Formula", explanation: "Start with the first principles difference quotient formula: f'(x) = lim h->0 [f(x+h) - f(x)] / h." },
        { title: "Substitution", explanation: "Substitute f(x) = x^2, which leads to: lim h->0 [(x+h)^2 - x^2] / h." },
        { title: "Expansion", explanation: "Expand the numerator: (x^2 + 2xh + h^2 - x^2). The x^2 terms cancel out.", equation: "2xh + h^2" },
        { title: "Simplify by factoring h", explanation: "Divide each term in the numerator by h: h(2x + h) / h = 2x + h." },
        { title: "Take the Limit", explanation: "As h goes to 0: 2x + 0 = 2x. Hence, d/dx(x^2) = 2x.", equation: "f'(x) = 2x" }
      ],
      topicTip: "This is known as the Power Rule, generalized as d/dx (x^n) = n * x^(n-1).",
      timestamp: "2026-06-16T15:00:00Z"
    }
  ],
  revisions: [
    { id: "r1", topic: "Optics and Refraction", subject: "Physics", difficulty: 2, nextReviewDate: "2026-06-18T09:00:00Z", lastReviewedDate: "2026-06-16T09:00:00Z", status: "scheduled" },
    { id: "r2", topic: "French Revolution Reign of Terror", subject: "History", difficulty: 1, nextReviewDate: "2026-06-17T09:00:00Z", lastReviewedDate: "2026-06-15T09:00:00Z", status: "due" },
    { id: "r3", topic: "Cell Division (Mitosis Phases)", subject: "Biology", difficulty: 5, nextReviewDate: "2026-06-25T09:00:00Z", lastReviewedDate: "2026-06-16T18:00:00Z", status: "mastered" }
  ],
  careerRoadmaps: [
    {
      id: "road-1",
      careerPath: "AI Research Engineer",
      description: "Design innovative machine learning algorithms, train deep neural nets, and implement modern transformer attention layers.",
      matchScore: 92,
      skills: [
        { name: "Python & PyTorch", level: "Intermediate", priority: "High" },
        { name: "Linear Algebra & Calculus", level: "Advanced", priority: "High" },
        { name: "Transformers Architecture", level: "Beginner", priority: "Medium" }
      ],
      milestones: [
        { title: "Master Mathematical Foundations", duration: "1-2 Months", details: "Review matrix decomposition, eigenvalue algebra, and multivariate gradients.", certifications: ["Mathematics for Machine Learning - Coursera"] },
        { title: "Deep Learning & NLP", duration: "3-4 Months", details: "Implement CNNs, LSTMs, and scale Transformers from scratch in torch modules.", certifications: ["Deep Learning Specialization - DeepLearning.AI"] },
        { title: "Publish or Build Projects", duration: "Ongoing", details: "Contribute to open source models or build LLM agent workflows styled on tech papers.", certifications: [] }
      ]
    }
  ],
  feedback: [
    { id: "f1", email: "shindemanohar096@gmail.com", name: "Manohar Shinde", message: "Absolutely love the AI Quiz insights, helping me prepare for physics perfectly!", timestamp: "2026-06-16T22:15:00Z", status: "read" }
  ]
};

// Database helper
function readDB() {
  if (!fs.existsSync(DB_FILE_PATH)) {
    fs.writeFileSync(DB_FILE_PATH, JSON.stringify(INITIAL_DB, null, 2));
    return INITIAL_DB;
  }
  try {
    const raw = fs.readFileSync(DB_FILE_PATH, "utf-8");
    return JSON.parse(raw);
  } catch (error) {
    console.error("Error reading database file, resetting to initial state", error);
    return INITIAL_DB;
  }
}

function writeDB(data: any) {
  try {
    fs.writeFileSync(DB_FILE_PATH, JSON.stringify(data, null, 2));
  } catch (error) {
    console.error("Error writing database file", error);
  }
}

// ---------------- API ENDPOINTS ----------------

// 1. Auth Endpoint Simulated
app.post("/api/auth/login", (req, res) => {
  const { email, password } = req.body;
  const dbData = readDB();
  const matchedUser = dbData.users.find((u: any) => u.email.toLowerCase() === email.toLowerCase());

  if (matchedUser) {
    res.json({ success: true, user: matchedUser });
  } else if (password === "password" || email.includes("@")) { // Fail-safe fallback login
    const newUser = {
      id: "user-" + Date.now(),
      email: email,
      name: email.split("@")[0].toUpperCase(),
      joinedAt: new Date().toISOString(),
      streak: 1,
      totalHours: 0,
      completedTasks: 0,
      weakSubjects: [],
      subjects: [
        { name: "Mathematics", progress: 60, color: "from-blue-500 to-indigo-600" },
        { name: "Physics", progress: 40, color: "from-purple-500 to-pink-600" },
        { name: "Biology", progress: 50, color: "from-emerald-500 to-teal-600" },
        { name: "History", progress: 30, color: "from-amber-500 to-orange-600" }
      ],
      badges: INITIAL_DB.users[0].badges,
      recentActivity: []
    };
    dbData.users.push(newUser);
    writeDB(dbData);
    res.json({ success: true, user: newUser });
  } else {
    res.status(401).json({ success: false, message: "Invalid credentials. Try using any valid email." });
  }
});

app.post("/api/auth/signup", (req, res) => {
  const { name, email, password } = req.body;
  if (!name || !email) {
    return res.status(400).json({ success: false, message: "Name and email are required" });
  }
  const dbData = readDB();
  const existing = dbData.users.find((u: any) => u.email.toLowerCase() === email.toLowerCase());

  if (existing) {
    return res.status(400).json({ success: false, message: "A user with this email already exists" });
  }

  const newUser = {
    id: "user-" + Date.now(),
    email: email,
    name: name,
    joinedAt: new Date().toISOString(),
    streak: 1,
    totalHours: 0,
    completedTasks: 0,
    weakSubjects: [],
    subjects: [
      { name: "Mathematics", progress: 50, color: "from-blue-500 to-indigo-600" },
      { name: "Physics", progress: 50, color: "from-purple-500 to-pink-600" },
      { name: "Biology", progress: 50, color: "from-emerald-500 to-teal-600" },
      { name: "History", progress: 50, color: "from-amber-500 to-orange-600" }
    ],
    badges: INITIAL_DB.users[0].badges,
    recentActivity: [
      { id: "act-new", type: "study", title: "Joined StudyBuddy AI!", timestamp: new Date().toISOString() }
    ]
  };

  dbData.users.push(newUser);
  writeDB(dbData);
  res.json({ success: true, user: newUser });
});

app.post("/api/auth/google", (req, res) => {
  const dbData = readDB();
  // Simply login the default demo user or create/fetch one matching the user email shindemanohar096@gmail.com
  const email = "shindemanohar096@gmail.com";
  let matchedUser = dbData.users.find((u: any) => u.email.toLowerCase() === email.toLowerCase());
  if (!matchedUser) {
    matchedUser = INITIAL_DB.users[0];
    dbData.users.push(matchedUser);
    writeDB(dbData);
  }
  res.json({ success: true, user: matchedUser });
});

// Fetch all database context at once
app.get("/api/db/get-data", (req, res) => {
  const data = readDB();
  res.json(data);
});

// Save user data (Quiz score logs, study time updates, checklists, bookmarks etc.)
app.post("/api/db/save-data", (req, res) => {
  const reqData = req.body;
  const currentDB = readDB();

  // Dynamically update parts of databases with keys
  if (reqData.users) currentDB.users = reqData.users;
  if (reqData.chats) currentDB.chats = reqData.chats;
  if (reqData.summaries) currentDB.summaries = reqData.summaries;
  if (reqData.quizzes) currentDB.quizzes = reqData.quizzes;
  if (reqData.flashcards) currentDB.flashcards = reqData.flashcards;
  if (reqData.studyPlanners) currentDB.studyPlanners = reqData.studyPlanners;
  if (reqData.doubts) currentDB.doubts = reqData.doubts;
  if (reqData.revisions) currentDB.revisions = reqData.revisions;
  if (reqData.careerRoadmaps) currentDB.careerRoadmaps = reqData.careerRoadmaps;
  if (reqData.feedback) currentDB.feedback = reqData.feedback;

  writeDB(currentDB);
  res.json({ success: true, message: "Database saved successfully" });
});

// Post Feedback Contact support
app.post("/api/admin/feedback", (req, res) => {
  const { name, email, message } = req.body;
  const currentDB = readDB();
  const cleanLog = {
    id: "f-" + Date.now(),
    name: name || "Anonymous",
    email: email || "anonymous@studybuddy.ai",
    message: message || "",
    timestamp: new Date().toISOString(),
    status: "unread" as const
  };
  currentDB.feedback.push(cleanLog);
  writeDB(currentDB);
  res.json({ success: true, feedback: cleanLog });
});

// ---------------- AI CHATBOT ROUTE ----------------
app.post("/api/ai/chat", async (req, res) => {
  const { messages, optionVoice } = req.body;
  const client = getGemini();

  if (!client) {
    // Elegant fallback simulation when GEMINI_API_KEY is not defined
    const userMsg = messages[messages.length - 1];
    let reply = `Here's an explanation for: "${userMsg.text}".\n\nStudyBuddy AI helps you learn faster. Please add your **GEMINI_API_KEY** in **Secrets** panel to enable the real Gemini 3.5 LLM!`;
    return res.json({ response: reply, status: "simulated" });
  }

  try {
    const formattedHistory = messages.slice(0, -1).map((m: any) => ({
      role: m.sender === 'user' ? 'user' : 'model',
      parts: [{ text: m.text }]
    }));
    const nextMessage = messages[messages.length - 1].text;

    const response = await client.models.generateContent({
      model: "gemini-3.5-flash",
      contents: nextMessage,
      config: {
        systemInstruction: "You are StudyBuddy AI, an friendly academic counselor and expert study assistant. Answer questions clearly, use simple analogies, format answers beautifully in Markdown, highlight critical equations or key terms. Be encouraging and concise.",
        temperature: 0.7,
      }
    });

    res.json({ response: response.text || "I was unable to formulate a response.", status: "live" });
  } catch (err: any) {
    console.error("Gemini chatbot error:", err);
    res.status(500).json({ error: err.message || "Failed to call Gemini AI" });
  }
});

// ---------------- AI NOTES SUMMARIZER ----------------
app.post("/api/ai/summarize", async (req, res) => {
  const { title, content } = req.body;
  const client = getGemini();

  if (!client) {
    return res.json({
      summary: `Mock summary of: "${title}". This note explains the core theme of the uploaded material, analyzing its logical structure and reviewing critical terms. Set your GEMINI_API_KEY to generate detailed real analysis.`,
      keyPoints: [
        "Core foundational concept overview outlined in the material.",
        "Specific process cycles or vocabulary defined.",
        "Key formulas or events highlighted in the source."
      ],
      actionItems: [
        "Create active flashcards using StudyBuddy's Flashcard builder.",
        "Schedule spaced revision inside your planner."
      ],
      status: "simulated"
    });
  }

  try {
    const prompt = `Summarize and extract key learning material from this document.\nTitle: ${title}\nContent:\n${content}\n\nProvide the response strictly in JSON format as an object containing:\n1. 'summary' (a neat 2-3 sentence overview paragraph)\n2. 'keyPoints' (array of 3-5 high-value learning bulletins)\n3. 'actionItems' (array of 2-3 specific study exercises or self-checks)`;

    const response = await client.models.generateContent({
      model: "gemini-3.5-flash",
      contents: prompt,
      config: {
        responseMimeType: "application/json",
        responseSchema: {
          type: Type.OBJECT,
          properties: {
            summary: { type: Type.STRING },
            keyPoints: { type: Type.ARRAY, items: { type: Type.STRING } },
            actionItems: { type: Type.ARRAY, items: { type: Type.STRING } }
          },
          required: ["summary", "keyPoints", "actionItems"]
        }
      }
    });

    const result = JSON.parse(response.text || "{}");
    res.json({ ...result, status: "live" });
  } catch (err: any) {
    console.error("Gemini summarizer error:", err);
    res.status(500).json({ error: err.message });
  }
});

// ---------------- AI QUIZ GENERATOR ----------------
app.post("/api/ai/generate-quiz", async (req, res) => {
  const { subject, noteContent } = req.body;
  const client = getGemini();

  if (!client) {
    return res.json({
      questions: [
        {
          id: "q_sim_1",
          question: `What is the primary study strategy when learning ${subject || "your topic"}?`,
          options: ["Cramming all night", "Spaced repetition & Active recall", "Passive highlight reading", "Skipping complex math"],
          correctAnswer: 1,
          explanation: "Active recall coupled with spaced repetition creates stronger neural pathways for long-term retention."
        },
        {
          id: "q_sim_2",
          question: `Which AI helper is best for clarifying step-by-step logic?`,
          options: ["Focus Timer", "Study Planner", "AI Doubt Solver", "Profile Leaderboard"],
          correctAnswer: 2,
          explanation: "The AI Doubt Solver breaks down formulas and concepts into logical steps with tips."
        }
      ],
      status: "simulated"
    });
  }

  try {
    const prompt = `Generate an interactive multiple-choice quiz of 3-5 questions testing the user's understanding of the following context, or general subject matter.
Subject: ${subject || "General Science & Math"}
Source Content Reference: ${noteContent || "A general range of academic test topics."}

Make sure there is exactly ONE correct answer (index 0 to 3). Output JSON representation.`;

    const response = await client.models.generateContent({
      model: "gemini-3.5-flash",
      contents: prompt,
      config: {
        responseMimeType: "application/json",
        responseSchema: {
          type: Type.ARRAY,
          items: {
            type: Type.OBJECT,
            properties: {
              question: { type: Type.STRING },
              options: { type: Type.ARRAY, items: { type: Type.STRING } },
              correctAnswer: { type: Type.INTEGER, description: "Index of correct option (0, 1, 2, or 3)" },
              explanation: { type: Type.STRING }
            },
            required: ["question", "options", "correctAnswer", "explanation"]
          }
        }
      }
    });

    const parsed = JSON.parse(response.text || "[]");
    const questions = parsed.map((item: any, idx: number) => ({
      id: `q_${Date.now()}_${idx}`,
      ...item
    }));

    res.json({ questions, status: "live" });
  } catch (err: any) {
    console.error("Gemini quiz error:", err);
    res.status(500).json({ error: err.message });
  }
});

// ---------------- AI FLASHCARD GENERATOR ----------------
app.post("/api/ai/generate-flashcards", async (req, res) => {
  const { subject, noteContent } = req.body;
  const client = getGemini();

  if (!client) {
    return res.json({
      flashcards: [
        { id: "fc_sim_1", subject, front: `Define the primary law of ${subject || "Topic"}?`, back: "The fundamental thesis describing reciprocal actions or mechanics in this academic division.", mastered: false, createdAt: new Date().toISOString() },
        { id: "fc_sim_2", subject, front: "What is active recall?", back: "Testing yourself on a question instead of passively reading the answers.", mastered: false, createdAt: new Date().toISOString() }
      ],
      status: "simulated"
    });
  }

  try {
    const prompt = `Generate a set of 3-5 high-retention Q&A style flashcards for studying ${subject}.
Context: ${noteContent || "General academic guidelines."}
Create logical, clear question for the 'front' and a punchy, highly summarized recall answer for the 'back'.`;

    const response = await client.models.generateContent({
      model: "gemini-3.5-flash",
      contents: prompt,
      config: {
        responseMimeType: "application/json",
        responseSchema: {
          type: Type.ARRAY,
          items: {
            type: Type.OBJECT,
            properties: {
              front: { type: Type.STRING },
              back: { type: Type.STRING }
            },
            required: ["front", "back"]
          }
        }
      }
    });

    const parsed = JSON.parse(response.text || "[]");
    const flashcards = parsed.map((item: any, idx: number) => ({
      id: `fc_${Date.now()}_${idx}`,
      subject: subject || "General",
      front: item.front,
      back: item.back,
      mastered: false,
      createdAt: new Date().toISOString()
    }));

    res.json({ flashcards, status: "live" });
  } catch (err: any) {
    console.error("Flashcards error:", err);
    res.status(500).json({ error: err.message });
  }
});

// ---------------- AI STUDY PLANNER ----------------
app.post("/api/ai/generate-planner", async (req, res) => {
  const { weeklyGoal, subjects } = req.body;
  const client = getGemini();

  if (!client) {
    return res.json({
      weeklyGoal: weeklyGoal || "Focus on algebra and organic chemistry revisions.",
      dailyGoals: [
        { id: "dg_sim_1", text: "Complete core theory session (1 hour)", completed: false },
        { id: "dg_sim_2", text: "Solve practice quiz with at least 80% score", completed: false }
      ],
      timetable: [
        { id: "t_sim_1", time: "10:00 AM - 11:30 AM", subject: subjects?.[0] || "General Math", activity: "Solve textbook problems, run AI quiz solver", completed: false },
        { id: "t_sim_2", time: "02:00 PM - 03:30 PM", subject: subjects?.[1] || "Sciences", activity: "Read summaries and review active flashcards", completed: false }
      ],
      status: "simulated"
    });
  }

  try {
    const prompt = `Generate a study plan timetable.
Weekly Goal: ${weeklyGoal}
Target Subjects Available: ${JSON.stringify(subjects || [])}

Output a strictly formatted JSON plan with list of 'dailyGoals' (strings) and 'timetable' objects having 'time', 'subject', 'activity'.`;

    const response = await client.models.generateContent({
      model: "gemini-3.5-flash",
      contents: prompt,
      config: {
        responseMimeType: "application/json",
        responseSchema: {
          type: Type.OBJECT,
          properties: {
            weeklyGoal: { type: Type.STRING },
            dailyGoals: { type: Type.ARRAY, items: { type: Type.STRING } },
            timetable: {
              type: Type.ARRAY,
              items: {
                type: Type.OBJECT,
                properties: {
                  time: { type: Type.STRING, description: "e.g., '09:00 AM - 10:30 AM'" },
                  subject: { type: Type.STRING },
                  activity: { type: Type.STRING, description: "Detailed focus task to perform" }
                },
                required: ["time", "subject", "activity"]
              }
            }
          },
          required: ["weeklyGoal", "dailyGoals", "timetable"]
        }
      }
    });

    const parsed = JSON.parse(response.text || "{}");
    const dailyGoals = (parsed.dailyGoals || []).map((text: string, idx: number) => ({
      id: `dg_${Date.now()}_${idx}`,
      text,
      completed: false
    }));
    const timetable = (parsed.timetable || []).map((item: any, idx: number) => ({
      id: `tt_${Date.now()}_${idx}`,
      ...item,
      completed: false
    }));

    res.json({
      id: "plan-" + Date.now(),
      weeklyGoal: parsed.weeklyGoal || weeklyGoal,
      dailyGoals,
      timetable,
      status: "live"
    });
  } catch (err: any) {
    console.error("Planner error:", err);
    res.status(500).json({ error: err.message });
  }
});

// ---------------- AI DOUBT SOLVER ----------------
app.post("/api/ai/doubt-solver", async (req, res) => {
  const { subject, problem } = req.body;
  const client = getGemini();

  if (!client) {
    return res.json({
      summary: `Detailed analysis of: "${problem}" in ${subject}`,
      steps: [
        { title: "Understand Core Logic", explanation: `Identify standard mathematical or logical definitions relevant to ${subject}.` },
        { title: "Isolate Variables", explanation: "Draft constraints or coefficients given on the problem statement." },
        { title: "Step-by-step Solution", explanation: "Apply logical proofs. Check GEMINI_API_KEY to see live transformer calculations step-by-step!" }
      ],
      topicTip: "Focus on active revision schedules for this concept.",
      status: "simulated"
    });
  }

  try {
    const prompt = `Solve this academic doubt step-by-step as a world-class supportive tutor.
Subject: ${subject}
Doubt / Problem: ${problem}

Output a strictly formatted JSON response containing:
1. 'summary' (synopsis of what is mathematically or conceptually happening)
2. 'steps' (array of objects showing 'title', 'explanation', and optional ASCII/LaTeX-friendly 'equation' string)
3. 'topicTip' (one pro-tip to avoid simple errors in exams)`;

    const response = await client.models.generateContent({
      model: "gemini-3.5-flash",
      contents: prompt,
      config: {
        responseMimeType: "application/json",
        responseSchema: {
          type: Type.OBJECT,
          properties: {
            summary: { type: Type.STRING },
            steps: {
              type: Type.ARRAY,
              items: {
                type: Type.OBJECT,
                properties: {
                  title: { type: Type.STRING },
                  explanation: { type: Type.STRING },
                  equation: { type: Type.STRING }
                },
                required: ["title", "explanation"]
              }
            },
            topicTip: { type: Type.STRING }
          },
          required: ["summary", "steps", "topicTip"]
        }
      }
    });

    const parsed = JSON.parse(response.text || "{}");
    res.json({
      id: "doubt-" + Date.now(),
      subject,
      problem,
      summary: parsed.summary,
      steps: parsed.steps,
      topicTip: parsed.topicTip,
      timestamp: new Date().toISOString(),
      status: "live"
    });
  } catch (err: any) {
    console.error("Doubt Solver error:", err);
    res.status(500).json({ error: err.message });
  }
});

// ---------------- AI EXAM PREPERATION MODE ----------------
app.post("/api/ai/exam-prep", async (req, res) => {
  const { examType, difficulty, subject } = req.body;
  const client = getGemini();

  if (!client) {
    return res.json({
      questions: [
        {
          id: "ex_sim_1",
          question: `An exam question on ${subject || "General Study"} tailored to ${examType} with ${difficulty} difficulty level. What represents critical optimization logic?`,
          options: ["Ignoring details", "Understanding micro equations", "Spaced intervals with mock evaluations", "Memorizing whole guides"],
          correctAnswer: 2,
          explanation: "High difficulty tests rewards conceptual understanding coupled with systematic diagnostic practice questions rather than direct memorization."
        }
      ],
      status: "simulated"
    });
  }

  try {
    const prompt = `Generate 3 hard test preparation questions tailored exactly for the style of: ${examType}
Difficulty: ${difficulty}
Subject Matter: ${subject || "Sciences & Math"}

Provide multiple options with a rigorous 'explanation' text for correct/incorrect assumptions. Output in JSON.`;

    const response = await client.models.generateContent({
      model: "gemini-3.5-flash",
      contents: prompt,
      config: {
        responseMimeType: "application/json",
        responseSchema: {
          type: Type.ARRAY,
          items: {
            type: Type.OBJECT,
            properties: {
              question: { type: Type.STRING },
              options: { type: Type.ARRAY, items: { type: Type.STRING } },
              correctAnswer: { type: Type.INTEGER },
              explanation: { type: Type.STRING }
            },
            required: ["question", "options", "correctAnswer", "explanation"]
          }
        }
      }
    });

    const parsed = JSON.parse(response.text || "[]");
    const questions = parsed.map((q: any, idx: number) => ({
      id: `ex_${Date.now()}_${idx}`,
      ...q
    }));

    res.json({ questions, status: "live" });
  } catch (err: any) {
    console.error("Exam mock error:", err);
    res.status(500).json({ error: err.message });
  }
});

// ---------------- AI CAREER ROADMAP ----------------
app.post("/api/ai/career", async (req, res) => {
  const { careerPath } = req.body;
  const client = getGemini();

  if (!client) {
    return res.json({
      id: "road_sim_" + Date.now(),
      careerPath: careerPath || "Full Stack Software Developer",
      description: `Simulated roadmap towards becoming a professional ${careerPath || "Developer"}.`,
      matchScore: 85,
      skills: [
        { name: "Core Language Fundamentals", level: "Intermediate", priority: "High" },
        { name: "Frameworks & Cloud Systems", level: "Beginner", priority: "Medium" }
      ],
      milestones: [
        { title: "First 3 Months: Learn Basics", duration: "3 Months", details: "Build command line utilities and standard algorithms.", certifications: ["Fundamental Programming Certificate"] },
        { title: "Next 3 Months: Build WebApps", duration: "3 Months", details: "Integrate APIs and deploy dynamic web pages with database triggers.", certifications: ["Cloud Developer Associate"] }
      ],
      status: "simulated"
    });
  }

  try {
    const prompt = `Fulfill a custom skills development roadmap and recommended professional certifications.
Proposed Career Target: ${careerPath}

Return a strictly formatted JSON output:
{
  'careerPath': string,
  'description': string,
  'matchScore': number (between 0-100),
  'skills': Array of { 'name': string, 'level': 'Beginner' | 'Intermediate' | 'Advanced', 'priority': 'High' | 'Medium' | 'Low' },
  'milestones': Array of { 'title': string, 'duration': string, 'details': string, 'certifications': Array of string }
}`;

    const response = await client.models.generateContent({
      model: "gemini-3.5-flash",
      contents: prompt,
      config: {
        responseMimeType: "application/json",
        responseSchema: {
          type: Type.OBJECT,
          properties: {
            careerPath: { type: Type.STRING },
            description: { type: Type.STRING },
            matchScore: { type: Type.INTEGER },
            skills: {
              type: Type.ARRAY,
              items: {
                type: Type.OBJECT,
                properties: {
                  name: { type: Type.STRING },
                  level: { type: Type.STRING, enum: ["Beginner", "Intermediate", "Advanced"] },
                  priority: { type: Type.STRING, enum: ["High", "Medium", "Low"] }
                },
                required: ["name", "level", "priority"]
              }
            },
            milestones: {
              type: Type.ARRAY,
              items: {
                type: Type.OBJECT,
                properties: {
                  title: { type: Type.STRING },
                  duration: { type: Type.STRING },
                  details: { type: Type.STRING },
                  certifications: { type: Type.ARRAY, items: { type: Type.STRING } }
                },
                required: ["title", "duration", "details", "certifications"]
              }
            }
          },
          required: ["careerPath", "description", "matchScore", "skills", "milestones"]
        }
      }
    });

    const parsed = JSON.parse(response.text || "{}");
    res.json({
      id: "road-" + Date.now(),
      ...parsed,
      status: "live"
    });
  } catch (err: any) {
    console.error("Career roadmap error:", err);
    res.status(500).json({ error: err.message });
  }
});

// ---------------- MOUNT VITE MIDDLEWARE OR STATIC SERVING ----------------
async function startServer() {
  if (process.env.NODE_ENV !== "production") {
    const { createServer: createViteServer } = await import("vite");
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: "spa",
    });
    app.use(vite.middlewares);
  } else {
    const distPath = path.join(process.cwd(), "dist");
    app.use(express.static(distPath));
    app.get("*", (req, res) => {
      res.sendFile(path.join(distPath, "index.html"));
    });
  }

  app.listen(PORT, "0.0.0.0", () => {
    console.log(`StudyBuddy AI Server running on http://localhost:${PORT}`);
  });
}

startServer();
