// Provider giả xác định, chỉ bật khi LQ_E2E=1 cho test E2E
import type { ModelInfo } from '@shared/types'
import type { AiProvider, GenerateRequest, GenerateResult, SynthesizeResult, TranscribeRequest } from './types'
import { pcmToWav } from './wav'

// Provider giả xác định cho test E2E, không cần khoá hay mạng
export class MockProvider implements AiProvider {
  readonly id = 'mock' as const
  readonly model = 'mock-1'
  readonly capabilities = { json: true, transcribe: true, synthesize: true, audioInput: true }

  async generate(req: GenerateRequest): Promise<GenerateResult> {
    const last = req.messages[req.messages.length - 1]?.content ?? ''
    return { text: req.json ? '{"ok":true}' : `OK: ${last.slice(0, 80)}`, model: this.model, provider: 'mock' }
  }

  async transcribe(req: TranscribeRequest): Promise<string> {
    return req.hint?.trim() || 'I like learning English every day.'
  }

  async synthesize(): Promise<SynthesizeResult> {
    // 0,3 giây im lặng ở 24 kHz
    return { audio: pcmToWav(new Uint8Array(24000 * 0.3 * 2), 24000, 1, 16), mimeType: 'audio/wav' }
  }

  async listModels(): Promise<ModelInfo[]> {
    return [{ id: this.model, label: 'Mock model' }]
  }
}
