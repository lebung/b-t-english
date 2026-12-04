// Mọi prompt JSON đều đổi được schema để gửi cho Gemini (ép đúng dạng trả về)
import { describe, expect, it } from 'vitest'
import { jsonSchemaOf } from '../../src/main/kernel/ai/gateway'
import * as prompts from '../../src/modules/istqb/main/prompts'
import { istqbTutorPrompt } from '../../src/modules/istqb/main/tutor'

describe('json schema for vendor structured output', () => {
  it('converts every ISTQB JSON prompt', () => {
    const specs = [...Object.values(prompts), istqbTutorPrompt].filter(
      (p): p is typeof istqbTutorPrompt => !!p && typeof p === 'object' && (p as { kind?: string }).kind === 'json',
    )
    expect(specs.length).toBeGreaterThan(3)
    for (const s of specs) {
      const js = jsonSchemaOf(s.schema)
      expect(js, s.id).toBeDefined()
      expect(js!.type, s.id).toBe('object')
    }
  })
})
