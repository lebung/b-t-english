// Danh sách route chụp của bản máy tính (tên màn giữ như đợt rà soát 08/12/2026)
import { type Screen } from './shots'

type R = [route: string, screen: string, frame?: boolean]

const english: R[] = [
  ['/', 'dashboard', true],
  ['/journey', 'journey'],
  ['/journey/course', 'course'],
  ['/skills', 'skills'],
  ['/session', 'session'],
  ['/session/check', 'session-check'],
  ['/progress', 'progress'],
  ['/progress/mistakes', 'progress-mistakes'],
  ['/progress/topic/grammar%3Agr-present-simple', 'progress-topic'],
  ['/assessment', 'assessment'],
  ['/listening', 'listening'],
  ['/listening/ls-a1-directions', 'listening-player'],
  ['/speaking', 'speaking'],
  ['/speaking/practice/sp-shadow-greetings', 'speaking-practice'],
  ['/speaking/pronunciation', 'speaking-pron-path'],
  ['/speaking/pronunciation/m1-theory', 'speaking-pron-lesson'],
  ['/speaking/history', 'speaking-history'],
  ['/reading', 'reading'],
  ['/reading/rd-a1-new-neighbour', 'reading-reader'],
  ['/writing', 'writing'],
  ['/writing/history', 'writing-history'],
  ['/grammar', 'grammar'],
  ['/grammar/gr-to-be', 'grammar-topic'],
  ['/vocabulary', 'vocabulary'],
  ['/vocabulary/levels', 'vocabulary-levels'],
  ['/vocabulary/practice', 'vocabulary-practice'],
  ['/vocabulary/dictionary', 'vocabulary-dictionary'],
  ['/vocabulary/review', 'vocabulary-review'],
  ['/cinema', 'cinema'],
  ['/cinema/the-lost-key', 'cinema-player'],
  ['/voa', 'voa'],
  ['/voa/voa-l1-01', 'voa-lesson'],
  ['/tutor', 'tutor'],
  ['/ielts', 'ielts'],
  ['/ielts/mock/1', 'ielts-mock'],
  ['/ielts/test/listening/lt_test_1', 'ielts-listening'],
  ['/ielts/test/reading/rt_academic_1', 'ielts-reading'],
  ['/ielts/test/writing/wp_core_ac1_bar_transport_modes', 'ielts-writing'],
  ['/ielts/test/speaking/set_festival_celebration_801', 'ielts-speaking'],
  ['/game', 'game'],
  ['/stats', 'stats'],
  ['/coach', 'coach'],
  ['/coach/reports', 'coach-reports'],
  ['/coach/schedule', 'coach-schedule'],
  ['/coach/ask', 'coach-ask'],
]

const shared: R[] = [
  ['/library', 'library'],
  ['/settings/general', 'settings-general', true],
  ['/settings/ai', 'settings-ai'],
  ['/settings/data', 'settings-data'],
  ['/settings/account', 'settings-account'],
  ['/settings/telegram', 'settings-telegram'],
  ['/settings/about', 'settings-about'],
  ['/khong-co-trang-nay', 'not-found'],
]

const code: R[] = [
  ['/code', 'home', true],
  ['/code/placement', 'placement'],
  ['/code/lasagna', 'exercise'],
  ['/code/cert', 'cert'],
  ['/code/cert/learn/values', 'cert-lesson'],
  ['/code/cert/practice/values', 'cert-practice'],
  ['/code/cert/mock', 'cert-mock'],
  ['/code/history', 'history'],
]

const istqb: R[] = [
  ['/istqb', 'home', true],
  ['/istqb/dashboard', 'dashboard'],
  ['/istqb/history', 'history'],
  ['/istqb/reports', 'reports'],
  ['/istqb/bank', 'bank'],
  ['/istqb/learn', 'learn'],
  ['/istqb/learn/FL-1.1.1', 'lesson'],
  ['/istqb/glossary', 'glossary'],
  ['/istqb/tutor', 'tutor'],
]

const toScreens = (mode: Screen['mode'], list: R[]): Screen[] =>
  list.map(([route, screen, frame]) => ({ mode, screen, route, frame }))

export const ROUTES = {
  english: toScreens('english', english),
  shared: toScreens('shared', shared),
  code: toScreens('code', code),
  istqb: toScreens('istqb', istqb),
}
