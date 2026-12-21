export interface Student {
  id: string;
  name: string;
  grade: string;
  classGroup: string;
  parentPhone: string;
  dollars: number;
  joinedAt: string;
  pin: string;
  level?: string;
  levelNumber?: string;
  progress?: string;
  scheduleDays?: string[];
  scheduleTimes?: Record<string, string>;
  scheduleTime?: string;
  makeupHoursRequired?: number;
  weeklyDollarsAwarded?: Record<string, number>;
  weeklyPendingDollars?: number;
}

export interface DollarCondition {
  id: string;
  name: string;
  amount: number;
  description: string;
  enabled: boolean;
  type: 'attendance' | 'homework' | 'test' | 'attitude' | 'custom';
}

export type HomeworkDay = 'mon' | 'tue' | 'wed' | 'thu' | 'fri';

export type HomeworkStatus = 'pending' | 'agreed' | 'submitted' | 'confirmed' | 'approved' | 'rejected' | 'missed' | 'no_hw';

export interface DayHomework {
  id: string;
  studentId: string;
  studentName: string;
  week: string;
  day: HomeworkDay;
  computer: string;
  textbook: string;
  vocabulary: string;
  other: string;
  simpleContent?: string;
  homeworkCategories?: import('./homework-categories').HomeworkCategories;
  submittedAt: string;
  status: HomeworkStatus;
  agreedAt?: string;
  completedAt?: string;
  approvedAt?: string;
  completionPreviousStatus?: HomeworkStatus;
  missedPreviousStatus?: HomeworkStatus;
  note?: string;
  receivedDate?: string;
  expectedSubmitDate?: string;
}

export interface TestRecord {
  id: string;
  studentId: string;
  studentName: string;
  subject: string;
  score: number | null;
  maxScore: number;
  imageUrl?: string;
  submittedByStudent: boolean;
  status: 'pending' | 'confirmed' | 'rejected';
  confirmedAt?: string;
  week: string;
  date: string;
  day?: string;
  // Separate course-progress submissions from weekly tests and reward calculations.
  kind?: 'course-progress' | 'quiz-practice';
  courseId?: string;
  time?: number;
  volume?: 1 | 2 | 3;
  bookCourseId?: string | null;
  bookTime?: number | null;
  computerScore?: number | null;
  paperScore?: number | null;
  unitAssessmentScore?: number | null;
  submittedAt?: string;
  reviewNote?: string;
  quizVersion?: string;
  quizStartedAt?: string;
  quizCorrectCount?: number;
  quizDurationSeconds?: number;
  quizReview?: {
    questionId: string;
    type: import('./practice-bridge/quiz').QuizQuestionType;
    skill?: 'vocabulary' | 'structure' | 'story';
    prompt: string;
    selected: string[];
    expected: string[];
    correct: boolean;
    explanation: string;
  }[];
}

export interface MakeupRequest {
  id: string;
  studentId: string;
  studentName: string;
  week: string;
  requestedAt: string;
  makeupDate: string;
  makeupTime: string;
  // New requests reserve an individual hour of an absence; legacy requests omit these fields.
  hourKey?: string;
  hourAllocations?: { hourKey: string; durationHours: number }[];
  groupId?: string;
  makeupMethod?: 'lesson' | 'assignment';
  settlement?: 'waived';
  assignmentText?: string;
  assignmentDueDate?: string;
  durationHours?: number;
  createdBy?: 'student' | 'admin';
  reason?: string;
  status: 'pending' | 'approved' | 'rejected';
  approvedAt?: string;
  completedHours?: number;
  completionStatus?: 'completed' | 'partial' | 'postponed' | 'cancelled';
  cancellationReason?: string;
  remainingHours?: number;
}

export interface AttendanceRecord {
  id: string;
  studentId: string;
  studentName: string;
  classGroup: string;
  date: string;
  checkInTime: string;
  checkOutTime?: string;
  status: 'present' | 'late' | 'absent';
  isMakeup?: boolean;
  reason?: string;
}

export interface WeeklyReport {
  studentId: string;
  studentName: string;
  week: string;
  attendanceDays: number;
  requiredDays: number;
  homeworkDone: boolean;
  testDone: boolean;
  attitudeScore: number;
  dollarsEarned: number;
  conditions: {
    conditionId: string;
    conditionName: string;
    met: boolean;
    amount: number;
  }[];
}

export interface AttitudeRecord {
  id: string;
  studentId: string;
  studentName: string;
  week: string;
  date: string;
  shadowing: number;
  learningAttitude: number;
  basicAttitude: number;
}

export interface AttitudeDollarTier {
  minScore: number;
  dollars: number;
}

export interface AttitudeDollarSettings {
  tier1: AttitudeDollarTier;
  tier2: AttitudeDollarTier;
  tier3: AttitudeDollarTier;
  locked: boolean;
}

export interface ShopItem {
  id: string;
  name: string;
  cost: number;
}

export interface PurchaseRecord {
  id: string;
  studentId: string;
  studentName: string;
  itemId: string;
  itemName: string;
  cost: number;
  purchasedAt: string;
}

export interface PurchaseRequest {
  id: string;
  studentId: string;
  studentName: string;
  itemId: string;
  itemName: string;
  quantity: number;
  cost: number;
  note?: string;
  status: 'pending' | 'approved' | 'delivered' | 'rejected' | 'cancelled' | 'refunded';
  requestedAt: string;
  reviewedAt?: string;
  deliveredAt?: string;
  approvedCost?: number;
  purchaseId?: string;
}

export interface AwardRecord {
  id: string;
  studentId: string;
  studentName: string;
  amount: number;
  week: string;
  awardedAt: string;
  reason?: string;
  includedTestIds?: string[];
}

export interface PlannedAbsence {
  id: string;
  studentId: string;
  studentName: string;
  date: string;
  note?: string;
  status: 'pending' | 'confirmed' | 'rejected';
  createdBy: 'student' | 'admin';
  createdAt: string;
}

export interface AppData {
  students: Student[];
  dollarConditions: DollarCondition[];
  dayHomeworks: DayHomework[];
  testRecords: TestRecord[];
  attendanceRecords: AttendanceRecord[];
  attitudeRecords: AttitudeRecord[];
  makeupRequests: MakeupRequest[];
  attitudeDollarSettings: AttitudeDollarSettings;
  weeklyReports: WeeklyReport[];
  reports: StudentReport[];
  currentWeek: string;
  shopItems: ShopItem[];
  purchases: PurchaseRecord[];
  awardRecords: AwardRecord[];
}

export interface StudentReport {
  id: string;
  studentId: string;
  studentName: string;
  type: 'weekly' | 'monthly';
  period: string;
  teacherNotes: string;
  teacherRequests: string;
  createdAt: string;
  updatedAt: string;
}
