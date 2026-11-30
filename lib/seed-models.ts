import type { MiniModel, ModelRun } from './types';

export const STITCH_ASSETS = {
  logo: 'https://lh3.googleusercontent.com/aida/ALJJyrCBCMnswZsjkCRhbdZF88F3GeknXFdH4pPfsT4SKnOCRnaW4GanMjLLfVFIBKDXllcoPOHp8Ar4OJDYEzPnKoUPuSUPPvZ8j54plye8ANLd33KC3s6SzqKaI--BMmL3BUuQlSALoUwWACmRyUGxN8nJECaIz7p7dkMnLqcjgXORPocqVoS-SMMxj7vv__zHXqExU4jUxvA8V8F6Gah5pBOCqVPNlNI6x1y40eDLeCGPkRYlJrxrhijbBlb4',
  posterExample: 'https://lh3.googleusercontent.com/aida/ALJJyrBdRt7cR5Wx3WfBrHz9m3baHBudxAP-gUG7COLhMxFz8j1_LzLCJwkO4jdxoUZnms32yJv1PopkkUcTqaL28MmXadGUUjWADGzISvvH9YHzW4Q_WGEUjrgLtaFZBboZzGiO6FPW2ErsU2gCT5rVl7q4uaHH6kGzovkc9CeMSNBdKNzSQZ5czQmtBItfr-3wbubgWYXNJWAD6oGbSjEaMHtxW0z33z-W1qFW_zOFzstdQH4HfFHvOV7kUA',
  avatarMaya: 'https://lh3.googleusercontent.com/aida/ALJJyrCPwFFCNs6ZUjkHIY2ilCEdmVtaFI0HW3d-9NMG6NX5PNqnd_Luw2UiPwg_dcPYAdNi49FUxDq3u4BbEIog-WEgzj7br146BDTqxU_KOF4CbbYPH5RTaYf3z7j_BkgwGJNjghcVuTftHBiQX79a3co3MtUo2SeYDtgyIK48uEPl0BZJZhqb5lDKOwJyxBrH32xG1sbyCoQX5Xh9gr1_dPfwkHJmo1JJIfZuSrkMni0fgmUsYhZD',
};

export const HERO_TRY_PROMPTS = [
  {
    label: 'Class Timetable Planner',
    prompt:
      'I want a Class Timetable Planner that generates balanced weekly schedules from subjects, working days, and periods per day.',
  },
  {
    label: 'Personal Chef',
    prompt:
      'I want a Personal Chef that turns my available ingredients, dietary preference, and meal type into a step-by-step recipe.',
  },
  {
    label: 'Poster Generator',
    prompt:
      'I want a Poster Generator that creates visual event posters from an event title, theme, and color palette.',
  },
  {
    label: 'Resume Builder',
    prompt:
      'I want a Resume Builder that structures experience, target role, and key skills into a tailored resume summary.',
  },
];

export const SEED_MODELS: MiniModel[] = [
  {
    id: 'class-timetable-planner',
    name: 'Class Timetable Planner',
    description:
      'Create optimized weekly class schedules from subjects and daily period limits.',
    category: 'Education',
    capability: 'structured_schedule',
    ctaLabel: 'Generate Timetable',
    outputType: 'structured',
    tags: ['schedule', 'weekly', 'academic', 'table'],
    systemPrompt:
      'You are an academic scheduling architect. Given a list of subjects, active working days, and periods per day, construct a balanced, conflict-free weekly timetable with realistic period start times (starting at 08:30) and evenly distributed subjects.',
    inputSchema: {
      fields: [
        {
          name: 'subjects',
          label: 'Subjects',
          type: 'textarea',
          required: true,
          placeholder: 'Comma-separated subjects, e.g. Mathematics, Physics, History',
          defaultValue:
            'Mathematics, Physics, English Literature, Computer Science, History, Biology',
        },
        {
          name: 'working_days',
          label: 'Working Days',
          type: 'multiselect',
          required: true,
          options: ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'],
          defaultValue: ['Mon', 'Tue', 'Wed', 'Thu', 'Fri'],
        },
        {
          name: 'periods_per_day',
          label: 'Periods Per Day',
          type: 'number',
          required: true,
          min: 1,
          max: 10,
          defaultValue: 5,
        },
      ],
    },
    createdAt: '2026-11-18T10:00:00.000Z',
    lastUsedAt: '2026-11-30T07:54:00.000Z',
    runCount: 42,
    isPreset: true,
  },
  {
    id: 'personal-chef',
    name: 'Personal Chef',
    description:
      'Turn pantry ingredients and dietary preferences into step-by-step recipes.',
    category: 'Culinary',
    capability: 'markdown_recipe',
    ctaLabel: 'Create Recipe',
    outputType: 'text',
    tags: ['recipe', 'meal-prep', 'nutrition', 'markdown'],
    systemPrompt:
      'You are a thoughtful culinary instructor. Using the user’s available ingredients, dietary preference, and meal type, create a clear, appetizing recipe with prep/cook time, exact ingredient proportions, and concise numbered cooking steps.',
    inputSchema: {
      fields: [
        {
          name: 'ingredients',
          label: 'Available Ingredients',
          type: 'textarea',
          required: true,
          placeholder: 'e.g. chickpeas, lemon, spinach, garlic, olive oil',
          defaultValue: 'Chickpeas, lemon, fresh herbs, garlic, olive oil, tahini, baby spinach',
        },
        {
          name: 'dietary_preference',
          label: 'Dietary Preference',
          type: 'select',
          required: true,
          options: ['Vegetarian', 'Vegan', 'Gluten-Free', 'High-Protein', 'No Restrictions'],
          defaultValue: 'Vegetarian',
        },
        {
          name: 'meal_type',
          label: 'Meal Type',
          type: 'select',
          required: true,
          options: ['Breakfast', 'Lunch', 'Dinner', 'Quick Snack'],
          defaultValue: 'Dinner',
        },
      ],
    },
    createdAt: '2026-11-12T14:30:00.000Z',
    lastUsedAt: '2026-11-29T18:15:00.000Z',
    runCount: 31,
    isPreset: true,
  },
  {
    id: 'poster-generator',
    name: 'Poster Generator',
    description:
      'Produce event poster visuals from an event title, theme, and palette.',
    category: 'Design',
    capability: 'visual_poster',
    ctaLabel: 'Generate Poster',
    outputType: 'image',
    tags: ['poster', 'graphic-design', 'svg', 'event'],
    systemPrompt:
      'You are a Swiss-modernist graphic designer. Compose a striking geometric event poster specification with balanced typography, high-contrast color palette, and purposeful geometric shapes matching the user’s event title, visual theme, date/venue metadata, and palette choice.',
    inputSchema: {
      fields: [
        {
          name: 'event_title',
          label: 'Event Title',
          type: 'text',
          required: true,
          placeholder: 'e.g. Autumn Design Symposium',
          defaultValue: 'Autumn Design Symposium',
        },
        {
          name: 'visual_theme',
          label: 'Visual Theme',
          type: 'select',
          required: true,
          options: ['Swiss Geometric', 'Editorial Minimal', 'Bold Brutalist', 'Architectural Grid'],
          defaultValue: 'Swiss Geometric',
        },
        {
          name: 'color_palette',
          label: 'Color Palette',
          type: 'select',
          required: true,
          options: [
            'Cobalt & Off-White',
            'Terracotta & Charcoal',
            'Teal & Cream',
            'Obsidian & Electric Blue',
          ],
          defaultValue: 'Cobalt & Off-White',
        },
        {
          name: 'event_details',
          label: 'Date, Venue & Tagline',
          type: 'text',
          required: true,
          placeholder: 'e.g. Dec 12 · Hall B · Systems That Scale',
          defaultValue: 'Dec 12 · Architecture Hall B · Systems That Scale',
        },
      ],
    },
    createdAt: '2026-11-05T09:20:00.000Z',
    lastUsedAt: '2026-11-26T16:40:00.000Z',
    runCount: 24,
    isPreset: true,
  },
  {
    id: 'resume-builder',
    name: 'Resume Builder',
    description: 'Structured career summary and bullet formatter tailored to target roles.',
    category: 'Career',
    capability: 'markdown_document',
    ctaLabel: 'Format Resume',
    outputType: 'text',
    tags: ['career', 'hiring', 'summary', 'markdown'],
    systemPrompt:
      'You are an executive career editor. Transform raw experience notes, target role, and core skills into a crisp, ATS-friendly resume summary and quantifiable impact bullets without buzzword fluff.',
    inputSchema: {
      fields: [
        {
          name: 'target_role',
          label: 'Target Role',
          type: 'text',
          required: true,
          placeholder: 'e.g. Senior Product Engineer',
          defaultValue: 'Senior Product Engineer',
        },
        {
          name: 'experience_notes',
          label: 'Experience Summary',
          type: 'textarea',
          required: true,
          placeholder: 'Describe projects, metrics, and responsibilities...',
          defaultValue:
            'Led frontend platform rewrite across 4 product squads, cutting page load latency by 42% and shipping collaborative schema tooling to 18k weekly users.',
        },
        {
          name: 'key_skills',
          label: 'Key Skills',
          type: 'text',
          required: true,
          placeholder: 'e.g. TypeScript, Next.js, System Design',
          defaultValue: 'TypeScript, Next.js, React, Design Systems, API Architecture',
        },
      ],
    },
    createdAt: '2026-11-10T11:00:00.000Z',
    lastUsedAt: '2026-11-24T13:10:00.000Z',
    runCount: 19,
    isPreset: true,
  },
  {
    id: 'action-item-extractor',
    name: 'Action Item Extractor',
    description: 'Turns meeting transcripts into owner-assigned tasks with priorities.',
    category: 'Productivity',
    capability: 'structured_table',
    ctaLabel: 'Extract Action Items',
    outputType: 'structured',
    tags: ['meetings', 'tasks', 'sprint', 'table'],
    systemPrompt:
      'You are an operations analyst. Extract every concrete action item from the meeting transcript and structure it into clear columns: Task, Owner, Priority, Due Date, and Status.',
    inputSchema: {
      fields: [
        {
          name: 'transcript',
          label: 'Meeting Transcript',
          type: 'textarea',
          required: true,
          placeholder: 'Paste raw meeting notes or transcript...',
          defaultValue:
            'Maya will finalize the Q4 API migration checklist by Wednesday. Jordan agreed to benchmark inference latency before Friday review. Priya is updating onboarding docs this week.',
        },
        {
          name: 'default_timeframe',
          label: 'Sprint Window',
          type: 'select',
          required: false,
          options: ['This Week', 'Next 2 Weeks', 'End of Month'],
          defaultValue: 'This Week',
        },
      ],
    },
    createdAt: '2026-11-14T16:00:00.000Z',
    lastUsedAt: '2026-11-25T09:05:00.000Z',
    runCount: 18,
    isPreset: true,
  },
  {
    id: 'quiz-generator',
    name: 'Quiz Generator',
    description: 'Creates difficulty-graded questions and answer keys from lecture notes.',
    category: 'Education',
    capability: 'structured_quiz',
    ctaLabel: 'Generate Quiz',
    outputType: 'structured',
    tags: ['study', 'assessment', 'questions', 'table'],
    systemPrompt:
      'You are a university assessment designer. From the supplied lecture notes and desired difficulty, generate clear diagnostic questions with Question, Difficulty, Topic, and Answer Key columns.',
    inputSchema: {
      fields: [
        {
          name: 'lecture_notes',
          label: 'Lecture Notes',
          type: 'textarea',
          required: true,
          placeholder: 'Paste study material or key concepts...',
          defaultValue:
            'Cellular respiration converts glucose and oxygen into ATP, water, and carbon dioxide across glycolysis, the Krebs cycle, and oxidative phosphorylation.',
        },
        {
          name: 'difficulty',
          label: 'Difficulty Level',
          type: 'select',
          required: true,
          options: ['Foundational', 'Intermediate', 'Advanced'],
          defaultValue: 'Intermediate',
        },
        {
          name: 'question_count',
          label: 'Question Count',
          type: 'number',
          required: true,
          min: 3,
          max: 15,
          defaultValue: 5,
        },
      ],
    },
    createdAt: '2026-11-16T08:45:00.000Z',
    lastUsedAt: '2026-11-23T17:25:00.000Z',
    runCount: 14,
    isPreset: true,
  },
];

export const SEED_RUNS: ModelRun[] = [
  {
    id: 'seed-run-timetable-1',
    modelId: 'class-timetable-planner',
    inputs: {
      subjects:
        'Mathematics, Physics, English Literature, Computer Science, History, Biology',
      working_days: ['Mon', 'Tue', 'Wed', 'Thu', 'Fri'],
      periods_per_day: 5,
    },
    outputType: 'structured',
    structuredData: {
      title: 'Generated Weekly Timetable',
      subtitle: '5 periods/day across Mon–Fri',
      columns: ['Period', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday'],
      rows: [
        ['08:30', 'Mathematics', 'Computer Science', 'Physics', 'Mathematics', 'English Lit'],
        ['09:30', 'Physics', 'English Lit', 'Biology', 'History', 'Computer Science'],
        ['10:45', 'English Lit', 'History', 'Mathematics', 'Biology', 'Physics'],
        ['11:45', 'Computer Science', 'Biology', 'History', 'Physics', 'Mathematics'],
        ['13:30', 'Biology', 'Mathematics', 'Computer Science', 'English Lit', 'History'],
      ],
      notes: 'All 6 core subjects balanced across morning and afternoon periods.',
    },
    executedAt: '2026-11-30T07:54:00.000Z',
    durationMs: 840,
  },
  {
    id: 'seed-run-chef-1',
    modelId: 'personal-chef',
    inputs: {
      ingredients: 'Chickpeas, lemon, fresh herbs, garlic, olive oil, tahini, baby spinach',
      dietary_preference: 'Vegetarian',
      meal_type: 'Dinner',
    },
    outputType: 'text',
    textData: `### Roasted Chickpea & Lemon Herb Bowl\n\n**Prep Time:** 10 min · **Cook Time:** 15 min · **Dietary:** Vegetarian\n\n#### Ingredients\n- 1 can (400g) chickpeas, drained and patted dry\n- 2 tbsp extra-virgin olive oil\n- 2 cloves garlic, finely minced\n- 1 large lemon (zest and juice)\n- 2 cups baby spinach, roughly chopped\n- 2 tbsp tahini whisked with 1 tbsp warm water\n- Fresh parsley and dill, finely chopped\n\n#### Instructions\n1. **Crisp the chickpeas:** Heat olive oil in a wide skillet over medium-high heat. Add chickpeas and roast for 8–10 minutes until golden and crisp.\n2. **Infuse with garlic & lemon:** Lower heat, stir in minced garlic and lemon zest for 45 seconds until fragrant.\n3. **Wilt the greens:** Fold in baby spinach and half the lemon juice until just wilted.\n4. **Assemble:** Spoon into bowls, drizzle with lemon-tahini dressing, and finish with fresh chopped herbs.`,
    executedAt: '2026-11-29T18:15:00.000Z',
    durationMs: 760,
  },
  {
    id: 'seed-run-poster-1',
    modelId: 'poster-generator',
    inputs: {
      event_title: 'Autumn Design Symposium',
      visual_theme: 'Swiss Geometric',
      color_palette: 'Cobalt & Off-White',
      event_details: 'Dec 12 · Architecture Hall B · Systems That Scale',
    },
    outputType: 'image',
    posterData: {
      title: 'Autumn Design Symposium',
      subtitle: 'Swiss Geometric Edition',
      dateOrMeta: 'Dec 12 · Architecture Hall B',
      tagline: 'Systems That Scale',
      layout: 'geometric',
      palette: {
        background: '#FAF8FF',
        surface: '#EAEDFF',
        primary: '#004AC6',
        accent: '#006780',
        text: '#131B2E',
        mutedText: '#434655',
      },
      shapes: [
        { type: 'circle', x: 72, y: 26, size: 34, color: '#004AC6', opacity: 0.92 },
        { type: 'ring', x: 52, y: 38, size: 42, color: '#006780', opacity: 0.55 },
        { type: 'rect', x: 14, y: 18, size: 22, color: '#2563EB', opacity: 0.25, rotation: 15 },
        { type: 'line', x: 10, y: 58, size: 80, color: '#131B2E', opacity: 0.25 },
      ],
    },
    executedAt: '2026-11-26T16:40:00.000Z',
    durationMs: 920,
  },
];

export const SUGGESTED_TEMPLATES = [
  {
    id: 'template-resume',
    title: 'Resume Builder',
    description: 'Structured career summary and bullet formatter.',
    prompt:
      'I want a Resume Builder that structures experience, target role, and key skills into a tailored resume summary.',
    linkedModelId: 'resume-builder',
  },
  {
    id: 'template-notes',
    title: 'Action Item Extractor',
    description: 'Turns meeting transcripts into owner-assigned tasks.',
    prompt:
      'I want an Action Item Extractor that turns meeting transcripts and a sprint window into a structured task table with owner, priority, and due date.',
    linkedModelId: 'action-item-extractor',
  },
  {
    id: 'template-study',
    title: 'Quiz Generator',
    description: 'Creates difficulty-graded questions from lecture notes.',
    prompt:
      'I want a Quiz Generator that creates difficulty-graded questions and answer keys from lecture notes and question count.',
    linkedModelId: 'quiz-generator',
  },
  {
    id: 'template-brief',
    title: 'Campaign Brief',
    description: 'Formats product launch inputs into a one-page brief.',
    prompt:
      'I want a Campaign Brief builder that takes product name, target audience, launch date, and key differentiators to produce a structured one-page marketing brief.',
    linkedModelId: null,
  },
];
