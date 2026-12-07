// Văn phong đề ISTQB thật: đáp án đúng không lộ vì dài, câu phủ định viết hoa; bản máy chủ giống bản desktop
import { describe, expect, it } from 'vitest'
import * as server from '../../supabase/functions/_shared/tasks/istqb-b'
import {
  EXAM_STYLE_RULES,
  lengthGiveaway,
  lowercaseNegative,
  selectInstruction,
  VI_TERMS_RULE,
} from '../../src/modules/istqb/shared/style'

const opts = (...texts: string[]) => texts.map((text, i) => ({ key: 'abcde'[i]!, text }))

describe('ISTQB exam style checks', () => {
  it('flags a correct option that is much longer than every distractor', () => {
    const long = opts(
      'Testing provides information to stakeholders so they can make informed decisions about the release',
      'Testing proves there are no defects',
      'Testing replaces reviews',
      'Testing is only for developers',
    )
    expect(lengthGiveaway(long, ['a'])).toBe(true)
    expect(lengthGiveaway(long, ['b'])).toBe(false)
    const even = opts(
      'Provides information so stakeholders can decide',
      'Proves that the software contains no defects',
      'Replaces the need for reviews of requirements',
      'Assigns responsibility for quality to testers',
    )
    expect(lengthGiveaway(even, ['a'])).toBe(false)
    // Select TWO không xét
    expect(lengthGiveaway(long, ['a', 'b'])).toBe(false)
  })

  it('flags negative questions written in lowercase', () => {
    expect(lowercaseNegative('Which of the following is not a benefit of static testing?')).toBe(true)
    expect(lowercaseNegative('Which of the following is NOT a benefit of static testing?')).toBe(false)
    expect(lowercaseNegative('Which test technique is LEAST suitable here?')).toBe(false)
    expect(lowercaseNegative('A tester did not attend. Which review type is MOST likely used?')).toBe(false)
  })

  it('adds the real-exam instruction line unless the stem already has one', () => {
    expect(selectInstruction('Which is a test objective?', 1, false)).toBe('Select ONE option.')
    expect(selectInstruction('Mục tiêu nào?', 1, true)).toBe('Chọn MỘT đáp án.')
    expect(selectInstruction('Which TWO are true?', 2, true)).toBe('Chọn HAI đáp án.')
    expect(selectInstruction('Which TWO are true?\nSelect TWO options.', 2, false)).toBeNull()
    expect(selectInstruction('HAI phát biểu nào đúng?\nChọn HAI đáp án.', 2, true)).toBeNull()
  })

  it('keeps the server copy identical to the desktop rules', () => {
    expect(server.EXAM_STYLE_RULES).toBe(EXAM_STYLE_RULES)
    expect(server.VI_TERMS_RULE).toBe(VI_TERMS_RULE)
    const cases: [ReturnType<typeof opts>, string[]][] = [
      [opts('a b c d e f g h i j k l m n o p q r s t u v w x y z', 'x', 'y', 'z'), ['a']],
      [opts('one', 'two', 'three', 'four'), ['a']],
    ]
    for (const [o, a] of cases) expect(server.lengthGiveaway(o, a)).toBe(lengthGiveaway(o, a))
    for (const s of ['Which is not right?', 'Which is NOT right?', 'Which is MOST right?'])
      expect(server.lowercaseNegative(s)).toBe(lowercaseNegative(s))
  })
})
