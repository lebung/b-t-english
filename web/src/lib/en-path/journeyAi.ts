// Gọi AI của lộ trình qua function "ai" (journey.roadmap / writingPlacement / speakingPlacement)
// Máy chủ tự dựng prompt từ các trường có cấu trúc; ở đây chỉ kiểm lại hình dạng câu trả lời
import { z } from 'zod'
import { CEFR_LEVELS, type Cefr } from '@shared/content'
import { SKILLS } from '@shared/types'
import { askAi, type Invoker } from '../ai'
import {
  aiEstimate,
  roadmapAiInput,
  type ProductiveEstimate,
  type RoadmapAiOutput,
  type RoadmapInput,
} from './journeyCore'

const CefrZ = z.enum(CEFR_LEVELS)
const SkillZ = z.enum(SKILLS)

export const PlacementOut = z.object({
  cefr: CefrZ,
  score: z.number(),
  strengths: z.array(z.string()).default([]),
  improvements: z.array(z.string()).default([]),
  comment: z.string(),
})

export const RoadmapOut = z.object({
  summary: z.object({
    headline: z.string(),
    shortTermGoals: z.array(z.string()),
    longTermGoals: z.array(z.string()),
    prioritySkills: z.array(SkillZ),
    milestones: z.array(z.object({ title: z.string(), week: z.number(), cefr: CefrZ.optional() })),
    projection: z.object({
      currentCefr: CefrZ,
      targetCefr: CefrZ,
      hoursNeeded: z.number(),
      estimatedWeeks: z.number(),
      note: z.string(),
    }),
    dailyRoutine: z.array(
      z.object({
        skill: z.union([SkillZ, z.literal('cinema'), z.literal('review')]),
        minutes: z.number(),
        activity: z.string(),
      }),
    ),
    interestThemes: z.array(z.string()),
  }),
  weeks: z.array(
    z.object({
      weekIndex: z.number(),
      theme: z.string(),
      focusSkills: z.array(SkillZ),
      objectives: z.array(z.string()),
    }),
  ),
})

export interface LearnerBrief {
  overallCefr: Cefr
  targetCefr: Cefr
  interests: string[]
  purposes: string[]
}

// Lộ trình 12 tuần do AI viết
export async function aiRoadmap(client: Invoker, input: RoadmapInput): Promise<RoadmapAiOutput> {
  return askAi(client, 'journey.roadmap', roadmapAiInput(input), RoadmapOut)
}

// Chấm bài viết xếp lớp
export async function aiWritingPlacement(
  client: Invoker,
  learner: LearnerBrief,
  task: string,
  text: string,
): Promise<ProductiveEstimate> {
  const r = await askAi(
    client,
    'journey.writingPlacement',
    { ...learner, task, text: text.slice(0, 3000), level: learner.overallCefr },
    PlacementOut,
  )
  return aiEstimate('writing', r)
}

// Chấm bài nói xếp lớp từ bản ghi
export async function aiSpeakingPlacement(
  client: Invoker,
  learner: LearnerBrief,
  task: string,
  transcript: string,
  durationSec: number,
  wordsPerMinute: number | null,
): Promise<ProductiveEstimate> {
  const r = await askAi(
    client,
    'journey.speakingPlacement',
    {
      ...learner,
      task,
      transcript: transcript.slice(0, 3000),
      durationSec: Math.min(600, Math.max(1, Math.round(durationSec))),
      wordsPerMinute: wordsPerMinute === null ? null : Math.min(400, wordsPerMinute),
      level: learner.overallCefr,
    },
    PlacementOut,
  )
  return aiEstimate('speaking', r)
}
