export type LearningStyleQuestionOption = {
  label: string;
  style: string;
};

export type LearningStyleQuestion = {
  question: string;
  options: LearningStyleQuestionOption[];
};

export type LearningStyleSubmitResponse = {
  primaryStyle: string;
  scores: Record<string, number>;
};

export type LearningStyleProfileResponse = {
  primaryStyle: string;
  scores: Record<string, number>;
};
