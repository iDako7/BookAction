# Mock Data Index

All JSON files match **exact API response shapes** from the backend. Auth endpoints use `{ success, message, data }` wrappers; all others return raw data.

## Data Scenario

- **Student** (id:1, `demo_student`): completed Module 1 / Concept 1 (GOLD medal, 100% accuracy), partially attempted Concept 2 (67% on one quiz), Module 2 untouched
- **Teacher** (id:2, `demo_teacher`): sees 1 student's data
- **Learning style**: SCENARIO primary (4/8), VISUAL 2/8, VERBAL 2/8
- **Course draft**: 1 draft in REVIEW status

## File → Endpoint Mapping

### Auth (`/api/auth`)
| File | Method | Endpoint |
|------|--------|----------|
| `auth/login-student.json` | POST | `/api/auth/login` |
| `auth/login-teacher.json` | POST | `/api/auth/login` |
| `auth/me-student.json` | GET | `/api/auth/me` |
| `auth/me-teacher.json` | GET | `/api/auth/me` |
| `auth/refresh.json` | POST | `/api/auth/refresh` |
| `auth/logout.json` | POST | `/api/auth/logout` |

### Modules (`/api/modules`)
| File | Method | Endpoint |
|------|--------|----------|
| `modules/overview.json` | GET | `/api/modules` |
| `modules/1-theme.json` | GET | `/api/modules/1/theme` |
| `modules/2-theme.json` | GET | `/api/modules/2/theme` |
| `modules/1-reflection.json` | GET | `/api/modules/1/reflection` |
| `modules/2-reflection.json` | GET | `/api/modules/2/reflection` |
| `modules/1-reflection-submit.json` | POST | `/api/modules/1/reflection` |

### Concepts (`/api/concepts`)
| File | Method | Endpoint |
|------|--------|----------|
| `concepts/1-tutorial.json` | GET | `/api/concepts/1/tutorial` |
| `concepts/2-tutorial.json` | GET | `/api/concepts/2/tutorial` |
| `concepts/3-tutorial.json` | GET | `/api/concepts/3/tutorial` |
| `concepts/4-tutorial.json` | GET | `/api/concepts/4/tutorial` |
| `concepts/1-quiz.json` | GET | `/api/concepts/1/quiz` |
| `concepts/2-quiz.json` | GET | `/api/concepts/2/quiz` |
| `concepts/3-quiz.json` | GET | `/api/concepts/3/quiz` |
| `concepts/4-quiz.json` | GET | `/api/concepts/4/quiz` |
| `concepts/1-summary.json` | GET | `/api/concepts/1/summary` |
| `concepts/2-summary.json` | GET | `/api/concepts/2/summary` |
| `concepts/3-summary.json` | GET | `/api/concepts/3/summary` |
| `concepts/4-summary.json` | GET | `/api/concepts/4/summary` |
| `concepts/quiz-1-answer-correct.json` | POST | `/api/concepts/quiz/1/answer` |
| `concepts/quiz-2-answer-correct.json` | POST | `/api/concepts/quiz/2/answer` |
| `concepts/quiz-3-answer-partial.json` | POST | `/api/concepts/quiz/3/answer` |
| `concepts/1-progress.json` | POST | `/api/concepts/1/progress` |

### Medals (`/api/medals`)
| File | Method | Endpoint |
|------|--------|----------|
| `medals/medals.json` | GET | `/api/medals` |

### Learning Style (`/api/learning-style`)
| File | Method | Endpoint |
|------|--------|----------|
| `learning-style/questions.json` | GET | `/api/learning-style/questions` |
| `learning-style/submit-response.json` | POST | `/api/learning-style/submit` |
| `learning-style/profile.json` | GET | `/api/learning-style/profile` |

### Practice (`/api/practice`)
| File | Method | Endpoint |
|------|--------|----------|
| `practice/generate-concept-1.json` | POST | `/api/practice/generate` (conceptId: 1) |

### Teacher (`/api/teacher`)
| File | Method | Endpoint |
|------|--------|----------|
| `teacher/overview.json` | GET | `/api/teacher/class-overview` |
| `teacher/students.json` | GET | `/api/teacher/students` |
| `teacher/student-1.json` | GET | `/api/teacher/students/1` |
| `teacher/module-1-report.json` | GET | `/api/teacher/modules/1/report` |
| `teacher/module-2-report.json` | GET | `/api/teacher/modules/2/report` |

### Courses (`/api/courses`)
| File | Method | Endpoint |
|------|--------|----------|
| `courses/drafts.json` | GET | `/api/courses/drafts` |
| `courses/upload.json` | POST | `/api/courses/upload` |
| `courses/draft-1-generate.json` | POST | `/api/courses/1/generate` |
| `courses/draft-1-generate-images.json` | POST | `/api/courses/1/generate-images` |
| `courses/draft-1-publish.json` | POST | `/api/courses/1/publish` |
