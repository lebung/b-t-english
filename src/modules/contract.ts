// Hợp đồng IPC đầy đủ: kênh kernel và kênh của mọi module
// Preload lấy allowlist từ các key này, main kiểm payload bằng schema
import { kernelContract } from '@shared/kernelContract'
import type { ChannelInput, ChannelOutput } from '@shared/ipc'
import { cinemaContract } from './cinema/contract'
import { coachContract } from './coach/contract'
import { codeContract } from './code/contract'
import { grammarContract } from './grammar/contract'
import { ieltsContract } from './ielts/contract'
import { istqbContract } from './istqb/contract'
import { journeyContract } from './journey/contract'
import { listeningContract } from './listening/contract'
import { readingContract } from './reading/contract'
import { speakingContract } from './speaking/contract'
import { tutorContract } from './tutor/contract'
import { voaContract } from './voa/contract'
import { writingContract } from './writing/contract'

export const CONTRACT = {
  ...kernelContract,
  ...journeyContract,
  ...listeningContract,
  ...speakingContract,
  ...readingContract,
  ...writingContract,
  ...grammarContract,
  ...cinemaContract,
  ...tutorContract,
  ...coachContract,
  ...codeContract,
  ...voaContract,
  ...ieltsContract,
  ...istqbContract,
}

export type Contract = typeof CONTRACT
export type Channel = keyof Contract
export type In<K extends Channel> = ChannelInput<Contract, K>
export type Out<K extends Channel> = ChannelOutput<Contract, K>
export const CHANNELS = Object.keys(CONTRACT) as Channel[]
