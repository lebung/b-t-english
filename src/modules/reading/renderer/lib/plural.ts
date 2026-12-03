// Đếm trong tiếng Anh: "1 chapter" / "3 chapters" (tiếng Việt không đổi theo số)
export function en(n: number, one: string, many = `${one}s`): string {
  return `${n} ${n === 1 ? one : many}`
}
